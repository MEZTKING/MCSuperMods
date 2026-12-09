/**
 * Block colours (ADR 0145 D5, A7, A8): CIELAB, the table of each block's average side and top
 * colour, and the nearest block to a colour within a chosen set.
 */
export {
  colourDistance,
  type Lab,
  labDistance,
  linearToSrgb,
  type Rgb,
  rgbToLab,
  srgbToLinear,
} from './lab';
export { type BlockMatcher, createBlockMatcher, type MatchFace, nearestBlock } from './match';
export {
  averageColour,
  type BlockColourTable,
  type BlockTextures,
  blockColour,
  blockColourIndex,
  blockColourTableOf,
  buildBlockColourTable,
  MIN_ALPHA,
  type RgbaPixels,
} from './table';
