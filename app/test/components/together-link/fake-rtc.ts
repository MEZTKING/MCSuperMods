/**
 * A fake `RTCPeerConnection` and data channel on a fake network, for the link's tests (B1476):
 * nothing leaves the process. Two fake peers connect only when each holds the other's key
 * fingerprint and ICE credentials, as Chromium's would, so a code rebuilt wrongly or a restart
 * with mismatched credentials never connects. After {@link FakeNet.drop}, a pair reconnects
 * only once both have restarted with new credentials, as a `failed` connection needs.
 *
 * @packageDocumentation
 */

import type {
  ChannelLike,
  LinkClock,
  PeerLike,
} from '../../../src/renderer/src/session/together/link/link';

/**
 * The link's WebCrypto calls (`digest`, `importKey`, `sign`) run on Node's thread pool, outside the
 * manual clock, and on a busy machine one can take longer than {@link settle}'s rounds. Each call is
 * tracked here, so the clock waits for them before deciding that nothing more can happen, rather than
 * counting rounds of real time (the cause of a CI failure of 2026-12-21).
 */
const inFlight = new Set<Promise<unknown>>();
{
  const subtle = globalThis.crypto.subtle;
  for (const name of ['digest', 'importKey', 'sign', 'verify'] as const) {
    const real = subtle[name].bind(subtle) as (...args: unknown[]) => Promise<unknown>;
    Object.defineProperty(subtle, name, {
      configurable: true,
      value: (...args: unknown[]) => {
        const call = real(...args);
        inFlight.add(call);
        const done = () => inFlight.delete(call);
        call.then(done, done);
        return call;
      },
    });
  }
}

/** Waits for every WebCrypto call in flight, then lets promises settle; repeats until none is left. */
async function quiet(): Promise<void> {
  await settle();
  while (inFlight.size > 0) {
    await Promise.allSettled([...inFlight]);
    await settle();
  }
}

/** A manual clock: timers run only when the test advances it. */
export class ManualClock implements LinkClock {
  #t = 1_800_000_000_000;
  #next = 1;
  readonly #timers = new Map<number, { at: number; run: () => void }>();

  now(): number {
    return this.#t;
  }

  set(run: () => void, ms: number): unknown {
    const id = this.#next++;
    this.#timers.set(id, { at: this.#t + Math.max(0, ms), run });
    return id;
  }

  clear(handle: unknown): void {
    this.#timers.delete(handle as number);
  }

  /** Moves time on by `ms`, running each timer at its time and letting promises settle. */
  async advance(ms: number): Promise<void> {
    const end = this.#t + ms;
    for (;;) {
      await quiet();
      let due: [number, { at: number; run: () => void }] | undefined;
      for (const entry of this.#timers) {
        if (entry[1].at <= end && (due === undefined || entry[1].at < due[1].at)) due = entry;
      }
      if (due === undefined) break;
      this.#timers.delete(due[0]);
      this.#t = due[1].at;
      due[1].run();
    }
    this.#t = end;
    await quiet();
  }

  /**
   * Runs timers in order (moving time on as far as each one) until `done()` holds; for set-up
   * steps whose exact times do not matter. Fails after `limitMs` of fake time or when nothing
   * more can happen.
   */
  async until(done: () => boolean, limitMs = 60_000): Promise<void> {
    const end = this.#t + limitMs;
    for (let idle = 0; !done(); ) {
      await quiet();
      if (done()) break;
      let due: [number, { at: number; run: () => void }] | undefined;
      for (const entry of this.#timers) {
        if (entry[1].at <= end && (due === undefined || entry[1].at < due[1].at)) due = entry;
      }
      if (due !== undefined) {
        this.#timers.delete(due[0]);
        this.#t = Math.max(this.#t, due[1].at);
        due[1].run();
        idle = 0;
      } else if (++idle > 100) throw new Error('Nothing more happened.');
    }
  }

