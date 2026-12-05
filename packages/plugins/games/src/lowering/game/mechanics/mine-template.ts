/**
 * The structure templates the `mines` mechanic writes (ADR 0132 D12; B888, the B880 spike's K39
 * and GL29, GL30): a box the size of a mine, every block of it one ore, that the mine's refill
 * places with `place template` and an integrity, so each block of the box is kept by chance. A
 * template is a vanilla structure file (`.nbt`, gzip), written here with its own small NBT and
 * deflate writer, because a built-in plugin imports only `@msm/plugin-api` and `@msm/schemas`
 * (the structures plugin's writer is its own). The bytes are a pure function of the size, the
 * block and the data version, the same on every machine.
 *
 * The file holds `size`, a `palette` of the one block (its `id`, the form every current target
 * reads: the structures plugin's `ID_PALETTE_DATA_VERSION`, 5006; `Name` below it), `blocks`
 * (`pos` and `state`, x fastest, then z, then y) and no `entities`, then `DataVersion`. Deflate
 * uses the fixed Huffman codes and greedy LZ77 matches, as the library's PNG writer does: the
 * entries differ by one byte from the one before, so a 32 by 32 by 32 box of 1.2 MB packs to
 * about a tenth of that.
 */

/** The first data version whose structure palettes name a block by `id` (B547's measure). */
export const ID_PALETTE_DATA_VERSION = 5006;

/** A mine template's size `[x, y, z]`. */
export type TemplateSize = readonly [number, number, number];

/** A mine template as `@msm/sim` reads a structure template: its size, palette and blocks. */
export interface MineTemplateBlocks {
  readonly size: readonly [number, number, number];
  readonly palette: readonly string[];
  readonly blocks: readonly (readonly [number, number, number, number])[];
}

/** The template's blocks, for the preview: every position of the box, the one block. */
export function mineTemplateBlocks(size: TemplateSize, block: string): MineTemplateBlocks {
  const blocks: [number, number, number, number][] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) blocks.push([x, y, z, 0]);
    }
  }
  return { size: [size[0], size[1], size[2]], palette: [block], blocks };
}

// NBT ------------------------------------------------------------------------------------------

const TAG_END = 0;
const TAG_INT = 3;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;

/** A growable big-endian byte buffer. */
class Bytes {
  private data: Uint8Array;
  length = 0;

  constructor(size: number) {
    this.data = new Uint8Array(Math.max(16, size));
  }

  private room(more: number): void {
    if (this.length + more <= this.data.length) return;
    const next = new Uint8Array(Math.max(this.data.length * 2, this.length + more));
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }

  byte(value: number): void {
    this.room(1);
    this.data[this.length] = value & 0xff;
    this.length += 1;
  }

  int(value: number): void {
    this.room(4);
    const v = value | 0;
    this.data[this.length] = (v >>> 24) & 0xff;
    this.data[this.length + 1] = (v >>> 16) & 0xff;
    this.data[this.length + 2] = (v >>> 8) & 0xff;
    this.data[this.length + 3] = v & 0xff;
    this.length += 4;
  }

  short(value: number): void {
    this.byte(value >>> 8);
    this.byte(value);
  }

  /** A string as NBT writes it: its UTF-8 length as a short, then the bytes. */
  text(value: string): void {
    const encoded = new TextEncoder().encode(value);
    this.short(encoded.length);
    this.room(encoded.length);
    this.data.set(encoded, this.length);
    this.length += encoded.length;
  }

  /** A named tag's head: its type and name. */
  head(type: number, name: string): void {
    this.byte(type);
    this.text(name);
  }

  done(): Uint8Array {
    return this.data.slice(0, this.length);
  }
}

/**
 * The uncompressed NBT of a mine template: a root compound with an empty name holding `size`,
 * `palette`, `blocks`, `entities` and `DataVersion`.
 */
export function mineTemplateNbt(
  size: TemplateSize,
  block: string,
  dataVersion: number,
): Uint8Array {
  const [sx, sy, sz] = size;
  const count = sx * sy * sz;
  const out = new Bytes(count * 36 + 256);
  out.head(TAG_COMPOUND, '');
  out.head(TAG_LIST, 'size');
  out.byte(TAG_INT);
  out.int(3);
  out.int(sx);
  out.int(sy);
  out.int(sz);
  out.head(TAG_LIST, 'palette');
  out.byte(TAG_COMPOUND);
  out.int(1);
  out.head(TAG_STRING, dataVersion >= ID_PALETTE_DATA_VERSION ? 'id' : 'Name');
  out.text(block);
  out.byte(TAG_END);
  out.head(TAG_LIST, 'blocks');
  out.byte(TAG_COMPOUND);
  out.int(count);
  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        out.head(TAG_LIST, 'pos');
        out.byte(TAG_INT);
        out.int(3);
        out.int(x);
        out.int(y);
        out.int(z);
        out.head(TAG_INT, 'state');
        out.int(0);
        out.byte(TAG_END);
      }
    }
  }
  out.head(TAG_LIST, 'entities');
  out.byte(TAG_END);
  out.int(0);
  out.head(TAG_INT, 'DataVersion');
  out.int(dataVersion);
  out.byte(TAG_END);
  return out.done();
}

// Gzip -----------------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 gzip keeps of the uncompressed bytes. */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Writes bits least significant first, as deflate packs them (RFC 1951 3.1.1). */
class BitWriter {
  private readonly out: Bytes;
  private bit = 0;
  private count = 0;

  constructor(size: number) {
    this.out = new Bytes(size);
  }

