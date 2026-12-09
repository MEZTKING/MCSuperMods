/**
 * A test-only LZ4 encoder (B1170): the lz4-java block stream a server with
 * `region-file-compression=lz4` writes (ADR 0147 A9), so the tests can make LZ4 chunks without
 * the game. A greedy matcher over four-byte runs, written from the published LZ4 block format;
 * it keeps the format's end rules (the last five bytes are literals, no match starts in the last
 * twelve). Never used by the product.
 */
import { LZ4_BLOCK_MAGIC, lz4FrameChecksum } from '../../src/world/lz4';

const MIN_MATCH = 4;
const LAST_LITERALS = 5;
const MATCH_FIND_LIMIT = 12;
const MAX_OFFSET = 65_535;

function read32(data: Uint8Array, at: number): number {
  return (
    ((data[at] as number) |
      ((data[at + 1] as number) << 8) |
      ((data[at + 2] as number) << 16) |
      ((data[at + 3] as number) << 24)) >>>
    0
  );
}

function pushLength(out: number[], rest: number): void {
  let left = rest;
  while (left >= 255) {
    out.push(255);
    left -= 255;
  }
  out.push(left);
}

function pushSequence(
  out: number[],
  data: Uint8Array,
  from: number,
  to: number,
  match?: { offset: number; length: number },
): void {
  const literals = to - from;
  const matchCode = match === undefined ? 0 : match.length - MIN_MATCH;
  out.push((Math.min(literals, 15) << 4) | Math.min(matchCode, 15));
  if (literals >= 15) pushLength(out, literals - 15);
  for (let i = from; i < to; i += 1) out.push(data[i] as number);
  if (match === undefined) return;
  out.push(match.offset & 0xff, match.offset >>> 8);
  if (matchCode >= 15) pushLength(out, matchCode - 15);
}

/** One raw LZ4 block of `data`. */
export function encodeLz4Block(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  const table = new Int32Array(1 << 16).fill(-1);
  const n = data.length;
  let anchor = 0;
  let i = 0;
  while (i + MATCH_FIND_LIMIT < n) {
    const sequence = read32(data, i);
    const hash = Math.imul(sequence, 2654435761) >>> 16;
    const ref = table[hash] as number;
    table[hash] = i;
    if (ref >= 0 && i - ref <= MAX_OFFSET && read32(data, ref) === sequence) {
      let length = MIN_MATCH;
      while (i + length < n - LAST_LITERALS && data[ref + length] === data[i + length]) {
        length += 1;
      }
      pushSequence(out, data, anchor, i, { offset: i - ref, length });
      i += length;
      anchor = i;
    } else {
      i += 1;
    }
  }
  pushSequence(out, data, anchor, n);
  return Uint8Array.from(out);
}

function frame(token: number, body: Uint8Array, plainLength: number, checksum: number): Uint8Array {
  const out = new Uint8Array(21 + body.length);
  out.set(LZ4_BLOCK_MAGIC);
  const view = new DataView(out.buffer);
  view.setUint8(8, token);
  view.setInt32(9, body.length, true);
  view.setInt32(13, plainLength, true);
  view.setUint32(17, checksum, true);
  out.set(body, 21);
  return out;
}

/** Options of {@link encodeLz4BlockStream}. */
export interface Lz4StreamOptions {
  /** The block size as `2^(10 + blockBits)` bytes; 6 (64 KiB), as the game writes it. */
  blockBits?: number;
  /** Store every frame raw (method `0x10`) instead of compressing it. */
  raw?: boolean;
  /** Leave the empty end frame out. */
  noEnd?: boolean;
}

/** An lz4-java block stream of `data`: one frame a block, then the empty end frame. */
export function encodeLz4BlockStream(data: Uint8Array, options: Lz4StreamOptions = {}): Uint8Array {
  const bits = options.blockBits ?? 6;
  const blockSize = 2 ** (10 + bits);
  const frames: Uint8Array[] = [];
  for (let at = 0; at < data.length; at += blockSize) {
    const plain = data.subarray(at, Math.min(data.length, at + blockSize));
    const packed = encodeLz4Block(plain);
    const raw = options.raw === true || packed.length >= plain.length;
    frames.push(
      frame(
        raw ? 0x10 | bits : 0x20 | bits,
        raw ? plain : packed,
        plain.length,
        lz4FrameChecksum(plain),
      ),
    );
  }
  if (options.noEnd !== true) frames.push(frame(0x10 | bits, new Uint8Array(0), 0, 0));
  const out = new Uint8Array(frames.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of frames) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** The frames of a stream: where each starts, its token and its lengths (for the tests' checks). */
export function lz4Frames(
  stream: Uint8Array,
): { at: number; token: number; compressed: number; plain: number }[] {
  const out: { at: number; token: number; compressed: number; plain: number }[] = [];
  let at = 0;
  while (at + 21 <= stream.length) {
    const view = new DataView(stream.buffer, stream.byteOffset + at, 21);
    const compressed = view.getInt32(9, true);
    out.push({ at, token: view.getUint8(8), compressed, plain: view.getInt32(13, true) });
    at += 21 + compressed;
  }
  return out;
}
