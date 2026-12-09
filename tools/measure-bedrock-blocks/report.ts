/**
 * What a measurement says in numbers, and the candidates for the hand-written list of
 * block-entity kinds: the Bedrock states that several Java states became and that came back
 * as different Java states, because Bedrock keeps the choice in the block entity.
 *
 * Only erasable TypeScript syntax.
 */
import {
  bedrockTableKey,
  type UnpackedBlockTables,
} from '../../packages/targets/mc-26.3/src/conversion-facts/tables/unpack.ts';
import { type BlockList, parseState } from '../measure-building-facts/states.ts';
import type { Measured, MeasuredRow } from './measure.ts';

/** One Bedrock block whose block entity decides something of the Java state. */
export interface Candidate {
  /** The Bedrock block entity's `id`. */
  blockEntity: string;
  /** How many of the block's states have several Java answers. */
  states: number;
  /**
   * What is decided (`block`, or a Java property) and, for every field of the block entity
   * that decides it alone, the answer by the field's value (`''` for a field that is absent):
   * the Java block, or the property's value.
   * A field inside a compound is written with dots. Empty when no single field decides.
   */
  decides: Record<string, Record<string, Record<string, string>>>;
}

export interface Summary {
  javaStates: number;
  javaBlocks: number;
  bedrockStates: number;
  bedrockBlocks: number;
  withSecondLayer: number;
  /** `blocks` and the other lists here are words in one text, so the file has one form. */
  becameAir: { states: number; blocks: string };
  aloneOnTheirBedrockState: number;
  bedrockStatesShared: number;
  /** The Java states one to one with a Bedrock state, as a share of all. */
  oneToOneShare: number;
  backSame: number;
  backSameShare: number;
  backSameBlockOtherState: number;
  /** Each pair as `from>to`. */
  backOtherBlock: { states: number; blocks: string };
  blocksWithEveryStateBack: number;
  /** The states that came back with another value, by property, most first. */
  lostByProperty: Record<string, number>;
  bedrockStatesWithOneAnswer: number;
  bedrockStatesWithSeveralAnswers: number;
  bedrockValueTypes: { byte: number; int: number; string: number };
  biomes: { pairs: number; sameAfterTheWayBack: number; withoutBedrockBiome: string };
}

const AIR = 'minecraft:air';

function flatten(value: unknown, path: string, out: Record<string, string>): void {
  if (Array.isArray(value)) return;
  if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      flatten(inner, path === '' ? key : `${path}.${key}`, out);
    }
  } else out[path] = String(value);
}

/** The block entity's own values by dotted path, without its place. */
function fields(row: MeasuredRow): Record<string, string> {
  const out: Record<string, string> = {};
  flatten(row.blockEntity ?? {}, '', out);
  for (const key of ['x', 'y', 'z']) delete out[key];
  return out;
}

export function summarise(measured: Measured): Summary {
  const byKey = new Map<string, MeasuredRow[]>();
  const seenStates = new Set<string>();
  const types = { byte: 0, int: 0, string: 0 };
  const bedrockBlocks = new Set<string>();
  const javaBlocks = new Map<string, boolean>();
  const lost: Record<string, number> = {};
  const air: string[] = [];
  const otherBlock: string[] = [];
  let withSecondLayer = 0;
  let backSame = 0;
  let sameBlock = 0;
  for (const row of measured.rows) {
    const java = parseState(row.java);
    const back = parseState(row.back);
    const key = bedrockTableKey(row.bedrock);
    const group = byKey.get(key);
    if (group === undefined) byKey.set(key, [row]);
    else group.push(row);
    bedrockBlocks.add(row.bedrock.name);
    if (row.bedrock.layer2 !== undefined) withSecondLayer += 1;
    for (const block of [row.bedrock, row.bedrock.layer2]) {
      if (block === undefined) continue;
      const own = bedrockTableKey({ name: block.name, states: block.states });
      if (seenStates.has(own)) continue;
      seenStates.add(own);
      for (const [, type] of block.states) types[type] += 1;
    }
    if (row.bedrock.name === AIR && java.name !== AIR) air.push(java.name);
    javaBlocks.set(java.name, (javaBlocks.get(java.name) ?? true) && row.back === row.java);
    if (row.back === row.java) backSame += 1;
    else if (back.name === java.name) {
      sameBlock += 1;
      // In the facts' form a property left out is at its default, on both sides alike.
      for (const name of new Set([
        ...Object.keys(java.properties),
        ...Object.keys(back.properties),
      ])) {
        if (java.properties[name] !== back.properties[name]) lost[name] = (lost[name] ?? 0) + 1;
      }
    } else otherBlock.push(`${java.name}>${back.name}`);
  }
  const groups = [...byKey.values()];
  const several = groups.filter((rows) => new Set(rows.map((row) => row.back)).size > 1).length;
  const alone = groups.filter((rows) => rows.length === 1).length;
  const total = measured.rows.length;
  return {
    javaStates: total,
    javaBlocks: javaBlocks.size,
    bedrockStates: byKey.size,
    bedrockBlocks: bedrockBlocks.size,
    withSecondLayer,
    becameAir: { states: air.length, blocks: [...new Set(air)].sort().join(' ') },
    aloneOnTheirBedrockState: alone,
    bedrockStatesShared: byKey.size - alone,
    oneToOneShare: Math.round((alone / total) * 1e4) / 1e4,
    backSame,
    backSameShare: Math.round((backSame / total) * 1e4) / 1e4,
    backSameBlockOtherState: sameBlock,
    backOtherBlock: {
      states: otherBlock.length,
      blocks: [...new Set(otherBlock)].sort().join(' '),
    },
    blocksWithEveryStateBack: [...javaBlocks.values()].filter(Boolean).length,
    lostByProperty: Object.fromEntries(
      Object.entries(lost).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)),
    ),
    bedrockStatesWithOneAnswer: byKey.size - several,
    bedrockStatesWithSeveralAnswers: several,
    bedrockValueTypes: types,
    biomes: {
      pairs: new Set(
        measured.biomes.filter((biome) => biome.back === biome.java).map((biome) => biome.bedrock),
      ).size,
      sameAfterTheWayBack: measured.biomes.filter((biome) => biome.back === biome.java).length,
      withoutBedrockBiome: measured.biomes
        .filter((biome) => biome.back !== biome.java)
        .map((biome) => biome.java)
        .sort()
        .join(' '),
    },
  };
}

