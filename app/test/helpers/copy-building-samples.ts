/**
 * One valid and one invalid request and response for every `copyBuilding:*` channel (B1123),
 * for `ipc-contract.test.ts`'s table and `copy-building-contract.test.ts`.
 */
import type { CopyBuildingPlatform } from '../../src/shared/copy-building';

const session = 'dialog-1';
const targetId = 'mc-26.3';
const world = 'prism:My_Pack/New World';
const dimension = 'minecraft:overworld';

export const copyInfo = {
  id: 'c1',
  name: 'Tower',
  source: { type: 'file', file_name: 'tower.schem', format: 'schem', data_version: 3953 },
  size: [5, 9, 5],
  origin: [2, 0, 2],
  stats: {
    size: [5, 9, 5],
    blocks: 120,
    pieces: 1,
    states: 3,
    blockEntities: 1,
    entities: 0,
    byBlock: [{ block: 'minecraft:stone', count: 120 }],
  },
  replaced: [{ from: 'minecraft:grass', to: 'minecraft:short_grass', count: 4, why: 'renamed' }],
  droppedBlockEntities: 0,
  dataVersion: 3953,
  problems: [{ severity: 'info', code: 'buildings.note', message: 'A note.' }],
};

const refused = {
  ok: false,
  problems: [{ severity: 'error', code: 'buildings.failed', message: 'It cannot be read.' }],
};
const backup = {
  path: '/home/a/.msm/backups/prism-My_Pack-0a1b2c3d/New World/2026-12-09_10-00-00.zip',
  fileName: '2026-12-09_10-00-00.zip',
  location: 'prism-My_Pack-0a1b2c3d',
  worldDir: 'New World',
};
const worldInfo = {
  id: world,
  name: 'New World',
  folder: 'New World',
  gameFolder: { id: 'prism:My_Pack', name: 'My Pack' },
  lastPlayed: '2026-12-01T10:00:00.000Z',
  versionName: 'A version',
  dataVersion: 4000,
  readable: true,
};
const report = {
  origin: [0, 60, 0],
  chunks: { read: 4, missing: 0, notFull: 0 },
  entitiesLeft: 2,
  dataVersions: { oldest: 4000, newest: 4000 },
};
const piece = {
  index: 0,
  offset: [0, 0, 0],
  size: [5, 9, 5],
  quads: 2,
  positions: new Int16Array(24),
  colours: new Uint8Array(32),
};
const placed = 'placed-2026-12-09_10-00-00';

/** `[valid, invalid]` pairs, by the method of `CopyBuildingPlatform`. */
export const copyBuildingSamples: Record<
  keyof CopyBuildingPlatform,
  { request: [unknown, unknown]; response: [unknown, unknown] }
