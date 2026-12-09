/**
 * Block states for the measuring tool: the text form the facts use, and the palettes of chunk
 * sections as the game saves them.
 *
 * A state in the facts is written `minecraft:oak_log[axis=x]`: the properties sorted by name,
 * and a property at the block's default value left out, so a block's default state is its bare
 * name. That is the form the game itself saves a default state in, and the shortest one that
 * still names exactly one state of the target.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import {
  type CompoundTag,
  compound,
  compoundAt,
  list,
  listAt,
  longArray,
  member,
  numberAt,
  string,
  stringAt,
  TAG,
  type Tag,
} from './nbt.ts';

/** mcmeta's block list: `[properties, defaults]` for each block id without its namespace. */
export type BlockList = Record<string, [Record<string, string[]>, Record<string, string>]>;

export interface ParsedState {
  name: string;
  properties: Record<string, string>;
}

/** Splits `minecraft:name[key=value,...]` into its name and properties. */
export function parseState(text: string): ParsedState {
  const open = text.indexOf('[');
  if (open < 0) return { name: text, properties: {} };
  const properties: Record<string, string> = {};
  for (const pair of text.slice(open + 1, -1).split(',')) {
    const equals = pair.indexOf('=');
    properties[pair.slice(0, equals)] = pair.slice(equals + 1);
  }
  return { name: text.slice(0, open), properties };
}

/** A state as text with every given property, sorted by name. */
export function formatState(name: string, properties: Record<string, string>): string {
  const keys = Object.keys(properties).sort();
  if (keys.length === 0) return name;
  return `${name}[${keys.map((key) => `${key}=${properties[key]}`).join(',')}]`;
}

/** The states of one target: default values, and the check that a state exists. */
export class TargetStates {
  readonly #blocks: BlockList;

  constructor(blocks: BlockList) {
    this.#blocks = blocks;
  }

  /** Every block id, with its namespace, sorted. */
  names(): string[] {
    return Object.keys(this.#blocks)
      .sort()
      .map((name) => `minecraft:${name}`);
  }

  has(name: string): boolean {
    return name.startsWith('minecraft:') && this.#blocks[name.slice(10)] !== undefined;
  }

  /**
   * The facts' form of a state: properties at their default left out. Throws when the block, a
   * property or a value is not the target's, so nothing the game did not really produce is
   * written into the facts.
   */
  minimal(name: string, properties: Record<string, string>): string {
    const entry = name.startsWith('minecraft:') ? this.#blocks[name.slice(10)] : undefined;
    if (entry === undefined) throw new Error(`the target has no block ${name}`);
    const [allowed, defaults] = entry;
    const kept: Record<string, string> = {};
    for (const [key, value] of Object.entries(properties)) {
      if (allowed[key]?.includes(value) !== true) {
        throw new Error(`the target's ${name} has no ${key}=${value}`);
      }
      if (defaults[key] !== value) kept[key] = value;
    }
    return formatState(name, kept);
  }

  /** A state with every property of the block, the missing ones at their defaults. */
  full(state: string): string {
    const { name, properties } = parseState(state);
    const entry = name.startsWith('minecraft:') ? this.#blocks[name.slice(10)] : undefined;
    if (entry === undefined) throw new Error(`the target has no block ${name}`);
    return formatState(name, { ...entry[1], ...properties });
  }
}

// Sections ---------------------------------------------------------------------------------------

/** The index of a block in a section: y, then z, then x. */
export const sectionIndex = (x: number, y: number, z: number): number =>
  ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);

function paletteState(entry: Tag, states: TargetStates): string {
  if (entry.type === TAG.string) return states.minimal(entry.value, {});
  // A bare name in a list that also holds compounds is wrapped as `{"": name}`.
  const bare = stringAt(entry, '');
  if (bare !== undefined) return states.minimal(bare, {});
  const name = stringAt(entry, 'id') ?? stringAt(entry, 'Name');
  if (name === undefined) throw new Error('a palette entry has no name');
  const tag = compoundAt(entry, 'properties') ?? compoundAt(entry, 'Properties');
  const properties: Record<string, string> = {};
  for (const [key, value] of tag?.value ?? []) {
    if (value.type === TAG.string) properties[key] = value.value;
  }
  return states.minimal(name, properties);
}

