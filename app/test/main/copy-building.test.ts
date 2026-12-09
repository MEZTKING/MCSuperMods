/**
 * Copy a building's main service (B1123) over a scratch `saves/`: every `copyBuilding:*`
 * channel and every refusal, through the IPC handlers and their request schemas. The worker's
 * jobs run in this thread behind a port that clones every message and detaches what it names
 * for transfer (`helpers/copy-building-worker.ts`); the worker's process is in
 * `copy-building-process.test.ts`, and the bundled utility process is run by `smoke` and
 * `smoke:packaged`. Every world here is made by the test; no save of the game is used.
 */
import { existsSync } from 'node:fs';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  symlink,
  truncate,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import type { CopiedBlocks } from '@msm/buildings';
import type { WorldLockFileSystem } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import type { BuildingFacts } from '@msm/plugin-api';
import { writeSchem } from '@msm/plugin-structures/formats';
import { defaultTargetId, targetById } from '@msm/targets';
import {
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { JobEnvelope } from '../../src/main/copy-building/protocol';
import { createIpcHandlers } from '../../src/main/ipc';
import {
  COPY_BUILDING_CANCELLED,
  COPY_BUILDING_TOO_LARGE,
  COPY_BUILDING_WORKER_HEAP_MB,
  type CopyBuildingDeps,
  type CopyBuildingService,
  type CopyBuildingWorker,
  createCopyBuildingService,
} from '../../src/main/platform/copy-building';
import { createLocationResolver } from '../../src/main/platform/locations';
import type { MainPlatform } from '../../src/main/platform/node-platform';
import { createSettingsStore } from '../../src/main/platform/settings';
import {
  COPY_BUILDING_FILE_MAX_BYTES,
  COPY_BUILDING_MESSAGE_MAX_BYTES,
  type CopyBuildingMeshAnswer,
  type CopyBuildingPlatform,
} from '../../src/shared/copy-building';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';
import { type InProcessWorker, inProcessWorker } from '../helpers/copy-building-worker';

const targetId = defaultTargetId;
const OVERWORLD = 'minecraft:overworld';
const STONE = 'minecraft:stone';
const PLANKS = 'minecraft:oak_planks';

let temp: string;
let minecraftDir: string;
let msmHome: string;
let facts: BuildingFacts;
let dataVersion: number;
let mcVersion: string;

beforeAll(async () => {
  const bundle = targetById(targetId);
  if (bundle?.target.loadBuildingFacts === undefined) throw new Error('No building facts.');
  facts = await bundle.target.loadBuildingFacts();
  dataVersion = bundle.target.dataVersion;
  mcVersion = bundle.target.mcVersion;
});

// ---------------------------------------------------------------------------------------------
// Things the tests make: buildings, worlds, pictures
// ---------------------------------------------------------------------------------------------

/** A copy from a function of the position; `undefined` is air. Sorted y, z, x. */
function blocksOf(
  size: [number, number, number],
  stateAt: (x: number, y: number, z: number) => string | undefined,
): CopiedBlocks {
  const palette: string[] = [];
  const entries: number[] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        const state = stateAt(x, y, z);
        if (state === undefined) continue;
        let index = palette.indexOf(state);
        if (index === -1) index = palette.push(state) - 1;
        entries.push(x, y, z, index);
      }
    }
  }
  return {
    size,
    palette,
    blocks: Int32Array.from(entries),
    blockEntities: [],
    entities: [],
    dataVersion,
  };
}

function schemOf(blocks: CopiedBlocks): Uint8Array {
  const written = writeSchem(blocks, { dataVersion });
  if (written.bytes === undefined) throw new Error(JSON.stringify(written.problems));
  return written.bytes;
}

/** A small hut: a plank floor, stone walls two high, nothing inside. */
const hut = (): CopiedBlocks =>
  blocksOf([5, 3, 4], (x, y, z) =>
    y === 0 ? PLANKS : x === 0 || x === 4 || z === 0 || z === 3 ? STONE : undefined,
  );

/** A synthetic gzip `level.dat` (never a Mojang file). */
function levelDat(name: string, player?: [number, number, number]): Uint8Array {
  const data = new NbtCompound()
    .set('LevelName', new NbtString(name))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 10, 1))))
    .set('Version', new NbtCompound().set('Name', new NbtString('9.9-msm-test')))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString(OVERWORLD))
        .set('pos', new NbtIntArray([0, 64, 0])),
    );
  if (player !== undefined) {
    data.set(
      'Player',
      new NbtCompound()
        .set('Dimension', new NbtString(OVERWORLD))
        .set('Pos', new NbtList<NbtTag>(player.map((n) => new NbtDouble(n + 0.5)))),
    );
  }
  return new NbtFile('', new NbtCompound().set('Data', data), 'gzip', false, undefined).write();
}

/** A finished chunk as the target's game marks one: stone below y 64, air above. */
function chunk(cx: number, cz: number, version: number, status?: string): Uint8Array {
  const sections = new NbtList<NbtTag>();
  for (let y = -4; y <= 19; y += 1) {
    sections.add(
      new NbtCompound()
        .set('Y', new NbtInt(y))
        .set(
          'block_states',
          new NbtCompound().set(
            'palette',
            new NbtList([
              new NbtCompound().set('Name', new NbtString(y < 4 ? STONE : 'minecraft:air')),
            ]),
          ),
        ),
    );
  }
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(version))
    .set('xPos', new NbtInt(cx))
    .set('yPos', new NbtInt(-4))
    .set('zPos', new NbtInt(cz))
    .set(facts.save.statusKey, new NbtString(status ?? facts.save.fullStatus))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>([]));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** A region file holding the given chunks (zlib), keyed by world chunk coordinates. */
