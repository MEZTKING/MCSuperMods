import { readFile } from 'node:fs/promises';
import type { BedrockBlockState, BedrockBlockTables, ConversionFacts } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BLOCK_ENTITY_KINDS,
  BLOCK_ENTITY_STATES_NOT_CARRIED,
} from '../src/conversion-facts/block-entity-kinds';
import { MEASURED } from '../src/conversion-facts/tables/measured.generated';
import {
  bedrockTableKey,
  inflatePacked,
  type UnpackedBlockTables,
  unpackBlockTables,
} from '../src/conversion-facts/tables/unpack';
import { target, vendored } from '../src/index';

/** mcmeta's block list: `[properties, defaults]` by block id without its namespace. */
type BlockList = Record<string, [Record<string, string[]>, Record<string, string>]>;

let blocks: BlockList;
let facts: ConversionFacts;
/** The block list of the release the converter's newest Java format is for. */
let formatBlocks: BlockList;
let tables: BedrockBlockTables;
let unpacked: UnpackedBlockTables;
/** Every state of the target in the facts' form: properties at their default left out. */
let javaStates: Set<string>;
/**
 * The Java block ids behind each Bedrock block name, gathered once: looking them up by a pass over
 * every row for each name took over five seconds under parallel load (B1158, 2026-12-09).
 */
let javaIdsByBedrockName: Map<string, Set<string>>;
/** The rows of each Java block name, gathered once for the same reason. */
let rowsByJavaName: Map<string, [string, BedrockBlockState][]>;

function statesOf(id: string, [properties, defaults]: BlockList[string]): string[] {
  let combinations: [string, string][][] = [[]];
  for (const key of Object.keys(properties).sort()) {
    combinations = combinations.flatMap((state) =>
      (properties[key] as string[]).map((value) => [...state, [key, value] as [string, string]]),
    );
  }
  return combinations.map((state) => {
    const kept = state.filter(([key, value]) => defaults[key] !== value);
    const text = kept.map(([key, value]) => `${key}=${value}`).join(',');
    return kept.length === 0 ? `minecraft:${id}` : `minecraft:${id}[${text}]`;
  });
}

const nameOf = (state: string): string => state.split('[')[0] as string;

beforeAll(async () => {
  blocks = JSON.parse(await readFile(vendored.mcmetaBlocks, 'utf8')) as BlockList;
  javaStates = new Set(Object.entries(blocks).flatMap(([id, entry]) => statesOf(id, entry)));
  formatBlocks = JSON.parse(
    await readFile(new URL('../../mc-26.3/vendor/mcmeta/blocks.json', import.meta.url), 'utf8'),
  ) as BlockList;
  const loaded = await target.loadConversionFacts?.();
  if (loaded === undefined) throw new Error('the target has no conversion facts');
  facts = loaded;
  tables = await facts.bedrock.loadBlockTables();
  unpacked = unpackBlockTables(await inflatePacked(MEASURED));
  javaIdsByBedrockName = new Map();
  rowsByJavaName = new Map();
  for (const [state, row] of Object.entries(tables.toBedrock)) {
    const ids = javaIdsByBedrockName.get(row.name) ?? new Set<string>();
    ids.add(nameOf(state).replace('minecraft:', ''));
    javaIdsByBedrockName.set(row.name, ids);
    const rows = rowsByJavaName.get(nameOf(state)) ?? [];
    rows.push([state, row]);
    rowsByJavaName.set(nameOf(state), rows);
  }
});

