/* @blockloom/core — deterministic texture generation without DOM, canvas, or network. */
export {
  ENGINE_VERSION,
  FACE_VARIANTS,
  GREY_TINT_SATURATION,
  MODIFIERS,
  generate,
  generateSet,
  listMaterials,
  listModifiers,
  modifierLabel,
  parsePrompt,
  promptColorFromTint,
  renderTextureBuffer,
  textureTitle,
} from './engine.js';
export {
  COLOR_WORDS,
  FINISHES,
  FINISH_CONFIG,
  MATERIALS,
  MATERIAL_GROUPS,
  MODIFIER_WORDS,
  getMaterial,
} from './data.js';
export {
  ITEM_ENGINE_VERSION,
  ITEM_MATERIALS,
  ITEM_TYPES,
  generateItem,
  itemTargetId,
  listItemMaterials,
  listItemTypes,
} from './items.js';

export {
  THEMES,
  THEME_ENGINE_VERSION,
  detectTheme,
  generateThemeMotif,
  generateThemeSheet,
  listThemes,
} from './themes.js';

export {
  ITEM_THEMES,
  ITEM_THEME_ENGINE_VERSION,
  generateItemMotif,
  generateItemThemeSheet,
  listItemThemes,
} from './itemthemes.js';

export {
  ITEM_ART_ENGINE_VERSION,
  ITEM_ART_KINDS,
  ITEM_ART_MATERIALS,
  ITEM_SHAPES,
  GAME_PICTURE_SHAPES,
  ITEM_STATES,
  PLANT_KINDS,
  generateItemPicture,
  generatePlantSprite,
  itemFrameMask,
  itemRamp,
  listItemArtKinds,
  listItemArtMaterials,
} from './itemart.js';

export {
  SKIN_COATS,
  SKIN_ENGINE_VERSION,
  SKIN_LAYOUTS,
  generateSkin,
  skinFaces,
} from './skins.js';

export {
  BANNER_SHAPES,
  MASK_ENGINE_VERSION,
  MASK_TARGETS,
  PATTERN_MASK_GREY,
  POT_PICTURES,
  TRIM_KEY_GREYS,
  TRIM_STYLES,
  generateMask,
} from './masks.js';

export {
  ICON_ENGINE_VERSION,
  ICON_SHAPES,
  PARTICLE_SHAPES,
  generateIcon,
  generateParticle,
} from './icons.js';

export {
  PAINTING_ENGINE_VERSION,
  PAINTING_SCENES,
  generatePainting,
} from './paintings.js';

export {
  LEARN_FORMAT,
  drawFromModel,
  learnItemModel,
  modelHash,
  scoreModel,
} from './learn.js';
export { TRAINED_ITEMS } from './trained/index.js';
