/**
 * Test only: the worlds the Bedrock reader's tests read, built at test time by the writers in
 * this folder. Beside each world's files there is a model of what it holds (palette names and
 * indices before they were packed), so a test compares the reader with what was meant, not with
 * the reader's own decoding. No file from a converter, a server or the game is involved.
 */

import {
  bedrockActorKey,
  bedrockChunkKey,
  bedrockDigestKey,
  bedrockTextKey,
} from '../../src/bedrock/keys';
import { type BedrockNbtCompound, bedrockNbt, nbtString, writeNbt } from '../../src/bedrock/nbt';
import { TEST_FACTS } from './facts';
import { buildLog, type TestWrite, text } from './leveldb-writer';
import {
  actor,
  actorId,
  type BiomeSectionSpec,
  block,
  blockEntity,
  type ChunkSpec,
  encodeData2d,
  encodeData3d,
  encodeSubChunk,
  fill,
  type LayerSpec,
  levelDat,
  oldBlock,
  WorldWrites,
  worldFiles,
} from './world-writer';

/** One layer as it was meant: the palette's names and an index for each position. */
export interface ModelLayer {
  names: string[];
  indices: Uint16Array;
}

/** A chunk as it was meant. */
export interface ModelChunk {
  dimension: number;
  x: number;
  z: number;
  version: number;
  /** The finalized-state record's value; `null` when the chunk has none. */
  finalizedState: number | null;
  /** The sub-chunks inside the dimension's height, by real index. */
  subChunks: Map<number, ModelLayer[]>;
  /** Sub-chunks stored outside the dimension's height. */
  ignored: number;
  /** Sub-chunks stored in a layout the reader does not know. */
  unread: number;
  blockEntities: string[];
  /** The entities of both storages. */
  entities: string[];
}

export interface Fixture {
  /** The world folder's files by forward-slash path. */
  files: Map<string, Uint8Array>;
  /** Every write the live database holds, the overwritten and deleted ones too. */
  writes: TestWrite[];
  chunks: ModelChunk[];
  expected: {
    name: string | null;
    storageVersion: number;
    /** Text keys by family. */
    text: Record<string, number>;
    unknownKeys: number;
    entitiesOutsideChunks: Record<string, number>;
    digestIdsWithoutActor: number;
    /** By dimension. */
    biomeBlocks: Record<number, Record<string, number>>;
    biomeColumns: Record<number, Record<string, number>>;
  };
}

interface SubSpec {
  /** The index in the key. */
  key: number;
  /** The layout version; with `raw`, the record is stored as given and counts as unread. */
  version: number;
  layers?: LayerSpec[];
  raw?: Uint8Array;
}

interface ChunkHead {
  dimension?: number;
  x: number;
  z: number;
  version: number;
  /** Store the version under the legacy tag. */
  legacy?: boolean;
  finalizedState?: number;
  /** What the key indices are above the real ones (stated, not worked out). */
  shift?: number;
}

type ChunkRest = Pick<ChunkSpec, 'data3d' | 'data2d' | 'blockEntities' | 'entities' | 'actors'>;

function names(palette: readonly BedrockNbtCompound[]): string[] {
  return palette.map((entry) => nbtString(entry, 'name') ?? '');
}

