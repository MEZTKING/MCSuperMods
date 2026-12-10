/**
 * Version 2 pack files and their version 2 index (gitformat-pack). The index is read whole (28
 * bytes an object and the fan-out table); a pack is only ever read by ranges: an entry's
 * header, then its compressed data, which ends where the next entry by offset starts (or at the
 * pack's 20-byte trailer).
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';
import type { GitFileReader } from './paths';

/** Git's object types as a pack numbers them (5 is reserved). */
export const PACK_TYPES = Object.freeze({
  commit: 1,
  tree: 2,
  blob: 3,
  tag: 4,
  ofsDelta: 6,
  refDelta: 7,
});

/** The four kinds of object. */
export type GitObjectType = 'commit' | 'tree' | 'blob' | 'tag';

const TYPE_NAMES: Record<number, GitObjectType> = { 1: 'commit', 2: 'tree', 3: 'blob', 4: 'tag' };

/** The object type a pack's type number names, or `undefined` for deltas and reserved numbers. */
export function packTypeName(type: number): GitObjectType | undefined {
  return TYPE_NAMES[type];
}

/** The largest pack read: 2 GB. */
export const MAX_PACK_BYTES = 2 ** 31;

/** A parsed pack index: names in order, their offsets, and the offsets sorted for spans. */
export interface PackIndex {
  count: number;
  fanout: Uint32Array;
  /** The object names, 20 bytes each, sorted. */
  names: Uint8Array;
  /** The offset of each name, in name order. */
  offsets: Float64Array;
  /** Every offset, ascending. */
  sortedOffsets: Float64Array;
  /** The pack checksum the index records. */
  packChecksum: Uint8Array;
}

function u32(bytes: Uint8Array, at: number): number {
  const a = bytes[at];
  const b = bytes[at + 1];
  const c = bytes[at + 2];
  const d = bytes[at + 3];
  if (a === undefined || b === undefined || c === undefined || d === undefined) {
    throw new GitReadError('damaged', 'Pack index cut short.');
  }
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}

/** Parses a version 2 pack index. A version 1 index is refused as unsupported. */
export function parsePackIndex(bytes: Uint8Array): PackIndex {
  if (bytes.length < 8 + 256 * 4 + 40) throw new GitReadError('damaged', 'Pack index too short.');
  if (bytes[0] !== 0xff || bytes[1] !== 0x74 || bytes[2] !== 0x4f || bytes[3] !== 0x63) {
    throw new GitReadError('unsupported', 'Pack index of version 1.');
  }
  const version = u32(bytes, 4);
  if (version !== 2) throw new GitReadError('unsupported', `Pack index version ${version}.`);
  const fanout = new Uint32Array(256);
  let previous = 0;
  for (let i = 0; i < 256; i++) {
    const value = u32(bytes, 8 + i * 4);
    if (value < previous) throw new GitReadError('damaged', 'Pack index fan-out goes down.');
    fanout[i] = value;
    previous = value;
  }
  const count = fanout[255] as number;
  const namesAt = 8 + 1024;
  const crcAt = namesAt + count * 20;
  const offsetsAt = crcAt + count * 4;
  const largeAt = offsetsAt + count * 4;
  if (bytes.length < largeAt + 40) throw new GitReadError('damaged', 'Pack index cut short.');
  const names = bytes.subarray(namesAt, crcAt);
  const offsets = new Float64Array(count);
  let largeCount = 0;
  for (let i = 0; i < count; i++) {
    const value = u32(bytes, offsetsAt + i * 4);
    if ((value & 0x80000000) !== 0) {
      const slot = value & 0x7fffffff;
      const at = largeAt + slot * 8;
      if (at + 8 > bytes.length - 40) throw new GitReadError('damaged', 'Large offset missing.');
      offsets[i] = u32(bytes, at) * 2 ** 32 + u32(bytes, at + 4);
      largeCount = Math.max(largeCount, slot + 1);
    } else {
      offsets[i] = value;
    }
  }
  const trailerAt = largeAt + largeCount * 8;
  if (trailerAt + 40 !== bytes.length) {
    throw new GitReadError('damaged', 'Pack index has the wrong length.');
  }
  const sortedOffsets = Float64Array.from(offsets).sort();
  return {
    count,
    fanout,
    names,
    offsets,
    sortedOffsets,
    packChecksum: bytes.subarray(trailerAt, trailerAt + 20),
  };
}

function compareName(names: Uint8Array, position: number, id: Uint8Array): number {
  const at = position * 20;
  for (let i = 0; i < 20; i++) {
    const d = (names[at + i] as number) - (id[i] as number);
    if (d !== 0) return d;
  }
  return 0;
}

