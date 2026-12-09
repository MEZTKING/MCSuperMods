/**
 * Small tools over {@link CopiedBlocks}' typed array: the order, a look-up by position, block
 * state strings, and the one form two copies are compared in.
 */
import type { CopiedBlocks, Vec3 } from './types';

/** A block state in parts: the namespaced name and its properties. */
export interface StateParts {
  name: string;
  properties: Record<string, string>;
}

/**
 * Splits a block state string. It never throws: text that is not a state gives its trimmed self
 * as the name.
 *
 * @param state - For example `minecraft:oak_stairs[facing=east,half=bottom]`.
 */
export function parseState(state: string): StateParts {
  const text = state.trim();
  const open = text.indexOf('[');
  const rawName = (open < 0 ? text : text.slice(0, open)).trim();
  const name = rawName.includes(':') ? rawName : `minecraft:${rawName}`;
  const properties: Record<string, string> = {};
  if (open >= 0) {
    const close = text.endsWith(']') ? text.length - 1 : text.length;
    for (const pair of text.slice(open + 1, close).split(',')) {
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const key = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (key !== '' && value !== '') properties[key] = value;
    }
  }
  return { name, properties };
}

/** A block state string: the name, then the properties sorted by name. */
export function formatState(name: string, properties: Readonly<Record<string, string>>): string {
  const keys = Object.keys(properties).sort();
  if (keys.length === 0) return name;
  return `${name}[${keys.map((key) => `${key}=${properties[key]}`).join(',')}]`;
}

/** The block's name of a state string, with its namespace. */
export function nameOfState(state: string): string {
  const open = state.indexOf('[');
  const name = (open < 0 ? state : state.slice(0, open)).trim();
  return name.includes(':') ? name : `minecraft:${name}`;
}

/** The number of blocks in a block array. */
export function blockCount(blocks: Int32Array): number {
  return blocks.length >> 2;
}

/**
 * Sorts a block array by y, then z, then x, as {@link CopiedBlocks.blocks} is kept.
 *
 * @param blocks - Four ints a block; not changed.
 * @param size - The box every position lies in.
 * @returns A new array in order (the same array when it is in order already).
 */
export function sortBlocks(blocks: Int32Array, size: Readonly<Vec3>): Int32Array {
  const count = blocks.length >> 2;
  const sx = Math.max(1, size[0]);
  const sz = Math.max(1, size[2]);
  let inOrder = true;
  let last = -1;
  for (let i = 0; i < count; i += 1) {
    const at = i * 4;
    const key =
      ((blocks[at + 1] as number) * sz + (blocks[at + 2] as number)) * sx + (blocks[at] as number);
    if (key < last) {
      inOrder = false;
      break;
    }
    last = key;
  }
  if (inOrder) return blocks;
  // A position's key is under 2^27 at D9's box and an index under 2^24, so both fit one double.
  const SHIFT = 2 ** 24;
  if (count >= SHIFT) throw new RangeError('Too many blocks to sort.');
  const keys = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const at = i * 4;
    const key =
      ((blocks[at + 1] as number) * sz + (blocks[at + 2] as number)) * sx + (blocks[at] as number);
    keys[i] = key * SHIFT + i;
  }
  keys.sort();
  const sorted = new Int32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const from = ((keys[i] as number) % SHIFT) * 4;
    sorted[i * 4] = blocks[from] as number;
    sorted[i * 4 + 1] = blocks[from + 1] as number;
    sorted[i * 4 + 2] = blocks[from + 2] as number;
    sorted[i * 4 + 3] = blocks[from + 3] as number;
  }
  return sorted;
}

/**
 * Finds a position in a sorted block array.
 *
 * @returns The block's number (its ints start at four times it), or -1 for air.
 */
export function blockIndexAt(blocks: Int32Array, x: number, y: number, z: number): number {
  let low = 0;
  let high = (blocks.length >> 2) - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const at = mid * 4;
    const order =
      (blocks[at + 1] as number) - y ||
      (blocks[at + 2] as number) - z ||
      (blocks[at] as number) - x;
    if (order === 0) return mid;
    if (order < 0) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}