/** A chunk's records and its model. */
function makeChunk(
  head: ChunkHead,
  subs: readonly SubSpec[],
  rest: ChunkRest = {},
): { spec: ChunkSpec; model: ModelChunk } {
  const dimension = head.dimension ?? 0;
  const facts = TEST_FACTS.dimensions.find((entry) => entry.id === dimension);
  if (facts === undefined) throw new Error('unknown dimension');
  const model: ModelChunk = {
    dimension,
    x: head.x,
    z: head.z,
    version: head.version,
    finalizedState: head.finalizedState ?? null,
    subChunks: new Map(),
    ignored: 0,
    unread: 0,
    blockEntities: (rest.blockEntities ?? []).map((entry) => nbtString(entry, 'id') ?? ''),
    entities: [
      ...(rest.entities ?? []).map((entry) => nbtString(entry, 'identifier') ?? ''),
      ...(rest.actors ?? []).map((entry) => nbtString(entry.nbt, 'identifier') ?? ''),
    ],
  };
  const subChunks: Record<number, Uint8Array> = {};
  for (const sub of subs) {
    const real = sub.key - (head.shift ?? 0);
    const inside = real >= facts.minSubChunk && real < facts.minSubChunk + facts.subChunks;
    if (sub.raw !== undefined) {
      subChunks[sub.key] = sub.raw;
      model.unread += 1;
      continue;
    }
    const layers = sub.layers ?? [];
    subChunks[sub.key] = encodeSubChunk({ version: sub.version, yIndex: real, layers });
    if (!inside) model.ignored += 1;
    else {
      model.subChunks.set(
        real,
        layers.map((layer) => ({
          names: names(layer.palette),
          indices: Uint16Array.from(layer.indices),
        })),
      );
    }
  }
  const spec: ChunkSpec = { dimension, x: head.x, z: head.z, subChunks, ...rest };
  if (head.legacy === true) spec.legacyVersion = head.version;
  else spec.version = head.version;
  if (head.finalizedState !== undefined) spec.finalizedState = head.finalizedState;
  return { spec, model };
}

const NONE = new Uint16Array(4096);

const AIR = block('minecraft:air');
const STONE = block('minecraft:stone');
const DIRT = block('minecraft:dirt');
const GRASS = block('minecraft:grass_block');
const BEDROCK = block('minecraft:bedrock');
const DEEPSLATE = block('minecraft:deepslate', { pillar_axis: bedrockNbt.string('y') });
const GLASS = block('minecraft:glass');
const WATER = block('minecraft:water', { liquid_depth: bedrockNbt.int(0) });
const STAIRS = block('minecraft:oak_stairs', {
  upside_down_bit: bedrockNbt.byte(0),
  weirdo_direction: bedrockNbt.int(1),
});

function one(palette: BedrockNbtCompound): LayerSpec[] {
  return [{ palette: [palette], indices: NONE }];
}

/** The height of the ground in the converter-like world's surface sub-chunk (local, 4 to 11). */
export function converterGround(chunkX: number, x: number, z: number): number {
  return 4 + ((x + 2 * z + (chunkX & 3)) % 8);
}

/**
 * A world the way a converter writes one: every sub-chunk stored (air ones too) in the newest
 * layout, one more above the build limit and one more biome section than the dimension has,
 * wrong stored heights, actors under their own keys, one compacted table and an empty log, a
 * name in `level.dat` and no `levelname.txt`.
 */
