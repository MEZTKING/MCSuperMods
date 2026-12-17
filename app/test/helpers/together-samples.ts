/**
 * One valid and one invalid request and response for every `together:*` channel (B1475), for
 * `ipc-contract.test.ts`'s table. A made-up session and relay only; the relay's host is under
 * `.invalid`, which never resolves.
 */
import type { TogetherPlatform } from '../../src/shared/together';

const sessionId = 'a1'.repeat(16);
const handle = 'b2'.repeat(12);
const sha = 'c'.repeat(64);
const settings = {
  name: 'Ann',
  stun: 'default',
  stunDefault: 'stun:made-up.example.invalid:3478',
  relay: { address: 'relay.example.invalid', username: 'ann', only: false },
  relayPassword: { set: true, encryptionAvailable: true },
};
const failure = { ok: false, code: 'bad-path', message: 'That file is not part of a mod.' };

type Sample = { request: [unknown, unknown]; response: [unknown, unknown] };

export const togetherSamples: Record<keyof TogetherPlatform, Sample> = {
  settings: {
    request: [undefined, { all: true }],
    response: [settings, { ...settings, password: 'x' }],
  },
  setSettings: {
    request: [{ name: 'Ann', stun: 'none', relay: null }, { stun: 'loud' }],
    response: [
      { ok: true, settings },
      { ok: true, settings: { ...settings, stun: 'loud' } },
    ],
  },
  setRelayPassword: {
    request: [{ password: 'made-up' }, { password: '' }],
    response: [failure, { ok: false, code: 'nope', message: 'x' }],
  },
  clearRelayPassword: {
    request: [undefined, {}],
    response: [settings, { ...settings, relayPassword: { set: 'no' } }],
  },
  begin: {
    request: [{ role: 'guest' }, { role: 'owner' }],
    response: [{ sessionId }, { sessionId: '../x' }],
  },
  link: {
    request: [{ sessionId }, { sessionId: 'ABC' }],
    response: [
      {
        ok: true,
        config: {
          iceServers: [
            {
              urls: ['turn:relay.example.invalid:3478?transport=udp'],
              username: 'ann',
              credential: 'made-up',
            },
          ],
          iceTransportPolicy: 'relay',
        },
      },
      { ok: true, config: { iceServers: [], iceTransportPolicy: 'some' } },
    ],
  },
  end: { request: [{ sessionId }, { sessionId, extra: 1 }], response: [undefined, 1] },
  folderCreate: {
    request: [{ sessionId }, {}],
    response: [{ ok: true }, { ok: true, path: '/x' }],
  },
  folderWrite: {
    request: [
      { sessionId, path: 'content/ruby/block/ruby_block.json', data: new Uint8Array([123, 125]) },
      { sessionId, path: '../escape.json', data: new Uint8Array([123, 125]) },
    ],
    response: [failure, { ok: false, code: 'bad-path' }],
  },
  folderOpen: {
    request: [{ sessionId }, { sessionId, path: '/tmp' }],
    response: [{ ok: true }, { ok: false }],
  },
  bytesBegin: {
    request: [
      {
        sessionId,
        path: 'assets/ruby/textures/block/ruby.png',
        size: 12,
        sha256: sha,
        mode: 'place',
      },
      { sessionId, path: 'assets/ruby/x.png', size: 12, sha256: sha, mode: 'move' },
    ],
    response: [
      { ok: true, handle },
      { ok: true, handle: 'x' },
    ],
  },
  bytesChunk: {
    request: [
      { handle, data: new Uint8Array([1, 2, 3]) },
      { handle, data: new Uint8Array(1024 * 1024 + 1) },
    ],
    response: [{ ok: true }, { ok: 'yes' }],
  },
  bytesEnd: {
    request: [{ handle }, { handle: 'Z'.repeat(24) }],
    response: [
      {
        ok: true,
        effect: {
          file: 'assets/ruby/textures/block/ruby.png',
          before: null,
          after: '.msm/undo/together-0123456789abcdef/after',
        },
      },
      { ok: true, effect: { file: '../x', before: null, after: 'y' } },
    ],
  },
  bytesAbort: { request: [{ handle }, { handle: 7 }], response: [undefined, 'x'] },
  keepCopy: {
    request: [{ sessionId }, { sessionId, path: '/tmp/x' }],
    response: [{ ok: true, root: '/home/ann/My Ruby copy' }, { ok: true }],
  },
};
