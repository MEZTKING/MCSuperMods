/**
 * Little-endian NBT as Bedrock keeps it on disk: a reader and a writer of our own (ADR 0146 A7).
 * deepslate's NBT module reads little-endian files but swaps the two halves of every long, and
 * Bedrock keeps seeds, times and actor ids in longs, so Bedrock's NBT never goes through it.
 *
 * Values are tagged (`{ t, v }`), so what is written back has the tag types it was read with: a
 * Bedrock block state is a byte, an int or a string, and a writer that guesses from the value
 * gets them wrong. Longs are `bigint`. Strings are UTF-8 with an unsigned 16-bit length.
 * {@link readNbt} says where it stopped, because Bedrock stores compounds one after another with
 * no length between them (a sub-chunk's palette, a chunk's block entities, an actor record).
 *
 * @packageDocumentation
 */

import { BedrockReadError } from './errors';

/** The tag type numbers of NBT. */
export const BEDROCK_NBT_TAG = {
  end: 0,
  byte: 1,
  short: 2,
  int: 3,
  long: 4,
  float: 5,
  double: 6,
  byteArray: 7,
  string: 8,
  list: 9,
  compound: 10,
  intArray: 11,
  longArray: 12,
} as const;

/** One NBT value with its tag type. A list also carries the tag type of its items (`of`). */
export type BedrockNbt =
  | { t: 1 | 2 | 3 | 5 | 6; v: number }
  | { t: 4; v: bigint }
  | { t: 7; v: Int8Array }
  | { t: 8; v: string }
  | { t: 9; of: number; v: BedrockNbt[] }
  | { t: 10; v: Record<string, BedrockNbt> }
  | { t: 11; v: Int32Array }
  | { t: 12; v: BigInt64Array };

/** A compound: its members by name, in the order they were read. */
export type BedrockNbtCompound = Extract<BedrockNbt, { t: 10 }>;

/** How deep compounds and lists may nest before {@link readNbt} refuses. */
export const BEDROCK_NBT_MAX_DEPTH = 512;

/** Options of {@link readNbt}. */
export interface ReadNbtOptions {
  /** The deepest nesting read; {@link BEDROCK_NBT_MAX_DEPTH} when left out. */
  maxDepth?: number;
}

/** What {@link readNbt} read: the root's name, the root and the offset after it. */
export interface ReadNbtResult {
  name: string;
  root: BedrockNbtCompound;
  /** The offset of the first byte after the compound. */
  end: number;
}

const decoder = /* @__PURE__ */ new TextDecoder('utf-8');
const encoder = /* @__PURE__ */ new TextEncoder();

function cutShort(at: number): BedrockReadError {
  return new BedrockReadError('bad-nbt', `Little-endian NBT is cut short at byte ${at}.`);
}

/**
 * Reads one named compound starting at `offset`.
 *
 * @throws BedrockReadError `bad-nbt` when the bytes do not start with a compound, run out, nest
 *   deeper than the limit or hold an unknown tag type.
 */