export function converterWorld(): Fixture {
  const w = new WorldWrites();
  const chunks: ModelChunk[] = [];
  const add = (made: { spec: ChunkSpec; model: ModelChunk }): void => {
    w.chunk(made.spec);
    chunks.push(made.model);
  };

  const sections: BiomeSectionSpec[] = [];
  for (let i = 0; i < 25; i += 1) sections.push({ palette: [1] });
  sections[4] = { palette: [1, 4], indices: fill((x) => (x < 8 ? 0 : 1)) };
  sections[24] = { palette: [99] };
  const overworldBiomes = encodeData3d(sections, 320);

  const overworld = (x: number, z: number, rest: ChunkRest): void => {
    const subs: SubSpec[] = [];
    subs.push({
      key: -4,
      version: 9,
      layers: [{ palette: [BEDROCK, DEEPSLATE], indices: fill((_x, y) => (y === 0 ? 0 : 1)) }],
    });
    for (let key = -3; key <= 2; key += 1) subs.push({ key, version: 9, layers: one(STONE) });
    const wet = fill((bx, y, bz) => (bx === 1 && bz === 1 && y < 4 ? 1 : 0));
    subs.push({
      key: 3,
      version: 9,
      layers: [
        { palette: [STONE, STAIRS], indices: wet },
        { palette: [AIR, WATER], indices: wet },
      ],
    });
    subs.push({
      key: 4,
      version: 9,
      layers: [
        {
          palette: [AIR, DIRT, GRASS],
          indices: fill((bx, y, bz) => {
            const ground = converterGround(x, bx, bz);
            return y < ground ? 1 : y === ground ? 2 : 0;
          }),
        },
      ],
    });
    for (let key = 5; key <= 19; key += 1) {
      subs.push(
        key === 10
          ? {
              key,
              version: 9,
              layers: [
                {
                  palette: [AIR, GLASS],
                  indices: fill((bx, y, bz) => (bx === 3 && y === 5 && bz === 7 ? 1 : 0)),
                },
              ],
            }
          : { key, version: 9, layers: one(AIR) },
      );
    }
    // Above the build limit: a converter writes it, the reader must not count it.
    subs.push({ key: 20, version: 9, layers: one(STONE) });
    add(makeChunk({ x, z, version: 42 }, subs, { data3d: overworldBiomes, ...rest }));
  };

  overworld(0, 0, {
    blockEntities: [blockEntity('Chest', 1, 70, 1), blockEntity('ItemFrame', 2, 70, 1)],
    actors: [
      { id: actorId(1), nbt: actor('minecraft:cow', 1n) },
      { id: actorId(2), nbt: actor('minecraft:sheep', 2n) },
    ],
  });
  overworld(1, 0, {});
  overworld(-1, -1, { blockEntities: [blockEntity('Chest', -3, 64, -9)] });
  // A digest that names an actor the database does not hold, and an actor no digest names.
  w.put(bedrockDigestKey(TEST_FACTS, 1, 0, 0), actorId(7));
  w.put(bedrockActorKey(TEST_FACTS, actorId(9)), writeNbt(actor('minecraft:bat', 9n)));

  const netherrack = block('minecraft:netherrack');
  const nether: SubSpec[] = [];
  for (let key = 0; key <= 15; key += 1) nether.push({ key, version: 9, layers: one(netherrack) });
  nether.push({ key: 16, version: 9, layers: one(AIR) });
  const netherBiomes: BiomeSectionSpec[] = [];
  for (let i = 0; i < 17; i += 1) netherBiomes.push({ palette: [8] });
  add(
    makeChunk({ dimension: 1, x: 0, z: 0, version: 42 }, nether, {
      data3d: encodeData3d(netherBiomes),
      actors: [{ id: actorId(3), nbt: actor('minecraft:piglin', 3n) }],
    }),
  );

  const endStone = block('minecraft:end_stone');
  const end: SubSpec[] = [];
  for (let key = 0; key <= 3; key += 1) end.push({ key, version: 9, layers: one(endStone) });
  add(
    makeChunk({ dimension: 2, x: 2, z: -3, version: 42 }, end, {
      data3d: encodeData3d([
        { palette: [9] },
        { palette: [9] },
        { palette: [9] },
        { palette: [9] },
      ]),
    }),
  );

  w.text('~local_player', writeNbt(actor('minecraft:player', -1n)));
  w.text('portals', writeNbt(bedrockNbt.compound({ data: bedrockNbt.compound({}) })));
  // Nine bytes, and the ninth is a byte that is also a chunk record tag.
  w.text('map_12345', writeNbt(bedrockNbt.compound({ mapId: bedrockNbt.long(12345n) })));
  w.text('map_0', writeNbt(bedrockNbt.compound({ mapId: bedrockNbt.long(0n) })));
  w.text('scoreboard');
  w.text('AutonomousEntities');

  return {
    files: worldFiles(levelDat({ name: 'Converted world' }), {
      tables: [{ number: 5, level: 2, writes: w.writes, compression: 4, blockEntries: 8 }],
    }),
    writes: w.writes,
    chunks,
    expected: {
      name: 'Converted world',
      storageVersion: 10,
      text: { 'local-player': 1, map: 2, portals: 1, 'world-data': 2 },
      unknownKeys: 0,
      entitiesOutsideChunks: { 'minecraft:bat': 1 },
      digestIdsWithoutActor: 1,
      biomeBlocks: {
        0: { '1': 3 * (23 * 4096 + 2048), '4': 3 * 2048 },
        1: { '8': 16 * 4096 },
        2: { '9': 4 * 4096 },
      },
      biomeColumns: { 0: {}, 1: {}, 2: {} },
    },
  };
}

