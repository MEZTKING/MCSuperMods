import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import type { BedrockBlockState, ConversionFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BLOCK_ENTITY_KINDS,
  BLOCK_ENTITY_STATES_NOT_CARRIED,
} from '../../packages/targets/mc-26.3/src/conversion-facts/block-entity-kinds.ts';
import { MEASURED as MEASURED_26_3 } from '../../packages/targets/mc-26.3/src/conversion-facts/tables/measured.generated.ts';
import {
  bedrockTableKey,
  type PackedBlockTables,
  unpackBlockTables,
} from '../../packages/targets/mc-26.3/src/conversion-facts/tables/unpack.ts';
import type { BlockList } from '../measure-building-facts/states.ts';
import { biomeDifferences, measuredPath, parseArgs, perTarget, tablesPath } from './cli.ts';
import { deriveRows } from './derive.ts';
import { deflatedBase64, packTables, ruleOf, type TableRow, tablesModule } from './encode.ts';
import { layoutFacts, type Measured, type MeasuredRow, runFacts } from './measure.ts';
import { biomeCell, minimalState, places, plan, statesOf } from './plan.ts';
import { type Candidate, candidates, sameAsRows, summarise } from './report.ts';

const BLOCKS: BlockList = {
  air: [{}, {}],
  banner_blue: [{}, {}],
  banner_red: [{}, {}],
  lamp: [{ lit: ['true', 'false'] }, { lit: 'false' }],
  slab: [
    { type: ['top', 'bottom'], wet: ['true', 'false'] },
    { type: 'bottom', wet: 'false' },
  ],
  vine: [{ age: ['0', '1'] }, { age: '0' }],
  vine_plant: [{}, {}],
};

const WATER = { name: 'minecraft:water', states: [['liquid_depth', 'int', 0]] } as const;
const block = (
  name: string,
  states: BedrockBlockState['states'] = [],
  wet = false,
): BedrockBlockState => ({ name: `minecraft:${name}`, states, ...(wet ? { layer2: WATER } : {}) });

/** What a converter might make of {@link BLOCKS}, in the order of `places`. */
const ROWS: MeasuredRow[] = [
  { java: 'minecraft:air', bedrock: block('air'), back: 'minecraft:air' },
  // Two Java blocks on one Bedrock state: the block entity's colour decides.
  {
    java: 'minecraft:banner_blue',
    bedrock: block('banner'),
    back: 'minecraft:banner_blue',
    blockEntity: { id: 'Banner', Base: 4, x: 0, y: 0, z: 0 },
  },
  {
    java: 'minecraft:banner_red',
    bedrock: block('banner'),
    back: 'minecraft:banner_red',
    blockEntity: { id: 'Banner', Base: 1, x: 2, y: 0, z: 0 },
  },
  // Another Bedrock block for one value of a property.
  {
    java: 'minecraft:lamp[lit=true]',
    bedrock: block('lit_lamp'),
    back: 'minecraft:lamp[lit=true]',
  },
  { java: 'minecraft:lamp', bedrock: block('lamp'), back: 'minecraft:lamp' },
  // A typed state from one property and the second layer from the other.
  {
    java: 'minecraft:slab[type=top,wet=true]',
    bedrock: block('slab', [['top_bit', 'byte', 1]], true),
    back: 'minecraft:slab[type=top,wet=true]',
  },
  {
    java: 'minecraft:slab[type=top]',
    bedrock: block('slab', [['top_bit', 'byte', 1]]),
    back: 'minecraft:slab[type=top]',
  },
  {
    java: 'minecraft:slab[wet=true]',
    bedrock: block('slab', [['top_bit', 'byte', 0]], true),
    back: 'minecraft:slab[wet=true]',
  },
  {
    java: 'minecraft:slab',
    bedrock: block('slab', [['top_bit', 'byte', 0]]),
    back: 'minecraft:slab',
  },
  // A property lost on the way back, and another block coming back.
  {
    java: 'minecraft:vine',
    bedrock: block('vine', [['kind', 'string', 'tip']]),
    back: 'minecraft:vine_plant',
  },
  {
    java: 'minecraft:vine[age=1]',
    bedrock: block('vine', [['kind', 'string', 'tip']]),
    back: 'minecraft:vine_plant',
  },
  {
    java: 'minecraft:vine_plant',
    bedrock: block('vine', [['kind', 'string', 'body']]),
    back: 'minecraft:vine_plant',
  },
];

