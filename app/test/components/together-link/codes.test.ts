import { describe, expect, it } from 'vitest';
import {
  answers,
  CODE_LIMIT,
  cleanName,
  fingerprintOf,
  readAnswer,
  readInvite,
  rebuildSdp,
  reduceSdp,
  waitForCodeTime,
  writeAnswer,
  writeInvite,
} from '../../../src/renderer/src/session/together/link/codes';
import type { PeerLike } from '../../../src/renderer/src/session/together/link/link';
import { ManualClock } from './fake-rtc';

/** An offer as Chromium writes it for one data channel, after its first candidate. */
const OFFER = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=extmap-allow-mixed',
  'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:2763452837 1 udp 2113937151 0f4e2a1c-7b3d-4c5e-9a8b-1d2e3f4a5b6c.local 51412 typ host generation 0 network-cost 999',
  'a=candidate:1520367312 1 udp 1677729535 203.0.113.7 61002 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999',
  'a=candidate:3711201201 1 tcp 1518280447 0f4e2a1c-7b3d-4c5e-9a8b-1d2e3f4a5b6c.local 9 typ host tcptype active generation 0 network-cost 999',
  'a=ice-ufrag:Zq8+',
  'a=ice-pwd:uX3/0dVz8Wn5hT9mGk2pLr7c',
  'a=ice-options:trickle',
  'a=fingerprint:sha-256 7B:21:9C:44:0E:A1:5F:63:88:D2:3A:BE:91:07:CC:4D:E5:16:2F:7A:B8:03:69:F4:12:5D:AE:C7:30:8B:E9:46',
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  '',
].join('\r\n');

const SECRET = Uint8Array.from({ length: 16 }, (_, i) => i * 7);

async function invite(name = 'Ann'): Promise<string> {
  const reduced = reduceSdp(OFFER);
  if (reduced === undefined) throw new Error('not reduced');
  return writeInvite({ ...reduced, k: SECRET, t: 1_800_000_000, n: name });
}

async function answer(secret = SECRET): Promise<string> {
  const reduced = reduceSdp(OFFER.replace('a=setup:actpass', 'a=setup:active'));
  if (reduced === undefined) throw new Error('not reduced');
  return writeAnswer({ ...reduced, n: 'Ben' }, secret);
}

describe('the codes', () => {
  it('turn an invite back into an offer with the same credentials, key and candidates', async () => {
    const code = await invite();
    expect(code).toMatch(/^MSM-INVITE-1:[A-Za-z0-9+/]+$/);
    const read = await readInvite(code);
    if (typeof read === 'string') throw new Error(read);
    expect(read.n).toBe('Ann');
    expect(read.t).toBe(1_800_000_000);
    expect([...read.k]).toEqual([...SECRET]);
    const sdp = rebuildSdp(read, 'offer').sdp ?? '';
    expect(sdp).toContain('a=ice-ufrag:Zq8+\r\n');
    expect(sdp).toContain('a=ice-pwd:uX3/0dVz8Wn5hT9mGk2pLr7c\r\n');
    expect(sdp).toContain('a=setup:actpass');
    expect([...(fingerprintOf(sdp) ?? [])]).toEqual([...(fingerprintOf(OFFER) ?? [])]);
    expect(sdp).toContain(
      'a=candidate:2763452837 1 udp 2113937151 0f4e2a1c-7b3d-4c5e-9a8b-1d2e3f4a5b6c.local 51412 typ host generation 0',
    );
    expect(sdp).toContain(
      'a=candidate:1520367312 1 udp 1677729535 203.0.113.7 61002 typ srflx raddr 0.0.0.0 rport 0',
    );
    expect(sdp).toContain(
      'tcp 1518280447 0f4e2a1c-7b3d-4c5e-9a8b-1d2e3f4a5b6c.local 9 typ host tcptype active',
    );
    expect(reduceSdp(sdp)?.c).toEqual(reduceSdp(OFFER)?.c);
  });

  it('fit one chat message: under 300 characters with three candidates, never over 2,000', async () => {
    expect((await invite()).length).toBeLessThan(300);
    expect((await invite('A name of forty characters, the longest')).length).toBeLessThan(350);
    const many = reduceSdp(OFFER);
    if (many === undefined) throw new Error('not reduced');
    const crowded = await writeInvite({
      ...many,
      c: Array.from({ length: 40 }, (_, i) => `${i} udp 1 host-${i}.example.invalid ${i} relay`),
      k: SECRET,
      t: 1,
      n: 'Ann',
    });
    expect(crowded.length).toBeLessThan(CODE_LIMIT);
  });

  it('sign an answer for its invite: the same secret checks, another invite does not', async () => {
    const read = await readAnswer(await answer());
    if (typeof read === 'string') throw new Error(read);
    expect(read.n).toBe('Ben');
    expect(rebuildSdp(read, 'answer').sdp).toContain('a=setup:active');
    expect(await answers(read, SECRET)).toBe(true);
    expect(await answers(read, new Uint8Array(16))).toBe(false);
  });

  it('refuse a damaged code, a cut one, the other kind and another version, in that order of care', async () => {
    const code = await invite();
    const at = code.length - 10;
    const changed = code.slice(0, at) + (code[at] === 'A' ? 'B' : 'A') + code.slice(at + 1);
    expect(await readInvite(changed)).toBe('code-damaged');
    expect(await readInvite(code.slice(0, -6))).toBe('code-damaged');
    expect(await readInvite('hello')).toBe('code-damaged');
    expect(await readInvite(await answer())).toBe('code-is-answer');
    expect(await readAnswer(code)).toBe('code-is-invite');
    expect(await readInvite(code.replace('MSM-INVITE-1:', 'MSM-INVITE-2:'))).toBe(
      'code-other-version',
    );
    expect(await readInvite('x'.repeat(CODE_LIMIT + 1))).toBe('code-damaged');
  });

  it('read a code pasted with line breaks and spaces from a chat', async () => {
    const code = await invite();
    const wrapped = `  ${code.slice(0, 50)}\n${code.slice(50, 120)} \r\n${code.slice(120)}\n`;
    expect(typeof (await readInvite(wrapped))).toBe('object');
  });

  it('never rebuild an SDP line from a candidate that could break out of its line', async () => {
    const reduced = reduceSdp(OFFER);
    if (reduced === undefined) throw new Error('not reduced');
    const hostile = await writeInvite({
      ...reduced,
      c: ['1 udp 1 evil\r\na=fingerprint:sha-256 00 9 host'],
      k: SECRET,
      t: 1,
      n: 'Ann',
    });
    expect(await readInvite(hostile)).toBe('code-damaged');
  });

  it('keep a name to one line of at most 40 characters', () => {
    expect(cleanName('  Ann\u0000\n  Smith\u2028 ')).toBe('Ann Smith');
    expect([...cleanName('x'.repeat(100))]).toHaveLength(40);
  });
});