function region(chunks: [number, number, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(8192);
  let sector = 2;
  for (const [cx, cz, nbt] of chunks) {
    const data = deflateSync(nbt);
    const sectors = Math.ceil((data.length + 5) / 4096);
    const stored = new Uint8Array(sectors * 4096);
    new DataView(stored.buffer).setUint32(0, data.length + 1);
    stored[4] = 2;
    stored.set(data, 5);
    new DataView(header.buffer).setUint32(
      (((cz & 31) << 5) | (cx & 31)) * 4,
      (sector << 8) | sectors,
    );
    parts.push(stored);
    sector += sectors;
  }
  const out = new Uint8Array(sector * 4096);
  out.set(header);
  let offset = 8192;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Writes a save in the target's own layout: chunks (0..2, 0..2) finished, chunk (3, 0) not
 * finished, chunk (4, 0) saved by an older Minecraft, everything else not made.
 */
async function makeWorld(
  saves: string,
  folder: string,
  options: { name?: string; player?: [number, number, number] } = {},
): Promise<string> {
  const world = join(saves, folder);
  const folders = facts.save.folders.current[OVERWORLD];
  if (folders === undefined) throw new Error('The target has no Overworld layout.');
  const regionDir = join(world, ...folders.region.split('/'));
  await mkdir(regionDir, { recursive: true });
  await writeFile(join(world, 'level.dat'), levelDat(options.name ?? folder, options.player));
  const chunks: [number, number, Uint8Array][] = [];
  for (let cx = 0; cx <= 2; cx += 1) {
    for (let cz = 0; cz <= 2; cz += 1) chunks.push([cx, cz, chunk(cx, cz, dataVersion)]);
  }
  chunks.push([3, 0, chunk(3, 0, dataVersion, 'minecraft:features')]);
  chunks.push([4, 0, chunk(4, 0, dataVersion - 1)]);
  await writeFile(join(regionDir, 'r.0.0.mca'), region(chunks));
  return world;
}

/** A PNG of one colour, written here (never a file of the game). */
function png(width: number, height: number, rgba: [number, number, number, number]): Uint8Array {
  const part = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) raw.set(rgba, y * (1 + width * 4) + 1 + x * 4);
  }
  const parts = [
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    part('IHDR', header),
    part('IDAT', deflateSync(raw)),
    part('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((total, entry) => total + entry.length, 0));
  let at = 0;
  for (const entry of parts) {
    out.set(entry, at);
    at += entry.length;
  }
  return out;
}

/** An asset cache with two blocks, as the extraction lays one out. */
async function makeAssetCache(dir: string, stone: [number, number, number]): Promise<void> {
  const assets = join(dir, 'assets', 'minecraft');
  for (const folder of ['blockstates', 'models/block', 'textures/block']) {
    await mkdir(join(assets, ...folder.split('/')), { recursive: true });
  }
  const cube = (name: string) => ({
    parent: 'minecraft:block/cube_all',
    textures: { all: `minecraft:block/${name}` },
  });
  await writeFile(
    join(assets, 'models', 'block', 'cube_all.json'),
    JSON.stringify({
      textures: { particle: '#all' },
      elements: [
        {
          from: [0, 0, 0],
          to: [16, 16, 16],
          faces: Object.fromEntries(
            ['down', 'up', 'north', 'south', 'west', 'east'].map((face) => [
              face,
              { texture: '#all' },
            ]),
          ),
        },
      ],
    }),
  );
  for (const [name, colour] of [
    ['stone', stone],
    ['oak_planks', [160, 130, 80]],
  ] as const) {
    await writeFile(
      join(assets, 'blockstates', `${name}.json`),
      JSON.stringify({ variants: { '': { model: `minecraft:block/${name}` } } }),
    );
    await writeFile(join(assets, 'models', 'block', `${name}.json`), JSON.stringify(cube(name)));
    await writeFile(join(assets, 'textures', 'block', `${name}.png`), png(4, 4, [...colour, 255]));
  }
}

// ---------------------------------------------------------------------------------------------
// The service under test
// ---------------------------------------------------------------------------------------------

interface Rig {
  service: CopyBuildingService;
  /** The channels, each request checked by its schema as main's IPC layer does. */
  call: CopyBuildingPlatform;
  workers: InProcessWorker[];
  /** What the next open dialogs answer. */
  dialogs: { files: string[][]; folders: (string | null)[] };
  lock: { state: 'closed' | 'open' | 'unknown' };
  assetCache: { value: { dir: string; jarSha1: string } | null };
  decoded: number[];
  backupsOn: { value: boolean };
}

async function rig(overrides: Partial<CopyBuildingDeps> = {}): Promise<Rig> {
  const fs = createNodeInstallFileSystem();
  const installEnv = { platform: 'linux', home: join(temp, 'home') };
  const settings = createSettingsStore({ msmHome, installEnv });
  await settings.set({ minecraftDir });
  const workers: InProcessWorker[] = [];
  const dialogs: Rig['dialogs'] = { files: [], folders: [] };
  const lockState: Rig['lock'] = { state: 'closed' };
  const assetCache: Rig['assetCache'] = { value: null };
  const decoded: number[] = [];
  const backupsOn = { value: true };
  const lock: WorldLockFileSystem = {
    platform: 'linux',
    inode: async () => (lockState.state === 'closed' ? null : 4242n),
    readFile: async () =>
      lockState.state === 'unknown'
        ? null
        : new TextEncoder().encode('1: POSIX  ADVISORY  WRITE 100 fe:00:4242 0 EOF\n'),
  };
  const service = createCopyBuildingService({
    msmHome,
    locations: createLocationResolver({ fs, env: installEnv, settings }),
    settings: {
      backupSettings: async () => ({ beforeInstall: backupsOn.value, keep: 5 }),
    },
    dialogs: {
      openFiles: async () => dialogs.files.shift() ?? [],
      pickDirectory: async () => dialogs.folders.shift() ?? null,
    },
    assetCache: async (version) => (version === mcVersion ? assetCache.value : null),
    // A stand-in for `nativeImage`: every picture is 2 by 2 of one opaque colour.
    decodePicture: (bytes, maxSide) => {
      decoded.push(bytes.byteLength, maxSide);
      if (bytes[0] !== 137) return null;
      return { width: 2, height: 2, bgra: new Uint8Array(16).fill(255) };
    },
    createWorker: () => {
      const worker = inProcessWorker();
      workers.push(worker);
      return worker;
    },
    lock,
    ...overrides,
  });
  const handlers = createIpcHandlers(
    { copyBuilding: service } as unknown as MainPlatform,
    {} as never,
    {} as never,
    {} as never,
  );
  const context = { sendProgress: () => undefined, sender: {} } as never;
  const channel =
    <K extends keyof CopyBuildingPlatform>(name: K, invoke: keyof typeof InvokeChannels) =>
    (request: unknown) => {
      const id = InvokeChannels[invoke];
      const handler = handlers[id] as (req: unknown, context: never) => Promise<unknown>;
      return handler(ipcContract[id].request.parse(request), context).then((answer) => {
        // Every answer is the shape the contract promises the window.
        const checked = ipcContract[id].response.safeParse(answer);
        if (!checked.success) throw new Error(`${name}: ${checked.error.message}`);
        return answer;
      });
    };
  const call = {
    readFile: channel('readFile', 'copyBuildingReadFile'),
    listWorldBox: channel('listWorldBox', 'copyBuildingListWorldBox'),
    readWorldBox: channel('readWorldBox', 'copyBuildingReadWorldBox'),
    readHeights: channel('readHeights', 'copyBuildingReadHeights'),
    voxelise: channel('voxelise', 'copyBuildingVoxelise'),
    buildPlan: channel('buildPlan', 'copyBuildingBuildPlan'),
    blockColours: channel('blockColours', 'copyBuildingBlockColours'),
    mesh: channel('mesh', 'copyBuildingMesh'),
    makePieces: channel('makePieces', 'copyBuildingMakePieces'),
    placeInSave: channel('placeInSave', 'copyBuildingPlaceInSave'),
    takeBackOut: channel('takeBackOut', 'copyBuildingTakeBackOut'),
    installForGame: channel('installForGame', 'copyBuildingInstallForGame'),
    cancel: channel('cancel', 'copyBuildingCancel'),
  } as unknown as CopyBuildingPlatform;
  return { service, call, workers, dialogs, lock: lockState, assetCache, decoded, backupsOn };
}

const session = 's1';
const WORLD = 'official:default/Castle';

/** Reads the hut as the session's copy and answers its id. */
async function readHut(call: CopyBuildingPlatform, name = 'hut.schem'): Promise<string> {
  const read = await call.readFile({ session, targetId, file: { name, data: schemOf(hut()) } });
  if (!read.ok) throw new Error(JSON.stringify(read.problems));
  return read.copy.id;
}

/** Every part of a mesh, joined. */
async function wholeMesh(
  call: CopyBuildingPlatform,
  request: Omit<Parameters<CopyBuildingPlatform['mesh']>[0], 'from'>,
): Promise<{ parts: Extract<CopyBuildingMeshAnswer, { ok: true }>[]; quads: number }> {
  const parts: Extract<CopyBuildingMeshAnswer, { ok: true }>[] = [];
  let quads = 0;
  for (let from: number | null = 0; from !== null; ) {
    const part = await call.mesh({ ...request, from });
    if (!part.ok) throw new Error(JSON.stringify(part));
    parts.push(part);
    for (const piece of part.pieces) quads += piece.quads;
    from = part.next;
  }
  return { parts, quads };
}

/** The state at a world position, read back through `readWorldBox`. */
async function stateInWorld(
  call: CopyBuildingPlatform,
  at: [number, number, number],
): Promise<string> {
  const read = await call.readWorldBox({
    session: 'look',
    targetId,
    world: WORLD,
    dimension: OVERWORLD,
    from: at,
    to: at,
  });
  if (!read.ok || !('copy' in read)) throw new Error(JSON.stringify(read));
  return read.copy.stats.byBlock[0]?.block ?? 'minecraft:air';
}

beforeEach(async () => {
  // The real path: the service answers real paths, and a temporary folder can be a link.
  temp = await realpath(await mkdtemp(join(tmpdir(), 'msm-copy-building-')));
  minecraftDir = join(temp, 'minecraft');
  msmHome = join(temp, 'msm-home');
  await mkdir(join(minecraftDir, 'saves'), { recursive: true });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------

describe('copyBuilding:readFile', () => {
  it('reads a file the window hands over, in a worker capped at a 1 GB heap', async () => {
    const options: unknown[] = [];
    const { call, workers } = await rig({
      createWorker: (given) => {
        options.push(given);
        return inProcessWorker();
      },
    });
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'hut.schem', data: schemOf(hut()) },
    });
    expect(read.ok && read.copy).toMatchObject({
      id: 'c1',
      name: 'hut',
      size: [5, 3, 4],
      origin: [2, 0, 2],
      source: { type: 'file', file_name: 'hut.schem', format: 'schem' },
      dataVersion,
    });
    expect(read.ok && read.copy.stats.blocks).toBe(20 + 2 * 14);
    expect(read.ok && read.copy.stats.byBlock).toEqual([
      { block: STONE, count: 28 },
      { block: PLANKS, count: 20 },
    ]);
    expect(options).toEqual([{ name: 'MCSuperMods Copy a building', heapMb: 1024 }]);
    expect(COPY_BUILDING_WORKER_HEAP_MB).toBe(1024);
    expect(workers).toHaveLength(0);
  });

  it('shows the open dialog without a file, and reads what was picked', async () => {
    const { call, dialogs } = await rig();
    const path = join(temp, 'Great Hall.schem');
    await writeFile(path, schemOf(hut()));
    dialogs.files.push([path]);
    const read = await call.readFile({ session, targetId });
    expect(read.ok && read.copy.name).toBe('Great Hall');
    // The dialog closed without a choice.
    expect(await call.readFile({ session, targetId })).toEqual({
      ok: false,
      cancelled: true,
      problems: [],
    });
  });

  it('refuses what is not a building file, a file over 256 MB and a file that is gone', async () => {
    const { call, dialogs } = await rig();
    const junk = await call.readFile({
      session,
      targetId,
      file: { name: 'notes.schem', data: new Uint8Array(64).fill(7) },
    });
    expect(junk.ok).toBe(false);
    expect(!junk.ok && junk.problems[0]?.severity).toBe('error');

    const huge = join(temp, 'huge.schem');
    await writeFile(huge, '');
    await truncate(huge, COPY_BUILDING_FILE_MAX_BYTES + 1);
    dialogs.files.push([huge], [join(temp, 'gone.schem')]);
    const tooLarge = await call.readFile({ session, targetId });
    expect(!tooLarge.ok && tooLarge.problems.map((entry) => entry.code)).toEqual([
      'buildings.file-too-large',
    ]);
    expect(!tooLarge.ok && tooLarge.problems[0]?.message).toContain('257 MB');
    const gone = await call.readFile({ session, targetId });
    expect(!gone.ok && gone.problems.map((entry) => entry.code)).toEqual([
      'buildings.file-unreadable',
    ]);
  });

  it('says what a copy past a limit is, and neither draws nor makes it', async () => {
    const { call } = await rig();
    const long = blocksOf([600, 1, 1], (x) => (x === 0 || x === 599 ? STONE : undefined));
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'long.schem', data: schemOf(long) },
    });
    expect(read.ok && read.copy.problems.map((entry) => entry.severity)).toContain('error');
    const id = read.ok ? read.copy.id : '';
    const mesh = await call.mesh({ session, targetId, what: { type: 'copy', copy: id } });
    expect(mesh.ok && mesh.pieces).toEqual([]);
    expect(mesh.ok && mesh.copy?.problems.some((entry) => entry.severity === 'error')).toBe(true);
    const made = await call.makePieces({ session, targetId, copy: id, id: 'ruby:long' });
    expect(made.ok).toBe(false);
  });
});

