/**
 * LZ4 chunks of a region file (chunk compression type 4, a server's
 * `region-file-compression=lz4`; ADR 0147 D10 and A9). The game writes them as an lz4-java
 * block stream: frames of a 21-byte header and a body, ending with an empty frame.
 *
 * | Offset | Bytes | Field |
 * | --- | --- | --- |
 * | 0 | 8 | the magic `LZ4Block` |
 * | 8 | 1 | the token: the method in the high nibble (`0x10` raw, `0x20` LZ4), the block size in the low (`n`: 2^(10 + n) bytes) |
 * | 9 | 4 | the body's length, little-endian |
 * | 13 | 4 | the decompressed length, little-endian |
 * | 17 | 4 | the checksum, little-endian: the XXH32 of the decompressed bytes, seed `0x9747B28C`, masked to 28 bits |
 * | 21 | body | the bytes as they are (raw) or one raw LZ4 block |
 *
 * A chunk larger than one block takes several data frames (B1156 TQ8 decoded 12,850 and 12,903
 * chunks of the two targets' servers this way, every checksum matching). Written from the
 * published LZ4 block format and the XXH32 specification; no library (ADR 0147 D19).
 *
 * @packageDocumentation
 */

/**
 * The eight bytes every frame starts with: `LZ4Block`. Marked pure so a bundle that does not read
 * LZ4 (the renderer's first paint) leaves it out.
 */
export const LZ4_BLOCK_MAGIC: Uint8Array = /* @__PURE__ */ new Uint8Array([
  0x4c, 0x5a, 0x34, 0x42, 0x6c, 0x6f, 0x63, 0x6b,
]);

/** The length of a frame's header in bytes. */
export const LZ4_FRAME_HEADER_BYTES = 21;

/** The seed of a frame's checksum. */
export const LZ4_CHECKSUM_SEED = 0x9747b28c;

/** The bits of the XXH32 a frame keeps as its checksum. */
export const LZ4_CHECKSUM_MASK = 0x0fffffff;

/** A frame's method (the token's high nibble): the body is the bytes as they are. */
export const LZ4_METHOD_RAW = 0x10;

/** A frame's method (the token's high nibble): the body is one LZ4 block. */
export const LZ4_METHOD_LZ4 = 0x20;

/** The most bytes a stream may decompress to (far above the largest chunk seen, 131,119 bytes). */
export const LZ4_STREAM_MAX_BYTES = 64 * 1024 * 1024;

/** An LZ4 stream or block that cannot be read; `message` is a plain sentence. */
export class Lz4FormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Lz4FormatError';
  }
}

const PRIME1 = 0x9e3779b1;
const PRIME2 = 0x85ebca77;
const PRIME3 = 0xc2b2ae3d;
const PRIME4 = 0x27d4eb2f;
const PRIME5 = 0x165667b1;

function rotl(value: number, bits: number): number {
  return (value << bits) | (value >>> (32 - bits));
}

function readU32(data: Uint8Array, at: number): number {
  return (
    ((data[at] as number) |
      ((data[at + 1] as number) << 8) |
      ((data[at + 2] as number) << 16) |
      ((data[at + 3] as number) << 24)) >>>
    0
  );
}

function round(acc: number, lane: number): number {
  return Math.imul(rotl((acc + Math.imul(lane, PRIME2)) | 0, 13), PRIME1);
}

/**
 * The XXH32 hash of `data` (its published specification), as an unsigned 32-bit number.
 *
 * @param seed - The seed; 0 unless given.
 */
export function xxh32(data: Uint8Array, seed = 0): number {
  const length = data.length;
  let at = 0;
  let hash: number;
  if (length >= 16) {
    let v1 = (seed + PRIME1 + PRIME2) | 0;
    let v2 = (seed + PRIME2) | 0;
    let v3 = seed | 0;
    let v4 = (seed - PRIME1) | 0;
    const limit = length - 16;
    while (at <= limit) {
      v1 = round(v1, readU32(data, at));
      v2 = round(v2, readU32(data, at + 4));
      v3 = round(v3, readU32(data, at + 8));
      v4 = round(v4, readU32(data, at + 12));
      at += 16;
    }
    hash = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) | 0;
  } else {
    hash = (seed + PRIME5) | 0;
  }
  hash = (hash + length) | 0;
  while (at + 4 <= length) {
    hash = Math.imul(rotl((hash + Math.imul(readU32(data, at), PRIME3)) | 0, 17), PRIME4);
    at += 4;
  }
  while (at < length) {
    hash = Math.imul(rotl((hash + Math.imul(data[at] as number, PRIME5)) | 0, 11), PRIME1);
    at += 1;
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, PRIME2);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, PRIME3);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** A frame's checksum of its decompressed bytes. */
export function lz4FrameChecksum(plain: Uint8Array): number {
  return (xxh32(plain, LZ4_CHECKSUM_SEED) & LZ4_CHECKSUM_MASK) >>> 0;
}

/**
 * Decompresses one raw LZ4 block (sequences of a token, literals, a little-endian two-byte
 * offset and a match length) into exactly `size` bytes.
 *
 * @throws Lz4FormatError when the block runs past its end, points before its start or does not
 *   give `size` bytes.
 */
