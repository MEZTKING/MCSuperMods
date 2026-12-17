import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  lockDownWorkerScope,
  WORKER_STRIPPED_GLOBALS,
} from '../../../src/renderer/src/plugins/sandbox/worker-lockdown';
import {
  type LinkFailure,
  linkFailureWords,
} from '../../../src/renderer/src/session/together/link/failure-words';
import { iceConfig, relayUrls } from '../../../src/renderer/src/session/together/link/ice-config';
import {
  checkWordList,
  checkWords,
  commitTo,
} from '../../../src/renderer/src/session/together/link/words';

const fp = (n: number) => Uint8Array.from({ length: 32 }, (_, i) => (i * 13 + n) & 0xff);
const value = (n: number) => Uint8Array.from({ length: 16 }, (_, i) => (i * 5 + n) & 0xff);

describe('the check words', () => {
  it('are 1,024 plain words of three to eight letters, each once', () => {
    const list = checkWordList();
    expect(list).toHaveLength(1024);
    expect(new Set(list).size).toBe(1024);
    for (const word of list) expect(word).toMatch(/^[a-z]{3,8}$/);
    expect([...list].sort()).toEqual(list);
    // British spellings where the two differ.
    expect(list).toContain('armour');
    expect(list).not.toContain('armor');
  });

  it('are the same on both sides for the same keys and values', async () => {
    const words = await checkWords(fp(1), fp(2), value(1), value(2));
    expect(words).toHaveLength(3);
    for (const word of words) expect(checkWordList()).toContain(word);
    expect(await checkWords(fp(1), fp(2), value(1), value(2))).toEqual(words);
  });

  it('change when a key was swapped on the way, or a value differs', async () => {
    const words = await checkWords(fp(1), fp(2), value(1), value(2));
    for (let n = 3; n < 13; n++) {
      expect(await checkWords(fp(n), fp(2), value(1), value(2))).not.toEqual(words);
      expect(await checkWords(fp(1), fp(n), value(1), value(2))).not.toEqual(words);
    }
    expect(await checkWords(fp(1), fp(2), value(1), value(9))).not.toEqual(words);
  });

  it('commit to a value by a hash that only that value meets', async () => {
    const commitment = await commitTo(value(1));
    expect(commitment).toHaveLength(32);
    expect(await commitTo(value(1))).toEqual(commitment);
    expect(await commitTo(value(2))).not.toEqual(commitment);
  });
});

describe('the ICE configuration', () => {
  it('has no server with None, and the address main gives for the address check', () => {
    expect(iceConfig({ stun: null })).toEqual({
      config: { iceServers: [] },
      stun: false,
      relay: false,
      relayOnly: false,
    });
    const stun = iceConfig({ stun: 'stun:stun.example.invalid:3478' });
    expect(stun).toMatchObject({
      config: { iceServers: [{ urls: 'stun:stun.example.invalid:3478' }] },
      stun: true,
    });
  });

  it('builds a relay with its user name and password, and only through it when asked', () => {
    const plan = iceConfig({
      stun: null,
      relay: { address: 'relay.example.invalid', username: 'ann', password: 'secret', only: true },
    });
    if (plan === 'relay-needs-login') throw new Error(plan);
    expect(plan.config).toEqual({
      iceServers: [
        {
          urls: [
            'turn:relay.example.invalid:3478?transport=udp',
            'turns:relay.example.invalid:5349?transport=tcp',
          ],
          username: 'ann',
          credential: 'secret',
        },
      ],
      iceTransportPolicy: 'relay',
    });
    expect(plan).toMatchObject({ relay: true, relayOnly: true });
    const both = iceConfig({
      stun: 'stun:stun.example.invalid:3478',
      relay: { address: 'relay.example.invalid', username: 'ann', password: 'secret', only: false },
    });
    expect(both).toMatchObject({ stun: true, relay: true, relayOnly: false });
    expect(
      both === 'relay-needs-login' ? undefined : both.config.iceTransportPolicy,
    ).toBeUndefined();
  });

  it('refuses a relay without a user name or a password, as Chromium would', () => {
    for (const relay of [
      { address: 'relay.example.invalid', username: '', password: 'secret', only: false },
      { address: 'relay.example.invalid', username: 'ann', password: '', only: true },
    ]) {
      expect(iceConfig({ stun: null, relay })).toBe('relay-needs-login');
    }
    expect(
      iceConfig({ stun: null, relay: { address: ' ', username: '', password: '', only: true } }),
    ).toMatchObject({
      relay: false,
      relayOnly: false,
    });
  });

  it('reads the relay address with a port, as IPv6 or already as a TURN address', () => {
    expect(relayUrls('relay.example.invalid:3479')).toEqual([
      'turn:relay.example.invalid:3479?transport=udp',
    ]);
    expect(relayUrls('[2001:db8::1]:3478')).toEqual(['turn:[2001:db8::1]:3478?transport=udp']);
    expect(relayUrls('turns:relay.example.invalid:443?transport=tcp')).toEqual([
      'turns:relay.example.invalid:443?transport=tcp',
    ]);
  });
});

describe('the failure words', () => {
  const all: LinkFailure[] = [
    'code-damaged',
    'code-is-invite',
    'code-is-answer',
    'code-other-version',
    'code-used-or-old',
    'code-other-invite',
    'relay-needs-login',
    'no-addresses',
    'relay-no-addresses',
    'unreachable',
    'not-answered',
    'words-mismatch',
    'broken',
    'gave-up',
    'closed-by-other',
  ];

  it('say each failure in a sentence of plain words', () => {
    for (const failure of all) {
      const words = linkFailureWords(failure, 'Ann');
      expect(words, failure).toMatch(/^[A-Z].*\.$/);
      expect(words, failure).not.toMatch(/ICE|STUN|TURN|SDP|DTLS|undefined/);
    }
  });

  it('say which path failed', () => {
    const path = { stun: true, relay: false, relayOnly: false };
    expect(linkFailureWords('unreachable', 'Ann', path)).toBe(
      "Could not reach Ann's computer. Try the same network, a VPN you both use, or a relay of your own.",
    );
    expect(linkFailureWords('unreachable', 'Ann', { ...path, relay: true, relayOnly: true })).toBe(
      "Could not reach Ann's computer through your relay within 30 seconds.",
    );
    expect(linkFailureWords('unreachable', 'Ann', { ...path, relay: true })).toContain(
      'even through your relay',
    );
    expect(linkFailureWords('code-used-or-old', 'Ann')).toBe(
      'This code has been used or is more than 30 minutes old. Ask for a new one.',
    );
    expect(linkFailureWords('relay-needs-login', 'Ann')).toBe(
      'A relay needs a user name and a password.',
    );
    expect(linkFailureWords('unreachable', '')).toContain('the other computer');
  });
});

describe('the plugin workers lock-down', () => {
  it('names the four WebRTC globals and removes them from a worker', () => {
    const webrtc = [
      'RTCPeerConnection',
      'RTCSessionDescription',
      'RTCIceCandidate',
      'RTCDataChannel',
    ];
    expect(WORKER_STRIPPED_GLOBALS).toEqual(expect.arrayContaining(webrtc));
    const context: Record<string, unknown> = { navigator: {} };
    for (const name of webrtc) context[name] = class {};
    runInNewContext(
      `(${lockDownWorkerScope.toString()})(${JSON.stringify(WORKER_STRIPPED_GLOBALS)}, [])`,
      context,
    );
    expect(runInNewContext(webrtc.map((name) => `typeof ${name}`).join(' + ","+ '), context)).toBe(
      'undefined,undefined,undefined,undefined',
    );
  });
});