/** A peer that only fires the events the code timer listens to. */
class Gathering extends EventTarget {
  candidate(at: number, clock: ManualClock, type = 'host'): void {
    clock.set(() => {
      this.dispatchEvent(
        Object.assign(new Event('icecandidate'), {
          candidate: { candidate: 'candidate:1 1 udp 1 a 1 typ host', type },
        }),
      );
    }, at);
  }
  complete(at: number, clock: ManualClock): void {
    clock.set(() => {
      this.dispatchEvent(Object.assign(new Event('icecandidate'), { candidate: null }));
      this.dispatchEvent(new Event('icegatheringstatechange'));
    }, at);
  }
}

async function timeOfCode(
  setUp: (peer: Gathering, clock: ManualClock) => void,
  ice: { stun: boolean; relay: boolean },
  online = false,
): Promise<{ at: number; gathered: number }> {
  const clock = new ManualClock();
  const peer = new Gathering();
  const start = clock.now();
  let at = -1;
  let gathered = -1;
  void waitForCodeTime(peer as unknown as PeerLike, ice, clock, () => online).then((n) => {
    at = clock.now() - start;
    gathered = n;
  });
  setUp(peer, clock);
  await clock.advance(35_000);
  return { at, gathered };
}

describe('when a code is made', () => {
  it('is 300 ms after the first candidate, not when gathering says complete', async () => {
    const made = await timeOfCode(
      (peer, clock) => {
        peer.complete(10, clock);
        peer.candidate(100, clock);
        peer.candidate(250, clock);
      },
      { stun: false, relay: false },
    );
    expect(made).toEqual({ at: 400, gathered: 2 });
  });

  it('is capped at 1.5 s, or 2 s with the address check, with what was gathered', async () => {
    expect(await timeOfCode(() => undefined, { stun: false, relay: false })).toEqual({
      at: 1500,
      gathered: 0,
    });
    expect(await timeOfCode(() => undefined, { stun: true, relay: false })).toEqual({
      at: 2000,
      gathered: 0,
    });
    expect(
      await timeOfCode((peer, clock) => peer.candidate(1800, clock), { stun: true, relay: false }),
    ).toEqual({ at: 2000, gathered: 1 });
  });

  it('waits for the first candidate past the cap while online, up to 30 s (B1505)', async () => {
    // A busy computer: the browser names its first address after 2.9 s.
    expect(
      await timeOfCode(
        (peer, clock) => peer.candidate(2900, clock),
        { stun: false, relay: false },
        true,
      ),
    ).toEqual({ at: 3200, gathered: 1 });
    expect(
      await timeOfCode(
        (peer, clock) => peer.candidate(2900, clock),
        { stun: true, relay: false },
        true,
      ),
    ).toEqual({ at: 3200, gathered: 1 });
    // Offline, the cap still ends it with nothing.
    expect(
      await timeOfCode((peer, clock) => peer.candidate(2900, clock), { stun: false, relay: false }),
    ).toEqual({ at: 1500, gathered: 0 });
    // Online with nothing at all: no code after 30 s.
    expect(await timeOfCode(() => undefined, { stun: false, relay: false }, true)).toEqual({
      at: 30_000,
      gathered: 0,
    });
    // A candidate before the cap keeps the usual 300 ms whether online or not.
    expect(
      await timeOfCode(
        (peer, clock) => peer.candidate(40, clock),
        { stun: false, relay: false },
        true,
      ),
    ).toEqual({ at: 340, gathered: 1 });
  });

  it('waits for a relay candidate up to 20 s when a relay is set', async () => {
    const relay = await timeOfCode(
      (peer, clock) => {
        peer.candidate(50, clock);
        peer.candidate(900, clock, 'relay');
      },
      { stun: false, relay: true },
    );
    expect(relay).toEqual({ at: 1200, gathered: 2 });
    expect(await timeOfCode(() => undefined, { stun: false, relay: true })).toEqual({
      at: 20_000,
      gathered: 0,
    });
  });
});