/** The state at a position of a copy, or `undefined` for air. */
export function stateAt(blocks: CopiedBlocks, x: number, y: number, z: number): string | undefined {
  const index = blockIndexAt(blocks.blocks, x, y, z);
  return index < 0 ? undefined : blocks.palette[blocks.blocks[index * 4 + 3] as number];
}

function comparePos(a: readonly number[], b: readonly number[]): number {
  return (
    (a[1] as number) - (b[1] as number) ||
    (a[2] as number) - (b[2] as number) ||
    (a[0] as number) - (b[0] as number)
  );
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const order = (a[i] as number) - (b[i] as number);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

/**
 * A copy in the one form two copies are compared in: the palette sorted by its strings with
 * entries no block uses left out, the blocks in order, block entities and entities ordered by
 * position (then by their bytes). The blocks themselves are the same.
 *
 * @param blocks - The copy; not changed.
 */
export function canonicalBlocks(blocks: CopiedBlocks): CopiedBlocks {
  const used = new Uint8Array(blocks.palette.length);
  const data = blocks.blocks;
  for (let at = 3; at < data.length; at += 4) used[data[at] as number] = 1;
  const order = blocks.palette
    .map((state, index) => ({ state, index }))
    .filter((entry) => used[entry.index] === 1)
    .sort((a, b) => (a.state < b.state ? -1 : a.state > b.state ? 1 : a.index - b.index));
  const palette: string[] = [];
  const remap = new Int32Array(blocks.palette.length).fill(-1);
  for (const entry of order) {
    if (palette[palette.length - 1] !== entry.state) palette.push(entry.state);
    remap[entry.index] = palette.length - 1;
  }
  const sorted = sortBlocks(data, blocks.size);
  const out = new Int32Array(sorted.length);
  for (let at = 0; at + 3 < sorted.length; at += 4) {
    out[at] = sorted[at] as number;
    out[at + 1] = sorted[at + 1] as number;
    out[at + 2] = sorted[at + 2] as number;
    out[at + 3] = remap[sorted[at + 3] as number] as number;
  }
  const result: CopiedBlocks = {
    size: [blocks.size[0], blocks.size[1], blocks.size[2]],
    palette,
    blocks: out,
    blockEntities: blocks.blockEntities
      .map((entity) => ({ pos: [...entity.pos] as Vec3, nbt: entity.nbt }))
      .sort((a, b) => comparePos(a.pos, b.pos) || compareBytes(a.nbt, b.nbt)),
    entities: blocks.entities
      .map((entity) => ({ pos: [...entity.pos] as Vec3, nbt: entity.nbt }))
      .sort((a, b) => comparePos(a.pos, b.pos) || compareBytes(a.nbt, b.nbt)),
  };
  if (blocks.dataVersion !== undefined) result.dataVersion = blocks.dataVersion;
  if (blocks.name !== undefined) result.name = blocks.name;
  if (blocks.author !== undefined) result.author = blocks.author;
  return result;
}

/**
 * Whether two copies hold the same box, blocks, block entities and entities, whatever the order
 * of their palettes. The data version, name and author are not compared.
 */
export function sameBlocks(a: CopiedBlocks, b: CopiedBlocks): boolean {
  const x = canonicalBlocks(a);
  const y = canonicalBlocks(b);
  if (x.size[0] !== y.size[0] || x.size[1] !== y.size[1] || x.size[2] !== y.size[2]) return false;
  if (x.palette.length !== y.palette.length || x.blocks.length !== y.blocks.length) return false;
  if (x.palette.some((state, index) => state !== y.palette[index])) return false;
  for (let i = 0; i < x.blocks.length; i += 1) if (x.blocks[i] !== y.blocks[i]) return false;
  const sameList = (p: CopiedBlocks['blockEntities'], q: CopiedBlocks['blockEntities']): boolean =>
    p.length === q.length &&
    p.every((entity, index) => {
      const other = q[index];
      return (
        other !== undefined &&
        entity.pos[0] === other.pos[0] &&
        entity.pos[1] === other.pos[1] &&
        entity.pos[2] === other.pos[2] &&
        compareBytes(entity.nbt, other.nbt) === 0
      );
    });
  return sameList(x.blockEntities, y.blockEntities) && sameList(x.entities, y.entities);
}
