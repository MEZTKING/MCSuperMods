import { NbtCompound, NbtFile, NbtInt, NbtString } from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import {
  CONVERT_SPACE_FACTOR,
  type ConvertFileSystem,
  chunkStatusOf,
  copyWorld,
  JAVA_PLAYER_LAYOUTS,
  listPlayers,
  normaliseUuid,
  type PruneFacts,
  pruneRegion,
  uuidInts,
  withLocalPlayer,
} from '../../src/convert/index';
import { buildRegion, chunkNbt, levelDat, type StoredSpec } from '../world/encoder';
import { ConvertMemoryFs, RUN_FACTS, SCRATCH } from './helpers';

const SOURCE = '/home/alex/saves/My World';
const COPY = `${SCRATCH}/source`;
const ANN = '0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8';
const BEN = 'f1e2d3c4-b5a6-4978-8a69-5b4c3d2e1f00';

/** The made-up source target saves a chunk's status under `status`; the converter reads `Status`. */
const PRUNE: PruneFacts = {
  statusKeys: ['status', 'Status'],
  skippedStatuses: RUN_FACTS.skippedStatuses,
};

function chunk(
  cx: number,
  cz: number,
  status: string | null,
  extra: Omit<StoredSpec, 'nbt'> & { statusKey?: 'Status' | 'status' } = {},
): [string, StoredSpec] {
  const { statusKey, ...stored } = extra;
  return [
    `${cx},${cz}`,
    {
      nbt: chunkNbt(cx, cz, {
        ...(status === null ? { statusKey: null } : { status, statusKey: statusKey ?? 'status' }),
        sections: [{ y: 0, palette: ['minecraft:stone'] }],
      }),
      ...stored,
    },
  ];
}

/** Whether a region's header still knows the chunk. */
function hasChunk(region: Uint8Array, cx: number, cz: number): boolean {
  const index = ((cz & 31) << 5) | (cx & 31);
  return new DataView(region.buffer, region.byteOffset).getUint32(index * 4) !== 0;
}

function known(region: Uint8Array): string[] {
  const out: string[] = [];
  for (let z = 0; z < 32; z += 1) {
    for (let x = 0; x < 32; x += 1) if (hasChunk(region, x, z)) out.push(`${x},${z}`);
  }
  return out;
}

function playerFile(health: number): Uint8Array {
  return new NbtFile(
    '',
    new NbtCompound().set('Health', new NbtInt(health)).set('Dimension', new NbtString('here')),
    'gzip',
    false,
    undefined,
  ).write();
}

function levelDataOf(bytes: Uint8Array): NbtCompound {
  return NbtFile.read(bytes).root.getCompound('Data');
}

/** A small world: a level file, the game's lock, two dimensions, players and two strangers' settings. */
function world(fs: ConvertMemoryFs): { region: Uint8Array; nether: Uint8Array } {
  const overworld = buildRegion(
    new Map([
      chunk(0, 0, 'minecraft:full'),
      chunk(1, 0, 'full'),
      chunk(2, 0, 'minecraft:noise'),
      chunk(3, 0, 'carvers'),
      // A status the converter converts: kept.
      chunk(4, 0, 'minecraft:features'),
      // An old chunk with no status at all: finished.
      chunk(5, 0, null),
      chunk(6, 0, 'minecraft:empty', { compression: 'gzip' }),
      chunk(7, 0, 'minecraft:surface', { compression: 'none' }),
      // Kept outside the region file.
      chunk(8, 0, 'minecraft:structure_starts', { external: true }),
      chunk(9, 0, 'minecraft:full', { external: true }),
      // A compression MSM does not read: left in place.
      chunk(10, 0, 'minecraft:noise', { compression: 'lz4' }),
      // Only the converter's own key: read as the second choice.
      chunk(11, 0, 'minecraft:empty', { statusKey: 'Status' }),
      chunk(31, 31, 'minecraft:full'),
    ]),
  );
  const nether = buildRegion(
    new Map([chunk(-1, 0, 'minecraft:full'), chunk(-2, 0, 'minecraft:noise')]),
  );
  fs.seed(`${SOURCE}/level.dat`, levelDat({ name: 'My World' }));
  fs.seed(`${SOURCE}/session.lock`, '☃');
  fs.seed(`${SOURCE}/icon.png`, new Uint8Array([137, 80, 78, 71]));
  fs.seed(`${SOURCE}/region/r.0.0.mca`, overworld.region);
  for (const [name, bytes] of overworld.external) fs.seed(`${SOURCE}/region/${name}`, bytes);
  fs.seed(`${SOURCE}/dimensions/minecraft/the_nether/region/r.-1.0.mca`, nether.region);
  // Not a chunk file: a file of this name outside a region folder is not looked at.
  fs.seed(`${SOURCE}/entities/r.0.0.mca`, overworld.region);
  fs.seed(`${SOURCE}/data/r.0.0.mca`, overworld.region);
  fs.seed(`${SOURCE}/players/data/${ANN}.dat`, playerFile(20));
  fs.seed(`${SOURCE}/players/data/${BEN}.dat`, playerFile(7));
  fs.seed(`${SOURCE}/settings.chunker.json`, '{"discardEmptyChunks":true}');
  fs.seed(`${SOURCE}/data/deep/World_Settings.Chunker.JSON`, '{}');
  fs.seed(`${SOURCE}/data/keep.json`, '{}');
  return { region: overworld.region, nether: nether.region };
}

