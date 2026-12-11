/**
 * One valid and one invalid request and response for every `history:*` channel (B1276), for
 * `ipc-contract.test.ts`'s table. A made-up mod only.
 */
import type { HistoryPlatform } from '../../src/shared/history';

const sha = 'a'.repeat(64);
const counts = {
  elements: 1,
  kinds: { 'minecraft:recipe': 1 },
  pictures: 1,
  sounds: 0,
  otherAssets: 0,
};
const view = {
  id: 'p3-0a1b2c3d',
  sequence: 3,
  createdAt: '2026-12-10T10:00:00.000Z',
  kind: 'save',
  label: 'Ruby block changed',
  project: { name: 'Ruby Mod', targets: ['mc-26.3'], namespaces: ['ruby'] },
  counts,
  files: 3,
  bytes: 1024,
};
const point = {
  formatVersion: 1,
  id: 'p3-0a1b2c3d',
  sequence: 3,
  createdAt: '2026-12-10T10:00:00.000Z',
  kind: 'named',
  label: 'Ruby block changed',
  name: 'Before the new mob',
  project: {
    name: 'Ruby Mod',
    targets: ['mc-26.3'],
    namespaces: ['ruby'],
    plugins: [],
    settings: { 'msm.history': true },
  },
  files: {
    'msm.project.json': { sha256: sha, size: 120 },
    'content/ruby/recipe/ruby_block.json': { sha256: sha, size: 300, bodySha256: sha },
    'assets/ruby/textures/block/ruby_block.png': { sha256: sha, size: 604 },
  },
  counts,
};
const failure = { ok: false, code: 'locked', message: 'Another window keeps it.' };
export const historyFailureSample = failure;
const bytes = new Uint8Array([123, 125]);

type Sample = { request: [unknown, unknown]; response: [unknown, unknown] };

export const historySamples: Record<Exclude<keyof HistoryPlatform, 'onChanged'>, Sample> = {
  record: {
    request: [
      {
        kind: 'save',
        label: 'Ruby block changed',
        contentFiles: [
          { path: 'msm.project.json', bytes },
          { path: 'content/ruby/recipe/ruby_block.json', bytes },
        ],
        kindFolders: { recipe: 'minecraft:recipe' },
      },
      {
        kind: 'save',
        label: 'Escape',
        contentFiles: [{ path: '.msm/history/index.json', bytes }],
      },
    ],
    response: [
      { ok: true, made: true, point: view, blobsWritten: 2, bytesWritten: 300, ms: 12 },
      {
        ok: true,
        made: true,
        point: { ...view, id: '../p3' },
        blobsWritten: 0,
        bytesWritten: 0,
        ms: 1,
      },
    ],
  },
  list: {
    request: [undefined, { root: '/home/a/ruby' }],
    response: [
      { ok: true, enabled: true, writable: true, notice: null, points: [view], damaged: [] },
      {
        ok: true,
        enabled: true,
        writable: true,
        notice: null,
        points: [{ ...view, files: -1 }],
        damaged: [],
      },
    ],
  },
  read: {
    request: [
      { id: 'p3-0a1b2c3d', paths: ['content/ruby/recipe/ruby_block.json'] },
      { id: 'p3-0a1b2c3d', paths: ['original/ruby.jar'] },
    ],
    response: [
      { ok: true, point, files: [{ path: 'msm.project.json', bytes }] },
      {
        ok: true,
        point: { ...point, files: { '../escape': { sha256: sha, size: 1 } } },
        files: [],
      },
    ],
  },
  name: {
    request: [
      { id: 'p3-0a1b2c3d', name: 'Before the new mob' },
      { id: 'p3-0a1b2c3d', name: '   ' },
    ],
    response: [
      { ok: true, point: view },
      { ok: true, point: { ...view, kind: 'nightly' } },
    ],
  },
  delete: {
    request: [{ id: 'p3-0a1b2c3d' }, { id: 'p3/../../x' }],
    response: [
      { ok: true, blobsDeleted: 2, bytesFreed: 4096 },
      { ok: true, blobsDeleted: -1, bytesFreed: 0 },
    ],
  },
  size: {
    request: [undefined, { all: true }],
    response: [
      { ok: true, bytes: 88_080_384, points: 312, blobs: 900 },
      { ok: true, bytes: -1, points: 0, blobs: 0 },
    ],
  },
  prune: {
    request: [
      { capBytes: 1024 * 1024 * 1024, held: ['p3-0a1b2c3d'], dryRun: true, utcOffsetMinutes: 60 },
      { capBytes: -1 },
    ],
    response: [
      {
        ok: true,
        dryRun: true,
        removed: [{ id: 'p1-0a1b2c3d', sequence: 1, reason: 'age' }],
        bytesBefore: 2048,
        bytesAfter: 1024,
        blobsDeleted: 0,
      },
      { ok: true, dryRun: true, removed: [{ id: 'p1', sequence: 1, reason: 'mood' }] },
    ],
  },
  gitLog: {
    request: [{ limit: 500 }, { limit: 501 }],
    response: [
      {
        ok: true,
        repository: true,
        commits: [
          {
            commit: 'b'.repeat(40),
            subject: 'Add the ruby block',
            author: 'Made-up Maker',
            createdAt: '2026-12-09T09:00:00.000Z',
          },
        ],
        sentence: null,
      },
      { ok: true, repository: true, commits: [{ commit: 'HEAD' }], sentence: null },
    ],
  },
  gitRead: {
    request: [
      { commit: 'b'.repeat(40), paths: [], kindFolders: { recipe: 'minecraft:recipe' } },
      { commit: 'main', paths: [] },
    ],
    response: [
      {
        ok: true,
        point: { ...point, kind: 'git', id: `git-${'b'.repeat(40)}` },
        files: [],
        lfs: [],
      },
      { ok: false, code: 'git-broken', message: 'No.' },
    ],
  },
  setEnabled: {
    request: [{ enabled: false }, { enabled: 'no' }],
    response: [{ ok: true, enabled: false }, { ok: true }],
  },
};