describe('copyBuilding:mesh', () => {
  it('draws a copy as quads on typed arrays, with what the review step shows', async () => {
    const { call } = await rig();
    const copy = await readHut(call);
    const mesh = await call.mesh({ session, targetId, what: { type: 'copy', copy } });
    if (!mesh.ok) throw new Error('no mesh');
    expect(mesh.size).toEqual([5, 3, 4]);
    expect(mesh.next).toBeNull();
    expect(mesh.coloured).toBe(false);
    expect(mesh.copy?.stats.blocks).toBe(48);
    expect(mesh.pieces).toHaveLength(1);
    const [piece] = mesh.pieces;
    expect(piece?.positions).toBeInstanceOf(Int16Array);
    expect(piece?.colours).toBeInstanceOf(Uint8Array);
    expect(piece?.positions.length).toBe((piece?.quads ?? 0) * 12);
    expect(piece?.colours.length).toBe((piece?.quads ?? 0) * 16);
    expect(mesh.total).toEqual({ pieces: 1, quads: piece?.quads, blocks: 48 });
    expect(piece?.quads).toBeGreaterThan(6);
  });

  it('applies the review settings: a turn, a mirror, a choice and the trim', async () => {
    const { call } = await rig();
    const wide = blocksOf([6, 2, 3], (x, y) => (y === 0 && x < 4 ? STONE : undefined));
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'wide.schem', data: schemOf(wide) },
    });
    const copy = read.ok ? read.copy.id : '';
    const turned = await call.mesh({
      session,
      targetId,
      what: { type: 'copy', copy, review: { turns: 1, mirror: 'left_right' } },
    });
    expect(turned.ok && turned.size).toEqual([3, 2, 6]);
    const trimmed = await call.mesh({
      session,
      targetId,
      what: { type: 'copy', copy, review: { trim: true, choices: { [STONE]: PLANKS } } },
    });
    expect(trimmed.ok && trimmed.size).toEqual([4, 1, 3]);
    expect(trimmed.ok && trimmed.copy?.stats.byBlock).toEqual([{ block: PLANKS, count: 12 }]);
    expect(trimmed.ok && trimmed.copy?.replaced.map((entry) => [entry.from, entry.to])).toEqual([
      [STONE, PLANKS],
    ]);
  });

  it('answers a large mesh in parts of at most 16 MB', async () => {
    const { call } = await rig();
    // Every other block: every face of every block is seen.
    const sponge = blocksOf([64, 48, 64], (x, y, z) => ((x + y + z) % 2 === 0 ? STONE : undefined));
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'sponge.schem', data: schemOf(sponge) },
    });
    const copy = read.ok ? read.copy.id : '';
    const { parts, quads } = await wholeMesh(call, {
      session,
      targetId,
      what: { type: 'copy', copy },
    });
    expect(parts.length).toBeGreaterThan(1);
    expect(quads).toBe(parts[0]?.total.quads);
    expect(quads).toBe((64 * 48 * 64 * 6) / 2);
    const seen = new Set<number>();
    for (const part of parts) {
      let bytes = 0;
      for (const piece of part.pieces) {
        bytes += piece.positions.byteLength + piece.colours.byteLength;
        expect(seen.has(piece.index)).toBe(false);
        seen.add(piece.index);
      }
      expect(bytes).toBeLessThanOrEqual(COPY_BUILDING_MESSAGE_MAX_BYTES);
    }
    expect(seen.size).toBe(parts[0]?.total.pieces);
    expect(parts[1]?.copy).toBeUndefined();
  }, 60_000);

  it('draws a project building from its pieces, kept by key, and one piece after an edit', async () => {
    const { call } = await rig();
    const wide = blocksOf([40, 2, 3], () => STONE);
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'wide.schem', data: schemOf(wide) },
    });
    const copy = read.ok ? read.copy.id : '';
    const made = await call.makePieces({ session, targetId, copy, id: 'ruby:wide' });
    if (!made.ok) throw new Error('not made');
    const elements = made.pieces.map(
      (bytes) => JSON.parse(new TextDecoder().decode(bytes)) as { id: string; data: unknown },
    );
    const data = elements.map((element) => new TextEncoder().encode(JSON.stringify(element.data)));
    const pieces = [
      { key: 'k0', offset: [0, 0, 0] as [number, number, number] },
      { key: 'k1', offset: [32, 0, 0] as [number, number, number] },
    ];
    const what = { type: 'pieces' as const, size: [40, 2, 3] as [number, number, number], pieces };
    // Main does not hold these pieces yet: it names the keys it needs.
    expect(await call.mesh({ session: 'studio', targetId, what })).toEqual({
      ok: false,
      missing: ['k0', 'k1'],
      problems: [],
    });
    const withData = {
      ...what,
      pieces: pieces.map((piece, index) => ({ ...piece, data: data[index] as Uint8Array })),
    };
    const first = await call.mesh({ session: 'studio', targetId, what: withData });
    expect(
      first.ok && first.pieces.map((piece) => [piece.index, piece.offset, piece.size]),
    ).toEqual([
      [0, [0, 0, 0], [32, 2, 3]],
      [1, [32, 0, 0], [8, 2, 3]],
    ]);
    // The face between the two pieces is not drawn: each piece has its four long sides and
    // one end, ten quads where two pieces meshed apart would have twelve.
    expect(first.ok && first.total.quads).toBe(10);
    // The keys alone are enough from now on, and one piece can be asked for by itself.
    const again = await call.mesh({ session: 'studio', targetId, what, only: [1] });
    expect(again.ok && again.pieces.map((piece) => piece.index)).toEqual([1]);
    expect(again.ok && again.total.pieces).toBe(1);
    // A piece that cannot be read is said, not drawn.
    const broken = await call.mesh({
      session: 'studio',
      targetId,
      what: {
        ...what,
        pieces: [{ key: 'bad', offset: [0, 0, 0], data: new TextEncoder().encode('{') }],
      },
    });
    expect(!broken.ok && broken.problems.map((entry) => entry.code)).toEqual([
      'buildings.piece-unreadable',
    ]);
  });
});

