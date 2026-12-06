/**
 * The low-level helpers of the library's pictures, exported from the library as
 * `minecraftArt`: colour maths, ramps (Make with AI's clean-up quantises with them, ADR 0093),
 * palettes, seeds and My style (ADR 0140 D2 to D6). None of them draws a picture: Blockloom is
 * the only drawer (ADR 0141 D2). The recipe table, `artPixels` and `artPng` are exported from
 * the library itself. The quality checks (ADR 0140 D10) are the subpath
 * `@msm/plugin-library/quality`, for the tools and tests only (B954, ADR 0140 F12).
 *
 * @packageDocumentation
 */

export {
  type ArtImage,
  blankImage,
  colourDistance,
  hueDelta,
  type Oklab,
  type Oklch,
  oklabToRgb,
  oklchToRgb,
  packRgb,
  rgbToOklab,
  rgbToOklch,
  unpackRgb,
} from './colour';
export { clusteredField, type FieldOptions, hashSeed, quantise, rng } from './noise';
export { colourCount, extractPalette, type PaletteEntry } from './palette';
export {
  ART_HUE_SHIFT,
  COOL_HUE,
  DEFAULT_HUE_SHIFT,
  defaultSteps,
  generateRamp,
  type RampOptions,
  type ShadeStep,
  WARM_HUE,
} from './ramp';
export * from './taste/index';