function split(writes: readonly TestWrite[]): [TestWrite[], TestWrite[]] {
  const sorted = [...writes].sort((a, b) => {
    const n = Math.min(a.key.length, b.key.length);
    for (let i = 0; i < n; i += 1) {
      const d = (a.key[i] as number) - (b.key[i] as number);
      if (d !== 0) return d;
    }
    return a.key.length - b.key.length;
  });
  const half = sorted.length >> 1;
  return [sorted.slice(0, half), sorted.slice(half)];
}

/**
 * A world the way the game leaves one: sub-chunks of air left out, the one-layer layout, palettes
 * of zero bits (with and without a count), a biome section that repeats the one below, a chunk
 * the game had not finished, a sub-chunk in a layout nobody reads any more, players of a server,
 * a key nobody knows; tables on levels 0 to 2 with overwrites and deletions between them, a log
 * that still holds writes, a table left over from a compaction, files no manifest names, and the
 * name only in `levelname.txt`.
 */
export function gameWorld(): Fixture {
  const w = new WorldWrites();
  const chunks: ModelChunk[] = [];

  // Level 2: the oldest writes.
  w.chunk(
    makeChunk({ x: 0, z: 0, version: 39 }, [{ key: 1, version: 9, layers: one(STONE) }]).spec,
  );
  const gone = makeChunk({ x: 20, z: 20, version: 41 }, [
    { key: 0, version: 9, layers: one(DIRT) },
  ]);
  w.chunk(gone.spec);
  const goneKeys = w.writes.slice(-2).map((write) => write.key);
  const unfinished = makeChunk({ x: 5, z: 5, version: 41, finalizedState: 0 }, [
    { key: 0, version: 9, layers: one(STONE) },
  ]);
  w.chunk(unfinished.spec);
  chunks.push(unfinished.model);
  const old = makeChunk({ x: 7, z: 7, version: 41 }, [
    // The numeric layout of years ago: a version byte the reader does not know.
    { key: 0, version: 0, raw: new Uint8Array(1 + 4096 + 2048) },
    { key: 1, version: 9, layers: one(STONE) },
  ]);
  w.chunk(old.spec);
  chunks.push(old.model);
  // Records with no version record: not a chunk.
  w.put(
    bedrockChunkKey(9, 9, 0, TEST_FACTS.chunkTags.subChunk, 0),
    encodeSubChunk({ version: 9, yIndex: 0, layers: one(GLASS) }),
  );
  w.text('~local_player', writeNbt(actor('minecraft:player', -1n)));
  w.text('player_server_abc', writeNbt(actor('minecraft:player', -2n)));
  w.text('player_server_def', writeNbt(actor('minecraft:player', -3n)));
  w.text('player_abc', writeNbt(bedrockNbt.compound({ ServerId: bedrockNbt.string('abc') })));
  w.text('mystery_key', text('first'));
  w.text('map_-1', text('old map'));
  w.text('scoreboard');
  w.put(Uint8Array.of(0, 1, 2, 3), Uint8Array.of(9));
  const level2 = w.take();

  // Level 1: the main chunk as it is now, in two tables that do not overlap.
  const wet = fill((x, y, z) => (x === 2 && z === 3 && y === 0 ? 1 : 0));
  const main = makeChunk(
    { x: 0, z: 0, version: 41, finalizedState: 2 },
    [
      {
        key: -4,
        version: 9,
        layers: [{ palette: [DEEPSLATE], indices: NONE, bits: 0, noCount: true }],
      },
      { key: -3, version: 9, layers: [{ palette: [STONE], indices: NONE, bits: 0 }] },
      {
        key: -2,
        version: 1,
        layers: [{ palette: [STONE, DIRT], indices: fill((_x, y) => (y < 8 ? 0 : 1)) }],
      },
      {
        key: 0,
        version: 8,
        layers: [
          { palette: [STONE, block('minecraft:oak_fence')], indices: wet },
          { palette: [AIR, WATER], indices: wet },
        ],
      },
      {
        key: 1,
        version: 9,
        layers: [
          {
            palette: [AIR, GRASS, DIRT],
            indices: fill((x, y) => (y < x ? 2 : y === x ? 1 : 0)),
          },
        ],
      },
    ],
    {
      data3d: encodeData3d([
        { palette: [1] },
        'same',
        { palette: [1, 5], indices: fill((_x, y) => (y < 8 ? 0 : 1)) },
        ...Array.from({ length: 21 }, () => 'same' as const),
      ]),
      blockEntities: [blockEntity('Sign', 0, 17, 0)],
      entities: [actor('minecraft:villager_v2', 40n)],
    },
  );
  w.chunk(main.spec);
  chunks.push(main.model);
  const [level1a, level1b] = split(w.take());

  // Level 0, the older table: a chunk that is replaced by the newer table, and a chunk deleted.
  w.chunk(
    makeChunk({ x: -3, z: 4, version: 41 }, [{ key: 0, version: 9, layers: one(STONE) }]).spec,
  );
  for (const key of goneKeys) w.remove(key);
  const level0a = w.take();

  // Level 0, the newer table: its keys lie inside the older table's range.
  const replaced = makeChunk({ x: -3, z: 4, version: 41 }, [
    { key: 0, version: 9, layers: one(block('minecraft:sandstone')) },
  ]);
  w.chunk(replaced.spec);
  chunks.push(replaced.model);
  w.text('map_-1', text('new map'));
  const level0b = w.take();

  // The log: writes no table holds yet.
  const fresh = makeChunk({ x: 6, z: -2, version: 41, finalizedState: 2 }, [
    { key: 2, version: 9, layers: one(DIRT) },
  ]);
  w.chunk(fresh.spec);
  chunks.push(fresh.model);
  const logA = w.take();
  w.text('mystery_key', text('second'));
  w.remove(bedrockTextKey('scoreboard'));
  const logB = w.take();

  // What a compaction left behind: a table no version lists any more.
  const stale = new WorldWrites();
  stale.chunk(
    makeChunk({ x: 50, z: 50, version: 41 }, [{ key: 0, version: 9, layers: one(GLASS) }]).spec,
  );
  stale.text('mystery_key', text('zeroth'));
  // A log from before the manifest's log number: its writes are in the tables already.
  const before = new WorldWrites();
  before.chunk(
    makeChunk({ x: 60, z: 60, version: 41 }, [{ key: 0, version: 9, layers: one(GLASS) }]).spec,
  );

  return {
    files: worldFiles(
      levelDat({}),
      {
        logNumber: 20,
        tables: [
          {
            number: 10,
            level: 2,
            writes: level2,
            compression: (blockNumber) => (blockNumber % 2 === 0 ? 0 : 2),
            blockEntries: 3,
          },
          { number: 11, level: 1, writes: level1a, compression: 4, blockEntries: 2 },
          {
            number: 12,
            level: 1,
            writes: level1b,
            compression: 4,
            blockEntries: 2,
            tightSeparators: true,
          },
          { number: 13, level: 0, writes: level0a, compression: 2, blockEntries: 2 },
          { number: 14, level: 0, writes: level0b, compression: 0, blockEntries: 2 },
        ],
        retired: [{ number: 7, level: 2, writes: stale.writes }],
        log: [logA, logB],
        extraFiles: {
          '000003.log': buildLog([before.writes]),
          '000099.ldb': text('not a table at all'),
          LOCK: new Uint8Array(0),
          LOG: text("a line of the library's own diary\n"),
        },
      },
      { 'levelname.txt': text('Game world\n') },
    ),
    writes: w.writes,
    chunks,
    expected: {
      name: 'Game world',
      storageVersion: 10,
      text: { 'local-player': 1, player: 2, account: 1, map: 1, 'other-text': 1 },
      unknownKeys: 1,
      entitiesOutsideChunks: {},
      digestIdsWithoutActor: 0,
      biomeBlocks: { 0: { '1': 2 * 4096 + 22 * 2048, '5': 22 * 2048 }, 1: {}, 2: {} },
      biomeColumns: { 0: {}, 1: {}, 2: {} },
    },
  };
}