describe('copyBuilding:makePieces', () => {
  it('answers the building and its pieces as element JSON', async () => {
    const { call } = await rig();
    const copy = await readHut(call);
    const made = await call.makePieces({
      session,
      targetId,
      copy,
      id: 'ruby:hut',
      review: { turns: 2 },
      origin: [0, 0, 0],
    });
    if (!made.ok) throw new Error(JSON.stringify(made.problems));
    expect(made.next).toBeNull();
    expect(made.total).toBe(1);
    const building = JSON.parse(new TextDecoder().decode(made.building ?? new Uint8Array())) as {
      id: string;
      kind: string;
      data: { size: number[]; origin: number[]; pieces: { structure: string }[]; source: unknown };
    };
    expect(building.id).toBe('ruby:hut');
    expect(building.kind).toBe('msm:building');
    expect(building.data.size).toEqual([5, 3, 4]);
    expect(building.data.origin).toEqual([0, 0, 0]);
    expect(building.data.source).toMatchObject({ type: 'file', file_name: 'hut.schem' });
    const piece = JSON.parse(new TextDecoder().decode(made.pieces[0])) as {
      id: string;
      kind: string;
    };
    expect(piece.id).toBe(building.data.pieces[0]?.structure);
    expect(piece.kind).toBe('minecraft:structure_template');
  });

  it('refuses a copy the session no longer holds', async () => {
    const { call } = await rig();
    const made = await call.makePieces({ session, targetId, copy: 'c9', id: 'ruby:hut' });
    expect(!made.ok && made.problems.map((entry) => entry.code)).toEqual(['buildings.copy-gone']);
    const mesh = await call.mesh({ session, targetId, what: { type: 'copy', copy: 'c9' } });
    expect(!mesh.ok && mesh.problems.map((entry) => entry.code)).toEqual(['buildings.copy-gone']);
  });
});

