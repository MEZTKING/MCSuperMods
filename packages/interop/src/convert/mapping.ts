/**
 * The block and item mapping MSM hands the converter, and how many runs a conversion takes
 * (ADR 0146 A4).
 *
 * By default the converter keeps a block or item of another namespace under its own name, in a
 * Bedrock world too, and says nothing. MSM never leaves that to the default: when the source
 * holds such blocks it passes a mapping (`-m`) with a row for each block it knows a stand-in
 * for and a catch-all for the rest.
 *
 * **A mapping's new names and states are in the output edition's words**: the converter hands
 * them to its writer as they are. {@link chunkerMapping} translates nothing; it writes the rows
 * in the words the caller gives. That is why a world with such blocks goes to Bedrock in two
 * runs ({@link planRuns}): the mapping in Java's words to the Java format first, then that
 * result to Bedrock.
 *
 * @packageDocumentation
 */

/** A state value as the mapping file holds it: text, a whole number or a switch. */
export type MappingStateValue = string | number | boolean;

/** One block the mapping replaces. */
export interface BlockMappingRow {
  /** The block's id in the source world (`my_mod:ruby_bricks`). */
  from: string;
  /** The stand-in's id, in the output edition's words. */
  to: string;
  /**
   * Only the source states with all of these values. Absent: every state of the block that no
   * narrower row of it takes. The converter tries the rows naming the most states first,
   * whatever their order here.
   */
  when?: Readonly<Record<string, MappingStateValue>>;
  /**
   * `all` passes every state of the source block through by name, which fits a stand-in with
   * the same states (stairs for stairs). `none`, the default, passes none: the stand-in gets its
   * own default state.
   */
  pass?: 'all' | 'none';
  /** States set on the stand-in, in the output edition's words, over anything passed through. */
  set?: Readonly<Record<string, MappingStateValue>>;
}

/**
 * One item the mapping replaces. With a catch-all, an item without a row of its own becomes the
 * catch-all's item, the item of a mapped block too (measured on the pinned release: the items
 * catch-all is asked before the block rows), so a block row's item needs an item row beside it.
 */
export interface ItemMappingRow {
  from: string;
  to: string;
}

/** The rows of a mapping. */
export interface MappingRows {
  blocks?: readonly BlockMappingRow[];
  items?: readonly ItemMappingRow[];
}

/**
 * The stand-ins for everything of another namespace that has no row of its own (the facts'
 * stand-ins for "a block or item from a mod MSM does not know"). A block catch-all alone would
 * also turn every such item into that block, so both are given together.
 */
export interface MappingCatchAll {
  block: string;
  item: string;
}

/** One entry of the mapping file's `identifiers` or `items` list. */
export interface ChunkerMappingEntry {
  old_identifier: string;
  new_identifier: string;
  /** `"*"`: every state passed through by name. Absent: none. */
  state_list?: '*';
  old_state_values?: Record<string, MappingStateValue>;
  new_state_values?: Record<string, MappingStateValue>;
}

/** The mapping file (`-m`): `identifiers` are blocks, `items` are items. */
export interface ChunkerMapping {
  identifiers: ChunkerMappingEntry[];
  items: ChunkerMappingEntry[];
}

/** The old name that catches every block or item of another namespace without a row. */
export const CHUNKER_CATCH_ALL = '$custom_block';

/** A namespaced id: `namespace:path`. */
const NAMESPACED_ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** A state's name. */
const STATE_NAME = /^[A-Za-z0-9_:.-]{1,64}$/;

function checkId(id: string, what: string): void {
  if (typeof id !== 'string' || !NAMESPACED_ID.test(id)) {
    throw new Error(`${JSON.stringify(id)} is not ${what} id (namespace:name).`);
  }
}

function sortedStates(
  states: Readonly<Record<string, MappingStateValue>> | undefined,
): Record<string, MappingStateValue> | undefined {
  if (states === undefined) return undefined;
  const keys = Object.keys(states).sort();
  if (keys.length === 0) return undefined;
  const out: Record<string, MappingStateValue> = {};
  for (const key of keys) {
    const value = states[key];
    if (
      !STATE_NAME.test(key) ||
      !(
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        (typeof value === 'number' && Number.isInteger(value))
      )
    ) {
      throw new Error(`${JSON.stringify(key)} is not a block state with a value.`);
    }
    out[key] = value;
  }
  return out;
}

/**
 * The mapping file for one run, in the words the caller gives (A4).
 *
 * - A block row becomes one `identifiers` entry: no `state_list` passes no states, `"*"` passes
 *   all, `when` and `set` become `old_state_values` and `new_state_values`.
 * - An item row becomes one `items` entry.
 * - `catchAll` adds the catch-all entry to both lists, last. Without it a block or item with no
 *   row is left to the converter's own setting. The catch-all catches whether the converter's
 *   own-names setting is on or off (measured on the pinned release, blocks and items).
 *
 * A row for the same block and the same `when` as an earlier one is dropped (the converter
 * would ignore it), as is a row that maps an id to itself with nothing set. A stand-in must
 * share the mapped block's default state or have a row for it: a save stores a default state as
 * a bare name, so it arrives with no states to pass through.
 *
 * @throws Error when an id is not `namespace:name` or a state is not a state: the caller's
 *   mistake, never the user's.
 */
