/**
 * A byte-level NBT walker and writer (ADR 0145 A5). A building's large arrays (a Sponge file's
 * block data, Litematica's packed states, a legacy file's id and data arrays, a structure file's
 * list of blocks) are found and read where they lie in the unpacked bytes, and written straight
 * into one `Uint8Array`: no tree of tags is ever built over them. Small compounds (a block
 * entity, an entity) are copied as bytes, entry by entry, so nothing in them is re-encoded.
 *
 * Big-endian (Java Edition) NBT only.
 */

/** NBT tag type numbers. */
export const TAG = {
  End: 0,
  Byte: 1,
  Short: 2,
  Int: 3,
  Long: 4,
  Float: 5,
  Double: 6,
  ByteArray: 7,
  String: 8,
  List: 9,
  Compound: 10,
  IntArray: 11,
  LongArray: 12,
} as const;

/** Thrown inside this folder when bytes are not NBT; the readers turn it into a problem. */
export class NbtBytesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NbtBytesError';
  }
}

/** The deepest nesting followed (the game's own limit is 512). */
const MAX_DEPTH = 512;

/** Bytes a list item of a fixed-size type takes; 0 for the others. */
const FIXED_SIZE: readonly number[] = [0, 1, 2, 4, 8, 4, 8, 0, 0, 0, 0, 0, 0];

/** One entry of a compound, as offsets into the bytes it lies in. */
export interface RawEntry {
  type: number;
  name: string;
  /** Where the entry starts (its type byte). */
  start: number;
  /** Where its payload starts. */
  payload: number;
  /** One past its payload's last byte. */
  end: number;
}

/** Decodes Java's modified UTF-8 (the form NBT strings use). */
export function decodeString(bytes: Uint8Array, start: number, length: number): string {
  const end = start + length;
  let ascii = true;
  let four = false;
  for (let i = start; i < end; i += 1) {
    const byte = bytes[i] as number;
    if (byte >= 0x80) {
      ascii = false;
      if (byte >= 0xf0) four = true;
    }
  }
  if (ascii) {
    let text = '';
    for (let i = start; i < end; i += 4096) {
      text += String.fromCharCode(...bytes.subarray(i, Math.min(end, i + 4096)));
    }
    return text;
  }
  // A four-byte sequence is plain UTF-8, which Java never writes but other tools do.
  if (four) return new TextDecoder().decode(bytes.subarray(start, end));
  const units: number[] = [];
  for (let i = start; i < end; ) {
    const a = bytes[i] as number;
    if (a < 0x80) {
      units.push(a);
      i += 1;
    } else if ((a & 0xe0) === 0xc0) {
      units.push(((a & 0x1f) << 6) | ((bytes[i + 1] ?? 0) & 0x3f));
      i += 2;
    } else {
      units.push(
        ((a & 0x0f) << 12) | (((bytes[i + 1] ?? 0) & 0x3f) << 6) | ((bytes[i + 2] ?? 0) & 0x3f),
      );
      i += 3;
    }
  }
  let text = '';
  for (let i = 0; i < units.length; i += 4096) {
    text += String.fromCharCode(...units.slice(i, i + 4096));
  }
  return text;
}

/** Encodes text as Java's modified UTF-8. */
export function encodeString(text: string): Uint8Array {
  let length = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    length += unit >= 0x0001 && unit <= 0x007f ? 1 : unit <= 0x07ff ? 2 : 3;
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x0001 && unit <= 0x007f) {
      bytes[at++] = unit;
    } else if (unit <= 0x07ff) {
      bytes[at++] = 0xc0 | (unit >> 6);
      bytes[at++] = 0x80 | (unit & 0x3f);
    } else {
      bytes[at++] = 0xe0 | (unit >> 12);
      bytes[at++] = 0x80 | ((unit >> 6) & 0x3f);
      bytes[at++] = 0x80 | (unit & 0x3f);
    }
  }
  return bytes;
}

/** A position in NBT bytes, with checked reads. */
export class NbtCursor {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  /** The next byte read. */
  pos: number;