describe('copyBuilding:cancel', () => {
  it('terminates the worker, rejects the call, and loses nothing the session holds', async () => {
    const { call, workers } = await rig();
    const copy = await readHut(call);
    expect(workers).toHaveLength(1);
    const running = call.mesh({ session, targetId, what: { type: 'copy', copy } });
    const waiting = call.makePieces({ session, targetId, copy, id: 'ruby:hut' });
    const rejected = Promise.allSettled([running, waiting]);
    // Let the job reach the worker before it is stopped.
    await new Promise((resolve) => setImmediate(resolve));
    await call.cancel({ session });
    const [first, second] = await rejected;
    expect(first.status === 'rejected' && String(first.reason)).toContain(COPY_BUILDING_CANCELLED);
    expect(second.status === 'rejected' && String(second.reason)).toContain(
      COPY_BUILDING_CANCELLED,
    );
    expect(workers[0]?.terminated).toBe(true);
    // The next call starts a new worker, which is handed the copy main kept.
    const mesh = await call.mesh({ session, targetId, what: { type: 'copy', copy } });
    expect(mesh.ok && mesh.total.blocks).toBe(48);
    expect(workers).toHaveLength(2);
    const job = workers[1]?.sent[0] as JobEnvelope;
    expect(job.restore?.map((packed) => packed.id)).toEqual([copy]);
    // A cancel with nothing running stops nothing.
    await call.cancel({ session });
    expect(workers[1]?.terminated).toBe(false);
    // The dialog closed: the session's copies are forgotten with its worker.
    await call.cancel({ session, forget: true });
    expect(workers[1]?.terminated).toBe(true);
    const gone = await call.mesh({ session, targetId, what: { type: 'copy', copy } });
    expect(!gone.ok && gone.problems.map((entry) => entry.code)).toEqual(['buildings.copy-gone']);
  });

  it("numbers every job and never takes a stopped job's answer for a later one", async () => {
    const { call, workers } = await rig();
    const copy = await readHut(call);
    await call.mesh({ session, targetId, what: { type: 'copy', copy } });
    const jobs = (workers[0]?.sent ?? []).map((message) =>
      message.kind === 'job' ? message.job : -1,
    );
    expect(jobs).toEqual([...jobs].sort((a, b) => a - b));
    expect(new Set(jobs).size).toBe(jobs.length);
  });

  it('stops a worker that sat idle, and refuses a job whose worker ended in plain words', async () => {
    const listeners: Record<string, ((value: never) => void)[]> = {};
    let terminated = 0;
    const scripted: CopyBuildingWorker = {
      postMessage: () => undefined,
      on: (event: string, listener: (value: never) => void) => {
        const list = listeners[event] ?? [];
        list.push(listener);
        listeners[event] = list;
      },
      terminate: () => {
        terminated += 1;
      },
    };
    const { call } = await rig({ createWorker: () => scripted, idleMs: 20 });
    const reading = call.readFile({
      session,
      targetId,
      file: { name: 'hut.schem', data: schemOf(hut()) },
    });
    // Once the job is with the worker (however long the machine takes to get there).
    let posted = 0;
    scripted.postMessage = () => {
      posted += 1;
    };
    for (let i = 0; i < 2000 && posted === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(listeners.error).toHaveLength(1);
    expect(listeners.exit).toHaveLength(1);
    // The process ended past its heap cap: Electron says a fatal error, then the exit.
    for (const listener of listeners.error ?? []) {
      listener(new Error('FatalError at OOM error in V8') as never);
    }
    for (const listener of listeners.exit ?? []) listener(5 as never);
    const read = await reading;
    expect(!read.ok && read.problems[0]?.message).toBe(COPY_BUILDING_TOO_LARGE);
    expect(COPY_BUILDING_TOO_LARGE).toBe(
      'This was too large for MCSuperMods to work on at once. Try a smaller part or a lower size.',
    );
    expect(terminated).toBe(1);

    const { call: idle, workers } = await rig({ idleMs: 20 });
    await readHut(idle);
    expect(workers[0]?.terminated).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(workers[0]?.terminated).toBe(true);
  });
});

describe('copyBuilding:buildPlan', () => {
  const plan = {
    version: 1,
    name: 'Gabled cottage',
    masses: [
      {
        footprint: { shape: 'rectangle', width: 9, depth: 6 },
        floors: 1,
        floorHeight: 4,
        walls: { colour: '#e8e4da' },
        roof: { shape: 'gable', pitch: 50, overhang: 1, material: { colour: '#3a3d42' } },
        windows: [{ sides: ['front', 'back'], count: 2 }],
        doors: [{ side: 'front' }],
      },
    ],
  };

  it("builds a plan into the session's copy", async () => {
    const { call } = await rig();
    const built = await call.buildPlan({ session, targetId, plan });
    if (!built.ok) throw new Error(JSON.stringify(built.problems));
    expect(built.copy.name).toBe('Gabled cottage');
    expect(built.copy.source).toMatchObject({ type: 'plan', plan: { name: 'Gabled cottage' } });
    expect(built.copy.stats.blocks).toBeGreaterThan(100);
    // Without Minecraft's files the blocks cannot be chosen by colour, and the answer says so.
    expect(built.copy.problems.map((entry) => entry.code)).toContain('buildings.no-block-colours');
  });

  it("refuses a plan that breaks the plan's rules, with each reason", async () => {
    const { call } = await rig();
    const built = await call.buildPlan({
      session,
      targetId,
      plan: { ...plan, masses: [{ ...plan.masses[0], floors: 400 }] },
    });
    expect(built.ok).toBe(false);
    expect(!built.ok && built.problems.length).toBeGreaterThan(0);
  });
});

describe('copyBuilding:voxelise', () => {
  const OBJ = [
    'mtllib box.mtl',
    'v 0 0 0',
    'v 4 0 0',
    'v 4 2 0',
    'v 0 2 0',
    'v 0 0 3',
    'v 4 0 3',
    'v 4 2 3',
    'v 0 2 3',
    'vt 0 0',
    'vt 1 0',
    'vt 1 1',
    'vt 0 1',
    'usemtl wood',
    'f 4/4 3/3 2/2 1/1',
    'f 5/1 6/2 7/3 8/4',
    'f 1/1 2/2 6/3 5/4',
    'f 2/1 3/2 7/3 6/4',
    'f 3/1 4/2 8/3 7/4',
    'f 4/1 1/2 5/3 8/4',
    '',
  ].join('\n');
  const MTL = 'newmtl wood\nKd 0.6 0.4 0.2\nmap_Kd wood.png\n';
  const text = (value: string): Uint8Array => new TextEncoder().encode(value);

  it('voxelises a model the window holds, with its other files and its pictures decoded in main', async () => {
    const { call, decoded, workers } = await rig();
    const made = await call.voxelise({
      session,
      targetId,
      model: {
        name: 'box.obj',
        data: text(OBJ),
        files: [
          { name: 'box.mtl', data: text(MTL) },
          { name: 'wood.png', data: png(2, 2, [150, 100, 50, 255]) },
        ],
      },
      settings: { size: 16, fill: 'solid' },
      keep: true,
    });
    if (!made.ok) throw new Error(JSON.stringify(made.problems));
    expect(made.copy.size).toEqual([16, 8, 12]);
    expect(made.copy.stats.blocks).toBe(16 * 8 * 12);
    expect(made.copy.source).toEqual({
      type: 'model',
      asset: 'buildings/box.obj',
      settings: { size: 16, fill: 'solid' },
    });
    expect(made.model).toMatchObject({ name: 'box.obj', bytes: OBJ.length, triangles: 12 });
    expect(new TextDecoder().decode(made.model.file ?? new Uint8Array())).toBe(OBJ);
    // One picture, decoded once, shrunk above 4096 px a side.
    expect(decoded).toEqual([png(2, 2, [150, 100, 50, 255]).byteLength, 4096]);

    // Other settings: the worker still holds the model, so only the settings cross.
    const again = await call.voxelise({
      session,
      targetId,
      model: 'current',
      settings: { size: 8 },
    });
    expect(again.ok && again.copy.size).toEqual([8, 4, 6]);
    expect(again.ok && again.model.file).toBeNull();
    expect(decoded).toHaveLength(2);
    const jobs = (workers[0]?.sent ?? []).filter(
      (message): message is JobEnvelope => message.kind === 'job',
    );
    expect(jobs.map((job) => job.request.type === 'voxelise' && job.request.model?.name)).toEqual([
      'box.obj',
      undefined,
    ]);

    // After a cancel the new worker is handed the model again.
    await call.cancel({ session, forget: false });
    const reading = call.voxelise({ session, targetId, model: 'current', settings: { size: 8 } });
    await new Promise((resolve) => setImmediate(resolve));
    await call.cancel({ session });
    await expect(reading).rejects.toThrow(COPY_BUILDING_CANCELLED);
    const third = await call.voxelise({ session, targetId, model: 'current' });
    expect(third.ok && third.copy.size).toEqual([32, 16, 24]);
  });

  it("picks a model with the open dialog and reads only files in the model's own folder", async () => {
    const { call, dialogs, decoded } = await rig();
    const folder = join(temp, 'models');
    await mkdir(join(folder, 'inner'), { recursive: true });
    await writeFile(join(folder, 'inner', 'box.obj'), OBJ.replace('box.mtl', '../box.mtl'));
    // Beside the model's folder, not in it: not read, so the model has no material.
    await writeFile(join(folder, 'box.mtl'), MTL);
    dialogs.files.push([join(folder, 'inner', 'box.obj')]);
    const outside = await call.voxelise({
      session,
      targetId,
      model: 'pick',
      settings: { size: 8 },
    });
    expect(outside.ok).toBe(true);
    expect(decoded).toEqual([]);

    await writeFile(join(folder, 'box.obj'), OBJ);
    await writeFile(join(folder, 'wood.png'), png(2, 2, [150, 100, 50, 255]));
    dialogs.files.push([join(folder, 'box.obj')]);
    const inside = await call.voxelise({ session, targetId, model: 'pick', settings: { size: 8 } });
    expect(inside.ok && inside.model.name).toBe('box.obj');
    expect(inside.ok && inside.model.file).toBeNull();
    expect(decoded).toHaveLength(2);

    expect(await call.voxelise({ session, targetId, model: 'pick' })).toEqual({
      ok: false,
      cancelled: true,
      problems: [],
    });
  });

  it('voxelises a Blockbench model from its cubes', async () => {
    const { call } = await rig();
    const data = new Uint8Array(
      await readFile(join(import.meta.dirname, '..', '..', 'e2e', 'assets', 'two_bones.bbmodel')),
    );
    const made = await call.voxelise({
      session,
      targetId,
      model: { name: 'two_bones.bbmodel', data },
      settings: { size: 16 },
    });
    if (!made.ok) throw new Error(JSON.stringify(made.problems));
    expect(made.model.name).toBe('two_bones.bbmodel');
    expect(made.model.triangles).toBeGreaterThanOrEqual(24);
    expect(Math.max(...made.copy.size)).toBe(16);
    expect(made.copy.stats.blocks).toBeGreaterThan(0);
    const broken = await call.voxelise({
      session,
      targetId,
      model: { name: 'broken.bbmodel', data: new TextEncoder().encode('{') },
    });
    expect(!broken.ok && broken.problems.map((entry) => entry.message)).toEqual([
      'This Blockbench file cannot be read.',
    ]);
  });

  it('says a picture it cannot read, a file that is no model, and a session without a model', async () => {
    const { call } = await rig();
    const noPicture = await call.voxelise({
      session,
      targetId,
      model: {
        name: 'box.obj',
        data: text(OBJ),
        files: [
          { name: 'box.mtl', data: text(MTL) },
          { name: 'wood.png', data: new Uint8Array(32) },
        ],
      },
      settings: { size: 8 },
    });
    expect(noPicture.ok && noPicture.copy.problems.map((entry) => entry.code)).toContain(
      'buildings.model-picture-unreadable',
    );
    const junk = await call.voxelise({
      session,
      targetId,
      model: { name: 'notes.txt', data: text('hello') },
    });
    expect(junk.ok).toBe(false);
    const none = await call.voxelise({ session: 'other', targetId, model: 'current' });
    expect(!none.ok && none.problems.map((entry) => entry.code)).toEqual(['buildings.model-gone']);
  });
});

describe('copyBuilding:blockColours', () => {
  it("says so without Minecraft's files, and for a target it does not know", async () => {
    const { call } = await rig();
    expect(await call.blockColours({ targetId })).toMatchObject({
      available: false,
      reason: 'no-minecraft-files',
    });
    expect(await call.blockColours({ targetId: 'mc-0.0' })).toMatchObject({
      available: false,
      reason: 'unknown-target',
    });
  });

  it('makes the table from the asset cache, keeps it beside the cache, and makes it again for another jar', async () => {
    const { call, assetCache } = await rig();
    const dir = join(msmHome, 'cache', 'assets', mcVersion);
    await makeAssetCache(dir, [100, 110, 120]);
    assetCache.value = { dir, jarSha1: 'a'.repeat(40) };
    const table = await call.blockColours({ targetId });
    if (!table.available) throw new Error(table.message);
    expect(table.blocks).toEqual([PLANKS, STONE]);
    expect([...table.side]).toEqual([160, 130, 80, 100, 110, 120]);
    expect([...table.top]).toEqual([160, 130, 80, 100, 110, 120]);
    const file = join(msmHome, 'cache', 'block-colours', `${mcVersion}.json`);
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ jarSha1: 'a'.repeat(40) });

    // The same jar: the kept table is used, whatever the cache holds now.
    const second = await rig();
    await makeAssetCache(dir, [1, 2, 3]);
    second.assetCache.value = { dir, jarSha1: 'a'.repeat(40) };
    const kept = await second.call.blockColours({ targetId });
    expect(kept.available && [...kept.side].slice(3)).toEqual([100, 110, 120]);

    // Another jar: made again.
    const third = await rig();
    third.assetCache.value = { dir, jarSha1: 'b'.repeat(40) };
    const remade = await third.call.blockColours({ targetId });
    expect(remade.available && [...remade.side].slice(3)).toEqual([1, 2, 3]);
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ jarSha1: 'b'.repeat(40) });

    // With the table a mesh is coloured: the hut's stone walls carry the stone's colour.
    const copy = await readHut(third.call);
    const mesh = await third.call.mesh({ session, targetId, what: { type: 'copy', copy } });
    expect(mesh.ok && mesh.coloured).toBe(true);
  });
});

