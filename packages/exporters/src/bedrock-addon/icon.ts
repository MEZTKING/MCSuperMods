/**
 * The packs' `pack_icon.png` (ADR 0155 D9 as amended by A7): the project's pack picture made
 * square on a clear background and scaled down to at most the largest side (256 pixels), or
 * MSM's own default icon, drawn here (MSM's art, never Mojang's). A small PNG reader and writer
 * of their own, since the exporters never depend on `@msm/interop`.
 *
 * Owner: B1303.
 */

import { unzlibSync, zlibSync } from 'fflate';

/** The largest side of an icon (A7: square, at most 256 pixels a side). */
export const ICON_MAX_SIDE = 256;

/** An RGBA picture, 8 bits a channel, rows top to bottom. */
export interface Rgba {
  width: number;
  height: number;
  pixels: Uint8Array;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let crcTable: Uint32Array | undefined;

function crc32(data: Uint8Array): number {
  if (crcTable === undefined) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of data) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The channels of each colour type. */
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/**
 * Reads a PNG into RGBA (every colour type and bit depth, not interlaced).
 *
 * @throws Error When the bytes are not such a PNG.
 */
export function decodePng(bytes: Uint8Array): Rgba {
  if (bytes.length < 8 || SIGNATURE.some((byte, i) => bytes[i] !== byte)) {
    throw new Error('Not a PNG.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colour = 0;
  let palette: Uint8Array | undefined;
  let transparency: Uint8Array | undefined;
  const data: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (body.length !== length) throw new Error('The PNG is cut short.');
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      depth = body[8] ?? 0;
      colour = body[9] ?? 0;
      if (body[12] !== 0) throw new Error('Interlaced PNGs are not read.');
    } else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') transparency = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const channels = CHANNELS[colour];
  if (width === 0 || height === 0 || channels === undefined || ![1, 2, 4, 8, 16].includes(depth)) {
    throw new Error('The PNG header is not one MSM reads.');
  }
  const joined = new Uint8Array(data.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of data) {
    joined.set(part, at);
    at += part.length;
  }
  const raw = unzlibSync(joined);
  const bitsPerPixel = channels * depth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const step = Math.max(1, bitsPerPixel >> 3);
  if (raw.length < height * (stride + 1)) throw new Error('The PNG holds too few pixels.');
  const rows = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= step ? (rows[y * stride + x - step] ?? 0) : 0;
      const b = y > 0 ? (rows[(y - 1) * stride + x] ?? 0) : 0;
      const c = x >= step && y > 0 ? (rows[(y - 1) * stride + x - step] ?? 0) : 0;
      const value = line[x] ?? 0;
      const predictor =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >> 1
                : filter === 4
                  ? paeth(a, b, c)
                  : Number.NaN;
      if (Number.isNaN(predictor)) throw new Error('The PNG uses an unknown filter.');
      rows[y * stride + x] = (value + predictor) & 0xff;
    }
  }
  const sample = (y: number, index: number): number => {
    if (depth === 8) return rows[y * stride + index] ?? 0;
    if (depth === 16) return rows[y * stride + index * 2] ?? 0;
    const bit = index * depth;
    const byte = rows[y * stride + (bit >> 3)] ?? 0;
    const bits = (byte >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
    return colour === 3 ? bits : Math.round((bits * 255) / ((1 << depth) - 1));
  };
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * 4;
      const i = x * channels;
      if (colour === 3) {
        const index = sample(y, i);
        pixels[out] = palette?.[index * 3] ?? 0;
        pixels[out + 1] = palette?.[index * 3 + 1] ?? 0;
        pixels[out + 2] = palette?.[index * 3 + 2] ?? 0;
        pixels[out + 3] = transparency?.[index] ?? 255;
      } else if (colour === 0 || colour === 4) {
        const grey = sample(y, i);
        pixels[out] = grey;
        pixels[out + 1] = grey;
        pixels[out + 2] = grey;
        pixels[out + 3] = colour === 4 ? sample(y, i + 1) : 255;
      } else {
        pixels[out] = sample(y, i);
        pixels[out + 1] = sample(y, i + 1);
        pixels[out + 2] = sample(y, i + 2);
        pixels[out + 3] = colour === 6 ? sample(y, i + 3) : 255;
      }
    }
  }
  return { width, height, pixels };
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(body.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/** Writes RGBA as an 8-bit RGBA PNG; the same picture always gives the same bytes. */
export function encodePng(picture: Rgba): Uint8Array {
  const { width, height, pixels } = picture;
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const parts = [
    Uint8Array.from(SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', zlibSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The weights of a 1D box resample from `from` samples to `to`, by overlap. */
function weights(from: number, to: number): { start: number; parts: number[] }[] {
  const scale = from / to;
  const out: { start: number; parts: number[] }[] = [];
  for (let i = 0; i < to; i++) {
    const left = i * scale;
    const right = left + scale;
    const start = Math.floor(left);
    const parts: number[] = [];
    for (let s = start; s < Math.min(from, Math.ceil(right)); s++) {
      parts.push((Math.min(s + 1, right) - Math.max(s, left)) / scale);
    }
    out.push({ start, parts });
  }
  return out;
}

/** Scales a square picture down to `side`, averaging with alpha weighting. */
function scaleDown(picture: Rgba, side: number): Rgba {
  const from = picture.width;
  const premultiplied = new Float64Array(from * from * 4);
  for (let i = 0; i < from * from; i++) {
    const alpha = (picture.pixels[i * 4 + 3] ?? 0) / 255;
    for (let c = 0; c < 3; c++) premultiplied[i * 4 + c] = (picture.pixels[i * 4 + c] ?? 0) * alpha;
    premultiplied[i * 4 + 3] = alpha;
  }
  const columns = weights(from, side);
  const across = new Float64Array(side * from * 4);
  for (let y = 0; y < from; y++) {
    for (let x = 0; x < side; x++) {
      const { start, parts } = columns[x] ?? { start: 0, parts: [] };
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        parts.forEach((weight, k) => {
          sum += weight * (premultiplied[(y * from + start + k) * 4 + c] ?? 0);
        });
        across[(y * side + x) * 4 + c] = sum;
      }
    }
  }
  const pixels = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    const { start, parts } = columns[y] ?? { start: 0, parts: [] };
    for (let x = 0; x < side; x++) {
      const sums = [0, 0, 0, 0];
      parts.forEach((weight, k) => {
        for (let c = 0; c < 4; c++) {
          sums[c] = (sums[c] ?? 0) + weight * (across[((start + k) * side + x) * 4 + c] ?? 0);
        }
      });
      const alpha = sums[3] ?? 0;
      const out = (y * side + x) * 4;
      for (let c = 0; c < 3; c++) {
        pixels[out + c] = alpha > 0 ? Math.round((sums[c] ?? 0) / alpha) : 0;
      }
      pixels[out + 3] = Math.round(alpha * 255);
    }
  }
  return { width: side, height: side, pixels };
}

/** The picture centred on a clear square as large as its longer side. */
function squared(picture: Rgba): Rgba {
  const side = Math.max(picture.width, picture.height);
  if (picture.width === side && picture.height === side) return picture;
  const pixels = new Uint8Array(side * side * 4);
  const left = Math.floor((side - picture.width) / 2);
  const top = Math.floor((side - picture.height) / 2);
  for (let y = 0; y < picture.height; y++) {
    pixels.set(
      picture.pixels.subarray(y * picture.width * 4, (y + 1) * picture.width * 4),
      ((top + y) * side + left) * 4,
    );
  }
  return { width: side, height: side, pixels };
}

/**
 * MSM's own default icon: a 64-pixel block, green on top and earth below, with a dark edge
 * (drawn by this code; MSM's art).
 */
export function defaultIcon(): Rgba {
  const side = 64;
  const pixels = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const out = (y * side + x) * 4;
      if (x < 4 || y < 4 || x >= side - 4 || y >= side - 4) continue;
      const edge = x < 7 || y < 7 || x >= side - 7 || y >= side - 7;
      const speck = ((x * 7 + y * 13) % 11 === 0) as boolean;
      const top = y < 24 + ((x * 5) % 4);
      const rgb = edge
        ? [36, 42, 52]
        : top
          ? speck
            ? [120, 196, 92]
            : [92, 168, 72]
          : speck
            ? [150, 110, 78]
            : [122, 86, 60];
      pixels.set([rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0, 255], out);
    }
  }
  return { width: side, height: side, pixels };
}

/**
 * The bytes of `pack_icon.png`: the pack picture squared and scaled down to at most
 * {@link ICON_MAX_SIDE}, or MSM's default icon when there is none or it cannot be read.
 *
 * @returns The PNG and whether the default was used because the picture could not be read.
 */
export function packIcon(picture: Uint8Array | undefined): {
  png: Uint8Array;
  unreadable: boolean;
} {
  if (picture === undefined) return { png: encodePng(defaultIcon()), unreadable: false };
  let decoded: Rgba;
  try {
    decoded = decodePng(picture);
  } catch {
    return { png: encodePng(defaultIcon()), unreadable: true };
  }
  const square = squared(decoded);
  const sized = square.width > ICON_MAX_SIDE ? scaleDown(square, ICON_MAX_SIDE) : square;
  return { png: encodePng(sized), unreadable: false };
}
