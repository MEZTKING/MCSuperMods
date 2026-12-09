/**
 * B1139 spike, throwaway: little-endian NBT as Bedrock stores it on disk, a reader and a writer
 * of our own (about 150 lines), to answer WQ9 beside deepslate's NBT module.
 *
 * The reader returns tagged values (`{ t, v }`), so a file written back is byte for byte the
 * same; `plain` turns one into ordinary JavaScript values for counting. Strings are UTF-8 with an
 * unsigned 16-bit length. Longs are `bigint`. The reader says where it stopped, because Bedrock
 * stores several compounds one after another in one value (block entities, a palette).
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

export type Nbt =
  | { t: 1 | 2 | 3 | 5 | 6; v: number }
  | { t: 4; v: bigint }
  | { t: 7; v: Int8Array }
  | { t: 8; v: string }
  | { t: 9; of: number; v: Nbt[] }
  | { t: 10; v: Record<string, Nbt> }
  | { t: 11; v: Int32Array }
  | { t: 12; v: BigInt64Array };

export type NbtCompound = Extract<Nbt, { t: 10 }>;

const decoder = new TextDecoder('utf-8');
const encoder = new TextEncoder();

export class NbtReadError extends Error {}

/**
 * Reads one named root compound at `offset`; `end` is the offset after it. `le` false reads Java's
 * big-endian NBT (only the spike's Java region reader uses that).
 */
export function readNbt(
  bytes: Uint8Array,
  offset = 0,
  le = true,
): { name: string; root: NbtCompound; end: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = offset;
  let depth = 0;
  const need = (n: number): void => {
    if (pos + n > bytes.length) throw new NbtReadError(`NBT runs past the end at ${pos}`);
  };
  const text = (): string => {
    need(2);
    const length = view.getUint16(pos, le);
    pos += 2;
    need(length);
    const value = decoder.decode(bytes.subarray(pos, pos + length));
    pos += length;
    return value;
  };
  const payload = (type: number): Nbt => {
    switch (type) {
      case 1:
        need(1);
        return { t: 1, v: view.getInt8(pos++) };
      case 2:
        need(2);
        pos += 2;
        return { t: 2, v: view.getInt16(pos - 2, le) };
      case 3:
        need(4);
        pos += 4;
        return { t: 3, v: view.getInt32(pos - 4, le) };
      case 4:
        need(8);
        pos += 8;
        return { t: 4, v: view.getBigInt64(pos - 8, le) };
      case 5:
        need(4);
        pos += 4;
        return { t: 5, v: view.getFloat32(pos - 4, le) };
      case 6:
        need(8);
        pos += 8;
        return { t: 6, v: view.getFloat64(pos - 8, le) };
      case 7: {
        need(4);
        const length = view.getInt32(pos, le);
        pos += 4;
        need(length);
        pos += length;
        return { t: 7, v: new Int8Array(bytes.slice(pos - length, pos).buffer) };
      }
      case 8:
        return { t: 8, v: text() };
      case 9: {
        need(5);
        const of = bytes[pos];
        const length = view.getInt32(pos + 1, le);
        pos += 5;
        if (length < 0 || ++depth > 512) throw new NbtReadError('a list is too deep or negative');
        const v: Nbt[] = [];
        for (let i = 0; i < length; i += 1) v.push(payload(of));
        depth -= 1;
        return { t: 9, of, v };
      }
      case 10: {
        if (++depth > 512) throw new NbtReadError('a compound is too deep');
        const v: Record<string, Nbt> = Object.create(null);
        for (;;) {
          need(1);
          const child = bytes[pos++];
          if (child === 0) break;
          const name = text();
          v[name] = payload(child);
        }
        depth -= 1;
        return { t: 10, v };
      }
      case 11: {
        need(4);
        const length = view.getInt32(pos, le);
        pos += 4;
        need(length * 4);
        const v = new Int32Array(length);
        for (let i = 0; i < length; i += 1) v[i] = view.getInt32(pos + i * 4, le);
        pos += length * 4;
        return { t: 11, v };
      }
      case 12: {
        need(4);
        const length = view.getInt32(pos, le);
        pos += 4;
        need(length * 8);
        const v = new BigInt64Array(length);
        for (let i = 0; i < length; i += 1) v[i] = view.getBigInt64(pos + i * 8, le);
        pos += length * 8;
        return { t: 12, v };
      }
      default:
        throw new NbtReadError(`unknown NBT tag ${type} at ${pos}`);
    }
  };
  need(1);
  if (bytes[pos++] !== 10) throw new NbtReadError(`no compound at ${offset}`);
  const name = text();
  const root = payload(10) as NbtCompound;
  return { name, root, end: pos };
}