describe('copyBuilding:listWorldBox', () => {
  it('lists the worlds of the known game folders, and one in detail', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle', {
      name: 'Castle Build',
      player: [12, 70, -4],
    });
    await mkdir(join(minecraftDir, 'saves', 'Empty'));
    const list = await call.listWorldBox({ targetId });
    expect(list.worlds).toEqual([
      {
        id: WORLD,
        name: 'Castle Build',
        folder: 'Castle',
        gameFolder: { id: 'official:default', name: 'Official launcher' },
        lastPlayed: new Date(Date.UTC(2026, 10, 1)).toISOString(),
        versionName: '9.9-msm-test',
        dataVersion,
        readable: true,
      },
    ]);
    expect(list.detail).toBeUndefined();
    const { detail } = await call.listWorldBox({ targetId, world: WORLD });
    expect(detail).toMatchObject({
      id: WORLD,
      dimensions: [OVERWORLD],
      player: { dimension: OVERWORLD, pos: [12, 70, -4] },
      spawn: { dimension: OVERWORLD, pos: [0, 64, 0] },
      open: 'closed',
      placed: [],
    });
    expect((await call.listWorldBox({ targetId, world: 'official:default/Nowhere' })).detail).toBe(
      undefined,
    );
  });

  it('takes a world folder the user chose, and refuses a folder that is no world', async () => {
    const { call, dialogs, lock } = await rig();
    const elsewhere = join(temp, 'server');
    const world = await makeWorld(elsewhere, 'world', { name: 'Server World' });
    dialogs.folders.push(world, join(temp, 'home'), null, world);
    await mkdir(join(temp, 'home'), { recursive: true });
    lock.state = 'open';
    const chosen = await call.listWorldBox({ targetId, chooseFolder: true });
    expect(chosen.chosen).toBe('folder:1/world');
    expect(chosen.worlds.map((entry) => [entry.id, entry.name, entry.gameFolder])).toEqual([
      ['folder:1/world', 'Server World', null],
    ]);
    expect(chosen.detail).toMatchObject({ id: 'folder:1/world', open: 'open' });
    const refused = await call.listWorldBox({ targetId, chooseFolder: true });
    expect(refused.chosen).toBeNull();
    expect(refused.refused).toContain('not a Minecraft world');
    expect((await call.listWorldBox({ targetId, chooseFolder: true })).chosen).toBeNull();
    // The same folder again keeps its id.
    expect((await call.listWorldBox({ targetId, chooseFolder: true })).chosen).toBe(
      'folder:1/world',
    );
    // A chosen world reads like any other.
    const read = await call.readWorldBox({
      session,
      targetId,
      world: 'folder:1/world',
      dimension: OVERWORLD,
      from: [0, 62, 0],
      to: [1, 63, 1],
    });
    expect(read.ok && 'copy' in read && read.copy.stats.blocks).toBe(8);
  });

  it('never follows a world folder that leads out of saves', async () => {
    const { call } = await rig();
    const outside = await makeWorld(join(temp, 'outside'), 'Secret');
    await symlink(outside, join(minecraftDir, 'saves', 'Link'));
    expect((await call.listWorldBox({ targetId })).worlds).toEqual([]);
    const read = await call.readWorldBox({
      session,
      targetId,
      world: 'official:default/Link',
      dimension: OVERWORLD,
      from: [0, 62, 0],
      to: [1, 63, 1],
    });
    expect(!read.ok && read.problems.map((entry) => entry.code)).toEqual(['world.unknown']);
  });
});