describe('copyWorld', () => {
  it('copies the world and leaves the source as it was, byte for byte', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const before = fs.snapshot(SOURCE);
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs, prune: PRUNE, localPlayer: ANN });
    expect(result).toMatchObject({ ok: true, copy: COPY });
    // Nothing under the source was written or removed, and every byte is the same.
    expect(fs.changesUnder(SOURCE)).toEqual([]);
    expect(fs.snapshot(SOURCE)).toEqual(before);
    expect([...fs.snapshot(SOURCE).keys()]).toEqual([...before.keys()]);
  });

  it('leaves the lock and every converter settings file out of the copy', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs });
    expect(result).toMatchObject({
      ok: true,
      leftOut: ['data/deep/World_Settings.Chunker.JSON', 'session.lock', 'settings.chunker.json'],
      pruned: null,
      localPlayer: null,
      freeBytes: null,
    });
    const copied = fs.under(COPY).map((path) => path.slice(COPY.length + 1));
    expect(copied.some((path) => /\.chunker\.json$/i.test(path))).toBe(false);
    expect(copied).not.toContain('session.lock');
    const kept = fs
      .under(SOURCE)
      .map((path) => path.slice(SOURCE.length + 1))
      .filter((path) => path !== 'session.lock' && !/\.chunker\.json$/i.test(path));
    expect(copied).toEqual(kept);
    // Without pruning or a player, every copied file has the source's bytes.
    for (const path of kept) {
      expect(fs.files.get(`${COPY}/${path}`)).toEqual(fs.files.get(`${SOURCE}/${path}`));
    }
    expect(result.ok && result.files).toBe(kept.length);
    expect(result.ok && result.bytes).toBe(
      kept.reduce((sum, path) => sum + (fs.files.get(`${SOURCE}/${path}`)?.length ?? 0), 0),
    );
  });

  it('keeps exactly the finished chunks in a pruned copy', async () => {
    const fs = new ConvertMemoryFs();
    const source = world(fs);
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs, prune: PRUNE });
    // 2,0 3,0 6,0 7,0 8,0 11,0 and the Nether's -2,0 are unfinished; 10,0 could not be read.
    expect(result).toMatchObject({ ok: true, pruned: { kept: 7, pruned: 7, unread: 1 } });
    const region = fs.files.get(`${COPY}/region/r.0.0.mca`) as Uint8Array;
    expect(known(region)).toEqual(['0,0', '1,0', '4,0', '5,0', '9,0', '10,0', '31,31']);
    const nether = fs.files.get(
      `${COPY}/dimensions/minecraft/the_nether/region/r.-1.0.mca`,
    ) as Uint8Array;
    expect(known(nether)).toEqual(['31,0']);
    // Only header entries changed: the files keep their size and every other byte.
    expect(region.length).toBe(source.region.length);
    expect(region.subarray(4096)).toEqual(source.region.subarray(4096));
    expect(nether.subarray(4096)).toEqual(source.nether.subarray(4096));
    // The source's own regions still know all their chunks.
    expect(known(fs.files.get(`${SOURCE}/region/r.0.0.mca`) as Uint8Array)).toHaveLength(13);
    expect(fs.files.get(`${SOURCE}/region/r.0.0.mca`)).toEqual(source.region);
    // Files of the same name outside a region folder are copies, untouched.
    expect(fs.files.get(`${COPY}/entities/r.0.0.mca`)).toEqual(source.region);
    expect(fs.files.get(`${COPY}/data/r.0.0.mca`)).toEqual(source.region);
    // The chunk kept outside the region file is still there for the chunk that is kept.
    expect(fs.files.has(`${COPY}/region/c.9.0.mcc`)).toBe(true);
  });

  it('does not prune unless asked: the converter skips unfinished chunks it can read itself', async () => {
    const fs = new ConvertMemoryFs();
    const source = world(fs);
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs });
    expect(result).toMatchObject({ ok: true, pruned: null });
    expect(fs.files.get(`${COPY}/region/r.0.0.mca`)).toEqual(source.region);
  });

  it('names the chosen player as the local player in the copy, by UUID', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const sourceLevel = (fs.files.get(`${SOURCE}/level.dat`) as Uint8Array).slice();
    const result = await copyWorld(SOURCE, SCRATCH, {
      files: fs,
      localPlayer: ANN.toUpperCase().replace(/-/g, ''),
    });
    expect(result).toMatchObject({ ok: true, localPlayer: ANN });
    const data = levelDataOf(fs.files.get(`${COPY}/level.dat`) as Uint8Array);
    expect(
      data
        .getIntArray('singleplayer_uuid')
        .getItems()
        .map((item) => item.getAsNumber()),
    ).toEqual(uuidInts(ANN));
    expect(data.getString('LevelName')).toBe('My World');
    expect(fs.files.get(`${SOURCE}/level.dat`)).toEqual(sourceLevel);
    expect(levelDataOf(sourceLevel).has('singleplayer_uuid')).toBe(false);
    expect(await listPlayers(COPY, { files: fs })).toMatchObject({
      local: { kind: 'uuid', uuid: ANN, hasFile: true },
    });
  });

  it('puts the chosen player inside level.dat for a world of the older layout', async () => {
    const fs = new ConvertMemoryFs();
    fs.seed(`${SOURCE}/level.dat`, levelDat({ name: 'Old World' }));
    fs.seed(`${SOURCE}/playerdata/${BEN}.dat`, playerFile(7));
    fs.seed(`${SOURCE}/playerdata/${ANN}.dat`, playerFile(20));
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs, localPlayer: BEN });
    expect(result).toMatchObject({ ok: true, localPlayer: BEN });
    const data = levelDataOf(fs.files.get(`${COPY}/level.dat`) as Uint8Array);
    expect(data.getCompound('Player').getNumber('Health')).toBe(7);
    expect(data.has('singleplayer_uuid')).toBe(false);
    expect(await listPlayers(COPY, { files: fs })).toMatchObject({ local: { kind: 'embedded' } });
    expect(fs.changesUnder(SOURCE)).toEqual([]);
  });

  it('refuses a player the world does not have, before anything is copied', async () => {
    for (const localPlayer of ['00000000-0000-4000-8000-000000000000', 'Ann']) {
      const fs = new ConvertMemoryFs();
      world(fs);
      const result = await copyWorld(SOURCE, SCRATCH, { files: fs, localPlayer });
      expect(result).toMatchObject({ ok: false, code: 'convert.no-player' });
      expect(fs.under(SCRATCH)).toEqual([]);
      expect(fs.log).toEqual([]);
    }
  });

  it('deletes the copy when its level.dat cannot take the player', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    fs.seed(`${SOURCE}/level.dat`, 'not NBT');
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs, localPlayer: ANN });
    expect(result).toMatchObject({ ok: false, code: 'convert.no-player' });
    expect(fs.under(COPY)).toEqual([]);
    expect(fs.changesUnder(SOURCE)).toEqual([]);
  });

  it('asks for three times the size of the world in free space', async () => {
    expect(CONVERT_SPACE_FACTOR).toBe(3);
    const fs = new ConvertMemoryFs();
    world(fs);
    const measured = await copyWorld(SOURCE, SCRATCH, { files: fs, name: 'measure' });
    const size = measured.ok ? measured.bytes : 0;
    expect(size).toBeGreaterThan(0);

    fs.free = size * 3 - 1;
    const short = await copyWorld(SOURCE, SCRATCH, { files: fs });
    expect(short).toMatchObject({
      ok: false,
      code: 'convert.no-space',
      neededBytes: size * 3,
      freeBytes: size * 3 - 1,
    });
    expect(short.ok === false && short.message).toContain('three times');
    expect(fs.under(COPY)).toEqual([]);

    fs.free = size * 3;
    expect(await copyWorld(SOURCE, SCRATCH, { files: fs })).toMatchObject({
      ok: true,
      freeBytes: size * 3,
    });
    expect(fs.changesUnder(SOURCE)).toEqual([]);
  });

  it('refuses a scratch folder that is not a folder of its own', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const bad: [string, string][] = [
      [SOURCE, `${SOURCE}/convert`],
      [SOURCE, SOURCE],
      [SOURCE, '/home/alex/saves'],
      [SOURCE, 'scratch'],
      ['My World', SCRATCH],
    ];
    for (const [source, scratch] of bad) {
      expect(await copyWorld(source, scratch, { files: fs })).toMatchObject({
        ok: false,
        code: 'convert.bad-scratch',
      });
    }
    expect(await copyWorld(SOURCE, SCRATCH, { files: fs, name: '../out' })).toMatchObject({
      ok: false,
      code: 'convert.bad-scratch',
    });
    // An earlier copy is never written over, and never deleted.
    fs.seed(`${COPY}/level.dat`, 'earlier');
    expect(await copyWorld(SOURCE, SCRATCH, { files: fs })).toMatchObject({
      ok: false,
      code: 'convert.bad-scratch',
    });
    expect(fs.files.has(`${COPY}/level.dat`)).toBe(true);
    expect(fs.log).toEqual([]);
  });

  it('refuses a folder without a level.dat', async () => {
    const fs = new ConvertMemoryFs();
    fs.seed('/home/alex/Documents/notes.txt', 'notes');
    expect(await copyWorld('/home/alex/Documents', SCRATCH, { files: fs })).toMatchObject({
      ok: false,
      code: 'convert.not-a-world',
    });
    expect(fs.log).toEqual([]);
  });

  it('on cancel deletes the copy made so far', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const controller = new AbortController();
    const seen: number[] = [];
    const result = await copyWorld(SOURCE, SCRATCH, {
      files: fs,
      signal: controller.signal,
      onProgress: ({ bytes, totalBytes }) => {
        seen.push(bytes / totalBytes);
        if (seen.length === 2) controller.abort();
      },
    });
    expect(result).toMatchObject({ ok: false, code: 'convert.cancelled' });
    expect(seen).toHaveLength(2);
    expect(fs.under(COPY)).toEqual([]);
    expect(fs.dirs.has(COPY)).toBe(false);
    expect(fs.changesUnder(SOURCE)).toEqual([]);
  });

  it('deletes the copy when a file cannot be written, and says why', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const write = fs.writeFile.bind(fs);
    fs.writeFile = async (path, data) => {
      if (path.endsWith('icon.png')) throw new Error('ENOSPC: no space left on device');
      await write(path, data);
    };
    const result = await copyWorld(SOURCE, SCRATCH, { files: fs });
    expect(result).toMatchObject({ ok: false, code: 'convert.copy-failed' });
    expect(result.ok === false && result.message).toContain('ENOSPC');
    expect(fs.under(COPY)).toEqual([]);
    expect(fs.changesUnder(SOURCE)).toEqual([]);
  });

  it('copies file by file through copyFile when the file system has it', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const copied: string[] = [];
    const files: ConvertFileSystem = Object.assign(fs, {
      copyFile: async (from: string, to: string): Promise<void> => {
        copied.push(from.slice(SOURCE.length + 1));
        fs.seed(to, (fs.files.get(from) as Uint8Array).slice());
      },
    });
    const result = await copyWorld(SOURCE, SCRATCH, { files, prune: PRUNE });
    expect(result).toMatchObject({ ok: true, pruned: { pruned: 7 } });
    expect(copied).toContain('region/r.0.0.mca');
    expect(copied).not.toContain('session.lock');
    expect(copied).not.toContain('settings.chunker.json');
    // Only the pruned regions and nothing else went through a whole-file write.
    expect(fs.log.filter((line) => line.startsWith('write')).sort()).toEqual([
      `write ${COPY}/dimensions/minecraft/the_nether/region/r.-1.0.mca`,
      `write ${COPY}/region/r.0.0.mca`,
    ]);
  });
});