/**
 * A tall world written under an older chunk version: sub-chunks numbered from 0 in the layered
 * layout, palette entries with a data value instead of states, one biome a column, entities in
 * the chunk's own record; and beside it a chunk from before worlds were tall, whose indices are
 * what they say. One level 0 table under the old extension, zlib blocks.
 */
export function olderWorld(): Fixture {
  const w = new WorldWrites();
  const chunks: ModelChunk[] = [];
  const add = (made: { spec: ChunkSpec; model: ModelChunk }): void => {
    w.chunk(made.spec);
    chunks.push(made.model);
  };
  const stone = oldBlock('minecraft:stone', 0);
  const air = oldBlock('minecraft:air', 0);

  const tall: SubSpec[] = [];
  for (let key = 0; key <= 7; key += 1) tall.push({ key, version: 8, layers: one(stone) });
  tall.push({
    key: 8,
    version: 8,
    layers: [
      {
        palette: [air, oldBlock('minecraft:grass', 0), oldBlock('minecraft:dirt', 1)],
        indices: fill((x, y, z) => (y < 3 ? 2 : y === 3 && (x + z) % 2 === 0 ? 1 : 0)),
      },
    ],
  });
  for (let key = 9; key <= 23; key += 1) tall.push({ key, version: 8, layers: one(air) });
  // Real index 20: above the build limit.
  tall.push({ key: 24, version: 8, layers: one(stone) });
  add(
    makeChunk({ x: 0, z: 0, version: 39, shift: 4 }, tall, {
      data2d: encodeData2d(Uint8Array.from({ length: 256 }, (_, i) => i % 3)),
      entities: [
        actor('minecraft:pig', 11n),
        actor('minecraft:pig', 12n),
        actor('minecraft:zombie', 13n),
      ],
      blockEntities: [blockEntity('Furnace', 4, 4, 4)],
    }),
  );

  // The version under the legacy tag alone, and few sub-chunks: one above the old height.
  add(
    makeChunk(
      { x: 1, z: 0, version: 37, legacy: true, shift: 4 },
      [
        { key: 0, version: 8, layers: one(stone) },
        {
          key: 16,
          version: 8,
          layers: [
            {
              palette: [air, oldBlock('minecraft:glass', 0)],
              indices: fill((x, y, z) => (x === 0 && y === 0 && z === 0 ? 1 : 0)),
            },
          ],
        },
      ],
      { data2d: encodeData2d(new Uint16Array(256).fill(300), true) },
    ),
  );

  // From before worlds were tall: indices 0 to 15 are what they say.
  const short: SubSpec[] = [];
  for (let key = 0; key <= 3; key += 1) short.push({ key, version: 8, layers: one(stone) });
  short.push({
    key: 15,
    version: 8,
    layers: [
      {
        palette: [air, oldBlock('minecraft:wool', 14)],
        indices: fill((_x, y) => (y === 15 ? 1 : 0)),
      },
    ],
  });
  add(
    makeChunk({ x: 3, z: 3, version: 22 }, short, {
      data2d: encodeData2d(new Uint8Array(256).fill(2)),
    }),
  );

  const netherrack = oldBlock('minecraft:netherrack', 0);
  const nether: SubSpec[] = [];
  for (let key = 0; key <= 7; key += 1) nether.push({ key, version: 8, layers: one(netherrack) });
  add(makeChunk({ dimension: 1, x: -2, z: 5, version: 22 }, nether, {}));

  w.text('~local_player', writeNbt(actor('minecraft:player', -1n)));
  w.text('BiomeData');

  const columns: Record<string, number> = { '0': 86, '1': 85, '2': 85 + 256, '300': 256 };
  return {
    files: worldFiles(
      levelDat({ name: 'Older world', storageVersion: 9, version: [1, 17, 40, 6, 0] }),
      {
        tables: [
          {
            number: 5,
            level: 0,
            writes: w.writes,
            compression: 2,
            blockEntries: 5,
            extension: 'sst',
          },
        ],
      },
    ),
    writes: w.writes,
    chunks,
    expected: {
      name: 'Older world',
      storageVersion: 9,
      text: { 'local-player': 1, 'world-data': 1 },
      unknownKeys: 0,
      entitiesOutsideChunks: {},
      digestIdsWithoutActor: 0,
      biomeBlocks: { 0: {}, 1: {}, 2: {} },
      biomeColumns: { 0: columns, 1: {}, 2: {} },
    },
  };
}

