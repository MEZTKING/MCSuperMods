/**
 * CIELAB (D65) from sRGB bytes, and the distance colours are matched by (ADR 0145 D5). Our own
 * maths, pinned by the test's reference values.
 */

/** A colour as sRGB bytes: red, green, blue. */
export type Rgb = readonly [number, number, number];

/** A colour in CIELAB: lightness (0 to 100) and the two opponent axes. */
export type Lab = readonly [number, number, number];

/** The D65 white point of the sRGB matrix below (its rows' sums), so white is exactly L 100. */
const WHITE_X = 0.4124564 + 0.3575761 + 0.1804375;
const WHITE_Y = 0.2126729 + 0.7151522 + 0.072175;
const WHITE_Z = 0.0193339 + 0.119192 + 0.9503041;

const EPSILON = 216 / 24389;
const KAPPA = 24389 / 27;

/** One sRGB channel (0 to 255) in linear light (0 to 1). */
export function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light (0 to 1) as an sRGB channel (0 to 255, not rounded). */
export function linearToSrgb(value: number): number {
  const v = Math.min(1, Math.max(0, value));
  return (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255;
}

const curve = (t: number): number => (t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116);

/**
 * sRGB bytes in CIELAB.
 *
 * @param r - Red, 0 to 255.
 * @param g - Green, 0 to 255.
 * @param b - Blue, 0 to 255.
 */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const fx = curve((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / WHITE_X);
  const fy = curve((0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb) / WHITE_Y);
  const fz = curve((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / WHITE_Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** The distance between two CIELAB colours (about 2.3 is a just-visible step). */
export function labDistance(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** The CIELAB distance between two sRGB colours. */
export function colourDistance(a: Rgb, b: Rgb): number {
  return labDistance(rgbToLab(a[0], a[1], a[2]), rgbToLab(b[0], b[1], b[2]));
}
