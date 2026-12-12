import { describe, expect, it } from 'vitest';
import { readTga, TgaError } from '../../../src/index';
import { madeUpPixel, madeUpTga } from '../../helpers/made-up-packs';

/** The made-up pattern as RGBA rows from the top-left, alpha 255 for 24 bits. */
function expected(width: number, height: number, depth: 24 | 32): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = madeUpPixel(x, y);
      out.set([r, g, b, depth === 32 ? a : 255], (y * width + x) * 4);
    }
  }
  return out;
}

describe('readTga (ADR 0151 R4)', () => {
  for (const depth of [24, 32] as const) {
    for (const rle of [false, true]) {
      for (const fromTop of [false, true]) {
        it(`reads ${depth} bits, ${rle ? 'run-length' : 'stored'}, rows from the ${fromTop ? 'top' : 'bottom'}`, () => {
          const picture = readTga(madeUpTga(5, 3, { depth, rle, fromTop }));
          expect(picture.width).toBe(5);
          expect(picture.height).toBe(3);
          expect(picture.pixels).toEqual(expected(5, 3, depth));
        });
      }
    }
  }

  it('reads pixels stored from the right', () => {
    const picture = readTga(madeUpTga(4, 2, { fromRight: true, fromTop: true }));
    expect(picture.pixels).toEqual(expected(4, 2, 32));
  });

  it('reads runs of one colour', () => {
    const plain = new Uint8Array([0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1, 0, 24, 0x20]);
    const bytes = new Uint8Array([...plain, 0x82, 1, 2, 3]);
    expect(readTga(bytes).pixels).toEqual(
      new Uint8Array([3, 2, 1, 255, 3, 2, 1, 255, 3, 2, 1, 255]),
    );
  });

  it.each([
    ['a colour-mapped picture', { imageType: 1 }, 'form', 'colour-mapped'],
    ['a greyscale picture', { imageType: 3 }, 'form', 'greyscale'],
    ['16 bits a pixel', { headerDepth: 16 }, 'form', '16 bits'],
    ['an unknown image type', { imageType: 77 }, 'not-tga', 'not a TGA picture'],
  ] as const)('refuses %s by name', (_name, options, code, words) => {
    try {
      readTga(madeUpTga(2, 2, options));
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(TgaError);
      expect((error as TgaError).code).toBe(code);
      expect((error as TgaError).message).toContain(words);
    }
  });

  it('refuses a picture that ends early, stored or run-length', () => {
    for (const rle of [false, true]) {
      const bytes = madeUpTga(4, 4, { rle });
      expect(() => readTga(bytes.subarray(0, bytes.length - 3))).toThrow(/ends before/);
    }
  });

  it('refuses a run past the picture, a short header and more pixels than allowed', () => {
    const header = new Uint8Array([0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 24, 0]);
    expect(() => readTga(new Uint8Array([...header, 0x85, 1, 2, 3]))).toThrow(/more pixels/);
    expect(() => readTga(new Uint8Array(10))).toThrow(/too short/);
    expect(() => readTga(madeUpTga(8, 8), { maxPixels: 63 })).toThrow(/larger than MSM reads/);
  });
});
