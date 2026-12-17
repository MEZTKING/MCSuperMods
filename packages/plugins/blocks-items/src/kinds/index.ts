/**
 * Element kinds contributed by `@msm/plugin-blocks-items` (ADR 0025 D8): `msm:block` (kind
 * folder `block`), `msm:item` (`item`), `msm:effect` (`effect`, ADR 0055 D1), the singleton
 * `msm:mod` (`mod`, conventional id `<ns>:mod`), and the additions to vanilla content
 * `msm:biome_addition` (`biome_addition`) and `msm:loot_addition` (`loot_addition`, ADR 0060
 * D2, D3) and `msm:vanilla_block_rules` (`vanilla_block_rules`, ADR 0105 D4), which belong to no
 * registry, and `msm:potion` (`potion`, ADR 0063 D1, registry
 * `potion`), `msm:particle` (`particle`, ADR 0080 D1, registry `particle_type`) and `msm:screen`
 * (`screen`, ADR 0142 D2, no registry). Element ids
 * are the registry ids: `msm:block`
 * elements belong to the `block` registry, `msm:item` elements to `item` and `msm:effect`
 * elements to `mob_effect`, so references such as a `give_item` action or an `apply_effect`
 * action resolve to project content.
 */
import type { ElementKind } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import {
  BEDROCK_MINECRAFT_OWN,
  BEDROCK_NOT_MADE,
  BEDROCK_PARTICLES,
  lowerBedrock,
} from '../bedrock-hook';
import {
  lowerBiomeAddition,
  lowerLootAddition,
  lowerVanillaBlockRules,
} from '../lowering/additions';
import { lowerBlock } from '../lowering/block';
import { lowerEffect } from '../lowering/effect';
import { lowerItem } from '../lowering/item';
import { lowerMod } from '../lowering/mod';
import { lowerParticle } from '../lowering/particle';
import { lowerPotion } from '../lowering/potion';
import { creativeTabKind } from './creative-tab';
import { fluidKind } from './fluid';
import {
  BIOME_ADDITION_SPACES,
  BLOCK_SPACES,
  EFFECT_SPACES,
  ITEM_SPACES,
  LOOT_ADDITION_SPACES,
  MOD_SPACES,
  PARTICLE_SPACES,
  POTION_SPACES,
  VANILLA_BLOCK_RULES_SPACES,
} from './id-spaces';
import { screenKind } from './screen';

/** Kind id of custom blocks. */
export const BLOCK_KIND = 'msm:block';
/** Kind id of custom items. */
export const ITEM_KIND = 'msm:item';
/** Kind id of custom mob effects (ADR 0055 D1). */
export const EFFECT_KIND = 'msm:effect';
/** Kind id of potions (ADR 0063 D1). */
export const POTION_KIND = 'msm:potion';
/** Kind id of particle types (ADR 0080 D1). */
export const PARTICLE_KIND = 'msm:particle';
/** Kind id of the mod metadata singleton. */
export const MOD_KIND = 'msm:mod';
/** Kind id of features and spawns added to biomes (ADR 0060 D2). */
export const BIOME_ADDITION_KIND = 'msm:biome_addition';
/** Kind id of pools added to loot tables (ADR 0060 D3). */
export const LOOT_ADDITION_KIND = 'msm:loot_addition';
/** Kind id of tool and burning rules for vanilla blocks (ADR 0105 D4). */
export const VANILLA_BLOCK_RULES_KIND = 'msm:vanilla_block_rules';

/** `format` is written by lowering, so the form hides it. */
const HIDDEN = ['/format'];

/**
 * Custom blocks. Besides the earlier components, a block may take `msm:waterloggable` (ADR 0094
 * D7: the `waterlogged` variants in its block state), `msm:weathering` and `msm:waxable` (D8, D9:
 * ageing stages and the waxed copy, ids written in full by lowering); the default block takes
 * none of them.
 */