describe('copyBuilding:readWorldBox and readHeights', () => {
  it('copies a box out of a save, either corner first', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle', { name: 'Castle Build' });
    const read = await call.readWorldBox({
      session,
      targetId,
      world: WORLD,
      dimension: OVERWORLD,
      from: [20, 66, 9],
      to: [17, 60, 8],
    });
    if (!read.ok || !('copy' in read)) throw new Error(JSON.stringify(read));
    expect(read.copy.size).toEqual([4, 7, 2]);
    expect(read.copy.stats.byBlock).toEqual([{ block: STONE, count: 4 * 4 * 2 }]);
    expect(read.copy.source).toEqual({
      type: 'world',
      world_name: 'Castle Build',
      dimension: OVERWORLD,
      from: [17, 60, 8],
      to: [20, 66, 9],
      data_version: dataVersion,
    });
    expect(read.report).toEqual({
      origin: [17, 60, 8],
      chunks: { read: 1, missing: 0, notFull: 0 },
      entitiesLeft: 0,
      dataVersions: { oldest: dataVersion, newest: dataVersion },
    });
  });

  it('says land that is not made yet, and refuses a world that is not there', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const edge = await call.readWorldBox({
      session,
      targetId,
      world: WORLD,
      dimension: OVERWORLD,
      from: [-4, 62, 0],
      to: [3, 63, 0],
    });
    if (!edge.ok || !('copy' in edge)) throw new Error(JSON.stringify(edge));
    expect(edge.report.chunks).toEqual({ read: 1, missing: 1, notFull: 0 });
    expect(edge.copy.problems.map((entry) => entry.code)).toEqual(['world.land-not-made']);
    const none = await call.readWorldBox({
      session,
      targetId,
      world: 'official:default/Nowhere',
      dimension: OVERWORLD,
      from: [0, 0, 0],
      to: [1, 1, 1],
    });
    expect(none).toEqual({
      ok: false,
      problems: [
        {
          severity: 'error',
          code: 'world.unknown',
          message: 'That world is no longer there. Pick it again from the list.',
        },
      ],
    });
  });

  it('reads the land around a spot for the preview and draws it', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const read = await call.readWorldBox({
      session,
      targetId,
      world: WORLD,
      dimension: OVERWORLD,
      from: [0, 0, 0],
      to: [39, 70, 39],
      as: 'ground',
    });
    if (!read.ok || !('ground' in read)) throw new Error(JSON.stringify(read));
    // Only the top 48 blocks of each column are kept.
    expect(read.ground).toEqual({ id: 'ground', size: [40, 71, 40], blocks: 40 * 40 * 48 });
    const { parts, quads } = await wholeMesh(call, {
      session,
      targetId,
      what: { type: 'ground', ground: 'ground' },
    });
    expect(parts[0]?.size).toEqual([40, 71, 40]);
    expect(parts[0]?.total.blocks).toBe(40 * 40 * 48);
    expect(quads).toBeGreaterThan(0);
    const gone = await call.mesh({
      session: 'another',
      targetId,
      what: { type: 'ground', ground: 'ground' },
    });
    expect(!gone.ok && gone.problems.map((entry) => entry.code)).toEqual(['buildings.land-gone']);
  });

  it('answers the top-down map around a spot', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const map = await call.readHeights({
      session,
      targetId,
      world: WORLD,
      dimension: OVERWORLD,
      centre: { x: 40, z: 8 },
      radius: 40,
    });
    if (!map.ok) throw new Error(JSON.stringify(map.problems));
    expect(map.heights).toBeInstanceOf(Int16Array);
    expect(map.heights.length).toBe(map.size.x * map.size.z);
    expect(map.colours.length).toBe(map.heights.length * 3);
    expect(map.coloured).toBe(false);
    const column = (x: number, z: number): number =>
      map.heights[(z - map.origin.z) * map.size.x + (x - map.origin.x)] as number;
    expect(column(8, 8)).toBe(63);
    expect(column(-8, 8)).toBe(-32768);
    const state = (cx: number): string | undefined =>
      map.chunks.states[(0 - map.chunks.z) * map.chunks.countX + (cx - map.chunks.x)];
    expect([state(0), state(3), state(4), state(-1)]).toEqual([
      'ok',
      'not_full',
      'old_version',
      'missing',
    ]);
    const none = await call.readHeights({
      session,
      targetId,
      world: 'official:default/Nowhere',
      dimension: OVERWORLD,
      centre: { x: 0, z: 0 },
      radius: 8,
    });
    expect(!none.ok && none.problems.map((entry) => entry.code)).toEqual(['world.unknown']);
  });
});

