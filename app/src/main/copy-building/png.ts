/**
 * A small PNG reader for the block colour table (ADR 0145 D5, D10): the worker has no
 * `nativeImage`, and Minecraft's block textures are plain PNGs. Every colour type and bit depth
 * of the format is read into RGBA; an interlaced picture is not (the game's have none), and
 * the caller leaves that block without a colour.
 */
import { inflateSync } from 'node:zlib';

/** A decoded picture: RGBA, four bytes a pixel, rows from the top, alpha not premultiplied. */
export interface DecodedPng {
  width: number;
  height: number;
  pixels: Uint8Array;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Samples a pixel by colour type. */
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
/** The largest picture read: a block texture with every frame of its animation. */
const MAX_PIXELS = 4096 * 4096;

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/**
 * Reads a PNG.
 *
 * @returns The picture, or `null` when the bytes are not a PNG this reader takes.
 */
export function decodePng(bytes: Uint8Array): DecodedPng | null {
  try {
    return decode(bytes);
  } catch {
    return null;
  }
}

function decode(bytes: Uint8Array): DecodedPng | null {
  if (bytes.length < 33 || SIGNATURE.some((value, at) => bytes[at] !== value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = -1;
  let palette: Uint8Array | undefined;
  let alpha: Uint8Array | undefined;
  const data: Uint8Array[] = [];
  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = view.getUint32(at);
    const name = String.fromCharCode(
      bytes[at + 4] as number,
      bytes[at + 5] as number,
      bytes[at + 6] as number,
      bytes[at + 7] as number,
    );
    const start = at + 8;
    if (start + length > bytes.length) return null;
    if (name === 'IHDR') {
      width = view.getUint32(start);
      height = view.getUint32(start + 4);
      depth = bytes[start + 8] as number;
      type = bytes[start + 9] as number;
      // Interlaced pictures are not read.
      if (bytes[start + 12] !== 0) return null;
    } else if (name === 'PLTE') palette = bytes.subarray(start, start + length);
    else if (name === 'tRNS') alpha = bytes.subarray(start, start + length);
    else if (name === 'IDAT') data.push(bytes.subarray(start, start + length));
    else if (name === 'IEND') break;
    at = start + length + 4;
  }
  const channels = CHANNELS[type];
  if (channels === undefined || width < 1 || height < 1 || width * height > MAX_PIXELS) return null;
  if (![1, 2, 4, 8, 16].includes(depth) || (type === 3 && palette === undefined)) return null;
  const bitsPerPixel = channels * depth;
  const step = Math.max(1, bitsPerPixel >> 3);
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: (stride + 1) * height });
  if (raw.length < (stride + 1) * height) return null;

  // Undo the row filters in place.
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] as number;
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= step ? (rows[to + x - step] as number) : 0;
      const up = y > 0 ? (rows[to - stride + x] as number) : 0;
      const upLeft = y > 0 && x >= step ? (rows[to - stride + x - step] as number) : 0;
      const value = raw[from + x] as number;
      let out = value;
      if (filter === 1) out = value + left;
      else if (filter === 2) out = value + up;
      else if (filter === 3) out = value + ((left + up) >> 1);
      else if (filter === 4) out = value + paeth(left, up, upLeft);
      else if (filter !== 0) return null;
      rows[to + x] = out & 255;
    }
  }

  const pixels = new Uint8Array(width * height * 4);
  const max = (1 << depth) - 1;
  /** Sample `index` of row `y`, as it is stored. */
  const sample = (y: number, index: number): number => {
    const row = y * stride;
    if (depth === 8) return rows[row + index] as number;
    if (depth === 16)
      return ((rows[row + index * 2] as number) << 8) | (rows[row + index * 2 + 1] as number);
    const bit = index * depth;
    return ((rows[row + (bit >> 3)] as number) >> (8 - depth - (bit & 7))) & max;
  };
  /** A sample as a byte. */
  const byte = (value: number): number =>
    depth === 8 ? value : depth === 16 ? value >> 8 : Math.round((value * 255) / max);
  // A grey or colour picture may name one colour as see-through.
  const keyGrey =
    type === 0 && alpha !== undefined && alpha.length >= 2
      ? ((alpha[0] as number) << 8) | (alpha[1] as number)
      : -1;
  const keyRgb =
    type === 2 && alpha !== undefined && alpha.length >= 6
      ? [0, 2, 4].map((at) => ((alpha[at] as number) << 8) | (alpha[at + 1] as number))
      : undefined;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (type === 3) {
        const index = sample(y, x);
        pixels[at] = palette?.[index * 3] ?? 0;
        pixels[at + 1] = palette?.[index * 3 + 1] ?? 0;
        pixels[at + 2] = palette?.[index * 3 + 2] ?? 0;
        pixels[at + 3] = alpha?.[index] ?? 255;
      } else if (type === 0 || type === 4) {
        const grey = sample(y, x * channels);
        const value = byte(grey);
        pixels[at] = value;
        pixels[at + 1] = value;
        pixels[at + 2] = value;
        pixels[at + 3] =
          type === 4 ? byte(sample(y, x * channels + 1)) : grey === keyGrey ? 0 : 255;
      } else {
        const r = sample(y, x * channels);
        const g = sample(y, x * channels + 1);
        const b = sample(y, x * channels + 2);
        pixels[at] = byte(r);
        pixels[at + 1] = byte(g);
        pixels[at + 2] = byte(b);
        pixels[at + 3] =
          type === 6
            ? byte(sample(y, x * channels + 3))
            : keyRgb !== undefined && r === keyRgb[0] && g === keyRgb[1] && b === keyRgb[2]
              ? 0
              : 255;
      }
    }
  }
  return { width, height, pixels };
}