  /** `promise`'s value once {@link until} has run the timers it waits for. */
  async settled<T>(promise: Promise<T>, limitMs?: number): Promise<T> {
    let done = false;
    promise.then(
      () => (done = true),
      () => (done = true),
    );
    await this.until(() => done, limitMs);
    return promise;
  }
}

/**
 * Lets pending promises, fake deliveries and Node's crypto work finish: a few loop turns with
 * two short real waits (crypto runs on Node's thread pool).
 */
export async function settle(): Promise<void> {
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve));
    if (round < 2) await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

function randomText(n: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  return [...crypto.getRandomValues(new Uint8Array(n))].map((b) => chars[b % 64]).join('');
}

function randomFingerprint(): string {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(':');
}

function uuid(): string {
  const h = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** A gathered candidate. */
export interface FakeCandidate {
  readonly type: 'host' | 'srflx' | 'relay';
  readonly line: string;
}

/** The network both fake peers live on. */
export class FakeNet {
  readonly peers: FakePeer[] = [];
  readonly configs: RTCConfiguration[] = [];
  /** When each candidate is gathered, ms after the local description. */
  gatherAt = 50;
  /** Gathering's `complete` (Chromium never sends it with no servers); `null` for never. */
  completeAt: number | null = null;
  /** How long a connection takes once both sides can. */
  connectAfter = 30;
  /** Whether the path between the two is cut. */
  cut = false;
  /** Whether connecting is impossible at all (a path that never works). */
  blocked = false;
  /** Changes a frame on the way, for the tests of a tampered link. */
  tamper: ((frame: ArrayBuffer, from: FakePeer) => ArrayBuffer) | undefined;

  readonly clock: ManualClock;

  constructor(clock: ManualClock) {
    this.clock = clock;
  }

  /** The factory the link takes as `createPeer`. */
  readonly createPeer = (config: RTCConfiguration): PeerLike => {
    this.configs.push(config);
    const peer = new FakePeer(this, config);
    this.peers.push(peer);
    return peer as unknown as PeerLike;
  };

  /** Cuts the path: connected peers go `disconnected`, then `failed` five seconds later. */
  drop(): void {
    this.cut = true;
    for (const peer of this.peers) {
      peer.staleUfrag = peer.localUfrag;
      if (peer.iceConnectionState === 'connected') {
        peer.setIce('disconnected');
        this.clock.set(() => {
          if (peer.iceConnectionState === 'disconnected') peer.setIce('failed');
        }, 5000);
      }
    }
  }

  /** Mends the path; pairs reconnect once both have restarted. */
  mend(): void {
    this.cut = false;
    this.tryConnect();
  }

  tryConnect(): void {
    for (const a of this.peers) {
      for (const b of this.peers) {
        if (a === b || a.closed || b.closed || this.cut || this.blocked) continue;
        if (!a.knows(b) || !b.knows(a)) continue;
        if (a.remoteCandidates.length === 0 && b.remoteCandidates.length === 0) continue;
        if (a.staleUfrag === a.localUfrag || b.staleUfrag === b.localUfrag) continue;
        if (a.iceConnectionState === 'connected' && b.iceConnectionState === 'connected') continue;
        this.clock.set(() => {
          if (this.cut || a.closed || b.closed || !a.knows(b) || !b.knows(a)) return;
          a.staleUfrag = undefined;
          b.staleUfrag = undefined;
          a.setIce('connected');
          b.setIce('connected');
          a.pairChannels(b);
          a.flush();
          b.flush();
        }, this.connectAfter);
      }
    }
  }
}

function event(type: string, extra: Record<string, unknown> = {}): Event {
  return Object.assign(new Event(type), extra);
}

/** A fake data channel. */
export class FakeChannel extends EventTarget {
  readyState = 'connecting';
  binaryType = 'blob';
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  other: FakeChannel | undefined;
  readonly held: ArrayBuffer[] = [];
  readonly sent: Uint8Array[] = [];

  readonly owner: FakePeer;
  readonly label: string;

  constructor(owner: FakePeer, label: string) {
    super();
    this.owner = owner;
    this.label = label;
  }

  send(data: Uint8Array): void {
    if (this.readyState !== 'open') throw new Error('InvalidStateError: not open');
    if (data.length > 262_144) throw new TypeError('message too big');
    this.sent.push(data);
    const copy = data.slice().buffer;
    if (this.owner.net.cut) this.held.push(copy);
    else this.#deliver(copy);
  }

  #deliver(frame: ArrayBuffer): void {
    const other = this.other;
    const tampered = this.owner.net.tamper?.(frame, this.owner) ?? frame;
    setImmediate(() => {
      if (other?.readyState === 'open')
        other.dispatchEvent(new MessageEvent('message', { data: tampered }));
    });
  }

  flush(): void {
    for (const frame of this.held.splice(0)) this.#deliver(frame);
  }

  open(): void {
    if (this.readyState !== 'connecting') return;
    this.readyState = 'open';
    this.dispatchEvent(event('open'));
  }

  close(): void {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    this.dispatchEvent(event('close'));
    // The closing reaches the other side only while there is a path.
    const other = this.other;
    if (other !== undefined && !this.owner.net.cut) setImmediate(() => other.close());
  }
}

