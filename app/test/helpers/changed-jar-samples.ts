/**
 * One valid and one invalid request and response for every `changedJar:*` channel (ADR 0151 R2;
 * B1258), for `ipc-contract.test.ts`'s table. MSM's own made-up names only.
 */
import type { ChangedJarPlatform } from '../../src/shared/changed-jar';

const sha512 = 'a'.repeat(128);

type Samples = Record<
  keyof ChangedJarPlatform,
  { request: [unknown, unknown]; response: [unknown, unknown] }
>;

export const changedJarSamples: Samples = {
  make: {
    request: [
      {
        base: { original: { path: '/home/a/mods/Made-up changes/original/made-up.jar', sha512 } },
        put: [{ path: 'data/msm_made_up/recipe/glow.json', bytes: new Uint8Array([123, 125]) }],
        remove: ['data/msm_made_up/recipe/wand.json'],
      },
      // A class is never changed, and the base is the add-on's own copy only.
      {
        base: { original: { path: '/home/a/x.jar', sha512 } },
        put: [{ path: 'dev/msm/Init.class', bytes: new Uint8Array() }],
        remove: [],
      },
    ],
    response: [
      {
        ok: true,
        fileName: 'made-up-changed.jar',
        bytes: new Uint8Array([80, 75]),
        sha512,
        baseFileName: 'made-up.jar',
        counts: { copied: 3, replaced: 1, added: 0, removed: 1 },
        signed: false,
      },
      { ok: false, code: 'locked', reason: 'x' },
    ],
  },
  folders: {
    request: [undefined, { all: true }],
    response: [
      { folders: [{ id: 'game-0123456789abcdef', name: 'My Fabric game' }] },
      { folders: [{ id: '../x', name: 'x' }] },
    ],
  },
  putInGame: {
    request: [
      {
        folderId: 'game-0123456789abcdef',
        fileName: 'made-up-changed.jar',
        bytes: new Uint8Array([80, 75]),
        base: { fileName: 'made-up.jar', sha512 },
        modName: 'Made-up mod',
      },
      {
        folderId: 'game-1',
        fileName: '../made-up-changed.jar',
        bytes: new Uint8Array(),
        base: { fileName: 'made-up.jar', sha512 },
        modName: 'Made-up mod',
      },
    ],
    response: [
      { ok: true, folderName: 'My Fabric game', movedAside: true },
      { ok: true, folderName: 'My Fabric game' },
    ],
  },
  placed: {
    request: [{ baseSha512: sha512 }, { baseSha512: 'nope' }],
    response: [
      {
        places: [
          {
            folderId: 'game-0123456789abcdef',
            folderName: 'My Fabric game',
            fileName: 'made-up-changed.jar',
            at: '2026-12-12T10:00:00.000Z',
          },
        ],
      },
      { places: [{ folderId: 'game-1', folderName: 'x', fileName: 'x.zip', at: '' }] },
    ],
  },
  putBack: {
    request: [{ folderId: 'game-0123456789abcdef', baseSha512: sha512 }, { folderId: 'game-1' }],
    response: [{ ok: true, folderName: 'My Fabric game' }, { ok: false }],
  },
  save: {
    request: [
      { fileName: 'made-up-changed.jar', bytes: new Uint8Array([80, 75]) },
      { fileName: 'made-up-changed.zip', bytes: new Uint8Array() },
    ],
    response: [{ ok: true, saved: false }, { ok: true }],
  },
};