/** The offset of an object in the pack, or `-1` when the index does not name it. */
export function findInPackIndex(index: PackIndex, id: Uint8Array): number {
  const first = id[0] as number;
  let low = first === 0 ? 0 : (index.fanout[first - 1] as number);
  let high = (index.fanout[first] as number) - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const c = compareName(index.names, mid, id);
    if (c === 0) return index.offsets[mid] as number;
    if (c < 0) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}

/** Where an entry's data ends: the next entry's offset, or the pack's trailer. */
export function entryEnd(index: PackIndex, offset: number, packSize: number): number {
  const sorted = index.sortedOffsets;
  let low = 0;
  let high = sorted.length - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    const v = sorted[mid] as number;
    if (v === offset) return mid + 1 < sorted.length ? (sorted[mid + 1] as number) : packSize - 20;
    if (v < offset) low = mid + 1;
    else high = mid - 1;
  }
  throw new GitReadError('damaged', `No pack entry starts at ${offset}.`);
}

/** An entry's header: its type number, its size, and its base when it is a delta. */
export interface PackEntryHeader {
  type: number;
  /** The inflated size: the object's, or for a delta the delta's own. */
  size: number;
  /** Bytes of header before the compressed data. */
  headerLength: number;
  /** For an offset delta: the base's offset in the same pack. */
  baseOffset?: number;
  /** For a ref delta: the base's 20-byte name. */
  baseId?: Uint8Array;
}

/** Parses an entry's header from the bytes at its offset (32 bytes are always enough). */
export function parseEntryHeader(bytes: Uint8Array, offset: number): PackEntryHeader {
  let i = 0;
  let b = bytes[i++];
  if (b === undefined) throw new GitReadError('damaged', 'Pack entry cut short.');
  const type = (b >> 4) & 7;
  let size = b & 0x0f;
  let shift = 4;
  while ((b & 0x80) !== 0) {
    b = bytes[i++];
    if (b === undefined || shift > 49)
      throw new GitReadError('damaged', 'Pack entry size cut short.');
    size += (b & 0x7f) * 2 ** shift;
    shift += 7;
  }
  if (type === PACK_TYPES.ofsDelta) {
    b = bytes[i++];
    if (b === undefined) throw new GitReadError('damaged', 'Offset delta cut short.');
    let back = b & 0x7f;
    while ((b & 0x80) !== 0) {
      b = bytes[i++];
      if (b === undefined || back > 2 ** 45) {
        throw new GitReadError('damaged', 'Offset delta cut short.');
      }
      back = (back + 1) * 128 + (b & 0x7f);
    }
    if (back <= 0 || offset - back < 12)
      throw new GitReadError('damaged', 'Offset delta points outside.');
    return { type, size, headerLength: i, baseOffset: offset - back };
  }
  if (type === PACK_TYPES.refDelta) {
    if (bytes.length < i + 20) throw new GitReadError('damaged', 'Ref delta cut short.');
    return { type, size, headerLength: i + 20, baseId: bytes.slice(i, i + 20) };
  }
  if (packTypeName(type) === undefined) {
    throw new GitReadError('damaged', `Pack entry of type ${type}.`);
  }
  return { type, size, headerLength: i };
}

/** One pack opened: its path, size and index. */
export interface GitPack {
  name: string;
  path: string;
  size: number;
  index: PackIndex;
}

/**
 * Opens a pack: checks its size (2 GB at most), reads its index, and checks the pack's header
 * (`PACK`, version 2 or 3, the index's count).
 */
export async function openPack(
  reader: GitFileReader,
  name: string,
  packPath: string,
  indexPath: string,
  packSize: number,
): Promise<GitPack> {
  if (packSize > MAX_PACK_BYTES) {
    throw new GitReadError('pack-too-large', `${name} is ${packSize} bytes.`);
  }
  const index = parsePackIndex(await reader.readFile(indexPath));
  const head = await reader.readRange(packPath, 0, 12);
  if (
    head.length < 12 ||
    head[0] !== 0x50 ||
    head[1] !== 0x41 ||
    head[2] !== 0x43 ||
    head[3] !== 0x4b
  ) {
    throw new GitReadError('damaged', `${name} is not a pack.`);
  }
  const version = u32(head, 4);
  if (version !== 2 && version !== 3)
    throw new GitReadError('unsupported', `Pack version ${version}.`);
  if (u32(head, 8) !== index.count) {
    throw new GitReadError('damaged', `${name} and its index disagree on the count.`);
  }
  if (packSize < 32) throw new GitReadError('damaged', `${name} is too short.`);
  return { name, path: packPath, size: packSize, index };
}