/** Every compound stored one after another in a value (block entities, legacy entities). */
export function readNbtSequence(bytes: Uint8Array): NbtCompound[] {
  const out: NbtCompound[] = [];
  let pos = 0;
  while (pos < bytes.length) {
    const { root, end } = readNbt(bytes, pos);
    out.push(root);
    pos = end;
  }
  return out;
}

/** Ordinary values for counting and printing (longs become strings in JSON by the caller). */
export function plain(tag: Nbt): unknown {
  if (tag.t === 10) {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(tag.v)) out[key] = plain(value);
    return out;
  }
  if (tag.t === 9) return tag.v.map(plain);
  if (tag.t === 7 || tag.t === 11) return Array.from(tag.v);
  if (tag.t === 12) return Array.from(tag.v, String);
  return tag.v;
}

export function writeNbt(root: NbtCompound, name = ''): Uint8Array {
  const chunks: Uint8Array[] = [];
  const push = (size: number, fill: (view: DataView) => void): void => {
    const chunk = new Uint8Array(size);
    fill(new DataView(chunk.buffer));
    chunks.push(chunk);
  };
  const text = (value: string): void => {
    const utf8 = encoder.encode(value);
    push(2, (view) => view.setUint16(0, utf8.length, true));
    chunks.push(utf8);
  };
  const payload = (tag: Nbt): void => {
    switch (tag.t) {
      case 1:
        return push(1, (view) => view.setInt8(0, tag.v));
      case 2:
        return push(2, (view) => view.setInt16(0, tag.v, true));
      case 3:
        return push(4, (view) => view.setInt32(0, tag.v, true));
      case 4:
        return push(8, (view) => view.setBigInt64(0, tag.v, true));
      case 5:
        return push(4, (view) => view.setFloat32(0, tag.v, true));
      case 6:
        return push(8, (view) => view.setFloat64(0, tag.v, true));
      case 7:
        push(4, (view) => view.setInt32(0, tag.v.length, true));
        chunks.push(new Uint8Array(tag.v.buffer, tag.v.byteOffset, tag.v.length).slice());
        return;
      case 8:
        return text(tag.v);
      case 9:
        chunks.push(Uint8Array.of(tag.of));
        push(4, (view) => view.setInt32(0, tag.v.length, true));
        for (const item of tag.v) payload(item);
        return;
      case 10:
        for (const [key, value] of Object.entries(tag.v)) {
          chunks.push(Uint8Array.of(value.t));
          text(key);
          payload(value);
        }
        chunks.push(Uint8Array.of(0));
        return;
      case 11:
        push(4 + tag.v.length * 4, (view) => {
          view.setInt32(0, tag.v.length, true);
          tag.v.forEach((item, i) => view.setInt32(4 + i * 4, item, true));
        });
        return;
      case 12:
        push(4 + tag.v.length * 8, (view) => {
          view.setInt32(0, tag.v.length, true);
          tag.v.forEach((item, i) => view.setBigInt64(4 + i * 8, item, true));
        });
        return;
    }
  };
  chunks.push(Uint8Array.of(10));
  text(name);
  payload(root);
  const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// Small builders for the `.mcstructure` writer.
export const nbt = {
  byte: (v: number): Nbt => ({ t: 1, v }),
  short: (v: number): Nbt => ({ t: 2, v }),
  int: (v: number): Nbt => ({ t: 3, v }),
  long: (v: bigint): Nbt => ({ t: 4, v }),
  float: (v: number): Nbt => ({ t: 5, v }),
  string: (v: string): Nbt => ({ t: 8, v }),
  list: (of: number, v: Nbt[]): Nbt => ({ t: 9, of, v }),
  compound: (v: Record<string, Nbt>): NbtCompound => ({ t: 10, v }),
};
