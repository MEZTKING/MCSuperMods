/**
 * What the readers and writers share: the growing list of blocks, the palette of normalised
 * states, the order and uniqueness of positions, and the problems' wording.
 */
import type { Problem } from '@msm/plugin-api';
import { BlockStateError, parseBlockState, printBlockState } from '../nbt/block-state';
import type { CopiedBlocks } from './types';

/** Thrown inside this folder for a file that is NBT but not what the reader expects. */
export class FormatError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'FormatError';
    this.code = code;
  }
}

/** The file is not NBT at all, or damaged. */
export const UNREADABLE = 'structures.format-unreadable';
/** The file is NBT but not of the format asked for. */
export const WRONG_KIND = 'structures.format-wrong-kind';
/** The file's own contents disagree with each other. */
export const CORRUPT = 'structures.format-corrupt';
/** The format's version is one this reader does not take. */
export const UNSUPPORTED_VERSION = 'structures.format-unsupported-version';
/** The box or the number of blocks is over the reader's limits. */
export const TOO_LARGE = 'structures.format-too-large';
/** Blocks handed to a writer that it cannot write. */
export const BAD_BLOCKS = 'structures.format-bad-blocks';

const AIR = new Set(['minecraft:air', 'minecraft:cave_air', 'minecraft:void_air']);

/** The block that stands for "nothing here" in a structure file; read as a missing position. */
export const STRUCTURE_VOID = 'minecraft:structure_void';

/** Whether a position holding `name` is left out of {@link CopiedBlocks}: air of any kind, or structure void. */
export function isLeftOut(name: string): boolean {
  return AIR.has(name) || name === STRUCTURE_VOID;
}

/** The block name of a normalised state. */
export function nameOfState(state: string): string {
  const open = state.indexOf('[');
  return open < 0 ? state : state.slice(0, open);
}

/**
 * A state in its normal form: the namespaced name, then the properties sorted by name.
 *
 * @throws {@link FormatError} `structures.format-corrupt` if the text is no block state.
 */
export function normalState(text: string): string {
  try {
    return printBlockState(parseBlockState(text));
  } catch (error) {
    if (error instanceof BlockStateError) throw new FormatError(CORRUPT, error.message);
    throw error;
  }
}

/** A state from a name and its properties, in normal form. */
export function stateOf(name: string, properties: Readonly<Record<string, string>>): string {
  const keys = Object.keys(properties).sort();
  if (keys.length === 0) return normalState(name);
  return normalState(`${name}[${keys.map((key) => `${key}=${properties[key]}`).join(',')}]`);
}

/** The palette a reader builds: normalised states, each once, air and structure void left out. */
export class Palette {
  readonly states: string[] = [];
  private readonly indexes = new Map<string, number>();

  /** The index of a normalised state, or -1 for one that is left out. */
  add(state: string): number {
    if (isLeftOut(nameOfState(state))) return -1;
    let index = this.indexes.get(state);
    if (index === undefined) {
      index = this.states.length;
      this.states.push(state);
      this.indexes.set(state, index);
    }
    return index;
  }
}

/** Blocks as they are found: four ints a block in one growing `Int32Array`. */
export class BlockList {
  data: Int32Array;
  /** Blocks held. */
  count = 0;
  private readonly limit: number;

  constructor(limit: number, capacity = 4096) {
    this.limit = Math.max(1, limit);
    this.data = new Int32Array(4 * Math.min(Math.max(capacity, 16), this.limit));
  }

  /**
   * Adds a block.
   *
   * @throws {@link FormatError} `structures.format-too-large` past the limit.
   */
  push(x: number, y: number, z: number, state: number): void {
    let at = this.count * 4;
    if (at >= this.data.length) {
      if (this.count >= this.limit) {
        throw new FormatError(
          TOO_LARGE,
          `The file holds more than ${this.limit.toLocaleString('en-GB')} blocks.`,
        );
      }
      const grown = new Int32Array(4 * Math.min(this.count * 2, this.limit));
      grown.set(this.data);
      this.data = grown;
      at = this.count * 4;
    }
    const data = this.data;
    data[at] = x;
    data[at + 1] = y;
    data[at + 2] = z;
    data[at + 3] = state;
    this.count += 1;
  }
}