  constructor(bytes: Uint8Array, pos = 0) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = pos;
  }

  /** Moves on by `count` bytes and answers where they started. */
  advance(count: number): number {
    const start = this.pos;
    if (count < 0 || start + count > this.bytes.length) {
      throw new NbtBytesError('The data ends early.');
    }
    this.pos = start + count;
    return start;
  }

  u8(): number {
    return this.bytes[this.advance(1)] as number;
  }

  u16(): number {
    return this.view.getUint16(this.advance(2));
  }

  i32(): number {
    return this.view.getInt32(this.advance(4));
  }

  f64(): number {
    return this.view.getFloat64(this.advance(8));
  }

  /** A string payload: a 16-bit length, then modified UTF-8. */
  string(): string {
    const length = this.u16();
    return decodeString(this.bytes, this.advance(length), length);
  }

  /** A length of a list or an array; never negative. */
  length(): number {
    return Math.max(0, this.i32());
  }

  /** The numeric payload of `type` as a number (a long loses what a double cannot hold). */
  number(type: number): number {
    switch (type) {
      case TAG.Byte:
        return this.view.getInt8(this.advance(1));
      case TAG.Short:
        return this.view.getInt16(this.advance(2));
      case TAG.Int:
        return this.i32();
      case TAG.Long:
        return Number(this.view.getBigInt64(this.advance(8)));
      case TAG.Float:
        return this.view.getFloat32(this.advance(4));
      case TAG.Double:
        return this.f64();
      default:
        throw new NbtBytesError(`Expected a number, found tag type ${type}.`);
    }
  }

  /** Skips the payload of `type` without reading it. */
  skip(type: number, depth = 0): void {
    if (depth > MAX_DEPTH) throw new NbtBytesError('The data is nested too deeply.');
    switch (type) {
      case TAG.Byte:
      case TAG.Short:
      case TAG.Int:
      case TAG.Long:
      case TAG.Float:
      case TAG.Double:
        this.advance(FIXED_SIZE[type] as number);
        return;
      case TAG.ByteArray:
        this.advance(this.length());
        return;
      case TAG.String:
        this.advance(this.u16());
        return;
      case TAG.List: {
        const inner = this.u8();
        const count = this.length();
        const fixed = FIXED_SIZE[inner];
        if (fixed === undefined) throw new NbtBytesError(`Unknown tag type ${inner}.`);
        if (fixed > 0) {
          this.advance(count * fixed);
        } else if (inner !== TAG.End) {
          for (let i = 0; i < count; i += 1) this.skip(inner, depth + 1);
        }
        return;
      }
      case TAG.Compound:
        for (;;) {
          const inner = this.u8();
          if (inner === TAG.End) return;
          this.advance(this.u16());
          this.skip(inner, depth + 1);
        }
      case TAG.IntArray:
        this.advance(this.length() * 4);
        return;
      case TAG.LongArray:
        this.advance(this.length() * 8);
        return;
      default:
        throw new NbtBytesError(`Unknown tag type ${type}.`);
    }
  }

  /**
   * The entries of the compound whose payload starts here, each skipped over, not read. Leaves
   * the cursor after the compound's end tag.
   */
  entries(): RawEntry[] {
    const entries: RawEntry[] = [];
    for (;;) {
      const start = this.pos;
      const type = this.u8();
      if (type === TAG.End) return entries;
      const name = this.string();
      const payload = this.pos;
      this.skip(type, 1);
      entries.push({ type, name, start, payload, end: this.pos });
    }
  }

  /** Reads the file's head (a named root compound) and leaves the cursor at its payload. */
  root(): string {
    if (this.u8() !== TAG.Compound) throw new NbtBytesError('The data is not an NBT compound.');
    return this.string();
  }
}

/** The entries of a compound by name; of two entries with one name the later one counts. */
export function byName(entries: readonly RawEntry[]): Map<string, RawEntry> {
  const map = new Map<string, RawEntry>();
  for (const entry of entries) map.set(entry.name, entry);
  return map;
}

