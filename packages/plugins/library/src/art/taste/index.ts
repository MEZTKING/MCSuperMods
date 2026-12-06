/**
 * My style and Match my picture (ADR 0140 D2 to D6): the style file's types, reading and
 * writing it, learning picks, the eight variants of a block picture and the palette taken from
 * a picture of the user's own. Pure and deterministic; no Node APIs, so it runs in the renderer.
 *
 * @packageDocumentation
 */

export {
  addPick,
  BLOCKLOOM_MODIFIER_IDS,
  cleanKnobs,
  emptyArtStyle,
  familyOf,
  forgetPalette,
  keepPalette,
  paletteLean,
  pickCount,
  pickWeight,
  pinLook,
  removePick,
  unpinLook,
} from './learn';
export {
  applyPalette,
  hexOfRgb,
  isPaletteColour,
  normalisePalette,
  OPAQUE_ALPHA,
  paletteFromPicture,
  rgbOfHex,
} from './palette';
export { type ArtStyleRead, parseArtStyle } from './parse';
export { serialiseArtStyle } from './serialise';
export {
  ART_FAMILIES,
  ART_FAMILY_LABELS,
  ART_STYLE_FILE_EXTENSION,
  ART_STYLE_MINOR,
  ART_STYLE_SCHEMA,
  ART_STYLE_VERSION,
  ART_VARIANT_ROLE_LABELS,
  type ArtEngine,
  type ArtFamily,
  type ArtKnobs,
  type ArtPalette,
  type ArtPaletteLean,
  type ArtPick,
  type ArtPin,
  type ArtStyle,
  type ArtVariant,
  type ArtVariantRole,
  BLOCKLOOM_FINISHES,
  type BlockloomFinish,
  type BlockloomKnobs,
  CLASSIC_DETAILS,
  type ClassicKnobs,
  MAX_KEPT_PALETTES,
  MAX_PALETTE_COLOURS,
  MAX_PICKS_PER_FAMILY,
} from './types';
export {
  DIFFERENT_VARIANTS,
  drawVariants,
  engineOf,
  knobDistance,
  lookKnobs,
  MIN_VARIANT_DISTANCE,
  NEAR_VARIANTS,
  type TasteLook,
  VARIANTS_PER_PAGE,
} from './variants';
