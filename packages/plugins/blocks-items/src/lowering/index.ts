/**
 * Pure lowering helpers (`lower(element, target) -> OutputFile[]`) for
 * `@msm/plugin-blocks-items`.
 */

export { additionDefinition, lowerBiomeAddition, lowerLootAddition } from './additions';
export { blockDefinition, DEFINITION_FORMAT, dropsItselfLootTable, lowerBlock } from './block';
export { effectDefinition, lowerEffect } from './effect';
export {
  burnTicks,
  COMPOSTABLE_COMPONENT,
  COOKING_FUEL_COMPONENT,
  compostProvider,
  lowerFuelAndCompostInPlace,
} from './fuel';
export { itemDefinition, lowerItem } from './item';
export {
  lowerMachineRecipes,
  MACHINE_RECIPES_FIELD,
  machineRecipeEntries,
  machineRecipeNames,
  machineRecipeResultId,
  machineRecipeResults,
} from './machine-recipes';
export {
  FABRIC_MOD_JSON,
  fabricModJson,
  lowerMod,
  RUNTIME_MOD_ID,
} from './mod';
export {
  DEFAULT_PARTICLE_DESCRIPTION_FOLDER,
  DEFAULT_PARTICLE_TEXTURE_FOLDER,
  lowerParticle,
  PARTICLE_DESCRIPTION_SCHEMA,
  particleDefinition,
  particleDescription,
  particleDescriptionPath,
  particleSpritePath,
} from './particle';
export {
  BlocksItemsLoweringError,
  type DefinitionFolder,
  definitionPath,
  descriptionKey,
  splitResourceLocation,
} from './paths';
export {
  type BrewingStep,
  brewingRecipe,
  DEFAULT_BREWING_BASE,
  DEFAULT_LONG_REAGENT,
  DEFAULT_STRONG_REAGENT,
  LINGERING_REAGENT,
  lowerPotion,
  POTION_EDITOR_FIELDS,
  POTION_VARIANT_PREFIXES,
  type PotionBottle,
  potionBrewingSteps,
  potionDefinitions,
  potionName,
  potionNameKeys,
  potionVariantIds,
  RECIPE_SCHEMA,
  SPLASH_REAGENT,
} from './potion';
export {
  FULL_CUBE,
  isSeeThroughBlock,
  lowerShapeInPlace,
  SHAPE_COMPONENT,
  SHAPE_PRESET_BOXES,
  SHAPE_PRESETS,
  type ShapeBox,
  type ShapePreset,
  shapeOf,
} from './shape';
export { DISPLAY_NAME_LANGUAGE } from './shared';
export {
  BLOCK_TOOLS,
  incorrectForTierTag,
  isCustomToolMaterial,
  NEEDS_TIER_TAGS,
  needsTierTag,
  TOOL_TIERS,
  type ToolTier,
  toolTierName,
  vanillaTierName,
} from './tools';
export { WEAPON_ITEM_TAGS, weaponItemTags } from './weapons';