describe('pruneRegion', () => {
  it('answers no new bytes for a region with nothing to forget, and never changes its input', async () => {
    const { region } = buildRegion(
      new Map([chunk(0, 0, 'minecraft:full'), chunk(1, 1, 'minecraft:features')]),
    );
    const before = region.slice();
    expect(await pruneRegion(region, PRUNE)).toEqual({
      kept: 2,
      pruned: 0,
      unread: 0,
      bytes: null,
    });
    const { region: mixed } = buildRegion(
      new Map([chunk(0, 0, 'minecraft:full'), chunk(1, 1, 'minecraft:noise')]),
    );
    const mixedBefore = mixed.slice();
    const result = await pruneRegion(mixed, PRUNE);
    expect(result).toMatchObject({ kept: 1, pruned: 1, unread: 0 });
    expect(known(result.bytes as Uint8Array)).toEqual(['0,0']);
    expect(mixed).toEqual(mixedBefore);
    expect(region).toEqual(before);
  });

  it('leaves a damaged chunk and a chunk whose outside file is missing in place', async () => {
    const { region } = buildRegion(
      new Map([
        chunk(0, 0, 'minecraft:noise', { external: true }),
        chunk(1, 0, 'minecraft:noise'),
        chunk(2, 0, 'minecraft:noise'),
      ]),
    );
    // Chunk 1,0 points past the end of the file.
    new DataView(region.buffer).setUint32(4, (4000 << 8) | 1);
    const result = await pruneRegion(region, PRUNE, { external: async () => null });
    expect(result).toMatchObject({ kept: 0, pruned: 1, unread: 2 });
    expect(known(result.bytes as Uint8Array)).toEqual(['0,0', '1,0']);
  });

  it('reads nothing from a file shorter than a region header', async () => {
    expect(await pruneRegion(new Uint8Array(100), PRUNE)).toEqual({
      kept: 0,
      pruned: 0,
      unread: 0,
      bytes: null,
    });
  });
});

