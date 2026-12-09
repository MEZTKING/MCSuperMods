/**
 * A small binary NBT reader and writer for the measuring tool: Java Edition's big-endian form,
 * every tag kept with its type so a compound read from a save can be compared and printed. The
 * tool writes old worlds and templates and reads the target's saves with it; nothing here is
 * bundled into the app.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */

export const TAG = {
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

/** One NBT value with its tag type. */
export type Tag =
  | { type: 1 | 2 | 3 | 5 | 6; value: number }
  | { type: 4; value: bigint }
  | { type: 7; value: Uint8Array }
  | { type: 8; value: string }
  | { type: 9; elementType: number; value: Tag[] }
  | { type: 10; value: Map<string, Tag> }
  | { type: 11; value: Int32Array }
  | { type: 12; value: BigInt64Array };

export type CompoundTag = Extract<Tag, { type: 10 }>;
export type ListTag = Extract<Tag, { type: 9 }>;

export const byte = (value: number): Tag => ({ type: 1, value });
export const short = (value: number): Tag => ({ type: 2, value });
export const int = (value: number): Tag => ({ type: 3, value });
export const long = (value: bigint): Tag => ({ type: 4, value });
export const double = (value: number): Tag => ({ type: 6, value });
export const byteArray = (value: Uint8Array): Tag => ({ type: 7, value });
export const string = (value: string): Tag => ({ type: 8, value });
export const intArray = (value: readonly number[]): Tag => ({
  type: 11,
  value: Int32Array.from(value),
});
export const longArray = (value: BigInt64Array): Tag => ({ type: 12, value });

/** A list; an empty list is written with the end tag as its element type, as the game does. */
export function list(items: Tag[]): ListTag {
  return { type: 9, elementType: items[0]?.type ?? TAG.end, value: items };
}

/** A compound from an object; `undefined` members are left out. */
export function compound(members: Record<string, Tag | undefined>): CompoundTag {
  const value = new Map<string, Tag>();
  for (const [key, tag] of Object.entries(members)) {
    if (tag !== undefined) value.set(key, tag);
  }
  return { type: 10, value };
}

// Reading ------------------------------------------------------------------------------------

const utf8 = new TextDecoder('utf-8');

/** Reads an uncompressed NBT file: the root compound (its name is dropped). */
export function readNbt(bytes: Uint8Array): CompoundTag {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const readString = (): string => {
    const length = view.getUint16(at);
    at += 2;
    const text = utf8.decode(bytes.subarray(at, at + length));
    at += length;
    return text;
  };
  const readPayload = (type: number): Tag => {
    switch (type) {
      case TAG.byte:
        at += 1;
        return { type: 1, value: view.getInt8(at - 1) };
      case TAG.short:
        at += 2;
        return { type: 2, value: view.getInt16(at - 2) };
      case TAG.int:
        at += 4;
        return { type: 3, value: view.getInt32(at - 4) };
      case TAG.long:
        at += 8;
        return { type: 4, value: view.getBigInt64(at - 8) };
      case TAG.float:
        at += 4;
        return { type: 5, value: view.getFloat32(at - 4) };
      case TAG.double:
        at += 8;
        return { type: 6, value: view.getFloat64(at - 8) };
      case TAG.byteArray: {
        const length = view.getInt32(at);
        at += 4 + length;
        return { type: 7, value: bytes.slice(at - length, at) };
      }
      case TAG.string:
        return { type: 8, value: readString() };
      case TAG.list: {
        const elementType = view.getUint8(at);
        const length = view.getInt32(at + 1);
        at += 5;
        const value: Tag[] = [];
        for (let i = 0; i < length; i++) value.push(readPayload(elementType));
        return { type: 9, elementType, value };
      }
      case TAG.compound: {
        const value = new Map<string, Tag>();
        for (;;) {
          const childType = view.getUint8(at);
          at += 1;
          if (childType === TAG.end) break;
          const name = readString();
          value.set(name, readPayload(childType));
        }
        return { type: 10, value };
      }
      case TAG.intArray: {
        const length = view.getInt32(at);
        at += 4;
        const value = new Int32Array(length);
        for (let i = 0; i < length; i++) value[i] = view.getInt32(at + i * 4);
        at += length * 4;
        return { type: 11, value };
      }
      case TAG.longArray: {
        const length = view.getInt32(at);
        at += 4;
        const value = new BigInt64Array(length);
        for (let i = 0; i < length; i++) value[i] = view.getBigInt64(at + i * 8);
        at += length * 8;
        return { type: 12, value };
      }
      default:
        throw new Error(`unknown NBT tag type ${type} at byte ${at}`);
    }
  };
  const rootType = view.getUint8(at);
  at += 1;
  if (rootType !== TAG.compound) throw new Error(`the NBT root is tag ${rootType}, not a compound`);
  readString();
  return readPayload(TAG.compound) as CompoundTag;
}

// Writing ------------------------------------------------------------------------------------

/** Writes an uncompressed NBT file with an unnamed root compound. */
export function writeNbt(root: CompoundTag): Uint8Array {
  let buffer = new Uint8Array(1 << 16);
  let view = new DataView(buffer.buffer);
  let at = 0;
  const room = (bytes: number): void => {
    if (at + bytes <= buffer.length) return;
    let size = buffer.length * 2;
    while (size < at + bytes) size *= 2;
    const grown = new Uint8Array(size);
    grown.set(buffer.subarray(0, at));
    buffer = grown;
    view = new DataView(buffer.buffer);
  };
  const encoder = new TextEncoder();
  const writeString = (text: string): void => {
    const encoded = encoder.encode(text);
    room(2 + encoded.length);
    view.setUint16(at, encoded.length);
    buffer.set(encoded, at + 2);
    at += 2 + encoded.length;
  };
  const writePayload = (tag: Tag): void => {
    switch (tag.type) {
      case 1:
        room(1);
        view.setInt8(at, tag.value);
        at += 1;
        return;
      case 2:
        room(2);
        view.setInt16(at, tag.value);
        at += 2;
        return;
      case 3:
        room(4);
        view.setInt32(at, tag.value);
        at += 4;
        return;
      case 4:
        room(8);
        view.setBigInt64(at, tag.value);
        at += 8;
        return;
      case 5:
        room(4);
        view.setFloat32(at, tag.value);
        at += 4;
        return;
      case 6:
        room(8);
        view.setFloat64(at, tag.value);
        at += 8;
        return;
      case 7:
        room(4 + tag.value.length);
        view.setInt32(at, tag.value.length);
        buffer.set(tag.value, at + 4);
        at += 4 + tag.value.length;
        return;
      case 8:
        writeString(tag.value);
        return;
      case 9:
        room(5);
        view.setUint8(at, tag.value.length === 0 ? TAG.end : tag.elementType);
        view.setInt32(at + 1, tag.value.length);
        at += 5;
        for (const item of tag.value) writePayload(item);
        return;
      case 10:
        for (const [name, child] of tag.value) {
          room(1);
          view.setUint8(at, child.type);
          at += 1;
          writeString(name);
          writePayload(child);
        }
        room(1);
        view.setUint8(at, TAG.end);
        at += 1;
        return;
      case 11:
        room(4 + tag.value.length * 4);
        view.setInt32(at, tag.value.length);
        at += 4;
        for (const value of tag.value) {
          view.setInt32(at, value);
          at += 4;
        }
        return;
      case 12:
        room(4 + tag.value.length * 8);
        view.setInt32(at, tag.value.length);
        at += 4;
        for (const value of tag.value) {
          view.setBigInt64(at, value);
          at += 8;
        }
        return;
    }
  };
  room(3);
  view.setUint8(at, TAG.compound);
  at += 1;
  writeString('');
  writePayload(root);
  return buffer.slice(0, at);
}

// Looking things up ------------------------------------------------------------------------------

/** The member `key` of a compound, or `undefined`. */
export function member(tag: Tag | undefined, key: string): Tag | undefined {
  return tag?.type === TAG.compound ? tag.value.get(key) : undefined;
}

/** The member `key` as a compound, or `undefined`. */
export function compoundAt(tag: Tag | undefined, key: string): CompoundTag | undefined {
  const found = member(tag, key);
  return found?.type === TAG.compound ? found : undefined;
}

/** The items of the list member `key` (an absent member reads as empty). */
export function listAt(tag: Tag | undefined, key: string): Tag[] {
  const found = member(tag, key);
  return found?.type === TAG.list ? found.value : [];
}

/** The member `key` as text, or `undefined`. */
export function stringAt(tag: Tag | undefined, key: string): string | undefined {
  const found = member(tag, key);
  return found?.type === TAG.string ? found.value : undefined;
}

/** The member `key` as a number (any whole or fractional tag), or `undefined`. */
export function numberAt(tag: Tag | undefined, key: string): number | undefined {
  const found = member(tag, key);
  if (found === undefined) return undefined;
  if (found.type === TAG.long) return Number(found.value);
  return found.type <= TAG.double ? (found.value as number) : undefined;
}

// Printing ---------------------------------------------------------------------------------------

const PLAIN_KEY = /^[A-Za-z0-9._+-]+$/;

/**
 * A tag as SNBT with its compound keys sorted, so two compounds that hold the same values print
 * the same text. Strings are double-quoted; numbers carry the game's suffixes.
 */
export function toSnbt(tag: Tag): string {
  switch (tag.type) {
    case 1:
      return `${tag.value}b`;
    case 2:
      return `${tag.value}s`;
    case 3:
      return String(tag.value);
    case 4:
      return `${tag.value}L`;
    case 5:
      return `${tag.value}f`;
    case 6:
      return `${tag.value}d`;
    case 7:
      return `[B;${Array.from(tag.value, (value) => `${(value << 24) >> 24}b`).join(',')}]`;
    case 8:
      return JSON.stringify(tag.value);
    case 9:
      return `[${tag.value.map(toSnbt).join(',')}]`;
    case 10:
      return `{${[...tag.value.keys()]
        .sort()
        .map(
          (key) =>
            `${PLAIN_KEY.test(key) ? key : JSON.stringify(key)}:${toSnbt(tag.value.get(key) as Tag)}`,
        )
        .join(',')}}`;
    case 11:
      return `[I;${Array.from(tag.value).join(',')}]`;
    case 12:
      return `[L;${Array.from(tag.value, (value) => `${value}L`).join(',')}]`;
  }
}