/** Whether blocks are in order (y, then z, then x) with no position twice. */
export function inOrder(blocks: Int32Array): boolean {
  for (let at = 4; at < blocks.length; at += 4) {
    const dy = (blocks[at + 1] as number) - (blocks[at - 3] as number);
    if (dy > 0) continue;
    if (dy < 0) return false;
    const dz = (blocks[at + 2] as number) - (blocks[at - 2] as number);
    if (dz > 0) continue;
    if (dz < 0 || (blocks[at] as number) <= (blocks[at - 4] as number)) return false;
  }
  return true;
}

/**
 * Blocks in order (y, then z, then x), each position once: of two blocks at one position the
 * later one stays. Answers `blocks` itself when it is in order already.
 */
export function ordered(blocks: Int32Array, size: readonly number[]): Int32Array {
  if (inOrder(blocks)) return blocks;
  const count = blocks.length / 4;
  const [sx, , sz] = size as [number, number, number];
  // A position's place in the box as one number (exact in a double for any box a reader takes).
  const keys = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const at = i * 4;
    keys[i] =
      ((blocks[at + 1] as number) * sz + (blocks[at + 2] as number)) * sx + (blocks[at] as number);
  }
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) order[i] = i;
  order.sort((a, b) => (keys[a] as number) - (keys[b] as number) || a - b);
  const out = new Int32Array(blocks.length);
  let kept = 0;
  for (let i = 0; i < count; i += 1) {
    const from = (order[i] as number) * 4;
    // The later of two blocks at one position overwrites the earlier.
    if (i > 0 && keys[order[i] as number] === keys[order[i - 1] as number]) kept -= 1;
    const to = kept * 4;
    out[to] = blocks[from] as number;
    out[to + 1] = blocks[from + 1] as number;
    out[to + 2] = blocks[from + 2] as number;
    out[to + 3] = blocks[from + 3] as number;
    kept += 1;
  }
  return kept === count ? out : out.slice(0, kept * 4);
}