interface Parsed {
  u: string;
  p: string;
  fp: string;
  candidates: string[];
}

function parse(sdp: string): Parsed {
  const get = (re: RegExp) => re.exec(sdp)?.[1];
  const u = get(/a=ice-ufrag:(\S+)/);
  const p = get(/a=ice-pwd:(\S+)/);
  const fp = get(/a=fingerprint:sha-256 (\S+)/);
  if (u === undefined || p === undefined || fp === undefined || !/^v=0\r?\n/.test(sdp)) {
    throw new Error('OperationError: Failed to parse SessionDescription.');
  }
  const candidates = sdp.split(/\r?\n/).filter((l) => l.startsWith('a=candidate:'));
  for (const line of candidates) {
    if (line.split(' ').length < 8) throw new Error('OperationError: bad candidate');
  }
  return { u, p, fp, candidates };
}

/** A fake `RTCPeerConnection`. */
export class FakePeer extends EventTarget {
  readonly fingerprint = randomFingerprint();
  iceConnectionState = 'new';
  closed = false;
  localUfrag: string | undefined;
  localPwd: string | undefined;
  staleUfrag: string | undefined;
  remote: Parsed | undefined;
  remoteCandidates: string[] = [];
  readonly gathered: FakeCandidate[] = [];
  readonly channels: FakeChannel[] = [];
  restarts = 0;
  configReads = 0;
  #creds = { u: randomText(4), p: randomText(24) };
  #localBase: string | undefined;
  #remoteSdp: string | undefined;
  #gathering = false;
  #setup = 'actpass';

  readonly net: FakeNet;
  readonly config: RTCConfiguration;

  constructor(net: FakeNet, config: RTCConfiguration) {
    super();
    this.net = net;
    this.config = config;
  }

  /** Chromium shows the relay password here; the link must never call it. */
  getConfiguration(): RTCConfiguration {
    this.configReads++;
    throw new Error('The link read its configuration back.');
  }

  knows(other: FakePeer): boolean {
    return (
      this.remote !== undefined &&
      this.localUfrag !== undefined &&
      other.localUfrag !== undefined &&
      this.remote.fp === other.fingerprint &&
      this.remote.u === other.localUfrag &&
      this.remote.p === other.localPwd
    );
  }

  setIce(state: string): void {
    if (this.closed || this.iceConnectionState === state) return;
    this.iceConnectionState = state;
    this.dispatchEvent(event('iceconnectionstatechange'));
  }

  pairChannels(other: FakePeer): void {
    for (const [mine, theirs] of [
      [this, other],
      [other, this],
    ] as const) {
      for (const channel of mine.channels) {
        if (channel.other !== undefined) continue;
        const twin = new FakeChannel(theirs, channel.label);
        channel.other = twin;
        twin.other = channel;
        twin.readyState = 'open';
        theirs.channels.push(twin);
        theirs.dispatchEvent(event('datachannel', { channel: twin }));
        channel.open();
      }
    }
  }