/** Whether `entry` is a number of any width. */
export function isNumber(entry: RawEntry | undefined): entry is RawEntry {
  return entry !== undefined && entry.type >= TAG.Byte && entry.type <= TAG.Double;
}

/** The number in `entry`, or `fallback` when it is missing or no number. */
export function numberOf(bytes: Uint8Array, entry: RawEntry | undefined, fallback: number): number {
  if (!isNumber(entry)) return fallback;
  return new NbtCursor(bytes, entry.payload).number(entry.type);
}

/** The string in `entry`, or `undefined` when it is missing or no string. */
export function stringOf(bytes: Uint8Array, entry: RawEntry | undefined): string | undefined {
  if (entry === undefined || entry.type !== TAG.String) return undefined;
  return new NbtCursor(bytes, entry.payload).string();
}

/** The entries of the compound in `entry`, or `undefined` when it is missing or no compound. */
export function compoundOf(bytes: Uint8Array, entry: RawEntry | undefined): RawEntry[] | undefined {
  if (entry === undefined || entry.type !== TAG.Compound) return undefined;
  return new NbtCursor(bytes, entry.payload).entries();
}

/**
 * Three numbers in `entry`: a list of three numbers, an int array of three, or a compound with
 * `x`, `y` and `z`. `undefined` for anything else.
 */
export function tripleOf(
  bytes: Uint8Array,
  entry: RawEntry | undefined,
): [number, number, number] | undefined {
  if (entry === undefined) return undefined;
  const cursor = new NbtCursor(bytes, entry.payload);
  if (entry.type === TAG.IntArray) {
    if (cursor.length() !== 3) return undefined;
    return [cursor.i32(), cursor.i32(), cursor.i32()];
  }
  if (entry.type === TAG.List) {
    const inner = cursor.u8();
    if (cursor.length() !== 3 || inner < TAG.Byte || inner > TAG.Double) return undefined;
    return [cursor.number(inner), cursor.number(inner), cursor.number(inner)];
  }
  if (entry.type === TAG.Compound) {
    const fields = byName(cursor.entries());
    const x = fields.get('x');
    const y = fields.get('y');
    const z = fields.get('z');
    if (!isNumber(x) || !isNumber(y) || !isNumber(z)) return undefined;
    return [numberOf(bytes, x, 0), numberOf(bytes, y, 0), numberOf(bytes, z, 0)];
  }
  return undefined;
}

/**
 * Where a list's items start: its item type and count, with the cursor on the first item.
 * `undefined` when `entry` is missing or no list.
 */
export function listOf(
  bytes: Uint8Array,
  entry: RawEntry | undefined,
): { cursor: NbtCursor; inner: number; count: number } | undefined {
  if (entry === undefined || entry.type !== TAG.List) return undefined;
  const cursor = new NbtCursor(bytes, entry.payload);
  const inner = cursor.u8();
  const count = cursor.length();
  return { cursor, inner, count };
}

/** NBT written straight into one growing `Uint8Array`. */
export class NbtWriter {
  bytes: Uint8Array;
  view: DataView;
  /** Bytes written so far. Everything past it is zero. */
  length = 0;

  constructor(capacity = 1024) {
    this.bytes = new Uint8Array(capacity);
    this.view = new DataView(this.bytes.buffer);
  }

  /** Makes room for `extra` more bytes and answers where they start. */
  reserve(extra: number): number {
    const start = this.length;
    const needed = start + extra;
    if (needed > this.bytes.length) {
      const grown = new Uint8Array(Math.max(needed, this.bytes.length * 2));
      grown.set(this.bytes.subarray(0, start));
      this.bytes = grown;
      this.view = new DataView(grown.buffer);
    }
    this.length = needed;
    return start;
  }

  u8(value: number): this {
    // The room is made first: making it may replace `bytes` and `view`.
    const at = this.reserve(1);
    this.bytes[at] = value;
    return this;
  }

  i16(value: number): this {
    const at = this.reserve(2);
    this.view.setInt16(at, value);
    return this;
  }