  /** Appends the low `length` bits of `value`, least significant first. */
  write(value: number, length: number): void {
    for (let index = 0; index < length; index += 1) {
      this.bit |= ((value >>> index) & 1) << this.count;
      this.count += 1;
      if (this.count === 8) {
        this.out.byte(this.bit);
        this.bit = 0;
        this.count = 0;
      }
    }
  }

  /** Appends a Huffman code, most significant bit first (RFC 1951 3.1.1). */
  code(value: number, length: number): void {
    for (let index = length - 1; index >= 0; index -= 1) this.write((value >>> index) & 1, 1);
  }

  /** Pads the last byte with zero bits. */
  flush(): Uint8Array {
    if (this.count > 0) this.out.byte(this.bit);
    this.bit = 0;
    this.count = 0;
    return this.out.done();
  }
}

/** Base match lengths of length codes 257 to 285, and their extra bits (RFC 1951 3.2.5). */
const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
  163, 195, 227, 258,
];
const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
/** Base distances of distance codes 0 to 29, and their extra bits. */
const DISTANCE_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049,
  3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DISTANCE_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];

/** The largest code whose base is at most `value`. */
function codeFor(bases: readonly number[], value: number): number {
  let code = 0;
  while (code + 1 < bases.length && (bases[code + 1] as number) <= value) code += 1;
  return code;
}

/** Writes literal/length symbol `symbol` with the fixed Huffman code (RFC 1951 3.2.6). */
function fixedLiteral(out: BitWriter, symbol: number): void {
  if (symbol < 144) out.code(0x30 + symbol, 8);
  else if (symbol < 256) out.code(0x190 + symbol - 144, 9);
  else if (symbol < 280) out.code(symbol - 256, 7);
  else out.code(0xc0 + symbol - 280, 8);
}

const WINDOW = 32768;
const MIN_MATCH = 3;
const MAX_MATCH = 258;
/** How many earlier positions with the same three bytes a match search tries. */
const MAX_CHAIN = 16;
const HASH_SIZE = 1 << 15;

/**
 * One final deflate block with the fixed Huffman codes and greedy LZ77 matches (hash chains
 * over a 32 KiB window). Integer maths only, so the bytes are the same on every machine.
 */
export function deflateFixed(raw: Uint8Array): Uint8Array {
  const out = new BitWriter(raw.length / 4 + 64);
  out.write(1, 1); // BFINAL
  out.write(1, 2); // BTYPE 01: fixed Huffman codes
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(raw.length).fill(-1);
  const hashAt = (at: number): number =>
    (((raw[at] as number) << 10) ^ ((raw[at + 1] as number) << 5) ^ (raw[at + 2] as number)) &
    (HASH_SIZE - 1);
  const insert = (at: number): void => {
    if (at + MIN_MATCH > raw.length) return;
    const hash = hashAt(at);
    prev[at] = head[hash] as number;
    head[hash] = at;
  };
  let at = 0;
  while (at < raw.length) {
    let bestLength = 0;
    let bestDistance = 0;
    if (at + MIN_MATCH <= raw.length) {
      const limit = Math.min(MAX_MATCH, raw.length - at);
      let candidate = head[hashAt(at)] as number;
      for (let tries = 0; candidate >= 0 && tries < MAX_CHAIN; tries += 1) {
        const distance = at - candidate;
        if (distance > WINDOW) break;
        let length = 0;
        while (length < limit && raw[candidate + length] === raw[at + length]) length += 1;
        if (length > bestLength) {
          bestLength = length;
          bestDistance = distance;
          if (length === limit) break;
        }
        candidate = prev[candidate] as number;
      }
    }
    if (bestLength >= MIN_MATCH) {
      const lengthCode = codeFor(LENGTH_BASE, bestLength);
      fixedLiteral(out, 257 + lengthCode);
      out.write(
        bestLength - (LENGTH_BASE[lengthCode] as number),
        LENGTH_EXTRA[lengthCode] as number,
      );
      const distanceCode = codeFor(DISTANCE_BASE, bestDistance);
      out.code(distanceCode, 5);
      out.write(
        bestDistance - (DISTANCE_BASE[distanceCode] as number),
        DISTANCE_EXTRA[distanceCode] as number,
      );
      for (let index = 0; index < bestLength; index += 1) insert(at + index);
      at += bestLength;
    } else {
      fixedLiteral(out, raw[at] as number);
      insert(at);
      at += 1;
    }
  }
  fixedLiteral(out, 256); // end of block
  return out.flush();
}

/** A gzip file (RFC 1952) of `raw`: no name, no time, one fixed-Huffman deflate block. */
export function gzip(raw: Uint8Array): Uint8Array {
  const body = deflateFixed(raw);
  const out = new Uint8Array(10 + body.length + 8);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff], 0);
  out.set(body, 10);
  const tail = 10 + body.length;
  const crc = crc32(raw);
  const size = raw.length >>> 0;
  for (let k = 0; k < 4; k += 1) {
    out[tail + k] = (crc >>> (8 * k)) & 0xff;
    out[tail + 4 + k] = (size >>> (8 * k)) & 0xff;
  }
  return out;
}

const cache = new Map<string, Uint8Array>();

/**
 * The gzip `.nbt` bytes of a mine template, kept once made (a lowering runs on every edit, and a
 * template is the same for the same size, block and data version).
 */
export function mineTemplateFile(
  size: TemplateSize,
  block: string,
  dataVersion: number,
): Uint8Array {
  const key = `${size.join('x')} ${block} ${dataVersion}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const bytes = gzip(mineTemplateNbt(size, block, dataVersion));
  if (cache.size > 64) cache.clear();
  cache.set(key, bytes);
  return bytes;
}