describe('copyBuilding:placeInSave and takeBackOut', () => {
  const place = (copy: string, extra: Record<string, unknown> = {}) => ({
    session,
    targetId,
    world: WORLD,
    dimension: OVERWORLD,
    spot: [20, 64, 20] as [number, number, number],
    what: { type: 'copy' as const, copy },
    building: 'ruby:hut',
    ...extra,
  });
  const backupsOf = async (): Promise<string[]> => {
    const root = join(msmHome, 'backups');
    if (!existsSync(root)) return [];
    const out: string[] = [];
    for (const location of await readdir(root)) {
      for (const world of await readdir(join(root, location))) {
        for (const name of await readdir(join(root, location, world))) out.push(name);
      }
    }
    return out.sort();
  };

  it('checks first without touching anything, then backs up, keeps what is covered and writes', async () => {
    const { call, backupsOn } = await rig();
    // The backup before a write is made whatever the setting says.
    backupsOn.value = false;
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    // One block down: the floor replaces the top layer of stone.
    const spot: [number, number, number] = [20, 63, 20];
    const checked = await call.placeInSave(place(copy, { spot, check: true }));
    expect(checked).toEqual({
      ok: true,
      checked: true,
      at: [18, 63, 18],
      size: [5, 3, 4],
      replaces: {
        blocks: 20,
        blockEntities: 0,
        containersWithItems: 0,
        byBlock: [{ block: STONE, count: 20 }],
      },
    });
    expect(await backupsOf()).toEqual([]);
    expect(await stateInWorld(call, [18, 63, 18])).toBe(STONE);

    const placed = await call.placeInSave(place(copy, { spot }));
    if (!placed.ok || placed.checked) throw new Error(JSON.stringify(placed));
    expect(placed.at).toEqual([18, 63, 18]);
    expect(placed.blocks).toBe(48);
    expect(placed.backup.worldDir).toBe('Castle');
    expect((await stat(placed.backup.path)).size).toBeGreaterThan(0);
    expect(await backupsOf()).toEqual([
      placed.backup.fileName,
      `${placed.placed}.json`,
      `${placed.placed}.nbt`,
    ]);
    expect(await stateInWorld(call, [18, 63, 18])).toBe(PLANKS);
    expect(await stateInWorld(call, [18, 64, 18])).toBe(STONE);
    expect(await stateInWorld(call, [20, 64, 20])).toBe('minecraft:air');

    const { detail } = await call.listWorldBox({ targetId, world: WORLD });
    expect(detail?.placed).toMatchObject([
      {
        name: placed.placed,
        building: 'ruby:hut',
        dimension: OVERWORLD,
        at: [18, 63, 18],
        size: [5, 3, 4],
        backup: placed.backup.fileName,
      },
    ]);

    // Take it back out: the same rules, a backup first, then what was there before.
    const taken = await call.takeBackOut({
      session,
      targetId,
      world: WORLD,
      placed: placed.placed,
    });
    if (!taken.ok) throw new Error(JSON.stringify(taken));
    expect(taken.blocks).toBe(48);
    expect(taken.backup.fileName).not.toBe(placed.backup.fileName);
    expect(await stateInWorld(call, [18, 63, 18])).toBe(STONE);
    expect(await stateInWorld(call, [18, 64, 18])).toBe('minecraft:air');
    expect((await call.listWorldBox({ targetId, world: WORLD })).detail?.placed).toEqual([]);
    const again = await call.takeBackOut({
      session,
      targetId,
      world: WORLD,
      placed: placed.placed,
    });
    expect(!again.ok && again.reason).toBe('failed');
  });

  it('turns the building about its origin block as the placing functions do', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const arm = blocksOf([3, 1, 1], (x) => (x === 0 ? PLANKS : STONE));
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'arm.schem', data: schemOf(arm) },
    });
    const copy = read.ok ? read.copy.id : '';
    // The origin is the plank; a quarter turn clockwise sends +x to +z.
    const placed = await call.placeInSave(place(copy, { origin: [0, 0, 0], turns: 1 }));
    expect(placed.ok && !placed.checked && placed.at).toEqual([20, 64, 20]);
    expect(placed.ok && placed.size).toEqual([1, 1, 3]);
    expect(await stateInWorld(call, [20, 64, 20])).toBe(PLANKS);
    expect(await stateInWorld(call, [20, 64, 22])).toBe(STONE);
  });

  it('places a project building from its pieces', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    const made = await call.makePieces({ session, targetId, copy, id: 'ruby:hut' });
    if (!made.ok) throw new Error('not made');
    const element = JSON.parse(new TextDecoder().decode(made.pieces[0])) as { data: unknown };
    const placed = await call.placeInSave({
      ...place(copy),
      session: 'studio',
      what: {
        type: 'pieces',
        size: [5, 3, 4],
        pieces: [
          {
            key: 'hut-0',
            offset: [0, 0, 0],
            data: new TextEncoder().encode(JSON.stringify(element.data)),
          },
        ],
      },
    });
    expect(placed.ok && !placed.checked && placed.blocks).toBe(48);
    expect(await stateInWorld(call, [18, 64, 18])).toBe(PLANKS);
  });

  it('refuses while Minecraft has the world open, and when it cannot tell', async () => {
    const { call, lock } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    lock.state = 'open';
    expect(await call.placeInSave(place(copy))).toEqual({
      ok: false,
      reason: 'open',
      message: 'Close Minecraft first.',
    });
    expect(await call.placeInSave(place(copy, { check: true }))).toMatchObject({ reason: 'open' });
    lock.state = 'unknown';
    expect(await call.placeInSave(place(copy))).toMatchObject({
      ok: false,
      reason: 'cannot_tell',
    });
    expect(await backupsOf()).toEqual([]);
    expect(await stateInWorld(call, [18, 64, 18])).toBe('minecraft:air');
  });

  it("refuses land that is not finished or was saved by an older Minecraft, in A1's words", async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    const unfinished = await call.placeInSave(place(copy, { spot: [56, 64, 8] }));
    expect(unfinished).toMatchObject({ ok: false, reason: 'chunks' });
    expect(!unfinished.ok && unfinished.message).toBe(
      'This land is not finished yet (around X 56, Z 8). Walk there in the game once, or use In the game.',
    );
    expect(!unfinished.ok && unfinished.chunks).toEqual([{ x: 3, z: 0, reason: 'not_full' }]);
    const older = await call.placeInSave(place(copy, { spot: [72, 64, 8] }));
    expect(!older.ok && older.message).toBe(
      'This part of the world was last saved by an older Minecraft (around X 72, Z 8). Walk there in the game once, or use In the game.',
    );
    const missing = await call.placeInSave(place(copy, { spot: [-200, 64, 8], check: true }));
    expect(!missing.ok && missing.message).toContain('This land is not finished yet');
    expect(!missing.ok && missing.chunks?.[0]?.reason).toBe('missing');
    const high = await call.placeInSave(place(copy, { spot: [20, 400, 20] }));
    expect(!high.ok && high.message).toContain('top or the bottom of the world');
    expect(await backupsOf()).toEqual([]);
  });

  it('refuses a world that is not there, a copy that is gone and a copy past a limit', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    expect(await call.placeInSave(place(copy, { world: 'official:default/Nowhere' }))).toEqual({
      ok: false,
      reason: 'unknown_world',
      message: 'That world is no longer there. Pick it again from the list.',
    });
    expect(await call.placeInSave(place('c9'))).toMatchObject({ ok: false, reason: 'failed' });
    const long = blocksOf([600, 1, 1], (x) => (x === 0 || x === 599 ? STONE : undefined));
    const read = await call.readFile({
      session,
      targetId,
      file: { name: 'long.schem', data: schemOf(long) },
    });
    const tooLarge = await call.placeInSave(place(read.ok ? read.copy.id : ''));
    expect(tooLarge).toMatchObject({ ok: false, reason: 'too_large' });
    expect(
      await call.takeBackOut({
        session,
        targetId,
        world: WORLD,
        placed: 'placed-2026-01-01_00-00-00',
      }),
    ).toMatchObject({ ok: false, reason: 'failed' });
    expect(
      await call.takeBackOut({
        session,
        targetId,
        world: 'official:default/Nowhere',
        placed: 'placed-2026-01-01_00-00-00',
      }),
    ).toMatchObject({ ok: false, reason: 'unknown_world' });
  });

  it('changes nothing when the backup cannot be made', async () => {
    const { call } = await rig();
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const copy = await readHut(call);
    // The backups folder cannot be made: a file is in its place.
    await mkdir(msmHome, { recursive: true });
    await writeFile(join(msmHome, 'backups'), 'in the way');
    const placed = await call.placeInSave(place(copy));
    expect(placed).toMatchObject({ ok: false, reason: 'backup_failed' });
    expect(!placed.ok && placed.message).toContain(
      'The world could not be backed up, so nothing was changed',
    );
    await rm(join(msmHome, 'backups'));
    expect(await stateInWorld(call, [18, 64, 18])).toBe('minecraft:air');
  });

  it('lets a write that has begun finish: cancel waits for it', async () => {
    const listeners: ((message: never) => void)[] = [];
    const posted: { kind: string }[] = [];
    let terminated = false;
    const scripted: CopyBuildingWorker = {
      postMessage: (message) => {
        posted.push(message);
      },
      on: (event: string, listener: (value: never) => void) => {
        if (event === 'message') listeners.push(listener);
      },
      terminate: () => {
        terminated = true;
      },
    };
    const emit = (message: unknown): void => {
      for (const listener of listeners) listener(message as never);
    };
    const { call } = await rig({ createWorker: () => scripted });
    await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const placing = call.placeInSave(place('c1'));
    const until = async (test: () => boolean): Promise<void> => {
      for (let i = 0; i < 400 && !test(); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(test()).toBe(true);
    };
    await until(() => posted.length === 1);
    const job = (posted[0] as unknown as JobEnvelope).job;
    // The worker asks leave to write; main backs the world up and gives it.
    emit({
      kind: 'need',
      job,
      need: { need: 'beforeWrite', covered: new Uint8Array(4), at: [18, 64, 18], size: [5, 3, 4] },
    });
    await until(() => posted.length === 2);
    expect(posted[1]).toMatchObject({ kind: 'reply', reply: { ok: true } });
    let cancelled = false;
    const cancelling = call.cancel({ session }).then(() => {
      cancelled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(cancelled).toBe(false);
    expect(terminated).toBe(false);
    emit({
      kind: 'done',
      job,
      result: {
        ok: true,
        checked: false,
        at: [18, 64, 18],
        size: [5, 3, 4],
        blocks: 48,
        addedEntities: new Int32Array([1, 2, 3, 4]),
      },
    });
    const placed = await placing;
    await cancelling;
    expect(placed.ok && !placed.checked && placed.blocks).toBe(48);
    expect(terminated).toBe(false);
    // The record says which entities the write added, for taking the building back out.
    const name = placed.ok && !placed.checked ? placed.placed : '';
    const dir = join(msmHome, 'backups');
    const [location] = await readdir(dir);
    const record = JSON.parse(
      await readFile(join(dir, location ?? '', 'Castle', `${name}.json`), 'utf8'),
    ) as { addedEntities: number[]; done: boolean };
    expect(record).toMatchObject({ addedEntities: [1, 2, 3, 4], done: true });
  });
});

describe('copyBuilding:installForGame', () => {
  const pack = { fileName: 'ruby-data.zip', data: new Uint8Array([80, 75, 5, 6]) };

  it('backs the world up as the setting says, puts the pack in datapacks and gives the line to type', async () => {
    const { call, backupsOn } = await rig();
    const world = await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    const installed = await call.installForGame({
      targetId,
      world: WORLD,
      pack,
      run: { function: 'ruby:buildings/hut/place', dimension: OVERWORLD, spot: [20, 64, -3] },
    });
    if (!installed.ok) throw new Error(installed.message);
    expect(installed.path).toBe(join(world, 'datapacks', 'ruby-data.zip'));
    expect([...(await readFile(installed.path))]).toEqual([80, 75, 5, 6]);
    expect(await readdir(join(world, 'datapacks'))).toEqual(['ruby-data.zip']);
    expect(installed.backup?.worldDir).toBe('Castle');
    expect(installed.line).toBe(
      'execute in minecraft:overworld positioned 20 64 -3 run function ruby:buildings/hut/place',
    );
    // Backups before installing switched off: none is made, and the answer says so.
    backupsOn.value = false;
    const second = await call.installForGame({ targetId, world: WORLD, pack });
    expect(second).toMatchObject({ ok: true, backup: null, line: null });
  });

  it('refuses a world that is not there and installs nothing when the backup fails', async () => {
    const { call } = await rig();
    const world = await makeWorld(join(minecraftDir, 'saves'), 'Castle');
    expect(
      await call.installForGame({ targetId, world: 'official:default/Nowhere', pack }),
    ).toEqual({
      ok: false,
      message: 'That world is no longer there. Pick it again from the list.',
    });
    await mkdir(msmHome, { recursive: true });
    await writeFile(join(msmHome, 'backups'), 'in the way');
    const failed = await call.installForGame({ targetId, world: WORLD, pack });
    expect(!failed.ok && failed.message).toContain(
      'The world could not be backed up, so nothing was installed',
    );
    expect(existsSync(join(world, 'datapacks'))).toBe(false);
  });
});