/** The candidates by Bedrock block name, sorted; `blocks` gives a property left out its value. */
export function candidates(measured: Measured, blocks: BlockList): Record<string, Candidate> {
  /** A state's block and every property of it, the ones at their defaults too. */
  const whole = (state: string): { name: string; properties: Record<string, string> } => {
    const { name, properties } = parseState(state);
    return { name, properties: { ...blocks[name.slice('minecraft:'.length)]?.[1], ...properties } };
  };
  const byKey = new Map<string, MeasuredRow[]>();
  for (const row of measured.rows) {
    const key = bedrockTableKey(row.bedrock);
    const group = byKey.get(key);
    if (group === undefined) byKey.set(key, [row]);
    else group.push(row);
  }
  /** By Bedrock block: its groups with several answers. */
  const byBlock = new Map<string, MeasuredRow[][]>();
  for (const rows of byKey.values()) {
    if (new Set(rows.map((row) => row.back)).size < 2) continue;
    const name = (rows[0] as MeasuredRow).bedrock.name;
    byBlock.set(name, [...(byBlock.get(name) ?? []), rows]);
  }
  const out: Record<string, Candidate> = {};
  for (const name of [...byBlock.keys()].sort()) {
    const groups = byBlock.get(name) as MeasuredRow[][];
    const ids = new Set(groups.flat().map((row) => String(row.blockEntity?.id ?? '')));
    if (ids.size !== 1 || ids.has('')) {
      throw new Error(`${name} has several Java answers and no one block entity to decide`);
    }
    /** What differs inside a group: the block, or properties of the same block. */
    const decided = new Set<string>();
    const answer = (row: MeasuredRow, what: string): string => {
      const back = whole(row.back);
      return what === 'block' ? back.name : (back.properties[what] ?? '');
    };
    for (const rows of groups) {
      const backs = rows.map((row) => whole(row.back));
      if (new Set(backs.map((back) => back.name)).size > 1) decided.add('block');
      else {
        for (const key of new Set(backs.flatMap((back) => Object.keys(back.properties)))) {
          if (new Set(backs.map((back) => back.properties[key] ?? '')).size > 1) decided.add(key);
        }
      }
    }
    const fieldNames = new Set(groups.flat().flatMap((row) => Object.keys(fields(row))));
    const decides: Candidate['decides'] = {};
    for (const what of [...decided].sort()) {
      decides[what] = {};
      // Only the states where it is in doubt: a wall head has no rotation to decide.
      const doubtful = groups.filter(
        (rows) => new Set(rows.map((row) => answer(row, what))).size > 1,
      );
      for (const field of [...fieldNames].sort()) {
        // One table for the whole block: the field's value alone gives the answer in every
        // group, and it tells apart the answers of a group.
        const table = new Map<string, string>();
        let alone = true;
        for (const rows of doubtful) {
          for (const row of rows) {
            const value = fields(row)[field] ?? '';
            const found = answer(row, what);
            if (table.has(value) && table.get(value) !== found) alone = false;
            table.set(value, found);
          }
        }
        if (alone && table.size > 1) {
          (decides[what] as Record<string, Record<string, string>>)[field] = Object.fromEntries(
            [...table].sort(([a], [b]) => (a < b ? -1 : 1)),
          );
        }
      }
    }
    out[name] = { blockEntity: [...ids][0] as string, states: groups.length, decides };
  }
  return out;
}

/** The tables unpacked from a pack say exactly what the rows say. */
export function sameAsRows(
  tables: UnpackedBlockTables,
  rows: readonly Pick<MeasuredRow, 'java' | 'bedrock' | 'back'>[],
): string[] {
  const wrong: string[] = [];
  const chosen = new Map<string, string>();
  const offDefault = (state: string): number => state.split('=').length - 1;
  for (const row of rows) {
    if (JSON.stringify(tables.toBedrock[row.java]) !== JSON.stringify(row.bedrock)) {
      wrong.push(`${row.java} to Bedrock`);
    }
    if (tables.back[row.java] !== row.back) wrong.push(`${row.java} on the way back`);
    const key = bedrockTableKey(row.bedrock);
    const before = chosen.get(key);
    if (before === undefined || offDefault(row.back) < offDefault(before))
      chosen.set(key, row.back);
  }
  for (const [key, java] of chosen) {
    if (tables.toJava[key] !== java) wrong.push(`${key} to Java`);
  }
  if (Object.keys(tables.toBedrock).length !== rows.length) wrong.push('the number of Java states');
  if (Object.keys(tables.toJava).length !== chosen.size) wrong.push('the number of Bedrock states');
  return wrong;
}
