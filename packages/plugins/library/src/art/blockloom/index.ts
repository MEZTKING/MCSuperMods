/**
 * Blockloom's pictures in MSM (ADR 0135, ADR 0141, B950): the only drawer, over the vendored
 * `@blockloom/core` (https://github.com/MEZTKING/blockloom, MIT Licence, Copyright (c) 2026
 * Lelouch; `vendor/blockloom-core/`, tag `core-v1.17.0`): block faces, and since core 1.17.0
 * items, plants, worn layers, masks, the effect icon, particles and paintings.
 *
 * @packageDocumentation
 */

/** The core fetched on first use in the app (B954; `core.ts`). */
export { artLoaded, loadArt } from './core';
export {
  BLOCKLOOM_PAINTING_SCENE,
  BLOCKLOOM_SHAPE_RECIPE_IDS,
  type BlockloomShapeKind,
  blockloomDrawsShape,
  blockloomPaintingPixels,
  blockloomShapeKind,
  deepenedRamp,
  keepsFixedGreys,
  knobColour,
  MOB_SKIN_COATS,
  MOB_SKIN_RECIPE,
  type MobSkinLayout,
  type MobSkinLook,
  mobSkinCall,
  namedSkinLayout,
  type ShapeCall,
  shapeCall,
  tintedColour,
  trimKeyGreys,
} from './shapes';
export {
  BLOCKLOOM_ENGINE_VERSION,
  BLOCKLOOM_ENGINE_VERSIONS,
  BLOCKLOOM_RECIPE_IDS,
  type BlockloomDrawing,
  type BlockloomFaceDrawing,
  type BlockloomLook,
  type BlockloomNote,
  type BlockloomNoteExtras,
  type BlockloomShapeDrawing,
  type BlockloomShapeNote,
  blockloomDrawing,
  blockloomDrawingNote,
  blockloomDraws,
  blockloomDrawsFace,
  blockloomFaceDrawing,
  blockloomMaterials,
  blockloomMobSkinDrawing,
  blockloomOptions,
  blockloomPictureNote,
  blockloomRedraw,
  blockloomShapeCall,
  blockloomShapeNote,
  blockPictureCacheKey,
  colourTint,
  isShapeNote,
  nearestOre,
  nearestStorageBlock,
  parseBlockDescription,
  readBlockloomNote,
  resolvedKnobs,
} from './style';
