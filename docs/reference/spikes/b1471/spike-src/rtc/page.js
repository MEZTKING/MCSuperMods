// B1471 spike page: every experiment uses RTCPeerConnection with no ICE servers (or a relay
// address on 127.0.0.1 where nothing listens). Results carry address classes, never addresses.
const q = new URLSearchParams(location.search);
const MODE = q.get('mode');
const NAME = q.get('name');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();

function addrClass(a) {
  if (a === undefined || a === null || a === '') return 'none';
  if (a.endsWith('.local')) return 'mdns-name';
  if (a === '127.0.0.1' || a === '::1') return 'loopback';
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) return 'ipv4-private';
  if (/^169\.254\./.test(a)) return 'ipv4-link-local';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) return 'ipv4-other';
  if (/^fe80/i.test(a)) return 'ipv6-link-local';
  if (/^f[cd]/i.test(a)) return 'ipv6-private';
  if (a.includes(':')) return 'ipv6-other';
  return 'other';
}

async function gathered(pc, limit = 1000) {
  const start = now();
  await new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') resolve();
    });
    setTimeout(resolve, limit);
  });
  return Math.round(now() - start);
}

function candidatesOf(sdp) {
  return sdp
    .split(/\r?\n/)
    .filter((l) => l.startsWith('a=candidate:'))
    .map((l) => {
      const p = l.slice(12).split(' ');
      return { protocol: p[2], type: p[7], addr: addrClass(p[4]) };
    });
}

// --- the codes ---------------------------------------------------------------------------
function reduce(sdp) {
  const lines = sdp.split(/\r?\n/);
  const get = (prefix) => lines.find((l) => l.startsWith(prefix))?.slice(prefix.length);
  const fp = get('a=fingerprint:sha-256 ').split(':').map((h) => Number.parseInt(h, 16));
  const cands = lines
    .filter((l) => l.startsWith('a=candidate:'))
    .map((l) => {
      const p = l.slice(12).split(' ');
      // foundation component proto priority addr port typ type [raddr x rport y] ...
      const c = [p[0], p[2] === 'udp' ? 'u' : 't', p[3], p[4], p[5], p[7]];
      const tcptype = p.indexOf('tcptype');
      if (tcptype > 0) c.push(p[tcptype + 1]);
      return c.join(' ');
    });
  return {
    u: get('a=ice-ufrag:'),
    p: get('a=ice-pwd:'),
    f: btoa(String.fromCharCode(...fp)),
    s: get('a=setup:'),
    c: cands,
  };
}