export function decodeLz4Block(block: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let read = 0;
  let written = 0;
  const end = block.length;
  const cut = (): Lz4FormatError => new Lz4FormatError('An LZ4 block is cut short or damaged.');
  while (read < end) {
    const token = block[read] as number;
    read += 1;
    let literals = token >>> 4;
    if (literals === 15) {
      let more = 255;
      while (more === 255) {
        if (read >= end) throw cut();
        more = block[read] as number;
        read += 1;
        literals += more;
      }
    }
    if (read + literals > end || written + literals > size) throw cut();
    out.set(block.subarray(read, read + literals), written);
    read += literals;
    written += literals;
    // The last sequence holds literals only.
    if (read >= end) break;
    if (read + 2 > end) throw cut();
    const offset = (block[read] as number) | ((block[read + 1] as number) << 8);
    read += 2;
    if (offset === 0 || offset > written) {
      throw new Lz4FormatError('An LZ4 block points before its own start.');
    }
    let match = token & 15;
    if (match === 15) {
      let more = 255;
      while (more === 255) {
        if (read >= end) throw cut();
        more = block[read] as number;
        read += 1;
        match += more;
      }
    }
    match += 4;
    if (written + match > size) throw cut();
    // The match may overlap what it writes (a run), so it is copied a byte at a time.
    let from = written - offset;
    for (let i = 0; i < match; i += 1) {
      out[written] = out[from] as number;
      written += 1;
      from += 1;
    }
  }
  if (written !== size) {
    throw new Lz4FormatError(`An LZ4 block gave ${written} bytes where its frame said ${size}.`);
  }
  return out;
}

function hasMagic(data: Uint8Array, at: number): boolean {
  if (at + LZ4_BLOCK_MAGIC.length > data.length) return false;
  for (let i = 0; i < LZ4_BLOCK_MAGIC.length; i += 1) {
    if (data[at + i] !== LZ4_BLOCK_MAGIC[i]) return false;
  }
  return true;
}

/**
 * Decodes an lz4-java block stream (a type 4 chunk's payload) into its bytes, checking every
 * frame's checksum.
 *
 * @throws Lz4FormatError when a frame is not an `LZ4Block` frame, is cut short, uses an unknown
 *   method, is larger than its block size or fails its checksum.
 */
export function decodeLz4BlockStream(data: Uint8Array): Uint8Array {
  const pieces: Uint8Array[] = [];
  let total = 0;
  let at = 0;
  let frame = 0;
  while (at < data.length) {
    frame += 1;
    if (!hasMagic(data, at)) {
      throw new Lz4FormatError(
        `LZ4 frame ${frame} does not start with LZ4Block, so the chunk is damaged.`,
      );
    }
    if (at + LZ4_FRAME_HEADER_BYTES > data.length) {
      throw new Lz4FormatError(`LZ4 frame ${frame} is cut short.`);
    }
    const view = new DataView(data.buffer, data.byteOffset + at, LZ4_FRAME_HEADER_BYTES);
    const token = view.getUint8(8);
    const compressed = view.getInt32(9, true);
    const plain = view.getInt32(13, true);
    const checksum = view.getUint32(17, true);
    const method = token & 0xf0;
    const blockSize = 2 ** (10 + (token & 0x0f));
    if (method !== LZ4_METHOD_RAW && method !== LZ4_METHOD_LZ4) {
      throw new Lz4FormatError(
        `LZ4 frame ${frame} uses a method MSM does not know (0x${method.toString(16)}).`,
      );
    }
    if (compressed < 0 || plain < 0 || plain > blockSize) {
      throw new Lz4FormatError(`LZ4 frame ${frame} gives lengths that do not fit its block.`);
    }
    const bodyStart = at + LZ4_FRAME_HEADER_BYTES;
    if (bodyStart + compressed > data.length) {
      throw new Lz4FormatError(`LZ4 frame ${frame} is cut short.`);
    }
    at = bodyStart + compressed;
    // The empty frame ends the stream.
    if (plain === 0) break;
    const body = data.subarray(bodyStart, bodyStart + compressed);
    let piece: Uint8Array;
    if (method === LZ4_METHOD_RAW) {
      if (compressed !== plain) {
        throw new Lz4FormatError(`LZ4 frame ${frame} is stored raw but its lengths differ.`);
      }
      piece = body;
    } else {
      piece = decodeLz4Block(body, plain);
    }
    if (lz4FrameChecksum(piece) !== checksum) {
      throw new Lz4FormatError(`LZ4 frame ${frame} fails its checksum, so the chunk is damaged.`);
    }
    total += piece.length;
    if (total > LZ4_STREAM_MAX_BYTES) {
      throw new Lz4FormatError('An LZ4 chunk decompresses to more than MSM reads.');
    }
    pieces.push(piece);
  }
  if (pieces.length === 1) return (pieces[0] as Uint8Array).slice();
  const out = new Uint8Array(total);
  let written = 0;
  for (const piece of pieces) {
    out.set(piece, written);
    written += piece.length;
  }
  return out;
}
