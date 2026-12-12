/**
 * MSM's own TGA reader for Bedrock pictures (ADR 0151 R4): true-colour pictures of 24 or 32
 * bits a pixel, stored as they are or run-length encoded, with the origin at the top or the
 * bottom and rows read either way. Every other form (colour-mapped, greyscale, 15 or 16 bits) is
 * refused by name, as is a picture larger than the limit or one whose data ends early. The
 * answer is 8-bit RGBA from the top-left, for main to write as a PNG. Pure.
 *
 * @packageDocumentation
 */

/** A picture as 8-bit RGBA rows from the top-left. */
export interface TgaPicture {
  width: number;
  height: number;
  pixels: Uint8Array;
}

/** Why a TGA was refused. */
export type TgaErrorCode = 'not-tga' | 'form' | 'too-large' | 'damaged';

/** A TGA the reader refused; `message` is one plain sentence naming its form. */
export class TgaError extends Error {
  override readonly name = 'TgaError';
  readonly code: TgaErrorCode;

  constructor(code: TgaErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Options of {@link readTga}. */
export interface ReadTgaOptions {
  /** The most pixels read (16,777,216 by default: 64 MB of RGBA, ADR 0151 D2's largest file). */
  maxPixels?: number;
}

/** The default most pixels: 4,096 by 4,096. */
export const TGA_MAX_PIXELS = 4096 * 4096;

const HEADER_BYTES = 18;

/** The image types of the TGA header and the words for each form refused. */
const REFUSED_TYPES: Readonly<Record<number, string>> = {
  0: 'holds no picture',
  1: 'is colour-mapped',
  3: 'is greyscale',
  9: 'is colour-mapped and compressed',
  11: 'is greyscale and compressed',
  32: 'is colour-mapped and compressed in a form MSM does not read',
  33: 'is colour-mapped and compressed in a form MSM does not read',
};

/**
 * Reads a TGA picture.
 *
 * @throws TgaError With one sentence naming what is wrong.
 */
export function readTga(bytes: Uint8Array, options: ReadTgaOptions = {}): TgaPicture {
  if (bytes.byteLength < HEADER_BYTES) {
    throw new TgaError('not-tga', 'This picture is too short to be a TGA picture.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const idLength = view.getUint8(0);
  const colourMapType = view.getUint8(1);
  const imageType = view.getUint8(2);
  const colourMapLength = view.getUint16(5, true);
  const colourMapEntryBits = view.getUint8(7);
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const depth = view.getUint8(16);
  const descriptor = view.getUint8(17);

  if (colourMapType > 1) {
    throw new TgaError('not-tga', 'This picture is not a TGA picture MSM can read.');
  }
  if (imageType !== 2 && imageType !== 10) {
    const words = REFUSED_TYPES[imageType];
    throw new TgaError(
      words === undefined ? 'not-tga' : 'form',
      words === undefined
        ? 'This picture is not a TGA picture MSM can read.'
        : `This TGA picture ${words}; MSM reads true-colour TGA pictures only.`,
    );
  }
  if (depth !== 24 && depth !== 32) {
    throw new TgaError(
      'form',
      `This TGA picture has ${depth} bits a pixel; MSM reads 24 and 32 bits only.`,
    );
  }
  if (width === 0 || height === 0) {
    throw new TgaError('damaged', 'This TGA picture has no pixels.');
  }
  const maxPixels = options.maxPixels ?? TGA_MAX_PIXELS;
  if (width * height > maxPixels) {
    throw new TgaError(
      'too-large',
      `This TGA picture is ${width} by ${height} pixels, larger than MSM reads.`,
    );
  }

  const step = depth / 8;
  const alpha = depth === 32;
  let at = HEADER_BYTES + idLength;
  if (colourMapType === 1) at += colourMapLength * Math.ceil(colourMapEntryBits / 8);
  const count = width * height;
  // Pixels in the order stored, as RGBA.
  const stored = new Uint8Array(count * 4);
  const take = (pixel: number, from: number): void => {
    const out = pixel * 4;
    stored[out] = bytes[from + 2] as number;
    stored[out + 1] = bytes[from + 1] as number;
    stored[out + 2] = bytes[from] as number;
    stored[out + 3] = alpha ? (bytes[from + 3] as number) : 255;
  };
  const damaged = (): TgaError =>
    new TgaError('damaged', 'This TGA picture ends before its last pixel.');

  if (imageType === 2) {
    if (at + count * step > bytes.byteLength) throw damaged();
    for (let pixel = 0; pixel < count; pixel += 1) take(pixel, at + pixel * step);
  } else {
    let pixel = 0;
    while (pixel < count) {
      if (at >= bytes.byteLength) throw damaged();
      const packet = bytes[at] as number;
      at += 1;
      const length = (packet & 0x7f) + 1;
      if (pixel + length > count) {
        throw new TgaError('damaged', 'This TGA picture holds more pixels than its size says.');
      }
      if ((packet & 0x80) !== 0) {
        if (at + step > bytes.byteLength) throw damaged();
        for (let n = 0; n < length; n += 1) take(pixel + n, at);
        at += step;
      } else {
        if (at + length * step > bytes.byteLength) throw damaged();
        for (let n = 0; n < length; n += 1) take(pixel + n, at + n * step);
        at += length * step;
      }
      pixel += length;
    }
  }

  // Bit 5: rows from the top; bit 4: pixels from the right.
  const fromTop = (descriptor & 0x20) !== 0;
  const fromRight = (descriptor & 0x10) !== 0;
  if (fromTop && !fromRight) return { width, height, pixels: stored };
  const pixels = new Uint8Array(count * 4);
  for (let row = 0; row < height; row += 1) {
    const outRow = fromTop ? row : height - 1 - row;
    for (let column = 0; column < width; column += 1) {
      const outColumn = fromRight ? width - 1 - column : column;
      const from = (row * width + column) * 4;
      pixels.set(stored.subarray(from, from + 4), (outRow * width + outColumn) * 4);
    }
  }
  return { width, height, pixels };
}