function rebuild(r, type) {
  const fp = [...atob(r.f)].map((ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(':');
  const lines = [
    'v=0',
    `o=- ${Math.floor(Math.random() * 1e15)} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=extmap-allow-mixed',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...r.c.map((c) => {
      const p = c.split(' ');
      const tcp = p[1] === 't';
      return `a=candidate:${p[0]} 1 ${tcp ? 'tcp' : 'udp'} ${p[2]} ${p[3]} ${p[4]} typ ${p[5]}${tcp ? ` tcptype ${p[6] ?? 'passive'}` : ''} generation 0`;
    }),
    `a=ice-ufrag:${r.u}`,
    `a=ice-pwd:${r.p}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${type === 'offer' ? 'actpass' : r.s === 'actpass' ? 'active' : r.s}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ];
  return { type, sdp: lines.join('\r\n') };
}

async function deflate(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function inflate(code) {
  const b = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(b, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}
function secret() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function makeCode(desc, extra) {
  const r = { v: 1, ...reduce(desc.sdp), ...extra };
  const json = JSON.stringify(r);
  const code = await deflate(json);
  return { r, json, code };
}

// --- links -------------------------------------------------------------------------------
function opened(channel) {
  return new Promise((resolve, reject) => {
    if (channel.readyState === 'open') return resolve();
    channel.addEventListener('open', () => resolve(), { once: true });
    channel.addEventListener('error', (e) => reject(e), { once: true });
  });
}
function stateIs(pc, states, limit) {
  return new Promise((resolve) => {
    const check = () => {
      if (states.includes(pc.iceConnectionState)) resolve(pc.iceConnectionState);
    };
    pc.addEventListener('iceconnectionstatechange', check);
    check();
    setTimeout(() => resolve(`timeout:${pc.iceConnectionState}`), limit);
  });
}
function nextChannel(pc) {
  return new Promise((resolve) => pc.addEventListener('datachannel', (e) => resolve(e.channel), { once: true }));
}

async function pairByFullSdp(config = {}) {
  const a = new RTCPeerConnection(config);
  const b = new RTCPeerConnection(config);
  const ch = a.createDataChannel('msm', { ordered: true });
  const start = now();
  await a.setLocalDescription(await a.createOffer());
  await gathered(a);
  await b.setRemoteDescription(a.localDescription);
  await b.setLocalDescription(await b.createAnswer());
  await gathered(b);
  const bch = nextChannel(b);
  await a.setRemoteDescription(b.localDescription);
  await opened(ch);
  const other = await bch;
  await opened(other);
  return { a, b, ch, other, connectMs: Math.round(now() - start) };
}

async function pairByCodes(config = {}) {
  const a = new RTCPeerConnection(config);
  const b = new RTCPeerConnection(config);
  const ch = a.createDataChannel('msm', { ordered: true });
  const start = now();
  await a.setLocalDescription(await a.createOffer());
  await gathered(a);
  const invite = await makeCode(a.localDescription, { k: secret(), t: Math.floor(Date.now() / 1000), n: 'Ann' });
  const inviteBack = JSON.parse(await inflate(invite.code));
  await b.setRemoteDescription(rebuild(inviteBack, 'offer'));
  await b.setLocalDescription(await b.createAnswer());
  await gathered(b);
  const answer = await makeCode(b.localDescription, { n: 'Ben' });
  const answerBack = JSON.parse(await inflate(answer.code));
  const bch = nextChannel(b);
  await a.setRemoteDescription(rebuild(answerBack, 'answer'));
  await opened(ch);
  const other = await bch;
  await opened(other);
  return {
    a,
    b,
    ch,
    other,
    connectMs: Math.round(now() - start),
    sizes: {
      offerSdp: a.localDescription.sdp.length,
      answerSdp: b.localDescription.sdp.length,
      inviteJson: invite.json.length,
      inviteCode: invite.code.length,
      answerJson: answer.json.length,
      answerCode: answer.code.length,
      offerCandidates: invite.r.c.length,
      answerCandidates: answer.r.c.length,
    },
  };
}

// --- measurements ------------------------------------------------------------------------
async function throughput(sender, receiver, total, chunk, backPressure = true) {
  sender.binaryType = 'arraybuffer';
  receiver.binaryType = 'arraybuffer';
  let got = 0;
  const done = new Promise((resolve) => {
    const on = (e) => {
      if (typeof e.data === 'string') return;
      got += e.data.byteLength;
      if (got >= total) {
        receiver.removeEventListener('message', on);
        resolve();
      }
    };
    receiver.addEventListener('message', on);
  });
  const buf = new Uint8Array(chunk);
  crypto.getRandomValues(buf.subarray(0, Math.min(chunk, 65536)));
  sender.bufferedAmountLowThreshold = 1 << 20;
  let maxBuffered = 0;
  const start = now();
  let sent = 0;
  let error = null;
  try {
    while (sent < total) {
      if (backPressure && sender.bufferedAmount > 8 << 20) {
        await new Promise((r) => sender.addEventListener('bufferedamountlow', r, { once: true }));
      }
      sender.send(buf);
      sent += chunk;
      maxBuffered = Math.max(maxBuffered, sender.bufferedAmount);
    }
  } catch (e) {
    error = `${e.name}: ${e.message} at ${sent} bytes, bufferedAmount ${sender.bufferedAmount}`;
    return { error, channelState: sender.readyState };
  }
  await done;
  const ms = now() - start;
  return { chunkKB: chunk / 1024, ms: Math.round(ms), MBps: +(total / 1048576 / (ms / 1000)).toFixed(1), maxBufferedKB: Math.round(maxBuffered / 1024) };
}

async function latency(sender, echo, runs = 300) {
  const payload = 'x'.repeat(1024);
  const onEcho = (e) => {
    if (typeof e.data === 'string') echo.send(e.data);
  };
  echo.addEventListener('message', onEcho);
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const start = now();
    await new Promise((resolve) => {
      sender.addEventListener('message', () => resolve(), { once: true });
      sender.send(payload);
    });
    samples.push(now() - start);
  }
  echo.removeEventListener('message', onEcho);
  samples.sort((x, y) => x - y);
  const at = (p) => +samples[Math.floor((samples.length - 1) * p)].toFixed(3);
  return { runs, rttMedianMs: at(0.5), rttP95Ms: at(0.95), rttMaxMs: at(1) };
}

async function workerCheck() {
  const src = `postMessage({ pc: typeof RTCPeerConnection, dc: typeof RTCDataChannel, sd: typeof RTCSessionDescription, ws: typeof WebSocket })`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(url);
  const r = await new Promise((resolve) => {
    w.onmessage = (e) => resolve(e.data);
    w.onerror = (e) => resolve({ error: String(e.message) });
    setTimeout(() => resolve({ error: 'timeout' }), 5000);
  });
  w.terminate();
  return r;
}

async function relayChecks() {
  const out = {};
  const servers = [
    { urls: ['turn:127.0.0.1:3478?transport=udp', 'turns:127.0.0.1:5349?transport=tcp'], username: 'spike-user', credential: 'spike-password' },
  ];
  const pc = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay' });
  const conf = pc.getConfiguration();
  out.getConfiguration = {
    iceTransportPolicy: conf.iceTransportPolicy,
    servers: conf.iceServers.map((s) => ({ urls: s.urls, hasUsername: 'username' in s, credentialReadable: s.credential === 'spike-password' })),
  };
  pc.createDataChannel('x');
  const t0 = now();
  await pc.setLocalDescription(await pc.createOffer());
  out.gatheringMs = await gathered(pc, 20000);
  out.candidatesWithRelayPolicy = candidatesOf(pc.localDescription.sdp).length;
  // A peer with no servers answering; with the relay policy and no relay, ICE cannot succeed.
  const b = new RTCPeerConnection();
  await b.setRemoteDescription(pc.localDescription);
  await b.setLocalDescription(await b.createAnswer());
  await gathered(b);
  await pc.setRemoteDescription(b.localDescription);
  out.stateAfter = await stateIs(pc, ['failed', 'connected'], 40000);
  out.untilMs = Math.round(now() - t0);
  pc.close();
  b.close();
  // A bad entry: what the constructor says.
  try {
    new RTCPeerConnection({ iceServers: [{ urls: 'turn:127.0.0.1:3478' }] });
    out.turnWithoutCredential = 'accepted';
  } catch (e) {
    out.turnWithoutCredential = `${e.name}: ${e.message}`;
  }
  try {
    new RTCPeerConnection({ iceServers: [{ urls: 'stun:127.0.0.1:3478', credential: 'x', username: 'y' }] });
    out.stunWithCredential = 'accepted';
  } catch (e) {
    out.stunWithCredential = `${e.name}: ${e.message}`;
  }
  return out;
}

async function restartOverChannel(link) {
  const { a, b, ch, other } = link;
  const start = now();
  // Signalling for the restart travels over the live channel itself (no codes).
  const answered = new Promise((resolve) => {
    other.addEventListener('message', async (e) => {
      if (typeof e.data !== 'string' || !e.data.startsWith('{"restart"')) return;
      const offer = JSON.parse(e.data).restart;
      await b.setRemoteDescription(offer);
      await b.setLocalDescription(await b.createAnswer());
      await gathered(b);
      other.send(JSON.stringify({ answer: b.localDescription }));
      resolve();
    });
  });
  const ufragBefore = a.localDescription.sdp.match(/a=ice-ufrag:(\S+)/)[1];
  a.restartIce();
  await a.setLocalDescription(await a.createOffer());
  await gathered(a);
  const got = new Promise((resolve) =>
    ch.addEventListener('message', async (e) => {
      if (typeof e.data === 'string' && e.data.startsWith('{"answer"')) {
        await a.setRemoteDescription(JSON.parse(e.data).answer);
        resolve();
      }
    }),
  );
  ch.send(JSON.stringify({ restart: a.localDescription }));
  await answered;
  await got;
  const state = await stateIs(a, ['connected', 'completed'], 10000);
  const ufragAfter = a.localDescription.sdp.match(/a=ice-ufrag:(\S+)/)[1];
  return { ms: Math.round(now() - start), state, newCredentials: ufragBefore !== ufragAfter, channelStillOpen: ch.readyState === 'open' };
}

// Re-joining after the link is gone, with no new codes: each side keeps its certificate (same
// fingerprint) and both derive the next ICE credentials from the session's secret; the guest
// keeps the host's candidates from the invite; the host learns the guest's as peer-reflexive.
async function derive(secretText, label) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secretText), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(label)));
  const b64 = btoa(String.fromCharCode(...mac)).replace(/[^A-Za-z0-9]/g, '');
  return { u: b64.slice(0, 8), p: b64.slice(8, 32) };
}
function munge(sdp, cred) {
  return sdp.replace(/a=ice-ufrag:\S+/g, `a=ice-ufrag:${cred.u}`).replace(/a=ice-pwd:\S+/g, `a=ice-pwd:${cred.p}`);
}
async function rejoinWithoutCodes() {
  const out = {};
  const certHost = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' });
  const certGuest = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' });
  const s = secret();
  // First link by codes, as at joining.
  const host1 = new RTCPeerConnection({ certificates: [certHost] });
  const guest1 = new RTCPeerConnection({ certificates: [certGuest] });
  const ch1 = host1.createDataChannel('msm');
  await host1.setLocalDescription(await host1.createOffer());
  await gathered(host1);
  const invite = reduce(host1.localDescription.sdp);
  await guest1.setRemoteDescription(rebuild(invite, 'offer'));
  await guest1.setLocalDescription(await guest1.createAnswer());
  await gathered(guest1);
  const answer = reduce(guest1.localDescription.sdp);
  await host1.setRemoteDescription(rebuild(answer, 'answer'));
  await opened(ch1);
  // The link is gone: both connections closed (an app that lost its window's network).
  host1.close();
  guest1.close();
  const start = now();
  const cg = await derive(s, 'guest-1');
  const ch = await derive(s, 'host-1');
  // Guest: a new offer with derived credentials; the host's answer built from what it knows.
  const guest2 = new RTCPeerConnection({ certificates: [certGuest] });
  const gch = guest2.createDataChannel('msm');
  const offer = await guest2.createOffer();
  try {
    await guest2.setLocalDescription({ type: 'offer', sdp: munge(offer.sdp, cg) });
    out.mungedUfragAccepted = true;
  } catch (e) {
    out.mungedUfragAccepted = `${e.name}: ${e.message}`;
    return out;
  }
  const host2 = new RTCPeerConnection({ certificates: [certHost] });
  const hostCh = nextChannel(host2);
  // Host: the guest's offer built from the guest's known fingerprint and derived credentials,
  // with no candidates (the guest's addresses may have changed).
  await host2.setRemoteDescription(rebuild({ u: cg.u, p: cg.p, f: answer.f, s: 'actpass', c: [] }, 'offer'));
  const hostAnswer = await host2.createAnswer();
  await host2.setLocalDescription({ type: 'answer', sdp: munge(hostAnswer.sdp, ch).replace(/a=setup:\S+/, 'a=setup:passive') });
  await gathered(host2);
  // Guest: the host's answer built from the invite's fingerprint and candidates and the derived credentials.
  await guest2.setRemoteDescription(rebuild({ u: ch.u, p: ch.p, f: invite.f, s: 'passive', c: invite.c }, 'answer'));
  const result = await Promise.race([
    (async () => {
      await opened(gch);
      const hc = await hostCh;
      await opened(hc);
      return 'open';
    })(),
    sleep(15000).then(() => `timeout guest:${guest2.iceConnectionState} host:${host2.iceConnectionState}`),
  ]);
  out.result = result;
  out.ms = Math.round(now() - start);
  out.hostCandidatesUsed = invite.c.length;
  guest2.close();
  host2.close();
  return out;
}