describe('the plan', () => {
  it('lists every state with the last property changing fastest', () => {
    expect(statesOf({ b: ['1', '2'], a: ['x', 'y'] })).toEqual([
      { a: 'x', b: '1' },
      { a: 'x', b: '2' },
      { a: 'y', b: '1' },
      { a: 'y', b: '2' },
    ]);
    expect(statesOf({})).toEqual([{}]);
    expect(
      minimalState(
        'minecraft:slab',
        { type: 'top', wet: 'false' },
        { type: 'bottom', wet: 'false' },
      ),
    ).toBe('minecraft:slab[type=top]');
  });

  it('gives every state a place of its own with a free block between', () => {
    const placed = places(BLOCKS);
    expect(placed.map((place) => place.state)).toEqual(ROWS.map((row) => row.java));
    expect(placed[5]).toMatchObject({
      full: 'minecraft:slab[type=top,wet=true]',
      x: 10,
      y: 200,
      z: 0,
    });
    expect(new Set(placed.map(({ x, y, z }) => `${x},${y},${z}`)).size).toBe(placed.length);
    expect(placed.every(({ x, z }) => x % 2 === 0 && z % 2 === 0)).toBe(true);
  });

  it('places by strict setblock under a frozen game and fills a cell a biome', () => {
    const built = plan(places(BLOCKS), ['minecraft:plains', 'minecraft:desert']);
    expect(built.setup).toEqual([
      'gamerule random_tick_speed 0',
      'forceload add 0 0 95 103',
      'tick freeze',
    ]);
    expect(Object.keys(built.functions)).toEqual(['place_0']);
    expect(built.functions.place_0?.split('\n')[3]).toBe(
      'setblock 6 200 0 minecraft:lamp[lit=true] strict',
    );
    expect(built.biomeCommands[1]).toBe('fillbiome 4 200 100 7 203 103 minecraft:desert');
    expect(biomeCell(25)).toEqual({ x: 4, y: 200, z: 104 });
  });
});

describe('the packed tables', () => {
  it('finds the fewest properties that decide a value', () => {
    expect(ruleOf(['a', 'a', 'a', 'a'], [2, 2])).toBe('a');
    // Decided by the second property alone, then by the first alone.
    expect(ruleOf([1, 0, 1, 0], [2, 2])).toEqual([2, 1, 0]);
    expect(ruleOf(['x', 'x', null, null], [2, 2])).toEqual([1, 'x', null]);
    // Only both together decide.
    expect(ruleOf([0, 1, 1, 0], [2, 2])).toEqual([3, 0, 1, 1, 0]);
  });

  it('unpack to exactly the rows they were packed from', () => {
    const packed = packTables(BLOCKS, ROWS);
    const tables = unpackBlockTables(packed);
    expect(sameAsRows(tables, ROWS)).toEqual([]);
    expect(tables.toBedrock['minecraft:slab[type=top,wet=true]']).toEqual({
      name: 'minecraft:slab',
      states: [['top_bit', 'byte', 1]],
      layer2: WATER,
    });
    expect(tables.toJava['minecraft:slab[top_bit=1]+minecraft:water[liquid_depth=0]']).toBe(
      'minecraft:slab[type=top,wet=true]',
    );
    expect(tables.toJava['minecraft:vine[kind=tip]']).toBe('minecraft:vine_plant');
    expect(tables.back['minecraft:vine[age=1]']).toBe('minecraft:vine_plant');
    // Blocks of one shape share their rules; a state's type is said once.
    expect(packed.types).toEqual({ kind: 's', liquid_depth: 'i', top_bit: 'b' });
    expect(packed.blocks.find(([name]) => name === 'lamp')).toEqual([
      'lamp',
      expect.any(Number),
      [1, 'lit_lamp', 'lamp'],
      0,
    ]);
    expect(packed.blocks[1]?.[1]).toBe(packed.blocks[2]?.[1]);
  });

  it('takes the answer nearest the defaults, the first among equals, for a shared Bedrock state', () => {
    const tables = unpackBlockTables(packTables(BLOCKS, ROWS));
    expect(tables.toJava['minecraft:banner']).toBe('minecraft:banner_blue');
    const rows = ROWS.map((row) =>
      row.java === 'minecraft:lamp[lit=true]' ? { ...row, bedrock: block('lamp') } : row,
    );
    expect(unpackBlockTables(packTables(BLOCKS, rows)).toJava['minecraft:lamp']).toBe(
      'minecraft:lamp',
    );
  });

  it('notices a pack that says something else', () => {
    const tables = unpackBlockTables(packTables(BLOCKS, ROWS));
    const rows = ROWS.map((row) =>
      row.java === 'minecraft:lamp' ? { ...row, back: 'minecraft:air' } : row,
    );
    expect(sameAsRows(tables, rows)).toEqual([
      'minecraft:lamp on the way back',
      'minecraft:lamp to Java',
    ]);
  });

  it('refuses rows that are not every state in order, and a state stored as two types', () => {
    expect(() => packTables(BLOCKS, ROWS.slice(1))).toThrow(/every state of air/);
    const rows = ROWS.map((row) =>
      row.java === 'minecraft:slab'
        ? { ...row, bedrock: block('slab', [['top_bit', 'int', 0]]) }
        : row,
    );
    expect(() => packTables(BLOCKS, rows)).toThrow(/top_bit is stored as b and as i/);
  });

  it('writes the same module for the same rows', () => {
    const packed = packTables(BLOCKS, ROWS);
    const text = tablesModule('mc-1.0', '1.0', 'a note.', packed);
    expect(text).toBe(tablesModule('mc-1.0', '1.0', 'a note.', packTables(BLOCKS, [...ROWS])));
    expect(text).toContain(' * The block tables of mc-1.0 (Minecraft 1.0) between');
    expect(text).toContain("version's, a note. Packed");
    for (const line of text.split('\n').filter((line) => line.startsWith(' *'))) {
      expect(line.length).toBeLessThanOrEqual(96);
    }
    const base64 = /'([^']+)';\n$/.exec(text)?.[1] as string;
    expect(base64).toBe(deflatedBase64(packed));
    expect(JSON.parse(inflateRawSync(Buffer.from(base64, 'base64')).toString('utf8'))).toEqual(
      packed,
    );
  });
});