  flush(): void {
    for (const channel of this.channels) channel.flush();
    for (const channel of this.channels) channel.other?.flush();
  }

  get localDescription(): { sdp: string } | null {
    if (this.#localBase === undefined) return null;
    const lines = this.#localBase.split('\r\n');
    const at = lines.findIndex((l) => l.startsWith('a=ice-ufrag:'));
    lines.splice(at, 0, ...this.gathered.map((c) => c.line));
    return { sdp: lines.join('\r\n') };
  }

  get remoteDescription(): { sdp: string } | null {
    return this.#remoteSdp === undefined ? null : { sdp: this.#remoteSdp };
  }

  createDataChannel(label: string): ChannelLike {
    const channel = new FakeChannel(this, label);
    this.channels.push(channel);
    return channel as unknown as ChannelLike;
  }

  #sdp(setup: string): string {
    return [
      'v=0',
      'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      'a=group:BUNDLE 0',
      'a=extmap-allow-mixed',
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${this.#creds.u}`,
      `a=ice-pwd:${this.#creds.p}`,
      'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${this.fingerprint}`,
      `a=setup:${setup}`,
      'a=mid:0',
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      '',
    ].join('\r\n');
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: this.#sdp('actpass') };
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    if (this.remote === undefined) throw new Error('InvalidStateError: no remote offer');
    return { type: 'answer', sdp: this.#sdp(this.#setup === 'actpass' ? 'active' : this.#setup) };
  }

  restartIce(): void {
    this.restarts++;
    this.#creds = { u: randomText(4), p: randomText(24) };
  }

  async setLocalDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.closed) throw new Error('InvalidStateError: closed');
    const parsed = parse(description.sdp ?? '');
    this.localUfrag = parsed.u;
    this.localPwd = parsed.p;
    this.#localBase = (description.sdp ?? '').replace(/a=candidate:[^\r\n]*\r\n/g, '');
    if (!this.#gathering) {
      this.#gathering = true;
      this.#gather();
    }
    this.net.tryConnect();
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (this.closed) throw new Error('InvalidStateError: closed');
    this.remote = parse(description.sdp ?? '');
    this.#remoteSdp = description.sdp ?? '';
    if (this.remote.candidates.length > 0) this.remoteCandidates = this.remote.candidates;
    if (this.iceConnectionState === 'new') this.setIce('checking');
    this.net.tryConnect();
  }

  #gather(): void {
    const servers = this.config.iceServers ?? [];
    const relayOnly = this.config.iceTransportPolicy === 'relay';
    // A fake network has no STUN or relay server behind any address: a relay-only policy
    // gathers nothing, as B1471's TQ2 found with no relay reachable.
    const plan: FakeCandidate[] = relayOnly
      ? []
      : [
          {
            type: 'host',
            line: `a=candidate:${1000 + this.net.peers.indexOf(this)} 1 udp 2113937151 ${uuid()}.local ${40000 + this.net.peers.indexOf(this)} typ host generation 0 network-cost 999`,
          },
        ];
    if (servers.length > 0 && !relayOnly) {
      // Any server would be contacted here; the tests use none.
      throw new Error('A test configuration had an ICE server.');
    }
    plan.forEach((candidate, i) => {
      this.net.clock.set(
        () => {
          if (this.closed) return;
          this.gathered.push(candidate);
          this.dispatchEvent(
            event('icecandidate', {
              candidate: { candidate: candidate.line.slice(2), type: candidate.type },
            }),
          );
        },
        this.net.gatherAt * (i + 1),
      );
    });
    const completeAt = this.net.completeAt;
    if (completeAt !== null) {
      this.net.clock.set(() => this.dispatchEvent(event('icegatheringstatechange')), completeAt);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.iceConnectionState = 'closed';
    for (const channel of this.channels) channel.close();
  }
}