async function restartDerived() {
  const out = {};
  const s = secret();
  const link = await pairByCodes();
  const { a: host, b: guest, ch, other } = link;
  const invite = reduce(host.localDescription.sdp);
  const answer = reduce(guest.localDescription.sdp);
  const cg = await derive(s, 'guest-2');
  const ch2 = await derive(s, 'host-2');
  const start = now();
  // The guest restarts as the offerer this time (roles: the guest is the one that moved).
  guest.restartIce();
  const offer = await guest.createOffer();
  await guest.setLocalDescription({ type: 'offer', sdp: munge(offer.sdp, cg) });
  // The host builds the guest's offer from what it knows; no candidates.
  const hostRemote = rebuild({ u: cg.u, p: cg.p, f: answer.f, s: 'actpass', c: [] }, 'offer');
  // Keep the m-line's setup as negotiated: the guest stays DTLS client.
  await host.setRemoteDescription(hostRemote);
  const hostAnswer = await host.createAnswer();
  await host.setLocalDescription({ type: 'answer', sdp: munge(hostAnswer.sdp, ch2) });
  await gathered(host, 3000);
  // The guest builds the host's answer from the invite's fingerprint and candidates (the same
  // connection keeps its ports).
  const hostCands = reduce(host.localDescription.sdp).c;
  out.hostPortsKept = JSON.stringify(hostCands.map((c) => c.split(' ')[4])) === JSON.stringify(invite.c.map((c) => c.split(' ')[4]));
  await guest.setRemoteDescription(rebuild({ u: ch2.u, p: ch2.p, f: invite.f, s: 'passive', c: invite.c }, 'answer'));
  out.state = await stateIs(guest, ['connected', 'completed', 'failed'], 15000);
  out.ms = Math.round(now() - start);
  await sleep(300);
  out.channelOpen = ch.readyState === 'open' && other.readyState === 'open';
  const echo = new Promise((resolve) => other.addEventListener('message', (e) => resolve(e.data), { once: true }));
  ch.send('after restart');
  out.messageAfter = await Promise.race([echo, sleep(3000).then(() => 'none')]);
  out.selectedPair = await selectedPair(guest);
  return out;
}

