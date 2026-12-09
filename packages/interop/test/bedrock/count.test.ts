import { describe, expect, it } from 'vitest';
import {
  type BedrockDimensionCounts,
  type BedrockWorldCounts,
  countBedrockWorld,
} from '../../src/bedrock/count';
import { TEST_FACTS } from './facts';
import {
  converterWorld,
  FIXTURES,
  type Fixture,
  gameWorld,
  type ModelChunk,
  olderWorld,
} from './fixtures';
import { openDb, openFolder, refusal, value } from './helpers';
import { buildDb, liveView } from './leveldb-writer';
import { block, encodeSubChunk, WorldWrites } from './world-writer';

const AIR = 'minecraft:air';

function bump(tally: Record<string, number>, key: string, by = 1): void {
  tally[key] = (tally[key] ?? 0) + by;
}

function sorted(tally: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(tally).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function finished(model: ModelChunk): boolean {
  return model.finalizedState === null || model.finalizedState >= 2;
}

/** What the count should be, worked out from the models and from nothing the reader decoded. */
function expected(
  fixture: Fixture,
  options: { only?: (model: ModelChunk) => boolean; skipUnfinished?: boolean } = {},
): BedrockDimensionCounts[] {
  return TEST_FACTS.dimensions.map((dimension) => {
    const counts: BedrockDimensionCounts = {
      dimension: dimension.id,
      chunks: 0,
      unfinishedChunks: 0,
      subChunks: 0,
      ignoredSubChunks: 0,
      unreadSubChunks: 0,
      blocks: {},
      secondLayer: {},
      biomeBlocks: {},
      biomeColumns: {},
      blockEntities: {},
      entities: {},
      chunkVersions: {},
    };
    for (const model of fixture.chunks) {
      if (model.dimension !== dimension.id) continue;
      if (finished(model)) counts.chunks += 1;
      else counts.unfinishedChunks += 1;
      bump(counts.chunkVersions, String(model.version));
      if (!finished(model) && options.skipUnfinished === true) continue;
      for (const identifier of model.entities) bump(counts.entities, identifier);
      if (options.only !== undefined && !options.only(model)) continue;
      counts.subChunks += model.subChunks.size;
      counts.ignoredSubChunks += model.ignored;
      counts.unreadSubChunks += model.unread;
      for (const layers of model.subChunks.values()) {
        layers.forEach((layer, at) => {
          for (const index of layer.indices) {
            const name = layer.names[index] as string;
            if (at === 0) bump(counts.blocks, name);
            else if (name !== AIR) bump(counts.secondLayer, name);
          }
        });
      }
      for (const id of model.blockEntities) bump(counts.blockEntities, id);
    }
    if (options.only === undefined) {
      counts.biomeBlocks = fixture.expected.biomeBlocks[dimension.id] ?? {};
      counts.biomeColumns = fixture.expected.biomeColumns[dimension.id] ?? {};
    }
    for (const key of [
      'blocks',
      'secondLayer',
      'blockEntities',
      'entities',
      'chunkVersions',
    ] as const) {
      counts[key] = sorted(counts[key]);
    }
    return counts;
  });
}

async function countOf(fixture: Fixture): Promise<BedrockWorldCounts> {
  return value(await countBedrockWorld(await openDb(fixture.files), TEST_FACTS));
}

describe('bedrock/count', () => {
  for (const [name, build] of Object.entries(FIXTURES)) {
    it(`counts ${name} as it was meant, in one pass`, async () => {
      const fixture = build();
      const counts = await countOf(fixture);
      expect(counts.dimensions).toEqual(expected(fixture));
      expect(counts.keys.text).toEqual(sorted(fixture.expected.text));
      expect(counts.keys.unknown).toBe(fixture.expected.unknownKeys);
      expect(counts.keys.total).toBe(liveView(fixture.writes).length);
      expect(counts.keys.total).toBe(
        counts.keys.chunkRecords +
          counts.keys.actors +
          counts.keys.unknown +
          Object.values(counts.keys.text).reduce((sum, n) => sum + n, 0) +
          // The digests are keys too, counted under nothing else.
          (name === 'a converter-like world' ? 3 : 0),
      );
      expect(counts.players).toEqual({
        local: fixture.expected.text['local-player'] ?? 0,
        others: fixture.expected.text.player ?? 0,
        accounts: fixture.expected.text.account ?? 0,
      });
      expect(counts.maps).toBe(fixture.expected.text.map ?? 0);
      expect(counts.entitiesOutsideChunks).toEqual(fixture.expected.entitiesOutsideChunks);
      expect(counts.digestIdsWithoutActor).toBe(fixture.expected.digestIdsWithoutActor);
      expect(counts.brokenRecords).toBe(0);
      expect(counts.sampledChunks).toBeNull();
    });
  }

  it('counts what a converter-like world holds, in numbers written out', async () => {
    const counts = await countOf(converterWorld());
    const [overworld, nether, end] = counts.dimensions;
    expect(overworld?.chunks).toBe(3);
    // 24 sub-chunks a chunk counted, the one above the build limit ignored.
    expect(overworld?.subChunks).toBe(72);
    expect(overworld?.ignoredSubChunks).toBe(3);
    expect(Object.values(overworld?.blocks ?? {}).reduce((sum, n) => sum + n, 0)).toBe(72 * 4096);
    expect(overworld?.blocks['minecraft:bedrock']).toBe(3 * 256);
    expect(overworld?.blocks['minecraft:deepslate']).toBe(3 * 15 * 256);
    expect(overworld?.blocks['minecraft:stone']).toBe(3 * (7 * 4096 - 4));
    expect(overworld?.blocks['minecraft:oak_stairs']).toBe(12);
    expect(overworld?.blocks['minecraft:grass_block']).toBe(3 * 256);
    expect(overworld?.blocks['minecraft:glass']).toBe(3);
    // The second layer apart, its air not counted.
    expect(overworld?.secondLayer).toEqual({ 'minecraft:water': 12 });
    expect(overworld?.blockEntities).toEqual({ Chest: 2, ItemFrame: 1 });
    expect(overworld?.entities).toEqual({ 'minecraft:cow': 1, 'minecraft:sheep': 1 });
    expect(overworld?.chunkVersions).toEqual({ '42': 3 });
    expect(nether?.chunks).toBe(1);
    expect(nether?.blocks).toEqual({ 'minecraft:netherrack': 16 * 4096 });
    expect(nether?.ignoredSubChunks).toBe(1);
    expect(nether?.entities).toEqual({ 'minecraft:piglin': 1 });
    expect(end?.blocks).toEqual({ 'minecraft:end_stone': 4 * 4096 });
    expect(counts.players).toEqual({ local: 1, others: 0, accounts: 0 });
    expect(counts.maps).toBe(2);
  });

  it('counts an unfinished chunk apart, an unread layout as unread, and no chunk without a version', async () => {
    const fixture = gameWorld();
    const counts = await countOf(fixture);
    const overworld = counts.dimensions[0];
    expect(overworld?.chunks).toBe(4);
    expect(overworld?.unfinishedChunks).toBe(1);
    expect(overworld?.unreadSubChunks).toBe(1);
    expect(overworld?.blocks['minecraft:glass']).toBeUndefined();
    expect(overworld?.blocks['minecraft:sandstone']).toBe(4096);
    expect(overworld?.blocks['minecraft:deepslate']).toBe(4096);
    expect(overworld?.secondLayer).toEqual({ 'minecraft:water': 1 });
    expect(overworld?.entities).toEqual({ 'minecraft:villager_v2': 1 });
    expect(counts.players).toEqual({ local: 1, others: 2, accounts: 1 });

    const skipping = value(
      await countBedrockWorld(await openDb(fixture.files), TEST_FACTS, { skipUnfinished: true }),
    );
    expect(skipping.dimensions).toEqual(expected(fixture, { skipUnfinished: true }));
    expect(skipping.dimensions[0]?.unfinishedChunks).toBe(1);
    expect((skipping.dimensions[0]?.blocks['minecraft:stone'] ?? 0) + 4096).toBe(
      overworld?.blocks['minecraft:stone'],
    );
  });

  it('counts an older tall world over its real sub-chunks', async () => {
    const counts = await countOf(olderWorld());
    const overworld = counts.dimensions[0];
    expect(overworld?.chunks).toBe(3);
    // 24 of the tall chunk (its 25th ignored), 2 of the legacy one, 5 of the short one.
    expect(overworld?.subChunks).toBe(31);
    expect(overworld?.ignoredSubChunks).toBe(1);
    expect(overworld?.chunkVersions).toEqual({ '22': 1, '37': 1, '39': 1 });
    expect(overworld?.entities).toEqual({ 'minecraft:pig': 2, 'minecraft:zombie': 1 });
    expect(overworld?.biomeColumns).toEqual({ '0': 86, '1': 85, '2': 341, '300': 256 });
    expect(overworld?.biomeBlocks).toEqual({});
  });

  it('counts blocks over the given positions only, and chunks and entities over the whole world', async () => {
    const fixture = converterWorld();
    const db = await openDb(fixture.files);
    const positions = [
      { dimension: 0, x: 0, z: 0 },
      { dimension: 1, x: 0, z: 0 },
      // Not a chunk of this world.
      { dimension: 0, x: 40, z: 40 },
    ];
    const counts = value(await countBedrockWorld(db, TEST_FACTS, { positions }));
    const only = (model: ModelChunk): boolean =>
      model.x === 0 && model.z === 0 && model.dimension !== 2;
    const want = expected(fixture, { only });
    const [overworld, nether, end] = counts.dimensions;
    expect({ ...overworld, biomeBlocks: {} }).toEqual(want[0]);
    expect({ ...nether, biomeBlocks: {} }).toEqual(want[1]);
    expect(end).toEqual(want[2]);
    expect(overworld?.chunks).toBe(3);
    expect(overworld?.subChunks).toBe(24);
    expect(overworld?.biomeBlocks).toEqual({ '1': 23 * 4096 + 2048, '4': 2048 });
    expect(end?.chunks).toBe(1);
    expect(end?.blocks).toEqual({});
    expect(counts.sampledChunks).toBe(2);
    expect(counts.maps).toBe(2);
  });

  it('counts a broken record as broken and carries on', async () => {
    const good = encodeSubChunk({
      version: 9,
      yIndex: 1,
      layers: [{ palette: [block('minecraft:stone')], indices: new Uint16Array(4096) }],
    });
    const w = new WorldWrites();
    w.chunk({
      x: 0,
      z: 0,
      version: 41,
      subChunks: { 0: good.subarray(0, 100), 1: good },
      records: { 49: Uint8Array.of(10, 0, 0, 8), 43: new Uint8Array(40) },
    });
    w.chunk({ x: 1, z: 0, version: 41, subChunks: { 0: good } });
    const counts = value(
      await countBedrockWorld(await openFolder(buildDb({ log: [w.writes] })), TEST_FACTS),
    );
    expect(counts.brokenRecords).toBe(3);
    expect(counts.dimensions[0]?.chunks).toBe(2);
    expect(counts.dimensions[0]?.blocks).toEqual({ 'minecraft:stone': 2 * 4096 });
  });

  it('refuses a world of runtime ids', async () => {
    const w = new WorldWrites().chunk({
      x: 0,
      z: 0,
      version: 41,
      subChunks: {
        0: encodeSubChunk({
          version: 9,
          yIndex: 0,
          layers: [
            { palette: [block('minecraft:stone')], indices: new Uint16Array(4096), runtime: true },
          ],
        }),
      },
    });
    const db = await openFolder(buildDb({ log: [w.writes] }));
    expect(refusal(await countBedrockWorld(db, TEST_FACTS))).toBe('runtime-ids');
  });

  it('says how far it is and stops when told to', async () => {
    const fixture = converterWorld();
    const progress: { keys: number; chunks: number }[] = [];
    value(
      await countBedrockWorld(await openDb(fixture.files), TEST_FACTS, {
        onProgress: (step) => progress.push({ ...step }),
      }),
    );
    expect(progress[progress.length - 1]).toEqual({
      keys: liveView(fixture.writes).length,
      chunks: 5,
    });
    const stopped = await countBedrockWorld(await openDb(fixture.files), TEST_FACTS, {
      signal: { aborted: true },
    });
    expect(refusal(stopped)).toBe('cancelled');
  });

  it('answers a refusal, not a throw, when the database breaks under it', async () => {
    const fixture = converterWorld();
    const table = [...fixture.files.keys()].find((path) => path.endsWith('.ldb')) as string;
    const damaged = (fixture.files.get(table) as Uint8Array).slice();
    damaged[20] = (damaged[20] as number) ^ 0xff;
    fixture.files.set(table, damaged);
    expect(refusal(await countBedrockWorld(await openDb(fixture.files), TEST_FACTS))).toBe(
      'checksum',
    );
  });
});
