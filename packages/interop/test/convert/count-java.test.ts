import { readFileSync } from 'node:fs';
import { gunzipSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { countJavaWorld, type JavaCountFacts, javaWorldFiles } from '../../src/convert/count-java';
import type { DimensionCounts, WorldCounts } from '../../src/convert/counts';
import type { Inflate } from '../../src/index';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';
import { buildRegion, type StoredSpec } from '../world/encoder';
import {
  biomeModel,
  type ChunkSpec,
  chunkBytes,
  countFacts,
  END,
  entityChunkBytes,
  JavaWorld,
  land,
  NETHER,
  OVERWORLD,
  scoreboardDat,
  stored,
  treeCount,
} from './count-fixtures';

const OVER = 'dimensions/minecraft/overworld';
const HELL = 'dimensions/minecraft/the_nether';

async function counted(
  world: JavaWorld,
  facts: JavaCountFacts = countFacts(),
  options: Parameters<typeof countJavaWorld>[2] = {},
): Promise<WorldCounts> {
  const result = await countJavaWorld(world, facts, options);
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.counts;
}

function dimension(counts: WorldCounts, id: string): DimensionCounts {
  const found = counts.dimensions.find((one) => one.dimension === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found;
}

function addBiomes(into: Record<string, number>, spec: ChunkSpec): void {
  for (const [name, n] of Object.entries(biomeModel(spec))) into[name] = (into[name] ?? 0) + n;
}

/** The chunks of the main fixture, each a case the brief names. */
function fixtureChunks(): { key: [number, number]; spec: ChunkSpec; more?: Partial<StoredSpec> }[] {
  const mixedCells = (i: number): number => (i % 4 === 0 ? 1 : i % 7 === 0 ? 2 : 0);
  return [
    // 26.x spelling, light arrays, block entities, a structure start and the "none here" mark.
    {
      key: [0, 0],
      spec: {
        light: true,
        blockEntities: ['minecraft:chest', 'minecraft:sign', 'minecraft:chest'],
        starts: { 'minecraft:village_plains': true, 'minecraft:mineshaft': false },
        sections: land(
          [
            {
              y: 5,
              palette: [
                'minecraft:air',
                'minecraft:oak_stairs[facing=east,half=bottom]',
                'minecraft:oak_stairs[facing=west,half=top]',
                'minecraft:void_air',
                'minecraft:chest[facing=north]',
              ],
              blocks: (x, y, z) =>
                y === 0 ? (x < 4 ? 1 : x < 6 ? 2 : z === 9 ? 4 : 0) : y === 15 ? 3 : 0,
              biomes: ['minecraft:plains', 'minecraft:forest', 'minecraft:river'],
              biomeAt: mixedCells,
            },
          ],
          ['minecraft:plains'],
        ),
      },
    },
    // Plain strings, the other status key, without `minecraft:` on the status.
    {
      key: [1, 0],
      spec: { spelling: 'string', statusKey: 'status', status: 'full', sections: land() },
    },
    // The older spelling, stored with gzip.
    { key: [2, 0], spec: { spelling: 'named', sections: land() }, more: { compression: 'gzip' } },
    // Unfinished: the converter leaves it out.
    {
      key: [3, 0],
      spec: { status: 'minecraft:noise', sections: land(), blockEntities: ['minecraft:barrel'] },
    },
    // No status at all: finished.
    { key: [4, 0], spec: { statusKey: null, sections: land([], ['minecraft:desert']) } },
    // A status that is not skipped and not full.
    { key: [5, 0], spec: { status: 'minecraft:features', sections: land() } },
    // One biome entry a block, at the least width and at a wider one.
    {
      key: [6, 0],
      spec: {
        biomeBlocks: true,
        statusKey: 'status',
        sections: [
          {
            y: 0,
            palette: ['minecraft:stone'],
            biomes: ['minecraft:plains', 'minecraft:ice_spikes'],
            biomeAt: (i) => (i % 3 === 0 ? 1 : 0),
          },
          {
            y: 1,
            palette: ['minecraft:stone'],
            biomes: ['minecraft:plains', 'minecraft:ice_spikes', 'minecraft:taiga'],
            biomeAt: (i) => i % 3,
            biomeBits: 4,
          },
          { y: 2, palette: ['minecraft:air'], biomes: ['minecraft:taiga'] },
        ],
      },
    },
    // Uncompressed, in another region file.
    { key: [-1, 40], spec: { light: true, sections: land() }, more: { compression: 'none' } },
  ];
}

function fixtureWorld(): { world: JavaWorld; biomes: Record<string, number> } {
  const world = new JavaWorld();
  const biomes: Record<string, number> = {};
  const chunks = new Map<string, StoredSpec>();
  for (const { key, spec, more } of fixtureChunks()) {
    const [k, value] = stored(key[0], key[1], spec, more);
    chunks.set(k, value);
    if (spec.status !== 'minecraft:noise') addBiomes(biomes, spec);
  }
  world.addChunks(`${OVER}/region`, chunks);
  world.addChunks(
    `${HELL}/region`,
    new Map([
      stored(0, 0, {
        blockEntities: ['minecraft:mob_spawner'],
        sections: [
          { y: 0, palette: ['minecraft:netherrack'], biomes: ['minecraft:nether_wastes'] },
        ],
      }),
    ]),
  );
  world.addChunks(
    `${OVER}/entities`,
    new Map<string, StoredSpec>([
      [
        '0,0',
        {
          nbt: entityChunkBytes([
            { id: 'minecraft:cow' },
            { id: 'minecraft:cow' },
            {
              id: 'minecraft:horse',
              passengers: [{ id: 'minecraft:zombie', passengers: [{ id: 'minecraft:chicken' }] }],
            },
            { id: 'minecraft:painting' },
          ]),
        },
      ],
      ['1,0', { nbt: entityChunkBytes([{ id: 'minecraft:item_frame' }]), compression: 'gzip' }],
    ]),
  );
  world.addChunks(
    `${HELL}/entities`,
    new Map([['0,0', { nbt: entityChunkBytes([{ id: 'minecraft:strider' }]) }]]),
  );
  return { world, biomes };
}

describe('countJavaWorld', () => {
  it('gives the numbers of a count that builds every tag', async () => {
    const { world, biomes } = fixtureWorld();
    const facts = countFacts();
    const counts = await counted(world, facts);
    for (const [id, folder] of [
      [OVERWORLD, OVER],
      [NETHER, HELL],
    ] as const) {
      const tree = await treeCount(world, `${folder}/region`, `${folder}/entities`, facts);
      const got = dimension(counts, id);
      expect(got.chunks).toBe(tree.chunks);
      expect(got.unfinishedChunks).toBe(tree.unfinishedChunks);
      expect(got.blocks).toEqual(tree.blocks);
      expect(got.blockEntities).toEqual(tree.blockEntities);
      expect(got.entities).toEqual(tree.entities);
      expect(got.comparedChunks).toBe(tree.chunks);
      expect(got.unreadChunks).toBe(0);
    }
    const overworld = dimension(counts, OVERWORLD);
    expect(overworld.chunks).toBe(7);
    expect(overworld.unfinishedChunks).toBe(1);
    // Air, cave air and void air are one name; states are not names.
    expect(Object.keys(overworld.blocks)).toEqual([
      'minecraft:air',
      'minecraft:bedrock',
      'minecraft:chest',
      'minecraft:deepslate',
      'minecraft:dirt',
      'minecraft:grass_block',
      'minecraft:oak_stairs',
      'minecraft:stone',
    ]);
    expect(overworld.blocks['minecraft:oak_stairs']).toBe(6 * 16);
    expect(overworld.blockEntities).toEqual({ 'minecraft:chest': 2, 'minecraft:sign': 1 });
    expect(overworld.entities).toEqual({
      'minecraft:chicken': 1,
      'minecraft:cow': 2,
      'minecraft:horse': 1,
      'minecraft:item_frame': 1,
      'minecraft:painting': 1,
      'minecraft:zombie': 1,
    });
    // Biomes against the fixture's own model, in block positions for both storages.
    expect(overworld.biomes).toEqual(
      Object.fromEntries(Object.entries(biomes).sort(([a], [b]) => (a < b ? -1 : 1))),
    );
    expect(overworld.biomes['minecraft:ice_spikes']).toBe(1366 + 1365);
    expect(overworld.structureStarts).toBe(1);
    expect(dimension(counts, END)).toMatchObject({ chunks: 0, blocks: {}, entities: {} });
    expect(counts.sampled).toBeNull();
    expect(counts.edition).toBe('java');
  });

  it('reads a biome storage the facts did not name by the length of its data', async () => {
    const { world, biomes } = fixtureWorld();
    const counts = await counted(world, countFacts({ biomeStorage: 'blocks' }));
    expect(dimension(counts, OVERWORLD).biomes).toEqual(
      Object.fromEntries(Object.entries(biomes).sort(([a], [b]) => (a < b ? -1 : 1))),
    );
  });

  it('takes the status under the first of the keys a chunk has', async () => {
    const world = new JavaWorld();
    const nbt = chunkBytes(0, 0, {
      statusKey: 'status',
      status: 'minecraft:noise',
      sections: land(),
    });
    world.addChunks(`${OVER}/region`, new Map([['0,0', { nbt }]]));
    expect(dimension(await counted(world), OVERWORLD)).toMatchObject({
      chunks: 0,
      unfinishedChunks: 1,
    });
    // A reader that only knows the other key takes the chunk for a finished one.
    const blind = await counted(world, countFacts({ statusKeys: ['Status'] }));
    expect(dimension(blind, OVERWORLD)).toMatchObject({ chunks: 1, unfinishedChunks: 0 });
  });

  it('counts a chunk it cannot read as a chunk and leaves its blocks out', async () => {
    const world = new JavaWorld();
    const good = chunkBytes(0, 0, { sections: land() });
    const damaged = good.slice(0, good.length - 40);
    world.addChunks(
      `${OVER}/region`,
      new Map<string, StoredSpec>([
        ['0,0', { nbt: good }],
        ['1,0', { nbt: chunkBytes(1, 0, { oldLayout: true, sections: land() }) }],
        ['2,0', { nbt: chunkBytes(2, 0, { sections: land() }), compression: 'lz4' }],
        ['3,0', { nbt: damaged }],
        [
          '4,0',
          {
            nbt: chunkBytes(4, 0, { sections: land(), blockEntities: ['minecraft:bell'] }),
            external: true,
          },
        ],
        ['5,0', { nbt: chunkBytes(5, 0, { oldLayout: true, status: 'empty', sections: land() }) }],
      ]),
    );
    const one = dimension(await counted(world), OVERWORLD);
    expect(one).toMatchObject({
      chunks: 5,
      unfinishedChunks: 1,
      unreadChunks: 3,
      comparedChunks: 5,
    });
    // The good chunk and the one kept outside the region file.
    expect(one.blocks['minecraft:bedrock']).toBe(2 * 256);
    expect(one.blockEntities).toEqual({ 'minecraft:bell': 1 });
  });

  it('uses the older folders when the world has no newer ones, never a folder outside it', async () => {
    const world = new JavaWorld();
    world.addChunks('region', new Map([stored(0, 0, { sections: land() })]));
    world.addChunks(
      'DIM-1/region',
      new Map([stored(0, 0, { sections: land() }), stored(1, 0, { sections: land() })]),
    );
    world.addChunks(
      'entities',
      new Map([['0,0', { nbt: entityChunkBytes([{ id: 'minecraft:pig' }]) }]]),
    );
    const counts = await counted(world);
    expect(dimension(counts, OVERWORLD)).toMatchObject({
      chunks: 1,
      entities: { 'minecraft:pig': 1 },
    });
    expect(dimension(counts, NETHER).chunks).toBe(2);
    expect(dimension(counts, END).chunks).toBe(0);
  });

  it('counts players, maps and what is never carried', async () => {
    const { world } = fixtureWorld();
    expect(await counted(world)).toMatchObject({
      players: 0,
      maps: 0,
      has: { datapacks: false, scoreboard: false, structureStarts: true },
    });
    world
      .set('players/data/0a0b0c0d-0000-4000-8000-000000000001.dat')
      .set('players/data/0a0b0c0d-0000-4000-8000-000000000002.dat')
      .set('players/data/0a0b0c0d-0000-4000-8000-000000000002.dat_old')
      .set('playerdata/0a0b0c0d-0000-4000-8000-000000000002.dat')
      .set('data/minecraft/maps/0.dat')
      .set('data/minecraft/maps/last_id.dat')
      .set('data/map_7.dat')
      .set('data/raids.dat')
      .set('data/minecraft/scoreboard.dat', scoreboardDat(0))
      .set('datapacks/my_pack/pack.mcmeta');
    expect(await counted(world)).toMatchObject({
      players: 2,
      maps: 2,
      has: { datapacks: true, scoreboard: false },
    });
    world.set('data/scoreboard.dat', scoreboardDat(2));
    expect((await counted(world)).has.scoreboard).toBe(true);
    // A scoreboard file that cannot be read may hold one.
    world.files.delete('data/scoreboard.dat');
    world.set('data/minecraft/scoreboard.dat', Uint8Array.of(0x1f, 0x8b, 1, 2, 3));
    expect((await counted(world)).has.scoreboard).toBe(true);
  });

  it('counts blocks at the positions given and chunks over the whole world', async () => {
    const { world } = fixtureWorld();
    const all = await counted(world);
    const some = await counted(world, countFacts(), {
      positions: [
        { dimension: OVERWORLD, x: 1, z: 0 },
        { dimension: OVERWORLD, x: 3, z: 0 },
        { dimension: OVERWORLD, x: 99, z: 99 },
        { dimension: NETHER, x: 0, z: 0 },
      ],
    });
    const overworld = dimension(some, OVERWORLD);
    expect(overworld.chunks).toBe(7);
    expect(overworld.unfinishedChunks).toBe(1);
    expect(overworld.comparedChunks).toBe(1);
    expect(overworld.blocks['minecraft:bedrock']).toBe(256);
    expect(overworld.blockEntities).toEqual({});
    expect(overworld.entities).toEqual(dimension(all, OVERWORLD).entities);
    expect(overworld.structureStarts).toBe(1);
    expect(dimension(some, NETHER).blocks).toEqual(dimension(all, NETHER).blocks);
    expect(some.sampled).toEqual({ chunks: 2, of: 8 });
  });

  it('samples by itself above the limit and names the positions for the other side', async () => {
    const { world } = fixtureWorld();
    const within = await countJavaWorld(world, countFacts(), { sample: { limit: 8, size: 3 } });
    expect(within).toMatchObject({ ok: true, positions: null, counts: { sampled: null } });
    const over = await countJavaWorld(world, countFacts(), { sample: { limit: 7, size: 3 } });
    if (!over.ok) throw new Error(over.code);
    // The sorted list (dimension, x, z) of the 8 finished chunks, every 8/3-th of it.
    expect(over.positions).toEqual([
      { dimension: OVERWORLD, x: -1, z: 40 },
      { dimension: OVERWORLD, x: 1, z: 0 },
      { dimension: OVERWORLD, x: 5, z: 0 },
    ]);
    expect(over.counts.sampled).toEqual({ chunks: 3, of: 8 });
    const overworld = dimension(over.counts, OVERWORLD);
    expect(overworld).toMatchObject({ chunks: 7, unfinishedChunks: 1, comparedChunks: 3 });
    expect(overworld.blocks['minecraft:bedrock']).toBe(3 * 256);
    expect(dimension(over.counts, NETHER)).toMatchObject({
      chunks: 1,
      comparedChunks: 0,
      blocks: {},
    });
    // The same positions read on their own give the same blocks.
    const again = await counted(world, countFacts(), { positions: over.positions ?? [] });
    expect(dimension(again, OVERWORLD).blocks).toEqual(overworld.blocks);
    expect(dimension(again, OVERWORLD).biomes).toEqual(overworld.biomes);
  });

  it('stops on the signal and says so, and says when a file cannot be read', async () => {
    const { world } = fixtureWorld();
    const signal = { aborted: false };
    const stopped = await countJavaWorld(world, countFacts(), {
      signal,
      onProgress: () => {
        signal.aborted = true;
      },
    });
    expect(stopped).toMatchObject({ ok: false, code: 'cancelled' });
    world.broken.add(`${OVER}/region/r.0.0.mca`);
    expect(await countJavaWorld(world, countFacts())).toMatchObject({
      ok: false,
      code: 'read-failed',
    });
  });

  it('reports progress a region file at a time and only reads', async () => {
    const { world } = fixtureWorld();
    const before = new Map([...world.files].map(([path, bytes]) => [path, bytes.slice()]));
    const seen: { chunks: number; files: number; totalFiles: number }[] = [];
    await counted(world, countFacts(), { onProgress: (progress) => seen.push({ ...progress }) });
    expect(seen).toEqual([
      { chunks: 1, files: 1, totalFiles: 3 },
      { chunks: 8, files: 2, totalFiles: 3 },
      { chunks: 9, files: 3, totalFiles: 3 },
    ]);
    expect([...world.files]).toEqual([...before]);
  });

  it('reads a world folder through an install file system', async () => {
    const fs = new MemoryInstallFileSystem();
    const { world } = fixtureWorld();
    for (const [path, bytes] of world.files) fs.seed(`/saves/Old Town/${path}`, bytes);
    fs.seed('/saves/Old Town/datapacks/pack/pack.mcmeta', '{}');
    const result = await countJavaWorld(javaWorldFiles(fs, '/saves/Old Town/'), countFacts());
    if (!result.ok) throw new Error(result.code);
    expect(result.counts.dimensions).toEqual((await counted(world)).dimensions);
    expect(result.counts.has.datapacks).toBe(true);
    expect(fs.log).toEqual([]);
  });

  it('never builds a tag tree: no tag library in the counter or in what it loads', () => {
    const seen = new Set<string>();
    const visit = (path: string): void => {
      if (seen.has(path)) return;
      seen.add(path);
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      expect(source, path).not.toMatch(/from 'deepslate|import\('deepslate/);
      // What the file loads when it runs: every import that is not of types alone.
      for (const match of source.matchAll(/^import (?!type )[^;]*? from '(\.[^']+)';/gms)) {
        visit(new URL(`${match[1]}.ts`, new URL(path, import.meta.url)).href);
      }
    };
    visit('../../src/convert/count-java.ts');
    expect([...seen].map((path) => path.slice(path.lastIndexOf('/src/')))).toEqual([
      '/src/convert/count-java.ts',
      '/src/world/nbt-bytes.ts',
      '/src/world/region.ts',
      '/src/world/lz4.ts',
      '/src/convert/counts.ts',
    ]);
  });

  it('counts 10,000 chunks a converter wrote, light arrays and all', async () => {
    // One chunk as a converter's result has it: 24 sections, two zero-filled light arrays each.
    const sections = land();
    for (let y = -2; y <= 19; y += 1) {
      if (y === 3 || y === 4) continue;
      sections.push(
        y < 3
          ? {
              y,
              palette: [
                'minecraft:stone',
                'minecraft:granite',
                'minecraft:iron_ore',
                'minecraft:water',
                'minecraft:gravel',
              ],
              blocks: (x, by, z) => (x * 7 + by * 3 + z) % 5,
              biomes: ['minecraft:plains', 'minecraft:forest'],
              biomeAt: (i) => i % 2,
            }
          : { y, palette: ['minecraft:air'], biomes: ['minecraft:plains'] },
      );
    }
    const spec: ChunkSpec = { light: true, blockEntities: ['minecraft:chest'], sections };
    const nbt = chunkBytes(0, 0, spec);
    // The same stored bytes at every place of a region file; ten region files of 1,000 chunks.
    const chunks = new Map<string, StoredSpec>();
    for (let i = 0; i < 1000; i += 1) chunks.set(`${i % 32},${i >> 5}`, { nbt });
    const { region } = buildRegion(chunks);
    const world = new JavaWorld();
    for (let i = 0; i < 10; i += 1) world.set(`${OVER}/region/r.${i}.0.mca`, region);
    const inflate: Inflate = (data, format) =>
      format === 'gzip' ? gunzipSync(data) : inflateSync(data);
    const began = performance.now();
    const counts = await counted(world, countFacts(), { inflate });
    const seconds = (performance.now() - began) / 1000;
    const overworld = dimension(counts, OVERWORLD);
    expect(overworld.chunks).toBe(10_000);
    expect(overworld.blocks['minecraft:bedrock']).toBe(10_000 * 256);
    expect(overworld.blockEntities).toEqual({ 'minecraft:chest': 10_000 });
    expect(overworld.biomes['minecraft:forest']).toBe(10_000 * 5 * 2048);
    // Reported, not a bar: the machine a test runs on is not ours to time.
    console.info(
      `countJavaWorld: 10,000 chunks of ${nbt.length} bytes in ${seconds.toFixed(2)} s, ${Math.round(10_000 / seconds)} chunks a second`,
    );
  }, 120_000);
});