async function runOne() {
  const r = { userAgent: navigator.userAgent.replace(/\(.*?\)/, '(...)') };
  // A: candidates with no servers, with a timeline.
  {
    const pc = new RTCPeerConnection();
    const t = now();
    const events = [];
    pc.addEventListener('icecandidate', (e) => events.push(e.candidate ? `${Math.round(now() - t)} ${e.candidate.type} ${e.candidate.protocol} ${addrClass(e.candidate.address)}` : `${Math.round(now() - t)} end`));
    pc.addEventListener('icegatheringstatechange', () => events.push(`${Math.round(now() - t)} state ${pc.iceGatheringState}`));
    pc.createDataChannel('x');
    await pc.setLocalDescription(await pc.createOffer());
    r.gatheringMsNoServers = await gathered(pc, 30000);
    r.gatheringTimeline = events;
    r.candidates = candidatesOf(pc.localDescription.sdp);
    pc.close();
  }
  if (q.get('only') === 'cand') {
    const full = await pairByFullSdp();
    r.selectedPair = await selectedPair(full.a);
    r.connectMsFullSdp = full.connectMs;
    return r;
  }
  // B, C, D, E: by full SDP.
  const full = await pairByFullSdp();
  r.connectMsFullSdp = full.connectMs;
  r.maxMessageSize = { a: full.a.sctp?.maxMessageSize, b: full.b.sctp?.maxMessageSize };
  r.selectedPair = await selectedPair(full.a);
  r.throughput = [];
  for (const chunk of [16384, 65536, 262144]) r.throughput.push(await throughput(full.ch, full.other, 20 << 20, chunk));
  r.latency = await latency(full.ch, full.other);
  try {
    full.ch.send(new Uint8Array((full.a.sctp?.maxMessageSize ?? 262144) + 1));
    r.oversize = 'accepted';
  } catch (e) {
    r.oversize = `${e.name}: ${e.message}`;
  }
  await sleep(200);
  r.oversizeChannelState = full.ch.readyState;
  // F: no back-pressure.
  const fresh = await pairByFullSdp();
  r.noBackPressure = await throughput(fresh.ch, fresh.other, 64 << 20, 262144, false);
  // I: ICE restart over the live channel (a fresh pair: the one above has a full queue).
  try {
    r.restartOverChannel = await restartOverChannel(await pairByFullSdp());
  } catch (e) {
    r.restartOverChannel = String(e);
  }
  // G: codes.
  const coded = await pairByCodes();
  r.codes = { connectMs: coded.connectMs, ...coded.sizes };
  r.codesThroughput64 = await throughput(coded.ch, coded.other, 20 << 20, 65536);
  // H2: an ICE restart on the same connections with credentials both derive, no message.
  try {
    r.restartDerived = await restartDerived();
  } catch (e) {
    r.restartDerived = String(e);
  }
  // H: re-joining without new codes.
  try {
    r.rejoinWithoutCodes = await rejoinWithoutCodes();
  } catch (e) {
    r.rejoinWithoutCodes = String(e);
  }
  // K: workers.
  r.worker = await workerCheck();
  // J: relay configuration.
  r.relay = await relayChecks();
  return r;
}