/** The palette index of the block at a position of ordered blocks, or -1 when there is none. */
export function blockAt(blocks: Int32Array, x: number, y: number, z: number): number {
  let low = 0;
  let high = blocks.length / 4 - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const at = middle * 4;
    const order =
      (blocks[at + 1] as number) - y ||
      (blocks[at + 2] as number) - z ||
      (blocks[at] as number) - x;
    if (order === 0) return blocks[at + 3] as number;
    if (order < 0) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

/**
 * Drops palette entries no block uses and renumbers the blocks in place, keeping the order of
 * the entries that stay.
 */
export function usedPalette(palette: readonly string[], blocks: Int32Array): string[] {
  const used = new Uint8Array(palette.length);
  let distinct = 0;
  for (let at = 3; at < blocks.length; at += 4) {
    const index = blocks[at] as number;
    if (used[index] === 0) {
      used[index] = 1;
      distinct += 1;
    }
  }
  if (distinct === palette.length) return [...palette];
  const renumber = new Int32Array(palette.length);
  const kept: string[] = [];
  for (let index = 0; index < palette.length; index += 1) {
    if (used[index] === 0) continue;
    renumber[index] = kept.length;
    kept.push(palette[index] as string);
  }
  for (let at = 3; at < blocks.length; at += 4)
    blocks[at] = renumber[blocks[at] as number] as number;
  return kept;
}

/** Orders block entities as blocks are (y, then z, then x); of two at one position the later stays. */
export function orderedBlockEntities(
  entities: CopiedBlocks['blockEntities'],
): CopiedBlocks['blockEntities'] {
  const byPos = new Map<string, CopiedBlocks['blockEntities'][number]>();
  for (const entity of entities) byPos.set(entity.pos.join(','), entity);
  return [...byPos.values()].sort(
    (a, b) => a.pos[1] - b.pos[1] || a.pos[2] - b.pos[2] || a.pos[0] - b.pos[0],
  );
}

/** A size that is three whole numbers of at least 1. */
export function isSize(size: readonly number[] | undefined): size is [number, number, number] {
  return (
    size !== undefined &&
    size.length === 3 &&
    size.every((axis) => Number.isInteger(axis) && axis >= 1)
  );
}

/** A problem of this folder. */
export function problem(severity: Problem['severity'], code: string, message: string): Problem {
  return { severity, code, message };
}

/** The `structures.newer-data-version` info of the plugin's importers, or none. */
export function newerDataVersion(
  fileVersion: number | undefined,
  targetVersion: number | undefined,
): Problem[] {
  if (fileVersion === undefined || targetVersion === undefined) return [];
  if (fileVersion <= targetVersion) return [];
  return [
    problem(
      'info',
      'structures.newer-data-version',
      `The file was saved by a newer game (data version ${fileVersion}) than the target (${targetVersion}); blocks or data the target does not know may fail to load.`,
    ),
  ];
}

/** The first data version after the flattening (1.13's 17w47a): below it, blocks have 1.12 names. */
export const FLATTENING_DATA_VERSION = 1451;

/**
 * Turns the states of a file from before the flattening into the target's, through the target's
 * table of 1.12 named states. A state the table does not hold stays as the file wrote it.
 *
 * @returns The states and how many the table did not hold.
 */
export function fromLegacyNames(
  states: readonly string[],
  table: Readonly<Record<string, string>> | undefined,
): { states: string[]; unknown: number } {
  let unknown = 0;
  const out = states.map((state) => {
    const bare = state.startsWith('minecraft:') ? state.slice('minecraft:'.length) : state;
    const found = table?.[state] ?? table?.[bare];
    if (found === undefined) {
      if (!isLeftOut(nameOfState(state))) unknown += 1;
      return state;
    }
    return normalState(found);
  });
  return { states: out, unknown };
}

/** The problems {@link fromLegacyNames} leaves: what was converted, and what could not be. */
export function legacyNameProblems(count: number, unknown: number, hasTable: boolean): Problem[] {
  if (!hasTable) {
    return [
      problem(
        'warning',
        'structures.format-legacy-names',
        'The file is from before Minecraft 1.13 and names its blocks the old way; without the table of old names they are kept as written.',
      ),
    ];
  }
  const problems = [
    problem(
      'info',
      'structures.format-legacy-names',
      `The file is from before Minecraft 1.13; ${count - unknown} of its ${count} kinds of block were turned into today's names.`,
    ),
  ];
  if (unknown > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-unknown-legacy-name',
        `${unknown} kinds of block have names the table of old names does not hold; they are kept as written.`,
      ),
    );
  }
  return problems;
}

/**
 * Checks blocks handed to a writer and puts them in order.
 *
 * @throws {@link FormatError} `structures.format-bad-blocks` if a position lies outside the size
 *   or a palette index outside the palette.
 */
export function blocksForWriting(blocks: CopiedBlocks): Int32Array {
  if (!isSize(blocks.size)) {
    throw new FormatError(BAD_BLOCKS, 'The size must be three whole numbers of at least 1.');
  }
  const data = blocks.blocks;
  if (data.length % 4 !== 0) {
    throw new FormatError(BAD_BLOCKS, 'The blocks must be four numbers a block.');
  }
  const [sx, sy, sz] = blocks.size;
  const states = blocks.palette.length;
  for (let at = 0; at < data.length; at += 4) {
    const x = data[at] as number;
    const y = data[at + 1] as number;
    const z = data[at + 2] as number;
    const state = data[at + 3] as number;
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) {
      throw new FormatError(BAD_BLOCKS, `A block at ${x}, ${y}, ${z} lies outside the size.`);
    }
    if (state < 0 || state >= states) {
      throw new FormatError(BAD_BLOCKS, `A block uses palette entry ${state}, which is not there.`);
    }
  }
  return ordered(data, blocks.size);
}