  i32(value: number): this {
    const at = this.reserve(4);
    this.view.setInt32(at, value);
    return this;
  }

  /** A long from a whole number a double holds exactly. */
  i64(value: number): this {
    const at = this.reserve(8);
    this.view.setBigInt64(at, BigInt(Math.trunc(value)));
    return this;
  }

  f64(value: number): this {
    const at = this.reserve(8);
    this.view.setFloat64(at, value);
    return this;
  }

  raw(source: Uint8Array): this {
    const at = this.reserve(source.length);
    this.bytes.set(source, at);
    return this;
  }

  /** A string payload. */
  text(value: string): this {
    const encoded = encodeString(value);
    if (encoded.length > 0xffff) throw new NbtBytesError('A string is too long for NBT.');
    const at = this.reserve(2);
    this.view.setUint16(at, encoded.length);
    return this.raw(encoded);
  }

  /** The head of a named tag: its type and name. */
  tag(type: number, name: string): this {
    return this.u8(type).text(name);
  }

  int(name: string, value: number): this {
    return this.tag(TAG.Int, name).i32(value);
  }

  short(name: string, value: number): this {
    return this.tag(TAG.Short, name).i16(value);
  }

  long(name: string, value: number): this {
    return this.tag(TAG.Long, name).i64(value);
  }

  string(name: string, value: string): this {
    return this.tag(TAG.String, name).text(value);
  }

  ints(name: string, values: readonly number[]): this {
    this.tag(TAG.IntArray, name).i32(values.length);
    for (const value of values) this.i32(value);
    return this;
  }

  /** A list of doubles. */
  doubles(name: string, values: readonly number[]): this {
    this.tag(TAG.List, name).u8(TAG.Double).i32(values.length);
    for (const value of values) this.f64(value);
    return this;
  }

  /** The head of a compound; close it with {@link NbtWriter.end}. */
  compound(name: string): this {
    return this.tag(TAG.Compound, name);
  }

  /** The head of a list of `count` items of `inner`; an empty list is written as the game does. */
  list(name: string, inner: number, count: number): this {
    return this.tag(TAG.List, name)
      .u8(count === 0 ? TAG.End : inner)
      .i32(count);
  }

  /** The end tag of a compound. */
  end(): this {
    return this.u8(TAG.End);
  }

  /** The bytes written, as a view over the writer's buffer. */
  finish(): Uint8Array {
    return this.bytes.subarray(0, this.length);
  }
}

/**
 * A compound as its own little file: an unnamed root, the given pieces in order, an end tag.
 * Each piece is one or more whole entries (an entry's bytes from `start` to `end`).
 */
export function rootOf(pieces: readonly Uint8Array[]): Uint8Array {
  let length = 4;
  for (const piece of pieces) length += piece.length;
  const out = new Uint8Array(length);
  out[0] = TAG.Compound;
  let at = 3;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

/** The entries of a compound stored as its own little file (see {@link rootOf}). */
export function rootEntries(nbt: Uint8Array): RawEntry[] {
  const cursor = new NbtCursor(nbt);
  cursor.root();
  return cursor.entries();
}

/** One string entry, ready for {@link rootOf}. */
export function stringEntry(name: string, value: string): Uint8Array {
  return new NbtWriter(8 + name.length + value.length).string(name, value).finish();
}

/** One int entry, ready for {@link rootOf}. */
export function intEntry(name: string, value: number): Uint8Array {
  return new NbtWriter(8 + name.length).int(name, value).finish();
}

/** One int array entry, ready for {@link rootOf}. */
export function intsEntry(name: string, values: readonly number[]): Uint8Array {
  return new NbtWriter(8 + name.length + values.length * 4).ints(name, values).finish();
}

/** `entry` under another name, ready for {@link rootOf}. */
export function renamedEntry(bytes: Uint8Array, entry: RawEntry, name: string): Uint8Array {
  return new NbtWriter(8 + name.length + entry.end - entry.payload)
    .tag(entry.type, name)
    .raw(bytes.subarray(entry.payload, entry.end))
    .finish();
}