export function readNbt(
  bytes: Uint8Array,
  offset = 0,
  options: ReadNbtOptions = {},
): ReadNbtResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const maxDepth = options.maxDepth ?? BEDROCK_NBT_MAX_DEPTH;
  const size = bytes.length;
  let pos = offset;

  const need = (count: number): void => {
    if (count < 0 || pos + count > size) throw cutShort(pos);
  };
  const text = (): string => {
    need(2);
    const length = view.getUint16(pos, true);
    pos += 2;
    need(length);
    const value = decoder.decode(bytes.subarray(pos, pos + length));
    pos += length;
    return value;
  };
  const length = (): number => {
    need(4);
    const value = view.getInt32(pos, true);
    pos += 4;
    if (value < 0) {
      throw new BedrockReadError('bad-nbt', `Little-endian NBT has a negative length at ${pos}.`);
    }
    return value;
  };
  const payload = (type: number, depth: number): BedrockNbt => {
    switch (type) {
      case 1:
        need(1);
        pos += 1;
        return { t: 1, v: view.getInt8(pos - 1) };
      case 2:
        need(2);
        pos += 2;
        return { t: 2, v: view.getInt16(pos - 2, true) };
      case 3:
        need(4);
        pos += 4;
        return { t: 3, v: view.getInt32(pos - 4, true) };
      case 4:
        need(8);
        pos += 8;
        return { t: 4, v: view.getBigInt64(pos - 8, true) };
      case 5:
        need(4);
        pos += 4;
        return { t: 5, v: view.getFloat32(pos - 4, true) };
      case 6:
        need(8);
        pos += 8;
        return { t: 6, v: view.getFloat64(pos - 8, true) };
      case 7: {
        const count = length();
        need(count);
        const v = new Int8Array(count);
        v.set(new Int8Array(bytes.buffer, bytes.byteOffset + pos, count));
        pos += count;
        return { t: 7, v };
      }
      case 8:
        return { t: 8, v: text() };
      case 9: {
        need(1);
        const of = bytes[pos] as number;
        pos += 1;
        const count = length();
        if (depth >= maxDepth) {
          throw new BedrockReadError('bad-nbt', 'Little-endian NBT nests too deep.');
        }
        // An end-typed list has no items whatever its count says (the game writes 0).
        if (of === 0) return { t: 9, of, v: [] };
        // Every item is at least one byte, so a count past the end is a broken file.
        if (count > size - pos) throw cutShort(pos);
        const v: BedrockNbt[] = [];
        for (let i = 0; i < count; i += 1) v.push(payload(of, depth + 1));
        return { t: 9, of, v };
      }
      case 10: {
        if (depth >= maxDepth) {
          throw new BedrockReadError('bad-nbt', 'Little-endian NBT nests too deep.');
        }
        const v: Record<string, BedrockNbt> = Object.create(null) as Record<string, BedrockNbt>;
        for (;;) {
          need(1);
          const child = bytes[pos] as number;
          pos += 1;
          if (child === 0) break;
          const name = text();
          v[name] = payload(child, depth + 1);
        }
        return { t: 10, v };
      }
      case 11: {
        const count = length();
        need(count * 4);
        const v = new Int32Array(count);
        for (let i = 0; i < count; i += 1) v[i] = view.getInt32(pos + i * 4, true);
        pos += count * 4;
        return { t: 11, v };
      }
      case 12: {
        const count = length();
        need(count * 8);
        const v = new BigInt64Array(count);
        for (let i = 0; i < count; i += 1) v[i] = view.getBigInt64(pos + i * 8, true);
        pos += count * 8;
        return { t: 12, v };
      }
      default:
        throw new BedrockReadError(
          'bad-nbt',
          `Little-endian NBT has an unknown tag type ${type} at byte ${pos}.`,
        );
    }
  };

  need(1);
  if (bytes[pos] !== BEDROCK_NBT_TAG.compound) {
    throw new BedrockReadError('bad-nbt', `No NBT compound starts at byte ${offset}.`);
  }
  pos += 1;
  const name = text();
  const root = payload(BEDROCK_NBT_TAG.compound, 0) as BedrockNbtCompound;
  return { name, root, end: pos };
}

/**
 * Every compound stored one after another from `offset` to the end of the bytes (a chunk's block
 * entities, the older entity record).
 *
 * @throws BedrockReadError `bad-nbt` as {@link readNbt}.
 */
export function readNbtSequence(
  bytes: Uint8Array,
  offset = 0,
  options: ReadNbtOptions = {},
): BedrockNbtCompound[] {
  const out: BedrockNbtCompound[] = [];
  let pos = offset;
  while (pos < bytes.length) {
    const { root, end } = readNbt(bytes, pos, options);
    out.push(root);
    pos = end;
  }
  return out;
}

/** A growing byte buffer for the writer. */
class Out {
  private bytes = new Uint8Array(256);
  private view = new DataView(this.bytes.buffer);
  length = 0;

  /** Makes room for `count` bytes; the caller reads `bytes` and `view` only after it returns. */
  private room(count: number): number {
    const at = this.length;
    if (at + count > this.bytes.length) {
      const grown = new Uint8Array(Math.max(this.bytes.length * 2, at + count));
      grown.set(this.bytes.subarray(0, at));
      this.bytes = grown;
      this.view = new DataView(grown.buffer);
    }
    this.length = at + count;
    return at;
  }
  u8(value: number): void {
    const at = this.room(1);
    this.bytes[at] = value;
  }
  i8(value: number): void {
    const at = this.room(1);
    this.view.setInt8(at, value);
  }
  i16(value: number): void {
    const at = this.room(2);
    this.view.setInt16(at, value, true);
  }
  u16(value: number): void {
    const at = this.room(2);
    this.view.setUint16(at, value, true);
  }
  i32(value: number): void {
    const at = this.room(4);
    this.view.setInt32(at, value, true);
  }
  i64(value: bigint): void {
    const at = this.room(8);
    this.view.setBigInt64(at, value, true);
  }
  f32(value: number): void {
    const at = this.room(4);
    this.view.setFloat32(at, value, true);
  }
  f64(value: number): void {
    const at = this.room(8);
    this.view.setFloat64(at, value, true);
  }
  raw(value: Uint8Array): void {
    const at = this.room(value.length);
    this.bytes.set(value, at);
  }
  text(value: string): void {
    const utf8 = encoder.encode(value);
    if (utf8.length > 0xffff) {
      throw new BedrockReadError('bad-nbt', 'A string is too long for NBT (65,535 bytes).');
    }
    this.u16(utf8.length);
    this.raw(utf8);
  }
  done(): Uint8Array {
    return this.bytes.slice(0, this.length);
  }
}