async function selectedPair(pc) {
  const stats = await pc.getStats();
  let pair;
  stats.forEach((s) => {
    if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId);
  });
  if (!pair) return null;
  const l = stats.get(pair.localCandidateId);
  const rr = stats.get(pair.remoteCandidateId);
  return { local: `${l.candidateType} ${l.protocol} ${addrClass(l.address)}`, remote: `${rr.candidateType} ${rr.protocol} ${addrClass(rr.address)}` };
}

// --- two windows or two instances: host and guest -----------------------------------------
async function runPeer(role) {
  const inbox = [];
  const waiters = [];
  window.spike.onSignal((m) => {
    const w = waiters.shift();
    if (w) w(m);
    else inbox.push(m);
  });
  const receive = () => (inbox.length > 0 ? Promise.resolve(inbox.shift()) : new Promise((r) => waiters.push(r)));
  const pc = new RTCPeerConnection();
  const r = { role };
  const t0 = now();
  let ch;
  if (role === 'host') {
    ch = pc.createDataChannel('msm', { ordered: true });
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const invite = await makeCode(pc.localDescription, { k: secret(), t: Math.floor(Date.now() / 1000) });
    r.inviteCode = invite.code.length;
    window.spike.signal('guest', { invite: invite.code });
    const { answer } = await receive();
    r.answerCode = answer.length;
    await pc.setRemoteDescription(rebuild(JSON.parse(await inflate(answer)), 'answer'));
    await opened(ch);
  } else {
    const { invite } = await receive();
    await pc.setRemoteDescription(rebuild(JSON.parse(await inflate(invite)), 'offer'));
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    const answer = await makeCode(pc.localDescription, {});
    const chP = nextChannel(pc);
    window.spike.signal('host', { answer: answer.code });
    ch = await chP;
    await opened(ch);
  }
  r.connectMs = Math.round(now() - t0);
  r.selectedPair = await selectedPair(pc);
  ch.binaryType = 'arraybuffer';
  if (role === 'host') {
    // Throughput: the host sends, the guest says when it has all.
    const total = 20 << 20;
    r.throughput = [];
    for (const chunk of [16384, 65536, 262144]) {
      const got = new Promise((resolve) => ch.addEventListener('message', (e) => e.data === 'got' && resolve(), { once: false }));
      ch.send(`expect ${total}`);
      const buf = new Uint8Array(chunk);
      ch.bufferedAmountLowThreshold = 1 << 20;
      const start = now();
      for (let sent = 0; sent < total; sent += chunk) {
        if (ch.bufferedAmount > 8 << 20) await new Promise((x) => ch.addEventListener('bufferedamountlow', x, { once: true }));
        ch.send(buf);
      }
      await got;
      const ms = now() - start;
      r.throughput.push({ chunkKB: chunk / 1024, ms: Math.round(ms), MBps: +(total / 1048576 / (ms / 1000)).toFixed(1) });
    }
    ch.send('latency');
    await sleep(100);
    const samples = [];
    const payload = 'y'.repeat(1024);
    for (let i = 0; i < 300; i++) {
      const start = now();
      await new Promise((resolve) => {
        const on = (e) => {
          if (e.data === payload) {
            ch.removeEventListener('message', on);
            resolve();
          }
        };
        ch.addEventListener('message', on);
        ch.send(payload);
      });
      samples.push(now() - start);
    }
    samples.sort((x, y) => x - y);
    r.latency = { rttMedianMs: +samples[149].toFixed(3), rttP95Ms: +samples[284].toFixed(3), rttMaxMs: +samples[299].toFixed(3) };
    ch.send('bye');
    await sleep(300);
  } else {
    let expect = 0;
    let got = 0;
    let echo = false;
    await new Promise((resolve) => {
      ch.addEventListener('message', (e) => {
        if (typeof e.data === 'string') {
          if (e.data.startsWith('expect ')) {
            expect = Number(e.data.slice(7));
            got = 0;
          } else if (e.data === 'latency') echo = true;
          else if (e.data === 'bye') resolve();
          else if (echo) ch.send(e.data);
        } else {
          got += e.data.byteLength;
          if (got >= expect) ch.send('got');
        }
      });
    });
  }
  return r;
}

(async () => {
  let result;
  try {
    result = MODE === 'one' ? await runOne() : await runPeer(NAME);
  } catch (e) {
    result = { error: `${e?.name}: ${e?.message}`, stack: String(e?.stack).slice(0, 500) };
  }
  window.spike.done(NAME, result);
})();