// One plain check a row, gathered and compared once: an `expect` on each of the 35,723 rows' values
// took over vitest's five seconds on a loaded CI machine (2026-12-09).
function typeProblems(where: string, states: BedrockBlockState['states']): string[] {
  const problems: string[] = [];
  for (const [key, type, value] of states) {
    if (key === '') problems.push(`${where}: an empty key`);
    if (type !== 'byte' && type !== 'int' && type !== 'string')
      problems.push(`${where} ${key}: type ${type}`);
    if (typeof value !== (type === 'string' ? 'string' : 'number'))
      problems.push(`${where} ${key}: value ${value}`);
    if (type !== 'string' && !Number.isInteger(value))
      problems.push(`${where} ${key}: not whole ${value}`);
  }
  const keys = states.map(([key]) => key);
  if (keys.join('\n') !== [...keys].sort().join('\n')) problems.push(`${where}: keys not sorted`);
  return problems;
}

describe('the measured block tables', () => {
  it('resolve to the same tables every time', async () => {
    expect(await facts.bedrock.loadBlockTables()).toBe(tables);
    expect(tables.blockEntityKinds).toBe(BLOCK_ENTITY_KINDS);
  });

  it('have a row for every Java state of the target, and for nothing else', () => {
    const rows = Object.keys(tables.toBedrock);
    expect(rows).toHaveLength(37_840);
    expect(javaStates.size).toBe(37_840);
    expect(rows.filter((state) => !javaStates.has(state))).toEqual([]);
  });

  it('give every Bedrock state value a byte, an int or a string', () => {
    const problems: string[] = [];
    for (const [java, row] of Object.entries(tables.toBedrock)) {
      if (!row.name.startsWith('minecraft:')) problems.push(`${java}: name ${row.name}`);
      problems.push(...typeProblems(java, row.states));
      if (row.layer2 !== undefined)
        problems.push(...typeProblems(`${java} layer 2`, row.layer2.states));
    }
    expect(problems).toEqual([]);
    const lever = tables.toBedrock['minecraft:lever[powered=true]'];
    expect(lever?.states.find(([key]) => key === 'open_bit')).toEqual(['open_bit', 'byte', 1]);
    const log = tables.toBedrock['minecraft:oak_log[axis=x]'];
    expect(log).toEqual({ name: 'minecraft:oak_log', states: [['pillar_axis', 'string', 'x']] });
  });

  it('carry the second layer of a waterlogged block', () => {
    const wet = tables.toBedrock['minecraft:oak_slab[waterlogged=true]'];
    expect(wet?.layer2).toEqual({ name: 'minecraft:water', states: [['liquid_depth', 'int', 0]] });
    expect(tables.toBedrock['minecraft:oak_slab']?.layer2).toBeUndefined();
    const withLayer = Object.values(tables.toBedrock).filter((row) => row.layer2 !== undefined);
    expect(withLayer).toHaveLength(14_408);
  });

  it('hold the Bedrock states measured on the format the target is read as', () => {
    const rows = Object.entries(tables.toBedrock);
    expect(new Set(rows.map(([, row]) => row.name)).size).toBe(1291);
    const air = rows.filter(
      ([java, row]) => row.name === 'minecraft:air' && nameOf(java) !== row.name,
    );
    expect(air).toHaveLength(19);
  });

  it("give a block the format lacks its stand-in's rows", () => {
    const standIns = Object.entries(facts.standIns.blocks);
    expect(standIns).toHaveLength(25);
    for (const [name, standIn] of standIns) {
      const id = name.replace('minecraft:', '');
      expect(formatBlocks[id]).toBeUndefined();
      const own = rowsByJavaName.get(name) ?? [];
      expect(own).toHaveLength(statesOf(id, blocks[id] as BlockList[string]).length);
      // Every row is a row of the stand-in, and what comes back is the stand-in.
      const theirs = new Set((rowsByJavaName.get(standIn.to) ?? []).map(([, row]) => row));
      expect(theirs.size).toBeGreaterThan(0);
      expect(own.filter(([, row]) => !theirs.has(row))).toEqual([]);
      expect(own.filter(([java]) => nameOf(unpacked.back[java] as string) !== standIn.to)).toEqual(
        [],
      );
    }
    expect(tables.toBedrock['minecraft:snow_bricks']).toBe(
      tables.toBedrock['minecraft:quartz_bricks'],
    );
    expect(tables.toBedrock['minecraft:snow_brick_stairs[facing=east,half=top]']).toBe(
      tables.toBedrock['minecraft:quartz_stairs[facing=east,half=top]'],
    );
    // An icicle's `attached` has no counterpart and is dropped.
    expect(tables.toBedrock['minecraft:icicle[attached=true]']).toBe(
      tables.toBedrock['minecraft:pointed_dripstone'],
    );
    expect(unpacked.back['minecraft:calcite_wall[up=false]']).toBe('minecraft:diorite_wall');
  });

  it('drop a property the format lacks', () => {
    // The jukebox's `playlist_mode` is this target's own.
    expect(formatBlocks.jukebox?.[0].playlist_mode).toBeUndefined();
    expect(tables.toBedrock['minecraft:jukebox[playlist_mode=true]']).toBe(
      tables.toBedrock['minecraft:jukebox'],
    );
    expect(unpacked.back['minecraft:jukebox[playlist_mode=true]']).toBe('minecraft:jukebox');
    // No other block both releases have differs between them.
    const differing = Object.keys(formatBlocks).filter(
      (id) => JSON.stringify(formatBlocks[id]) !== JSON.stringify(blocks[id]),
    );
    expect(differing).toEqual(['jukebox']);
  });

  it('give the Java state that came back for every Bedrock state', () => {
    const keys = new Set(Object.values(tables.toBedrock).map(bedrockTableKey));
    expect(keys.size).toBe(30_157);
    expect(new Set(Object.keys(tables.toJava))).toEqual(keys);
    expect(Object.values(tables.toJava).filter((state) => !javaStates.has(state))).toEqual([]);
    expect(tables.toJava['minecraft:oak_log[pillar_axis=x]']).toBe('minecraft:oak_log[axis=x]');
    expect(
      tables.toJava[
        'minecraft:oak_slab[minecraft:vertical_half=bottom]+minecraft:water[liquid_depth=0]'
      ],
    ).toBe('minecraft:oak_slab[waterlogged=true]');
    // What came back is one of the answers measured for that Bedrock state.
    const answers = new Map<string, Set<string>>();
    for (const [java, row] of Object.entries(tables.toBedrock)) {
      const key = bedrockTableKey(row);
      answers.set(key, (answers.get(key) ?? new Set()).add(unpacked.back[java] as string));
    }
    expect(
      Object.entries(tables.toJava).filter(([key, java]) => answers.get(key)?.has(java) !== true),
    ).toEqual([]);
  });

  it('take the answer nearest the defaults where a block entity decides', () => {
    expect(tables.toJava['minecraft:flower_pot[update_bit=0]']).toBe('minecraft:flower_pot');
    expect(tables.toJava['minecraft:undyed_shulker_box']).toBe('minecraft:shulker_box');
    expect(tables.toJava['minecraft:piston[facing_direction=1]']).toBe(
      'minecraft:piston[facing=up]',
    );
    expect(tables.toJava['minecraft:noteblock']).toBe('minecraft:note_block');
    expect(tables.toJava['minecraft:chest[minecraft:cardinal_direction=north]']).toBe(
      'minecraft:chest',
    );
  });

  it('is a small file', async () => {
    const file = new URL('../src/conversion-facts/tables/measured.generated.ts', import.meta.url);
    // Both targets' files together have 260 KB (ADR 0146 A8).
    expect((await readFile(file)).length).toBeLessThan(130_000);
  });
});