function writePayload(out: Out, tag: BedrockNbt): void {
  switch (tag.t) {
    case 1:
      out.i8(tag.v);
      return;
    case 2:
      out.i16(tag.v);
      return;
    case 3:
      out.i32(tag.v);
      return;
    case 4:
      out.i64(tag.v);
      return;
    case 5:
      out.f32(tag.v);
      return;
    case 6:
      out.f64(tag.v);
      return;
    case 7:
      out.i32(tag.v.length);
      out.raw(new Uint8Array(tag.v.buffer, tag.v.byteOffset, tag.v.length));
      return;
    case 8:
      out.text(tag.v);
      return;
    case 9:
      out.u8(tag.of);
      out.i32(tag.v.length);
      for (const item of tag.v) {
        if (item.t !== tag.of) {
          throw new BedrockReadError('bad-nbt', 'A list holds an item of another tag type.');
        }
        writePayload(out, item);
      }
      return;
    case 10:
      for (const name of Object.keys(tag.v)) {
        const value = tag.v[name] as BedrockNbt;
        out.u8(value.t);
        out.text(name);
        writePayload(out, value);
      }
      out.u8(0);
      return;
    case 11:
      out.i32(tag.v.length);
      for (const item of tag.v) out.i32(item);
      return;
    case 12:
      out.i32(tag.v.length);
      for (const item of tag.v) out.i64(item);
      return;
  }
}

/**
 * Writes one named compound as little-endian NBT: the same bytes {@link readNbt} read, when the
 * value came from it.
 *
 * @throws BedrockReadError `bad-nbt` for a string over 65,535 bytes or a list with mixed items.
 */
export function writeNbt(root: BedrockNbtCompound, name = ''): Uint8Array {
  const out = new Out();
  out.u8(BEDROCK_NBT_TAG.compound);
  out.text(name);
  writePayload(out, root);
  return out.done();
}

/** Builders for tagged values, for writers of Bedrock NBT. */
export const bedrockNbt = {
  byte: (v: number): BedrockNbt => ({ t: 1, v }),
  short: (v: number): BedrockNbt => ({ t: 2, v }),
  int: (v: number): BedrockNbt => ({ t: 3, v }),
  long: (v: bigint): BedrockNbt => ({ t: 4, v }),
  float: (v: number): BedrockNbt => ({ t: 5, v }),
  double: (v: number): BedrockNbt => ({ t: 6, v }),
  byteArray: (v: Int8Array): BedrockNbt => ({ t: 7, v }),
  string: (v: string): BedrockNbt => ({ t: 8, v }),
  list: (of: number, v: BedrockNbt[]): BedrockNbt => ({ t: 9, of, v }),
  compound: (v: Record<string, BedrockNbt>): BedrockNbtCompound => ({ t: 10, v }),
  intArray: (v: Int32Array): BedrockNbt => ({ t: 11, v }),
  longArray: (v: BigInt64Array): BedrockNbt => ({ t: 12, v }),
};

/** A member of a compound as text, or `undefined` when it is missing or not a string. */
export function nbtString(compound: BedrockNbtCompound, name: string): string | undefined {
  const tag = compound.v[name];
  return tag?.t === 8 ? tag.v : undefined;
}

/** A member as a number (byte, short, int, float or double), or `undefined`. */
export function nbtNumber(compound: BedrockNbtCompound, name: string): number | undefined {
  const tag = compound.v[name];
  if (tag === undefined) return undefined;
  return tag.t === 1 || tag.t === 2 || tag.t === 3 || tag.t === 5 || tag.t === 6
    ? tag.v
    : undefined;
}

/** A member as a `bigint` (a long, or a smaller whole number widened), or `undefined`. */
export function nbtLong(compound: BedrockNbtCompound, name: string): bigint | undefined {
  const tag = compound.v[name];
  if (tag === undefined) return undefined;
  if (tag.t === 4) return tag.v;
  return tag.t === 1 || tag.t === 2 || tag.t === 3 ? BigInt(tag.v) : undefined;
}

/**
 * Ordinary values for counting and comparing: compounds as objects, lists and arrays as arrays,
 * longs as `bigint`. The tag types are lost; keep the tagged value to write it back.
 */
export function nbtPlain(tag: BedrockNbt): unknown {
  switch (tag.t) {
    case 10: {
      const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      for (const name of Object.keys(tag.v)) out[name] = nbtPlain(tag.v[name] as BedrockNbt);
      return out;
    }
    case 9:
      return tag.v.map(nbtPlain);
    case 7:
    case 11:
    case 12:
      return Array.from(tag.v as ArrayLike<number | bigint>);
    default:
      return tag.v;
  }
}
