import type { BedrockBlockTables, ConversionFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import type { BedrockWorldCounts } from '../../src/bedrock/count';
import type { JavaCountFacts } from '../../src/convert/count-java';
import {
  type BedrockCountTables,
  bedrockWorldCounts,
  blockNameTable,
  type ChunkPosition,
  NO_BLOCK_NAMES,
  sampleChunkPositions,
} from '../../src/convert/counts';
import type { ReportFacts } from '../../src/convert/report';
import { BEDROCK_TABLES, bedrockTown, NAMES, TABLES } from './report-fixtures';

describe('blockNameTable', () => {
  it('counts a Bedrock name under the one Java block all its states came back as', () => {
    expect(NAMES.toJava).toEqual({
      'minecraft:brick_block': 'minecraft:bricks',
      'minecraft:powered_repeater': 'minecraft:repeater',
      'minecraft:unpowered_repeater': 'minecraft:repeater',
    });
  });

  it('leaves a Bedrock name that came back as several Java blocks under its own name', () => {
    expect(NAMES.toJava['minecraft:kelp']).toBeUndefined();
    const split = blockNameTable({
      toBedrock: {},
      toJava: {
        'minecraft:stone_slab[type=a]': 'minecraft:smooth_stone_slab',
        'minecraft:stone_slab[type=b]': 'minecraft:sandstone_slab',
      },
    });
    expect(split.toJava).toEqual({});
  });

  it('names the Bedrock blocks each Java block becomes', () => {
    expect(NAMES.toBedrock['minecraft:repeater']).toEqual([
      'minecraft:powered_repeater',
      'minecraft:unpowered_repeater',
    ]);
    expect(NAMES.toBedrock['minecraft:kelp_plant']).toEqual(['minecraft:kelp']);
    expect(blockNameTable({ toBedrock: {}, toJava: {} })).toEqual(NO_BLOCK_NAMES);
    expect(Object.keys(TABLES.toBedrock).length).toBeGreaterThan(
      Object.keys(NAMES.toBedrock).length,
    );
  });
});

describe('sampleChunkPositions', () => {
  const at = (dimension: string, x: number, z: number): ChunkPosition => ({ dimension, x, z });

  it('sorts and gives the whole list when it is no longer than the size', () => {
    const list = [at('b', 1, 0), at('a', 2, 5), at('a', 2, -1), at('a', -3, 9)];
    expect(sampleChunkPositions(list, 4)).toEqual([
      at('a', -3, 9),
      at('a', 2, -1),
      at('a', 2, 5),
      at('b', 1, 0),
    ]);
    expect(list[0]).toEqual(at('b', 1, 0));
  });

  it('takes positions by a fixed step, the same ones whatever the order given', () => {
    const list: ChunkPosition[] = [];
    for (let x = 0; x < 10; x += 1) list.push(at('a', x, 0));
    const picked = sampleChunkPositions(list, 4);
    expect(picked.map((one) => one.x)).toEqual([0, 2, 5, 7]);
    expect(sampleChunkPositions([...list].reverse(), 4)).toEqual(picked);
  });
});

describe('bedrockWorldCounts', () => {
  it('turns a counted Bedrock world into the shared shape, by Java names', async () => {
    const counts = await bedrockTown(3);
    expect(counts.edition).toBe('bedrock');
    expect(counts.dimensions.map((one) => one.dimension)).toEqual([
      'minecraft:overworld',
      'minecraft:the_nether',
      'minecraft:the_end',
    ]);
    const [overworld] = counts.dimensions;
    expect(overworld).toMatchObject({ chunks: 2, comparedChunks: 2, unfinishedChunks: 0 });
    expect(overworld?.blocks['minecraft:bricks']).toBe(32);
    expect(overworld?.blocks['minecraft:repeater']).toBe(4);
    expect(overworld?.blocks['minecraft:brick_block']).toBeUndefined();
    expect(overworld?.bedrockNames).toEqual({
      'minecraft:bricks': { 'minecraft:brick_block': 32 },
      'minecraft:repeater': { 'minecraft:unpowered_repeater': 4 },
    });
    expect(overworld?.biomes).toEqual({ 'minecraft:plains': 2 * 24 * 4096 });
    expect(overworld?.blockEntities).toEqual({ Chest: 2, ItemFrame: 1, Sign: 2 });
    expect(overworld?.entities).toEqual({ 'minecraft:cow': 3, 'minecraft:painting': 1 });
    expect(counts).toMatchObject({
      players: 1,
      maps: 1,
      sampled: null,
      has: { datapacks: false, scoreboard: false, structureStarts: false },
    });
  });

  const base: BedrockWorldCounts = {
    dimensions: [
      {
        dimension: 0,
        chunks: 5,
        unfinishedChunks: 1,
        subChunks: 9,
        ignoredSubChunks: 0,
        unreadSubChunks: 0,
        blocks: { 'minecraft:air': 7, 'minecraft:cave_air': 2, 'minecraft:brick_block': 3 },
        secondLayer: { 'minecraft:water': 4 },
        biomeBlocks: { '1': 100, '77': 5 },
        biomeColumns: { '4': 2 },
        blockEntities: { Chest: 1 },
        entities: {},
        chunkVersions: { '42': 6 },
      },
      {
        dimension: 7,
        chunks: 1,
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
      },
    ],
    players: { local: 1, others: 2, accounts: 5 },
    maps: 3,
    entitiesOutsideChunks: { 'minecraft:bat': 1 },
    digestIdsWithoutActor: 0,
    keys: { total: 0, chunkRecords: 0, actors: 0, text: {}, unknown: 0 },
    brokenRecords: 0,
    sampledChunks: null,
  };

  it('keeps what no table names, counts a column over the whole height and air as air', () => {
    const counts = bedrockWorldCounts(base, BEDROCK_TABLES, { scoreboard: true });
    const [overworld, other] = counts.dimensions;
    expect(overworld?.blocks).toEqual({ 'minecraft:air': 9, 'minecraft:bricks': 3 });
    expect(overworld?.secondLayer).toEqual({ 'minecraft:water': 4 });
    expect(overworld?.biomes).toEqual({
      'bedrock:biome_77': 5,
      'minecraft:forest': 2 * 24 * 16,
      'minecraft:plains': 100,
    });
    expect(other?.dimension).toBe('bedrock:dimension_7');
    expect(counts.players).toBe(3);
    expect(counts.otherEntities).toEqual({ 'minecraft:bat': 1 });
    expect(counts.has).toEqual({ datapacks: false, scoreboard: true, structureStarts: false });
    // Without a name table every block keeps its Bedrock name.
    const { names: _names, ...unnamed } = BEDROCK_TABLES;
    const plain = bedrockWorldCounts(base, unnamed);
    expect(plain.dimensions[0]?.blocks).toEqual({ 'minecraft:air': 9, 'minecraft:brick_block': 3 });
    expect(plain.dimensions[0]?.bedrockNames).toEqual({});
  });

  it('says over how many chunks a sample was counted', () => {
    const counts = bedrockWorldCounts({ ...base, sampledChunks: 4 }, BEDROCK_TABLES);
    expect(counts.sampled).toEqual({ chunks: 4, of: 6 });
  });
});

describe('the facts of a target', () => {
  // Checked by the compiler: a target's conversion facts give each argument as they are.
  it('fit the counters and the report without a table between', () => {
    const fit = (
      facts: ConversionFacts,
      tables: BedrockBlockTables,
      dimensions: JavaCountFacts['dimensions'],
    ): [JavaCountFacts, BedrockCountTables, ReportFacts] => {
      const names = blockNameTable(tables);
      return [
        {
          statusKeys: [facts.save.statusKey],
          skippedStatuses: facts.run.skippedStatuses,
          biomeStorage: facts.save.biomeStorage,
          countedAsAir: facts.leftOut.countedAsAir,
          dimensions,
        },
        {
          overworld: 'minecraft:overworld',
          dimensions: facts.bedrock.dimensions,
          sections: facts.bedrock.sections,
          biomeIds: facts.bedrock.biomeIds,
          names,
          countedAsAir: facts.leftOut.countedAsAir,
        },
        {
          leftOut: facts.leftOut,
          standIns: facts.standIns,
          biomesWithoutId: facts.bedrock.biomesWithoutId,
          fallbackBiome: facts.bedrock.fallbackBiome.java,
          names,
        },
      ];
    };
    expect(typeof fit).toBe('function');
  });
});
