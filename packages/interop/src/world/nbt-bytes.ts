/**
 * NBT read and written as bytes, without a tree (ADR 0145 A5). A chunk is about 200 KiB of NBT,
 * most of it light and block arrays; a box of a save is up to a thousand chunks. Building
 * deepslate's tree over each (one object a long, one a light byte) costs seconds and hundreds
 * of megabytes, so the world box reader and the region writer walk the bytes instead: they skip
 * what they do not need, note where the arrays are, and copy whole entries from one buffer to
 * another unchanged.
 *
 * Java NBT is big-endian. An entry of a compound is a type byte, a name (an unsigned short
 * length and that many bytes of modified UTF-8) and a payload; a compound's payload is its
 * entries and an End byte. A file's root is one such entry, a compound, usually named `""`.
 *
 * @packageDocumentation
 */

/** NBT tag type ids. */
export const NbtType = {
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

/** NBT that is cut short, nested too deep or holds an unknown tag type. */
export class NbtBytesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NbtBytesError';
  }
}

/** The deepest nesting followed (Minecraft's own limit is 512). */
const MAX_DEPTH = 512;

/** NBT bytes with the view over them. */
export interface NbtBytes {
  bytes: Uint8Array;
  view: DataView;
}

/** Wraps bytes for the walkers below. */
export function nbtBytes(bytes: Uint8Array): NbtBytes {
  return { bytes, view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
}

function arrayEnd(nbt: NbtBytes, offset: number, width: number): number {
  const count = nbt.view.getInt32(offset);
  const end = offset + 4 + count * width;
  if (count < 0 || end > nbt.bytes.length) throw new NbtBytesError('An NBT array is cut short.');
  return end;
}

/** The fixed payload width of a tag type, or 0 when its length varies. */
function fixedWidth(type: number): number {
  switch (type) {
    case NbtType.byte:
      return 1;
    case NbtType.short:
      return 2;
    case NbtType.int:
    case NbtType.float:
      return 4;
    case NbtType.long:
    case NbtType.double:
      return 8;
    default:
      return 0;
  }
}

/**
 * The offset after the payload of a tag of `type` that starts at `offset`.
 *
 * @throws NbtBytesError when the payload is cut short, nested deeper than 512 or of an unknown
 *   type. (A read past the end of the buffer throws a `RangeError` from the `DataView`.)
 */
export function skipPayload(nbt: NbtBytes, offset: number, type: number, depth = 0): number {
  const width = fixedWidth(type);
  if (width > 0) return offset + width;
  const { view } = nbt;
  switch (type) {
    case NbtType.byteArray:
      return arrayEnd(nbt, offset, 1);
    case NbtType.intArray:
      return arrayEnd(nbt, offset, 4);
    case NbtType.longArray:
      return arrayEnd(nbt, offset, 8);
    case NbtType.string:
      return offset + 2 + view.getUint16(offset);
    case NbtType.list: {
      const item = view.getUint8(offset);
      const count = view.getInt32(offset + 1);
      let at = offset + 5;
      if (count <= 0) return at;
      const itemWidth = fixedWidth(item);
      if (itemWidth > 0) {
        at += count * itemWidth;
        if (at > nbt.bytes.length) throw new NbtBytesError('An NBT list is cut short.');
        return at;
      }
      if (depth >= MAX_DEPTH) throw new NbtBytesError('NBT is nested too deep.');
      for (let i = 0; i < count; i += 1) at = skipPayload(nbt, at, item, depth + 1);
      return at;
    }
    case NbtType.compound: {
      if (depth >= MAX_DEPTH) throw new NbtBytesError('NBT is nested too deep.');
      let at = offset;
      for (;;) {
        const entryType = view.getUint8(at);
        if (entryType === NbtType.end) return at + 1;
        at = skipPayload(nbt, at + 3 + view.getUint16(at + 1), entryType, depth + 1);
      }
    }
    default:
      throw new NbtBytesError(`NBT holds an unknown tag type ${type}.`);
  }
}

const utf8Decoder = new TextDecoder();
const utf8Encoder = new TextEncoder();

/** The text of `length` bytes at `offset`. Names and ids are ASCII; anything else goes through UTF-8. */
export function textAt(nbt: NbtBytes, offset: number, length: number): string {
  const { bytes } = nbt;
  if (offset + length > bytes.length) throw new NbtBytesError('An NBT string is cut short.');
  let text = '';
  for (let i = 0; i < length; i += 1) {
    const code = bytes[offset + i] as number;
    if (code >= 0x80) return utf8Decoder.decode(bytes.subarray(offset, offset + length));
    text += String.fromCharCode(code);
  }
  return text;
}

/** The value of a string payload at `offset`. */
export function stringAt(nbt: NbtBytes, offset: number): string {
  return textAt(nbt, offset + 2, nbt.view.getUint16(offset));
}

/**
 * The offset of the root compound's payload.
 *
 * @throws NbtBytesError when the root is not a compound.
 */
export function rootPayload(nbt: NbtBytes): number {
  if (nbt.bytes.length < 3 || nbt.view.getUint8(0) !== NbtType.compound) {
    throw new NbtBytesError('The NBT root is not a compound.');
  }
  return 3 + nbt.view.getUint16(1);
}

/**
 * Called for each entry of a compound: its name, type, the offset of its payload and the offset
 * of its type byte. A visitor that reads the payload itself returns the offset after it;
 * otherwise the walker skips the payload.
 */
export type EntryVisitor = (
  name: string,
  type: number,
  payload: number,
  start: number,
  // biome-ignore lint/suspicious/noConfusingVoidType: a visitor that only looks returns nothing.
) => number | void;

/**
 * Walks the entries of the compound whose payload starts at `offset`.
 *
 * @returns The offset after the compound's End byte.
 */
export function walkCompound(nbt: NbtBytes, offset: number, visit: EntryVisitor): number {
  const { view } = nbt;
  let at = offset;
  for (;;) {
    const type = view.getUint8(at);
    if (type === NbtType.end) return at + 1;
    const nameLength = view.getUint16(at + 1);
    const payload = at + 3 + nameLength;
    const end = visit(textAt(nbt, at + 3, nameLength), type, payload, at);
    at = typeof end === 'number' ? end : skipPayload(nbt, payload, type);
  }
}

/** A list's item type, its length and the offset of its first item. */
export function listAt(
  nbt: NbtBytes,
  payload: number,
): { item: number; count: number; first: number } {
  const count = nbt.view.getInt32(payload + 1);
  return { item: nbt.view.getUint8(payload), count: Math.max(0, count), first: payload + 5 };
}

/**
 * Walks a list of compounds: `visit` gets each item's payload offset and returns the offset
 * after it when it walked the item itself.
 *
 * @returns The offset after the list, whatever its item type.
 */
export function walkCompoundList(
  nbt: NbtBytes,
  payload: number,
  // biome-ignore lint/suspicious/noConfusingVoidType: a visitor that only looks returns nothing.
  visit: (item: number, index: number) => number | void,
): number {
  const list = listAt(nbt, payload);
  if (list.item !== NbtType.compound) return skipPayload(nbt, payload, NbtType.list);
  let at = list.first;
  for (let i = 0; i < list.count; i += 1) {
    const end = visit(at, i);
    at = typeof end === 'number' ? end : skipPayload(nbt, at, NbtType.compound);
  }
  return at;
}

/** A growing buffer NBT is written into. */
export class NbtSink {
  private buffer: Uint8Array;
  private view: DataView;
  /** Bytes written so far. */
  length = 0;

  constructor(capacity = 1024) {
    this.buffer = new Uint8Array(capacity);
    this.view = new DataView(this.buffer.buffer);
  }

  private reserve(count: number): number {
    const at = this.length;
    const needed = at + count;
    if (needed > this.buffer.length) {
      let capacity = this.buffer.length * 2;
      while (capacity < needed) capacity *= 2;
      const grown = new Uint8Array(capacity);
      grown.set(this.buffer.subarray(0, at));
      this.buffer = grown;
      this.view = new DataView(grown.buffer);
    }
    this.length = needed;
    return at;
  }

  // Each writer reserves first: growing replaces the buffer and the view.
  u8(value: number): void {
    const at = this.reserve(1);
    this.view.setUint8(at, value);
  }

  i32(value: number): void {
    const at = this.reserve(4);
    this.view.setInt32(at, value);
  }

  f64(value: number): void {
    const at = this.reserve(8);
    this.view.setFloat64(at, value);
  }

  /** A string payload: an unsigned short length and the text. */
  text(value: string): void {
    let ascii = true;
    for (let i = 0; i < value.length && ascii; i += 1) ascii = value.charCodeAt(i) < 0x80;
    if (ascii) {
      const at = this.reserve(2 + value.length);
      this.view.setUint16(at, value.length);
      for (let i = 0; i < value.length; i += 1) this.buffer[at + 2 + i] = value.charCodeAt(i);
      return;
    }
    const encoded = utf8Encoder.encode(value);
    const at = this.reserve(2 + encoded.length);
    this.view.setUint16(at, encoded.length);
    this.buffer.set(encoded, at + 2);
  }

  /** An entry's head: its type byte and name. The payload follows. */
  head(type: number, name: string): void {
    this.u8(type);
    this.text(name);
  }

  /** Bytes copied unchanged from `source[start, end)`. */
  copy(source: Uint8Array, start = 0, end = source.length): void {
    const at = this.reserve(end - start);
    this.buffer.set(source.subarray(start, end), at);
  }

  /** A list's head: its item type and length. The items follow. */
  list(item: number, count: number): void {
    this.u8(count === 0 ? NbtType.end : item);
    this.i32(count);
  }

  byteEntry(name: string, value: number): void {
    this.head(NbtType.byte, name);
    this.u8(value & 0xff);
  }

  intEntry(name: string, value: number): void {
    this.head(NbtType.int, name);
    this.i32(value);
  }

  stringEntry(name: string, value: string): void {
    this.head(NbtType.string, name);
    this.text(value);
  }

  intArrayEntry(name: string, values: ArrayLike<number>): void {
    this.head(NbtType.intArray, name);
    this.i32(values.length);
    for (let i = 0; i < values.length; i += 1) this.i32(values[i] as number);
  }

  /** The bytes written, as a copy of exactly their length. */
  finish(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }
}

/**
 * What {@link copyCompound} does with one entry: drop it, or write something in its place from
 * its type and the offsets of its payload, its type byte and its end.
 */
export type EntryRule =
  | 'drop'
  | ((sink: NbtSink, type: number, payload: number, start: number, end: number) => void);

/**
 * Copies the entries of the compound at `payload` into `sink`, unchanged but for `rules`: an
 * entry named there is dropped, or written by its rule. The End byte is not written, so the
 * caller may add entries before closing the compound.
 *
 * @returns The offset after the source compound.
 */
export function copyCompound(
  nbt: NbtBytes,
  payload: number,
  sink: NbtSink,
  rules: ReadonlyMap<string, EntryRule>,
): number {
  return walkCompound(nbt, payload, (name, type, entryPayload, start) => {
    const end = skipPayload(nbt, entryPayload, type);
    const rule = rules.get(name);
    if (rule === undefined) sink.copy(nbt.bytes, start, end);
    else if (rule !== 'drop') rule(sink, type, entryPayload, start, end);
    return end;
  });
}

/** The three bytes that open a file's root compound with the name `""`. */
export const ROOT_HEAD = new Uint8Array([NbtType.compound, 0, 0]);