/**
 * A world that was closed before its first table was written: everything is in the log, in
 * several batches, one of them larger than a log block so that it is stored in fragments.
 */
export function logOnlyWorld(): Fixture {
  const w = new WorldWrites();
  const made = makeChunk(
    { x: 0, z: 0, version: 42, finalizedState: 2 },
    [
      {
        key: 0,
        version: 9,
        layers: [
          {
            // A palette as large as a layer can have: 16 bits an index.
            palette: Array.from({ length: 300 }, (_, i) =>
              block('minecraft:wool', { colour: bedrockNbt.int(i) }),
            ),
            indices: fill((x, y, z) => (x * 16 + z + y) % 300),
          },
        ],
      },
    ],
    { data3d: encodeData3d(Array.from({ length: 24 }, () => ({ palette: [1] }))) },
  );
  w.chunk(made.spec);
  const first = w.take();
  const large = new Uint8Array(100_000);
  for (let i = 0; i < large.length; i += 1) large[i] = (i * 31) & 0xff;
  w.text('BiomeData', large);
  w.text('~local_player', writeNbt(actor('minecraft:player', -1n)));
  const second = w.take();
  w.text('scoreboard');
  const third = w.take();
  w.remove(bedrockTextKey('scoreboard'));
  w.text('map_7', text('a map'));
  const fourth = w.take();

  return {
    files: worldFiles(levelDat({ name: 'Log only' }), { log: [first, second, third, fourth] }),
    writes: w.writes,
    chunks: [made.model],
    expected: {
      name: 'Log only',
      storageVersion: 10,
      text: { 'local-player': 1, map: 1, 'world-data': 1 },
      unknownKeys: 0,
      entitiesOutsideChunks: {},
      digestIdsWithoutActor: 0,
      biomeBlocks: { 0: { '1': 24 * 4096 }, 1: {}, 2: {} },
      biomeColumns: { 0: {}, 1: {}, 2: {} },
    },
  };
}

/** Every fixture world, by name. */
export const FIXTURES: Record<string, () => Fixture> = {
  'a converter-like world': converterWorld,
  'a game-like world': gameWorld,
  'an older tall world': olderWorld,
  'a log-only world': logOnlyWorld,
};