describe('chunkStatusOf', () => {
  const nbt = (status: string | null, statusKey: 'Status' | 'status' = 'status'): Uint8Array =>
    chunkNbt(0, 0, {
      ...(status === null ? { statusKey: null } : { status, statusKey }),
      sections: [],
    });

  it('reads the first key the chunk has, without the namespace', () => {
    expect(chunkStatusOf(nbt('minecraft:noise'), ['status', 'Status'])).toBe('noise');
    expect(chunkStatusOf(nbt('full', 'Status'), ['status', 'Status'])).toBe('full');
    expect(chunkStatusOf(nbt('minecraft:noise', 'Status'), ['status'])).toBeNull();
    expect(chunkStatusOf(nbt(null), ['status', 'Status'])).toBeNull();
  });

  it('throws on bytes that are not NBT', () => {
    expect(() => chunkStatusOf(new Uint8Array([1, 2, 3]), ['status'])).toThrow();
  });
});

describe('listPlayers', () => {
  it('lists the player files newest first, with the names a server kept', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    fs.times.set(`${SOURCE}/players/data/${ANN}.dat`, 1_700_000_000_000);
    fs.times.set(`${SOURCE}/players/data/${BEN}.dat`, 1_800_000_000_000);
    fs.seed(`${SOURCE}/players/data/notes.txt`, 'not a player');
    fs.seed(`${SOURCE}/players/data/${ANN}.dat_old`, 'an older copy');
    fs.seed(
      '/home/alex/saves/usercache.json',
      JSON.stringify([
        { name: 'Ann_1', uuid: ANN, expiresOn: 'later' },
        { name: '<b>Ben</b>', uuid: BEN },
        { name: 'Nobody' },
      ]),
    );
    const before = fs.snapshot('/home/alex/saves');
    expect(await listPlayers(SOURCE, { files: fs })).toEqual({
      players: [
        { uuid: BEN, name: null, modified: 1_800_000_000_000, folder: 'players/data' },
        { uuid: ANN, name: 'Ann_1', modified: 1_700_000_000_000, folder: 'players/data' },
      ],
      local: null,
    });
    expect(fs.log).toEqual([]);
    expect(fs.snapshot('/home/alex/saves')).toEqual(before);
  });

  it('says which player level.dat names, and whether that player has a file', async () => {
    const fs = new ConvertMemoryFs();
    world(fs);
    const [layout] = JAVA_PLAYER_LAYOUTS;
    const level = fs.files.get(`${SOURCE}/level.dat`) as Uint8Array;
    if (layout === undefined) throw new Error('no layout');
    fs.seed(`${SOURCE}/level.dat`, withLocalPlayer(level, BEN, layout) as Uint8Array);
    expect((await listPlayers(SOURCE, { files: fs })).local).toEqual({
      kind: 'uuid',
      uuid: BEN,
      hasFile: true,
    });
    const gone = '12345678-1234-4234-8234-123456789abc';
    fs.seed(`${SOURCE}/level.dat`, withLocalPlayer(level, gone, layout) as Uint8Array);
    expect((await listPlayers(SOURCE, { files: fs })).local).toEqual({
      kind: 'uuid',
      uuid: gone,
      hasFile: false,
    });
  });

  it('finds players of both layouts and a player inside level.dat', async () => {
    const fs = new ConvertMemoryFs();
    const old = JAVA_PLAYER_LAYOUTS[1];
    if (old === undefined) throw new Error('no layout');
    fs.seed(`${SOURCE}/playerdata/${ANN}.dat`, playerFile(20));
    fs.seed(
      `${SOURCE}/level.dat`,
      withLocalPlayer(levelDat({}), ANN, old, playerFile(20)) as Uint8Array,
    );
    expect(await listPlayers(SOURCE, { files: fs })).toEqual({
      players: [{ uuid: ANN, name: null, modified: null, folder: 'playerdata' }],
      local: { kind: 'embedded' },
    });
  });

  it('has no players and no local player for a folder it cannot read', async () => {
    const fs = new ConvertMemoryFs();
    expect(await listPlayers('/home/alex/nowhere', { files: fs })).toEqual({
      players: [],
      local: null,
    });
    fs.seed(`${SOURCE}/level.dat`, 'not NBT');
    fs.seed(`${SOURCE}/usercache.json`, 'not JSON');
    fs.seed(`${SOURCE}/players/data/${ANN}.dat`, playerFile(20));
    expect(await listPlayers(SOURCE, { files: fs })).toEqual({
      players: [{ uuid: ANN, name: null, modified: null, folder: 'players/data' }],
      local: null,
    });
  });
});

describe('withLocalPlayer and the UUID helpers', () => {
  it('writes a UUID as the four signed ints the game saves', () => {
    expect(uuidInts('ffffffff-0000-4000-8000-00000000000a')).toEqual([-1, 0x4000, -2147483648, 10]);
    expect(normaliseUuid('not-a-uuid')).toBeNull();
    expect(normaliseUuid('FFFFFFFF00004000800000000000000A')).toBe(
      'ffffffff-0000-4000-8000-00000000000a',
    );
    expect(uuidInts('Ann')).toBeNull();
  });

  it('answers null for a level.dat or a player it cannot read', () => {
    const [uuidLayout, embedded] = JAVA_PLAYER_LAYOUTS;
    if (uuidLayout === undefined || embedded === undefined) throw new Error('no layouts');
    expect(withLocalPlayer(new TextEncoder().encode('no'), ANN, uuidLayout)).toBeNull();
    expect(withLocalPlayer(levelDat({}), 'Ann', uuidLayout)).toBeNull();
    expect(withLocalPlayer(levelDat({}), ANN, embedded)).toBeNull();
    expect(withLocalPlayer(levelDat({}), ANN, embedded, new Uint8Array([9, 9]))).toBeNull();
  });
});