export function chunkerMapping(rows: MappingRows, catchAll?: MappingCatchAll): ChunkerMapping {
  const identifiers: ChunkerMappingEntry[] = [];
  const seenBlocks = new Set<string>();
  for (const row of rows.blocks ?? []) {
    checkId(row.from, 'a block');
    checkId(row.to, 'a block');
    const when = sortedStates(row.when);
    const set = sortedStates(row.set);
    const pass = row.pass ?? 'none';
    if (row.from === row.to && when === undefined && set === undefined && pass === 'all') continue;
    const key = `${row.from}\u0000${JSON.stringify(when ?? {})}`;
    if (seenBlocks.has(key)) continue;
    seenBlocks.add(key);
    identifiers.push({
      old_identifier: row.from,
      new_identifier: row.to,
      ...(pass === 'all' ? { state_list: '*' as const } : {}),
      ...(when === undefined ? {} : { old_state_values: when }),
      ...(set === undefined ? {} : { new_state_values: set }),
    });
  }
  const items: ChunkerMappingEntry[] = [];
  const seenItems = new Set<string>();
  for (const row of rows.items ?? []) {
    checkId(row.from, 'an item');
    checkId(row.to, 'an item');
    if (row.from === row.to || seenItems.has(row.from)) continue;
    seenItems.add(row.from);
    items.push({ old_identifier: row.from, new_identifier: row.to });
  }
  if (catchAll !== undefined) {
    checkId(catchAll.block, 'a block');
    checkId(catchAll.item, 'an item');
    identifiers.push({ old_identifier: CHUNKER_CATCH_ALL, new_identifier: catchAll.block });
    items.push({ old_identifier: CHUNKER_CATCH_ALL, new_identifier: catchAll.item });
  }
  return { identifiers, items };
}

/** Whether a mapping has no entry at all, so a run needs no `-m`. */
export function isEmptyMapping(mapping: ChunkerMapping | null | undefined): boolean {
  return (
    mapping === null ||
    mapping === undefined ||
    (mapping.identifiers.length === 0 && mapping.items.length === 0)
  );
}

/** The mapping as the text of its file: two-space JSON with a final line feed. */
export function chunkerMappingText(mapping: ChunkerMapping): string {
  return `${JSON.stringify(mapping, null, 2)}\n`;
}

/** An edition of the game. */
export type WorldEdition = 'java' | 'bedrock';

/** Where a conversion ends. */
export interface ConversionGoal {
  edition: WorldEdition;
  /** The converter's name of the format written, from the facts' `formats`. */
  format: string;
}

/** One run of the converter in a plan. */
export interface PlannedRun {
  /** What the run reads: MSM's copy of the source, or the run before it. */
  input: 'copy' | 'previous';
  /** The edition and format it writes. */
  edition: WorldEdition;
  format: string;
  /** The mapping it is given; `null` for none. */
  mapping: ChunkerMapping | null;
  /** `true` for the run whose output is the conversion's result. */
  last: boolean;
}

/** What {@link planRuns} needs to know. */
export interface PlanRunsOptions {
  /** The source's edition. */
  source: { edition: WorldEdition };
  /** The result wanted. */
  to: ConversionGoal;
  /** The mapping, in Java's words; `null` or empty when the source needs none. */
  mapping: ChunkerMapping | null;
  /**
   * The Java format a mapped world passes through on its way to Bedrock: the target's own Java
   * format from the facts' `formats`.
   */
  javaFormat: string;
}

/**
 * The converter runs of one conversion (A4): **one run**, or **two when the result is Bedrock
 * and there is a mapping**: the mapping in Java's words to the Java format first, then that
 * result to Bedrock with no mapping. A Java result takes its mapping in the one run.
 *
 * The game's own upgrade (`upgradeWithServer`), which follows the last run on the way to a
 * target newer than the converter's newest format, is not a converter run and is not planned
 * here.
 */
export function planRuns(options: PlanRunsOptions): PlannedRun[] {
  const mapping = isEmptyMapping(options.mapping) ? null : options.mapping;
  const { to } = options;
  if (to.edition === 'bedrock' && mapping !== null) {
    return [
      { input: 'copy', edition: 'java', format: options.javaFormat, mapping, last: false },
      { input: 'previous', edition: 'bedrock', format: to.format, mapping: null, last: true },
    ];
  }
  return [{ input: 'copy', edition: to.edition, format: to.format, mapping, last: true }];
}