export const blockKind: ElementKind = {
  id: BLOCK_KIND,
  schema: MSM_SCHEMA_REFS.block,
  folder: 'block',
  registry: 'block',
  idSpaces: BLOCK_SPACES,
  defaultData: {
    format: 1,
    model: 'minecraft:block/stone',
    loot: 'self',
    sound_type: 'stone',
    components: { 'msm:breakable': { hardness: 1.5, resistance: 6 } },
  },
  hiddenPaths: HIDDEN,
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: lowerBlock,
};

/**
 * Custom items. Besides the earlier components, an item may take `msm:item_inventory` (a bag,
 * ADR 0095 D1) or `msm:bundle` (D4, with the element-only `bundle_textures` lowered to the
 * bundle's item model definition); either one makes the item stack to 1. The default item takes
 * neither.
 */
export const itemKind: ElementKind = {
  id: ITEM_KIND,
  schema: MSM_SCHEMA_REFS.item,
  folder: 'item',
  registry: 'item',
  idSpaces: ITEM_SPACES,
  defaultData: { format: 1, model: 'minecraft:item/stick', max_stack_size: 64 },
  hiddenPaths: HIDDEN,
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: lowerItem,
};

/**
 * Custom mob effects (ADR 0055): a beneficial effect with a light blue colour by default. The
 * icon is the project texture `assets/<ns>/textures/mob_effect/<path>.png`.
 */
export const effectKind: ElementKind = {
  id: EFFECT_KIND,
  schema: MSM_SCHEMA_REFS.effect,
  folder: 'effect',
  registry: 'mob_effect',
  idSpaces: EFFECT_SPACES,
  defaultData: { format: 1, category: 'beneficial', color: 0x33ebff },
  hiddenPaths: HIDDEN,
  bedrockLeftOut: BEDROCK_NOT_MADE,
  bedrockSupport: 'none',
  lower: lowerEffect,
};

/**
 * Potions (ADR 0063): registry entries of `potion`, with optional longer and stronger versions
 * (`long_<path>`, `strong_<path>`) and their brewing recipes. The default is a Haste potion
 * brewed from an awkward potion and an amethyst shard (no vanilla recipe uses that pair).
 */
export const potionKind: ElementKind = {
  id: POTION_KIND,
  schema: MSM_SCHEMA_REFS.potion,
  folder: 'potion',
  registry: 'potion',
  idSpaces: POTION_SPACES,
  defaultData: {
    format: 1,
    effects: [{ id: 'minecraft:haste', duration_ticks: 3600 }],
    brewing: { reagent: 'minecraft:amethyst_shard' },
  },
  hiddenPaths: HIDDEN,
  bedrockLeftOut: BEDROCK_NOT_MADE,
  bedrockSupport: 'none',
  lower: lowerPotion,
};

/**
 * Particle types (ADR 0080 D1): option-less types registered by the runtime under the element
 * id, with their own pictures and behaviour. The default is vanilla's smoke-like puff, the
 * `minecraft:generic_7` to `minecraft:generic_0` sprites over 20 ticks.
 */
export const particleKind: ElementKind = {
  id: PARTICLE_KIND,
  schema: MSM_SCHEMA_REFS.particle,
  folder: 'particle',
  registry: 'particle_type',
  idSpaces: PARTICLE_SPACES,
  defaultData: {
    format: 1,
    textures: [
      'minecraft:generic_7',
      'minecraft:generic_6',
      'minecraft:generic_5',
      'minecraft:generic_4',
      'minecraft:generic_3',
      'minecraft:generic_2',
      'minecraft:generic_1',
      'minecraft:generic_0',
    ],
    lifetime: 20,
  },
  hiddenPaths: HIDDEN,
  bedrockLeftOut: BEDROCK_PARTICLES,
  bedrockSupport: 'none',
  lower: lowerParticle,
};