> = {
  readFile: {
    request: [
      { session, targetId, file: { name: 'tower.schem', data: new Uint8Array(4) } },
      { session, targetId, file: { name: '../tower.schem', data: new Uint8Array(4) } },
    ],
    response: [
      { ok: true, copy: copyInfo },
      { ok: true, copy: { ...copyInfo, size: [5, 9] } },
    ],
  },
  listWorldBox: {
    request: [
      { targetId, world },
      { targetId, world: '/home/a/world' },
    ],
    response: [
      {
        worlds: [worldInfo, { ...worldInfo, id: 'folder:1/My World', gameFolder: null }],
        chosen: 'folder:1/My World',
        detail: {
          ...worldInfo,
          dimensions: [dimension, 'minecraft:the_nether'],
          player: { dimension, pos: [10, 64, -3] },
          spawn: null,
          open: 'closed',
          placed: [
            {
              name: placed,
              building: 'ruby:tower',
              dimension,
              at: [8, 64, -5],
              size: [5, 9, 5],
              placedAt: '2026-12-09T10:00:00.000Z',
              backup: backup.fileName,
            },
          ],
        },
      },
      { worlds: [{ ...worldInfo, folder: 'a/b' }] },
    ],
  },
  readWorldBox: {
    request: [
      { session, targetId, world, dimension, from: [0, 60, 0], to: [20, 80, 20], as: 'ground' },
      { session, targetId, world, dimension, from: [0, 60], to: [20, 80, 20] },
    ],
    response: [
      { ok: true, ground: { id: 'ground', size: [21, 21, 21], blocks: 4000 }, report },
      { ok: true, copy: copyInfo },
    ],
  },
  readHeights: {
    request: [
      { session, targetId, world, dimension, centre: { x: 0, z: 0 }, radius: 64 },
      { session, targetId, world, dimension, centre: { x: 0, z: 0 }, radius: 257 },
    ],
    response: [
      {
        ok: true,
        origin: { x: -1, z: -1 },
        size: { x: 2, z: 2 },
        heights: new Int16Array(4),
        colours: new Uint8Array(12),
        coloured: true,
        chunks: { x: -1, z: -1, countX: 1, countZ: 1, states: ['ok'] },
      },
      {
        ok: true,
        origin: { x: -1, z: -1 },
        size: { x: 2, z: 2 },
        heights: new Int16Array(3),
        colours: new Uint8Array(12),
        coloured: true,
        chunks: { x: -1, z: -1, countX: 1, countZ: 1, states: ['ok'] },
      },
    ],
  },
  voxelise: {
    request: [
      {
        session,
        targetId,
        model: { name: 'ship.gltf', data: new Uint8Array(8), files: [] },
        settings: { size: 48, fill: 'solid', blocks: 'wool_and_concrete' },
        keep: true,
      },
      { session, targetId, model: 'last' },
    ],
    response: [
      {
        ok: true,
        copy: copyInfo,
        model: { name: 'ship.gltf', bytes: 8, triangles: 12, file: null },
      },
      { ok: false, cancelled: false, problems: [] },
    ],
  },
  buildPlan: {
    request: [
      { session, targetId, plan: { name: 'Hut', footprint: { width: 7, depth: 5 } } },
      { session, targetId, plan: 'a hut' },
    ],
    response: [refused, { ok: false }],
  },
  blockColours: {
    request: [{ targetId }, {}],
    response: [
      {
        available: true,
        blocks: ['minecraft:dirt', 'minecraft:stone'],
        side: new Uint8Array(6),
        top: new Uint8Array(6),
      },
      { available: false, reason: 'offline', message: 'No.' },
    ],
  },
  mesh: {
    request: [
      {
        session,
        targetId,
        what: {
          type: 'pieces',
          size: [40, 9, 5],
          pieces: [
            { key: 'a1', offset: [0, 0, 0], data: new Uint8Array(16) },
            { key: 'b2', offset: [32, 0, 0] },
          ],
        },
        only: [1],
      },
      { session, targetId, what: { type: 'copy', copy: 'c1', review: { turns: 4 } } },
    ],
    response: [
      {
        ok: true,
        size: [5, 9, 5],
        pieces: [piece],
        next: null,
        total: { pieces: 1, quads: 2, blocks: 120 },
        coloured: false,
        copy: copyInfo,
      },
      {
        ok: true,
        size: [5, 9, 5],
        pieces: [{ ...piece, quads: 3 }],
        next: null,
        total: { pieces: 1, quads: 3, blocks: 120 },
        coloured: false,
      },
    ],
  },
  makePieces: {
    request: [
      {
        session,
        targetId,
        copy: 'c1',
        id: 'ruby:tower',
        review: { trim: true },
        origin: [2, 0, 2],
      },
      { session, targetId, copy: 'c1', id: 'Tower' },
    ],
    response: [
      {
        ok: true,
        building: new Uint8Array(64),
        pieces: [new Uint8Array(128)],
        next: null,
        total: 1,
        problems: [],
      },
      { ok: true, building: '{}', pieces: [], next: null, total: 0, problems: [] },
    ],
  },
  placeInSave: {
    request: [
      {
        session,
        targetId,
        world,
        dimension,
        spot: [10, 64, -3],
        what: { type: 'copy', copy: 'c1' },
        turns: 1,
        building: 'ruby:tower',
        check: true,
      },
      {
        session,
        targetId,
        world,
        dimension,
        spot: [10, 64, -3],
        what: { type: 'ground', ground: 'ground' },
      },
    ],
    response: [
      {
        ok: true,
        checked: false,
        at: [8, 64, -5],
        size: [5, 9, 5],
        blocks: 120,
        backup,
        placed,
      },
      { ok: false, reason: 'busy', message: 'No.' },
    ],
  },
  takeBackOut: {
    request: [
      { session, targetId, world, placed },
      { session, targetId, world, placed: '../placed-2026-12-09_10-00-00' },
    ],
    response: [
      { ok: true, backup, blocks: 120 },
      { ok: true, blocks: 120 },
    ],
  },
  installForGame: {
    request: [
      {
        targetId,
        world,
        pack: { fileName: 'ruby-data.zip', data: new Uint8Array(4) },
        run: { function: 'ruby:buildings/tower/place', dimension, spot: [10, 64, -3] },
      },
      { targetId, world, pack: { fileName: 'a/ruby-data.zip', data: new Uint8Array(4) } },
    ],
    response: [
      {
        ok: true,
        path: '/home/a/saves/New World/datapacks/ruby-data.zip',
        backup: null,
        line: 'execute in minecraft:overworld positioned 10 64 -3 run function ruby:buildings/tower/place',
      },
      { ok: true, path: '', backup: null, line: null },
    ],
  },
  exportMcstructure: {
    request: [
      {
        session,
        targetId,
        what: {
          type: 'pieces',
          size: [40, 20, 40],
          pieces: [{ key: '0:ruby:tower/piece_0_0_0', offset: [0, 0, 0], data: new Uint8Array(4) }],
        },
        name: 'tower',
      },
      {
        session,
        targetId,
        what: { type: 'copy', copy: 'c1' },
        name: 'tower',
      },
    ],
    response: [
      {
        ok: true,
        path: '/home/a/Bedrock/tower.mcstructure',
        problems: [{ severity: 'info', code: 'buildings.bedrock-left-behind', message: 'Left.' }],
      },
      { ok: true, problems: [] },
    ],
  },
  cancel: {
    request: [{ session, forget: true }, { session: 'not a session' }],
    response: [undefined, 1],
  },
};