/** The 4,096 states of a section as the target saves it, in the facts' form. */
export function sectionStates(section: CompoundTag, states: TargetStates): string[] {
  const blockStates = compoundAt(section, 'block_states');
  const palette = listAt(blockStates, 'palette').map((entry) => paletteState(entry, states));
  const out = new Array<string>(4096).fill(palette[0] ?? 'minecraft:air');
  const data = member(blockStates, 'data');
  if (palette.length <= 1 || data?.type !== TAG.longArray) return out;
  const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
  const perLong = Math.floor(64 / bits);
  const mask = (1n << BigInt(bits)) - 1n;
  for (let i = 0; i < 4096; i++) {
    const word = BigInt.asUintN(64, data.value[Math.floor(i / perLong)] ?? 0n);
    const index = Number((word >> BigInt((i % perLong) * bits)) & mask);
    const state = palette[index];
    if (state === undefined)
      throw new Error(`a section names palette entry ${index} of ${palette.length}`);
    out[i] = state;
  }
  return out;
}

/** A nibble array (light) as 4,096 values, or `undefined` when the section has none. */
export function sectionNibbles(section: CompoundTag, key: string): Uint8Array | undefined {
  const tag = member(section, key);
  if (tag?.type !== TAG.byteArray || tag.value.length !== 2048) return undefined;
  const out = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) {
    const packed = tag.value[i >> 1] as number;
    out[i] = i & 1 ? packed >> 4 : packed & 15;
  }
  return out;
}

/** The section compounds of a chunk as the target saves it, by section Y. */
export function chunkSections(chunk: CompoundTag): Map<number, CompoundTag> {
  const out = new Map<number, CompoundTag>();
  for (const section of listAt(chunk, 'sections')) {
    const y = numberAt(section, 'Y');
    if (section.type === TAG.compound && y !== undefined) out.set(y, section);
  }
  return out;
}

/**
 * A section's `block_states` in the form of 1.16 to today: `indices` (4,096 palette indices)
 * packed at `max(4, ceil(log2(palette size)))` bits, entries never spanning two longs, and no
 * `data` for a palette of one.
 */
export function packBlockStates(palette: Tag[], indices: Uint16Array): CompoundTag {
  if (palette.length <= 1) return compound({ palette: list(palette) });
  const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
  const perLong = Math.floor(64 / bits);
  const longs = new BigUint64Array(Math.ceil(4096 / perLong));
  for (let i = 0; i < 4096; i++) {
    const at = Math.floor(i / perLong);
    longs[at] =
      (longs[at] as bigint) | (BigInt(indices[i] as number) << BigInt((i % perLong) * bits));
  }
  return compound({
    palette: list(palette),
    data: longArray(new BigInt64Array(longs.buffer)),
  });
}

/**
 * A palette entry for a state in the form a release of data version `dataVersion` wrote:
 * `{ Name, Properties }` below {@link LOWER_CASE_KEYS_DATA_VERSION}, `{ id, properties }` from it.
 */
export function paletteEntry(state: string, dataVersion: number): Tag {
  const { name, properties } = parseState(state);
  const lower = dataVersion >= LOWER_CASE_KEYS_DATA_VERSION;
  const keys = Object.keys(properties).sort();
  return compound({
    [lower ? 'id' : 'Name']: string(name),
    [lower ? 'properties' : 'Properties']:
      keys.length === 0
        ? undefined
        : compound(Object.fromEntries(keys.map((key) => [key, string(properties[key] as string)]))),
  });
}

/**
 * The first data version whose block states are saved with the keys `id` and `properties`
 * (measured for structure templates by B547: `Name` places as air from here on). The tool feeds
 * each old release its own form; a release fed the wrong one comes back as air, which
 * `measure.ts` refuses.
 */
export const LOWER_CASE_KEYS_DATA_VERSION = 5006;
