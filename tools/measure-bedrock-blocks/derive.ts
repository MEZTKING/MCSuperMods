/**
 * The rows of a target the pinned converter has no format for, from the rows measured on the
 * target whose format its worlds are read and written as (ADR 0146 A2, A8): a block that
 * format lacks takes the rows of its stand-in from the target's conversion facts, and a
 * property that format lacks is dropped. Nothing is run for such a target.
 *
 * Only erasable TypeScript syntax.
 */
import type { ConversionBlockStandIn } from '@msm/plugin-api';
import { type BlockList, formatState, parseState } from '../measure-building-facts/states.ts';
import type { ItemTableRow, TableRow } from './encode.ts';
import { minimalState, statesOf } from './plan.ts';

export interface Derived {
  rows: TableRow[];
  /** The blocks that took a stand-in's rows, sorted, with how many states each has. */
  standIns: Record<string, { to: string; states: number }>;
  /** The properties the measured format lacks, by block, sorted, as words in one text. */
  droppedProperties: Record<string, string>;
}

const PREFIX = 'minecraft:';

/**
 * @param base - The block list of the measured target.
 * @param baseRows - Its measured rows.
 * @param blocks - The block list of the target to derive for.
 * @param standIns - That target's stand-ins, by namespaced block id.
 */
export function deriveRows(
  base: BlockList,
  baseRows: readonly TableRow[],
  blocks: BlockList,
  standIns: Readonly<Record<string, ConversionBlockStandIn>>,
): Derived {
  const measured = new Map(baseRows.map((row) => [row.java, row]));
  const derived: Derived = { rows: [], standIns: {}, droppedProperties: {} };
  const baseEntry = (name: string): BlockList[string] => {
    const entry = name.startsWith(PREFIX) ? base[name.slice(PREFIX.length)] : undefined;
    if (entry === undefined) throw new Error(`the measured target has no block ${name}`);
    return entry;
  };
  for (const id of Object.keys(blocks).sort()) {
    const name = PREFIX + id;
    const [allowed, defaults] = blocks[id] as BlockList[string];
    const standIn = standIns[name];
    if (standIn === undefined && base[id] === undefined) {
      throw new Error(`${name} is not a block of the measured target and has no stand-in`);
    }
    const states = statesOf(allowed);
    const to = standIn?.to ?? name;
    const [toAllowed, toDefaults] = baseEntry(to);
    const kept =
      standIn?.states ?? Object.keys(allowed).filter((key) => toAllowed[key] !== undefined);
    if (standIn !== undefined) derived.standIns[name] = { to, states: states.length };
    else if (kept.length !== Object.keys(allowed).length) {
      derived.droppedProperties[name] = Object.keys(allowed)
        .filter((key) => !kept.includes(key))
        .sort()
        .join(' ');
    }
    for (const state of states) {
      const passed = Object.fromEntries(kept.map((key) => [key, state[key] as string]));
      const row = measured.get(minimalState(to, { ...toDefaults, ...passed }, toDefaults));
      if (row === undefined) {
        throw new Error(
          `${formatState(to, passed)} for ${formatState(name, state)} was not measured`,
        );
      }
      // What came back is a state of the measured target: in this target's words it has this
      // target's defaults for the properties the measured target lacks.
      const back = parseState(row.back);
      const backEntry = blocks[back.name.slice(PREFIX.length)];
      if (backEntry === undefined) throw new Error(`${row.back} is no block of the target`);
      const backFull = { ...backEntry[1], ...baseEntry(back.name)[1], ...back.properties };
      for (const [key, value] of Object.entries(backFull)) {
        if (backEntry[0][key]?.includes(value) !== true) {
          throw new Error(`the target's ${back.name} has no ${key}=${value}`);
        }
      }
      derived.rows.push({
        java: minimalState(name, state, defaults),
        bedrock: row.bedrock,
        back: minimalState(back.name, backFull, backEntry[1]),
      });
    }
  }
  return derived;
}

export interface DerivedItems {
  rows: ItemTableRow[];
  /** The items that took a stand-in block's item's rows, sorted: the item to the stand-in. */
  standIns: Record<string, string>;
  /**
   * The items the measured format lacks and no stand-in block's item stands in for, sorted, as
   * words in one text: they reach Bedrock as nothing.
   */
  notInFormat: string;
}

const EMPTY = 'minecraft:air';

/**
 * The item rows of a target the converter has no format for: an item the measured target has
 * keeps its measured row; an item it lacks takes the row of its stand-in block's item, as a
 * run hands the stand-in's item to the converter (ADR 0146 A4); any other item reaches
 * Bedrock as nothing and comes back as nothing.
 *
 * @param baseRows - The measured target's item rows.
 * @param items - The namespaced items of the target to derive for (the empty slot left out).
 * @param standIns - That target's block stand-ins, by namespaced block id.
 */
export function deriveItems(
  baseRows: readonly ItemTableRow[],
  items: readonly string[],
  standIns: Readonly<Record<string, ConversionBlockStandIn>>,
): DerivedItems {
  const measured = new Map(baseRows.map((row) => [row.java, row]));
  const derived: DerivedItems = { rows: [], standIns: {}, notInFormat: '' };
  const missing: string[] = [];
  for (const item of [...items].sort()) {
    const own = measured.get(item);
    if (own !== undefined) {
      derived.rows.push(own);
      continue;
    }
    const to = standIns[item]?.to;
    const theirs = to === undefined ? undefined : measured.get(to);
    if (to !== undefined && theirs !== undefined) {
      derived.standIns[item] = to;
      derived.rows.push({ java: item, bedrock: theirs.bedrock, back: theirs.back });
    } else {
      missing.push(item);
      derived.rows.push({ java: item, bedrock: null, back: EMPTY });
    }
  }
  derived.notInFormat = missing.join(' ');
  return derived;
}