describe('a target the converter has no format for', () => {
  const NEWER: BlockList = {
    ...BLOCKS,
    lamp: [
      { lit: ['true', 'false'], tint: ['a', 'b'] },
      { lit: 'false', tint: 'a' },
    ],
    ice_slab: [
      { thaw: ['0', '1'], type: ['top', 'bottom'], wet: ['true', 'false'] },
      { thaw: '0', type: 'bottom', wet: 'false' },
    ],
  };

  it("takes a stand-in's rows and drops a property the format lacks", () => {
    const derived = deriveRows(BLOCKS, ROWS, NEWER, {
      'minecraft:ice_slab': { to: 'minecraft:slab', states: ['type', 'wet'] },
    });
    expect(derived.standIns).toEqual({ 'minecraft:ice_slab': { to: 'minecraft:slab', states: 8 } });
    expect(derived.droppedProperties).toEqual({ 'minecraft:lamp': 'tint' });
    const tables = unpackBlockTables(packTables(NEWER, derived.rows));
    expect(sameAsRows(tables, derived.rows)).toEqual([]);
    expect(tables.toBedrock['minecraft:ice_slab[thaw=1,type=top]']).toEqual(
      block('slab', [['top_bit', 'byte', 1]]),
    );
    expect(tables.back['minecraft:ice_slab[thaw=1,type=top]']).toBe('minecraft:slab[type=top]');
    expect(tables.toBedrock['minecraft:lamp[lit=true,tint=b]']).toEqual(block('lit_lamp'));
    expect(tables.back['minecraft:lamp[lit=true,tint=b]']).toBe('minecraft:lamp[lit=true]');
  });

  it('refuses a block with neither rows nor a stand-in', () => {
    expect(() => deriveRows(BLOCKS, ROWS, NEWER, {})).toThrow(/ice_slab .* has no stand-in/);
  });
});