describe('the block-entity kinds', () => {
  /** The Bedrock states with several Java answers, by Bedrock block name. */
  function candidates(): Map<string, number> {
    const answers = new Map<string, Set<string>>();
    const names = new Map<string, string>();
    for (const [java, row] of Object.entries(tables.toBedrock)) {
      const key = bedrockTableKey(row);
      answers.set(key, (answers.get(key) ?? new Set()).add(unpacked.back[java] as string));
      names.set(key, row.name);
    }
    const byBlock = new Map<string, number>();
    for (const [key, set] of answers) {
      if (set.size < 2) continue;
      const name = names.get(key) as string;
      byBlock.set(name, (byBlock.get(name) ?? 0) + 1);
    }
    return byBlock;
  }

  it('cover every Bedrock state with several Java answers, or name it as not carried', () => {
    const found = candidates();
    expect([...found.values()].reduce((sum, count) => sum + count, 0)).toBe(246);
    const carried = new Set(BLOCK_ENTITY_KINDS.flatMap((kind) => kind.blocks));
    const named = new Set(BLOCK_ENTITY_STATES_NOT_CARRIED.flatMap((kind) => kind.blocks));
    expect([...found.keys()].filter((name) => !carried.has(name) && !named.has(name))).toEqual([]);
    // Nothing is listed that the measurement did not find, and nothing twice.
    expect([...carried, ...named].filter((name) => !found.has(name))).toEqual([]);
    expect([...carried].filter((name) => named.has(name))).toEqual([]);
    const count = (names: Set<string>): number =>
      [...names].reduce((sum, name) => sum + (found.get(name) ?? 0), 0);
    expect(count(carried)).toBe(37);
    expect(count(named)).toBe(209);
  });

  it('name Java blocks of the target, each once', () => {
    const bedrockNames = new Set(Object.values(tables.toBedrock).map((row) => row.name));
    for (const kind of BLOCK_ENTITY_KINDS) {
      expect(kind.blocks).toEqual([...kind.blocks].sort());
      expect(kind.blocks.filter((name) => !bedrockNames.has(name))).toEqual([]);
      expect(kind.fields.length).toBeGreaterThan(0);
      const java = Object.values(kind.java);
      expect(java.filter((name) => blocks[name.replace('minecraft:', '')] === undefined)).toEqual(
        [],
      );
      expect(new Set(java).size).toBe(java.length);
      for (const key of Object.keys(kind.java)) {
        const [block, ...values] = key.split('|');
        expect(block === '*' || kind.blocks.includes(block as string)).toBe(true);
        expect(values.join('|').split(':').length).toBeGreaterThanOrEqual(kind.fields.length);
      }
    }
    const beds = BLOCK_ENTITY_KINDS.find((kind) => kind.id === 'Bed');
    expect(beds?.java['*|14']).toBe('minecraft:red_bed');
    const banners = BLOCK_ENTITY_KINDS.find((kind) => kind.id === 'Banner');
    expect(banners?.java['minecraft:wall_banner|15']).toBe('minecraft:white_wall_banner');
    const pots = BLOCK_ENTITY_KINDS.find((kind) => kind.id === 'FlowerPot');
    expect(pots?.java['*|']).toBe('minecraft:flower_pot');
    expect(pots?.java['*|minecraft:deadbush']).toBe('minecraft:potted_dead_bush');
    expect(Object.keys(pots?.java ?? {})).toHaveLength(40);
  });

  it('name a property of the Java blocks for what is not carried', () => {
    const problems: string[] = [];
    for (const kind of BLOCK_ENTITY_STATES_NOT_CARRIED) {
      if (kind.blocks.join('\n') !== [...kind.blocks].sort().join('\n'))
        problems.push(`${kind.id} ${kind.property}: blocks not sorted`);
      for (const name of kind.blocks) {
        // The Java blocks behind the Bedrock block all have the property and its values.
        const withProperty = [...(javaIdsByBedrockName.get(name) ?? [])].filter(
          (id) => blocks[id]?.[0][kind.property] !== undefined,
        );
        if (withProperty.length === 0)
          problems.push(`${name}: no Java block with ${kind.property}`);
        for (const id of withProperty) {
          const allowed = blocks[id]?.[0][kind.property] as string[];
          for (const value of Object.values(kind.values))
            if (!allowed.includes(value))
              problems.push(`${id} ${kind.property}: no value ${value}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
