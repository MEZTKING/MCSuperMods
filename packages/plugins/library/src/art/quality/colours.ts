/**
 * The colour count of the picture quality checks (ADR 0140 D10) and the OKLab view of a picture
 * the other checks share. Too few colours look flat, too many look noisy. Pure; OKLab comes from
 * `art/colour.ts`.
 *
 * @packageDocumentation
 */

import { type Oklab, rgbToOklab } from '../colour';

/**
 * A picture to measure: RGBA, row-major, 4 bytes a pixel. MSM's `ArtImage`, a Blockloom result
 * (`{ width, height, data: rgba }`) and a decoded PNG all fit.
 */
export interface QualityImage {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

/** A picture in OKLab: three numbers a pixel (lightness, a, b) and whether the pixel is seen. */
export interface LabPicture {
  readonly width: number;
  readonly height: number;
  /** `[L, a, b]` per pixel, row-major; transparent pixels hold zeros. */
  readonly lab: Float64Array;
  /** 1 where the pixel's alpha is above 0, else 0. */
  readonly opaque: Uint8Array;
  /** How many pixels are seen. */
  readonly opaqueCount: number;
}

/**
 * `image` in OKLab. Each distinct colour is converted once, so a 16 by 16 picture costs at most
 * 256 conversions and usually far fewer.
 */
export function toLab(image: QualityImage): LabPicture {
  const pixels = image.width * image.height;
  const lab = new Float64Array(pixels * 3);
  const opaque = new Uint8Array(pixels);
  const cache = new Map<number, Oklab>();
  let opaqueCount = 0;
  for (let i = 0; i < pixels; i += 1) {
    if ((image.data[i * 4 + 3] ?? 0) === 0) continue;
    const r = image.data[i * 4] ?? 0;
    const g = image.data[i * 4 + 1] ?? 0;
    const b = image.data[i * 4 + 2] ?? 0;
    const key = (r << 16) | (g << 8) | b;
    let colour = cache.get(key);
    if (colour === undefined) {
      colour = rgbToOklab([r, g, b]);
      cache.set(key, colour);
    }
    lab[i * 3] = colour[0];
    lab[i * 3 + 1] = colour[1];
    lab[i * 3 + 2] = colour[2];
    opaque[i] = 1;
    opaqueCount += 1;
  }
  return { width: image.width, height: image.height, lab, opaque, opaqueCount };
}

/** The squared OKLab distance between pixels `i` and `j` of `picture`. */
export function labDistanceSquared(picture: LabPicture, i: number, j: number): number {
  const { lab } = picture;
  const dl = (lab[i * 3] ?? 0) - (lab[j * 3] ?? 0);
  const da = (lab[i * 3 + 1] ?? 0) - (lab[j * 3 + 1] ?? 0);
  const db = (lab[i * 3 + 2] ?? 0) - (lab[j * 3 + 2] ?? 0);
  return dl * dl + da * da + db * db;
}

/** The OKLab distance between pixels `i` and `j` of `picture`. */
export function labDistance(picture: LabPicture, i: number, j: number): number {
  return Math.sqrt(labDistanceSquared(picture, i, j));
}

/** What {@link colourCheck} measures. */
export interface ColourMeasure {
  /** Distinct seen colours (exact RGB). */
  readonly count: number;
  /** Seen pixels. */
  readonly opaquePixels: number;
  /** `count` over `opaquePixels` (0 for an empty picture): 1 means every pixel is its own colour. */
  readonly share: number;
}

/** How many distinct colours the seen pixels of `image` use. */
export function colourCheck(image: QualityImage): ColourMeasure {
  const seen = new Set<number>();
  let opaquePixels = 0;
  const pixels = image.width * image.height;
  for (let i = 0; i < pixels; i += 1) {
    if ((image.data[i * 4 + 3] ?? 0) === 0) continue;
    opaquePixels += 1;
    seen.add(
      ((image.data[i * 4] ?? 0) << 16) |
        ((image.data[i * 4 + 1] ?? 0) << 8) |
        (image.data[i * 4 + 2] ?? 0),
    );
  }
  return {
    count: seen.size,
    opaquePixels,
    share: opaquePixels === 0 ? 0 : seen.size / opaquePixels,
  };
}