export const modKind: ElementKind = {
  id: MOD_KIND,
  schema: MSM_SCHEMA_REFS.mod,
  folder: 'mod',
  idSpaces: MOD_SPACES,
  defaultData: { mod_id: 'my_mod', version: '1.0.0' },
  bedrockSupport: 'none',
  lower: lowerMod,
};

/**
 * Features and spawns added to vanilla or other biomes when a server starts (ADR 0060 D2). The
 * default adds a small natural spawn of sheep to plains, a valid start to edit. It names no placed feature on purpose: a vanilla one triggers `blocks-items.addition-vanilla-feature` (ADR 0097 D3), and the schema needs `features` or `spawns` to be non-empty.
 */
export const biomeAdditionKind: ElementKind = {
  id: BIOME_ADDITION_KIND,
  schema: MSM_SCHEMA_REFS.biomeAddition,
  folder: 'biome_addition',
  idSpaces: BIOME_ADDITION_SPACES,
  defaultData: {
    format: 1,
    biomes: ['minecraft:plains'],
    spawns: [
      { entity: 'minecraft:sheep', category: 'creature', weight: 4, min_group: 2, max_group: 3 },
    ],
  },
  hiddenPaths: HIDDEN,
  // The live Scatter of flat land in one of its biomes, the addition on or off (ADR 0119 D7, B585).
  previewKind: 'worldgen_map',
  bedrockLeftOut: BEDROCK_MINECRAFT_OWN,
  bedrockSupport: 'none',
  lower: lowerBiomeAddition,
};

/**
 * Pools added to built-in loot tables on every data pack load (ADR 0060 D3). The default adds
 * one emerald to a zombie's drops.
 */
export const lootAdditionKind: ElementKind = {
  id: LOOT_ADDITION_KIND,
  schema: MSM_SCHEMA_REFS.lootAddition,
  folder: 'loot_addition',
  idSpaces: LOOT_ADDITION_SPACES,
  defaultData: {
    format: 1,
    tables: ['minecraft:entities/zombie'],
    pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:emerald' }] }],
  },
  hiddenPaths: HIDDEN,
  // Live views 2 (ADR 0120 D2): the registry in the app picks the view by element kind.
  previewKind: 'live_view',
  bedrockLeftOut: BEDROCK_MINECRAFT_OWN,
  bedrockSupport: 'none',
  lower: lowerLootAddition,
};

/**
 * Tool and burning rules for vanilla blocks, applied when a server starts (ADR 0105 D4): an axe
 * strips, a shovel flattens, a hoe tills, honeycomb waxes, blocks age and burn. A rule on a block
 * vanilla already pairs replaces vanilla's (the validators warn). The default lets an axe scrape
 * the moss off mossy cobblestone, a pair vanilla does not have.
 */
export const vanillaBlockRulesKind: ElementKind = {
  id: VANILLA_BLOCK_RULES_KIND,
  schema: MSM_SCHEMA_REFS.vanillaBlockRules,
  folder: 'vanilla_block_rules',
  idSpaces: VANILLA_BLOCK_RULES_SPACES,
  defaultData: {
    format: 1,
    strip: [{ block: 'minecraft:mossy_cobblestone', into: 'minecraft:cobblestone' }],
  },
  hiddenPaths: HIDDEN,
  // Live views 2 (ADR 0120 D2): the registry in the app picks the view by element kind.
  previewKind: 'live_view',
  bedrockLeftOut: BEDROCK_MINECRAFT_OWN,
  bedrockSupport: 'none',
  lower: lowerVanillaBlockRules,
};

/** Every kind this plugin contributes, in order. */
export const blocksItemsKinds: readonly ElementKind[] = Object.freeze([
  blockKind,
  itemKind,
  effectKind,
  modKind,
  biomeAdditionKind,
  lootAdditionKind,
  potionKind,
  particleKind,
  creativeTabKind,
  fluidKind,
  vanillaBlockRulesKind,
  screenKind,
]);