describe('the numbers and the candidates', () => {
  const measured: Measured = {
    rows: ROWS,
    biomes: [
      { java: 'minecraft:plains', bedrock: 1, back: 'minecraft:plains' },
      { java: 'minecraft:desert', bedrock: 2, back: 'minecraft:desert' },
      { java: 'minecraft:the_void', bedrock: 1, back: 'minecraft:plains' },
    ],
  };

  it('counts what was measured', () => {
    expect(summarise(measured)).toMatchObject({
      javaStates: 12,
      javaBlocks: 7,
      bedrockStates: 10,
      bedrockBlocks: 6,
      withSecondLayer: 2,
      becameAir: { states: 0, blocks: '' },
      aloneOnTheirBedrockState: 8,
      bedrockStatesShared: 2,
      backSame: 10,
      backSameBlockOtherState: 0,
      backOtherBlock: { states: 2, blocks: 'minecraft:vine>minecraft:vine_plant' },
      blocksWithEveryStateBack: 6,
      bedrockStatesWithOneAnswer: 9,
      bedrockStatesWithSeveralAnswers: 1,
      bedrockValueTypes: { byte: 2, int: 1, string: 2 },
      biomes: { pairs: 2, sameAfterTheWayBack: 2, withoutBedrockBiome: 'minecraft:the_void' },
    });
  });

  it('finds the field of the block entity that decides', () => {
    expect(candidates(measured, BLOCKS)).toEqual({
      'minecraft:banner': {
        blockEntity: 'Banner',
        states: 1,
        decides: { block: { Base: { 1: 'minecraft:banner_red', 4: 'minecraft:banner_blue' } } },
      },
    });
  });

  it("holds the measured biomes against the target's facts", () => {
    const facts = {
      bedrock: {
        biomeIds: { 'minecraft:plains': 1, 'minecraft:desert': 2 },
        biomesWithoutId: ['minecraft:the_void'],
        fallbackBiome: { id: 1, java: 'minecraft:plains' },
      },
    } as unknown as ConversionFacts;
    expect(biomeDifferences(measured, facts)).toEqual([]);
    const other = {
      bedrock: { ...facts.bedrock, biomeIds: { 'minecraft:plains': 1, 'minecraft:desert': 3 } },
    };
    expect(biomeDifferences(measured, other as unknown as ConversionFacts)).toEqual([
      'minecraft:desert is 2, the facts say 3',
    ]);
  });
});

describe('the command line', () => {
  it('reads its options', () => {
    const options = parseArgs(['--target', 'mc-26.3', '--check', '--chunker', '/c.jar'], {
      JAVA_HOME: '/jdk',
    });
    expect(options).toMatchObject({
      targets: ['mc-26.3'],
      check: true,
      chunker: '/c.jar',
      keep: false,
    });
    expect(typeof options === 'object' && options.java.replaceAll('\\', '/')).toBe('/jdk/bin/java');
    expect(parseArgs(['--target', 'mc-0.0'], {})).toBe('no target mc-0.0');
    expect(parseArgs(['--what'], {})).toBe('unknown option --what');
    expect(parseArgs(['--work'], {})).toBe('--work needs a value');
  });

  it('names its files', () => {
    expect(perTarget('/tmp/dump.json', 'mc-1.0')).toBe('/tmp/dump.mc-1.0.json');
    expect(tablesPath('/r', 'mc-1.0').replaceAll('\\', '/')).toBe(
      '/r/packages/targets/mc-1.0/src/conversion-facts/tables/measured.generated.ts',
    );
    expect(measuredPath('/r').replaceAll('\\', '/')).toBe(
      '/r/tools/measure-bedrock-blocks/measured.json',
    );
  });
});

describe("the targets' facts as the reader and the runner take them", () => {
  it('maps the Bedrock layout and the console lines', async () => {
    const facts = await targetById('mc-26.3')?.target.loadConversionFacts?.();
    if (facts === undefined) throw new Error('no conversion facts');
    const layout = layoutFacts(facts.bedrock);
    expect(layout.subChunkVersions).toEqual({ indexed: 9, layered: 8, single: 1 });
    expect(layout.dimensions[0]).toEqual({ id: 0, minSubChunk: -4, subChunks: 24 });
    expect(layout.chunkTags.subChunk).toBe(facts.bedrock.tags.subChunk);
    expect(layout.knownChunkTags).toContain(facts.bedrock.tags.data3d);
    const run = runFacts(facts);
    expect(new RegExp(run.console.progress as string).exec('62.40%')?.[1]).toBe('62.40');
    expect(run.exit.done).toBe(0);
  });
});

describe('the committed files', () => {
  const root = new URL('../../', import.meta.url);
  const text = (path: string): Promise<string> => readFile(new URL(path, root), 'utf8');
  const facts = (id: string): string => `packages/targets/${id}/src/conversion-facts/`;
  let numbers: Record<string, { candidates?: Record<string, Candidate> }>;
  let packed: PackedBlockTables;
  let blocks: Record<string, BlockList>;

  beforeAll(async () => {
    numbers = JSON.parse(await text('tools/measure-bedrock-blocks/measured.json'));
    packed = JSON.parse(inflateRawSync(Buffer.from(MEASURED_26_3, 'base64')).toString('utf8'));
    blocks = {};
    for (const id of ['mc-26.3', 'mc-26.4']) {
      blocks[id] = JSON.parse(await text(`packages/targets/${id}/vendor/mcmeta/blocks.json`));
    }
  });

  /** The measured target's rows back out of its committed tables. */
  function rows(): TableRow[] {
    const tables = unpackBlockTables(packed);
    return places(blocks['mc-26.3'] as BlockList).map(({ state }) => ({
      java: state,
      bedrock: tables.toBedrock[state] as BedrockBlockState,
      back: tables.back[state] as string,
    }));
  }

  it('are the same in both targets where a target may not import the other', async () => {
    for (const file of ['block-entity-kinds.ts', 'tables/index.ts', 'tables/unpack.ts']) {
      expect(await text(facts('mc-26.4') + file)).toBe(await text(facts('mc-26.3') + file));
    }
  });

  it('pack again to the same bytes, and the derived target follows from the measured one', async () => {
    const measured = rows();
    expect(deflatedBase64(packTables(blocks['mc-26.3'] as BlockList, measured))).toBe(
      MEASURED_26_3,
    );
    const newer = await targetById('mc-26.4')?.target.loadConversionFacts?.();
    if (newer === undefined) throw new Error('no conversion facts');
    const derived = deriveRows(
      blocks['mc-26.3'] as BlockList,
      measured,
      blocks['mc-26.4'] as BlockList,
      newer.standIns.blocks,
    );
    const committed = await text(`${facts('mc-26.4')}tables/measured.generated.ts`);
    expect(committed).toContain(
      `'${deflatedBase64(packTables(blocks['mc-26.4'] as BlockList, derived.rows))}'`,
    );
    expect(numbers['mc-26.4']).toEqual({
      from: 'mc-26.3',
      javaStates: derived.rows.length,
      standIns: derived.standIns,
      droppedProperties: derived.droppedProperties,
    });
  });

  it('are at most 260 KB together', async () => {
    let bytes = 0;
    for (const id of ['mc-26.3', 'mc-26.4']) {
      bytes += (await readFile(new URL(`${facts(id)}tables/measured.generated.ts`, root))).length;
    }
    expect(bytes).toBeLessThanOrEqual(260 * 1024);
  });

  it('have every candidate in the hand-written list, with the measured answers', () => {
    const found = numbers['mc-26.3']?.candidates ?? {};
    expect(Object.values(found).reduce((sum, candidate) => sum + candidate.states, 0)).toBe(246);
    const byKey = new Map<string, number>();
    for (const row of rows()) {
      const key = bedrockTableKey(row.bedrock);
      byKey.set(key, (byKey.get(key) ?? 0) + 1);
    }
    let carriedRows = 0;
    for (const [name, candidate] of Object.entries(found)) {
      for (const [what, byField] of Object.entries(candidate.decides)) {
        if (what === 'block') {
          const kind = BLOCK_ENTITY_KINDS.find((entry) => entry.blocks.includes(name));
          expect(kind?.id).toBe(candidate.blockEntity);
          expect(kind?.fields).toHaveLength(1);
          const answers = byField[kind?.fields[0] as string];
          expect(answers).toBeDefined();
          for (const [value, java] of Object.entries(answers ?? {})) {
            expect(kind?.java[`${name}|${value}`] ?? kind?.java[`*|${value}`]).toBe(java);
            carriedRows += 1;
          }
        } else {
          const kind = BLOCK_ENTITY_STATES_NOT_CARRIED.find(
            (entry) => entry.blocks.includes(name) && entry.property === what,
          );
          expect(kind?.id).toBe(candidate.blockEntity);
          expect(kind?.values).toEqual(byField[kind?.field as string]);
        }
      }
    }
    // The hand-written list has no row the measurement did not give.
    expect(BLOCK_ENTITY_KINDS.reduce((sum, kind) => sum + Object.keys(kind.java).length, 0)).toBe(
      carriedRows,
    );
    for (const kind of [...BLOCK_ENTITY_KINDS, ...BLOCK_ENTITY_STATES_NOT_CARRIED]) {
      expect(kind.blocks.filter((name) => found[name]?.blockEntity !== kind.id)).toEqual([]);
    }
  });
});
