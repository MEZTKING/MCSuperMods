/**
 * The library's project starters (ADR 0020), in list order.
 */
import type {
  BundleContext,
  ContentBundle,
  Json,
  OutputLayer,
  ProjectStarter,
  StarterCreatorInfo,
  StarterParameter,
  TargetFacts,
} from '@msm/plugin-api';
import { whileProbing, withArt } from '../art/blockloom/core';
import { kindsOf } from '../content/bundle';
import { PROBE_CONTEXT } from '../content/probe';
import { hasFabric, hasWorldDesigner } from '../content/supports';
import { ADVENTURE_MAP_PARAMETERS, adventureMapBundle } from './adventure-map';
import { ARENA_GAME_PARAMETERS, arenaGameBundle } from './arena-game';
import { ARMOUR_TRIM_PARAMETERS, armourTrimBundle } from './armour-trim';
import { BACKPACK_PARAMETERS, backpackBundle } from './backpack';
import { BANNER_PATTERN_PARAMETERS, bannerPatternBundle } from './banner-pattern';
import { BED_PARAMETERS, bedBundle } from './bed';
import { bedrockStarters } from './bedrock/index';
import { BOSS_PARAMETERS, bossBundle } from './boss';
import { CAKE_PARAMETERS, cakeBundle } from './cake';
import { CAVE_PLANTS_PARAMETERS, cavePlantsBundle } from './cave-plants';
import { CONSUMABLE_PARAMETERS, consumableBundle } from './consumable';
import { COPPER_SET_PARAMETERS, copperSetBundle } from './copper-set';
import { CREATIVE_TAB_PARAMETERS, creativeTabBundle } from './creative-tab';
import { CROP_PARAMETERS, cropBundle } from './crop';
import { customBiomeBundle } from './custom-biome';
import { CUSTOM_COMMAND_PARAMETERS, customCommandBundle } from './custom-command';
import { CUSTOM_MOB_PARAMETERS, customMobBundle } from './custom-mob';
import { CUSTOM_ORE_PARAMETERS, customOreBundle } from './custom-ore';
import { CUSTOM_SWORD_PARAMETERS, customSwordBundle } from './custom-sword';
import {
  WORLD_CAVES_PARAMETERS,
  WORLD_DESIGNER_FLOW_ID,
  WORLD_DESIGNER_PARAMETERS,
  WORLD_EMPTY_SKY_PARAMETERS,
  WORLD_ISLANDS_PARAMETERS,
  WORLD_MOUNTAINS_PARAMETERS,
  WORLD_ONE_BIOME_PARAMETERS,
  worldCavesBundle,
  worldDesignerBundle,
  worldEmptySkyBundle,
  worldIslandsBundle,
  worldMountainsBundle,
  worldOneBiomeBundle,
} from './custom-world';
import { DESERT_PLANTS_PARAMETERS, desertPlantsBundle } from './desert-plants';
import { DIMENSION_PARAMETERS, dimensionBundle } from './dimension';
import { ENCHANTMENT_PARAMETERS, enchantmentBundle } from './enchantment';
import { EXTRA_DROP_PARAMETERS, extraDropBundle } from './extra-drop';
import { FARM_ANIMAL_PARAMETERS, farmAnimalBundle } from './farm-animal';
import { FLOWER_POT_PARAMETERS, flowerPotBundle } from './flower-pot';
import { FLUID_PARAMETERS, fluidBundle } from './fluid';
import { FLYING_MOB_PARAMETERS, flyingMobBundle } from './flying-mob';
import { FOOD_PARAMETERS, foodBundle } from './food';
import { functionStarterBundle } from './function-starter';
import { GAME_RULE_PARAMETERS, gameRuleBundle } from './game-rule';
import { bedWarsStarter } from './games/bed-wars';
import { buildBattleStarter } from './games/build-battle';
import { captureTheFlagStarter } from './games/capture-the-flag';
import { duelsStarter } from './games/duels';
import { hideAndSeekStarter } from './games/hide-and-seek';
import { kingOfTheHillStarter } from './games/king-of-the-hill';
import { lifestealStarter } from './games/lifesteal';
import { manhuntStarter } from './games/manhunt';
import { murderMysteryStarter } from './games/murder-mystery';
import { parkourStarter } from './games/parkour';
import { prisonStarter } from './games/prison';
import { skyBattlesStarter } from './games/sky-battles';
import type { GameTypeStarterSpec } from './games/spec';
import { spleefStarter } from './games/spleef';
import { survivalGamesStarter } from './games/survival-games';
import { tntRunStarter } from './games/tnt-run';
import { uhcStarter } from './games/uhc';
import { GEAR_SET_PARAMETERS, gearSetBundle } from './gear-set';
import { GLIDER_PARAMETERS, gliderBundle } from './glider';
import { GOALS_PARAMETERS, goalsBundle } from './goals';
import { GOAT_HORN_PARAMETERS, goatHornBundle } from './goat-horn';
import { jigsawStructureBundle } from './jigsaw-structure';
import { LIGHTS_PARAMETERS, lightsBundle } from './lights';
import { LUCKY_BLOCK_PARAMETERS, luckyBlockBundle } from './lucky-block';
import { MACHINE_PARAMETERS, machineBundle } from './machine';
import { MOB_SKIN_PARAMETERS, mobSkinBundle } from './mob-skin';
import { MOUNT_PARAMETERS, mountBundle } from './mount';
import { musicDiscBundle } from './music-disc';
import { MUSIC_DISC_ITEM_PARAMETERS, musicDiscItemBundle } from './music-disc-item';
import { ONE_BLOCK_GAME_LISTED, ONE_BLOCK_PARAMETERS, oneBlockBundle } from './one-block';
import { blankBundle, combinedBundle, dataPackBundle, resourcePackBundle } from './packs';
import { PAINTING_PARAMETERS, paintingBundle } from './painting';
import { PARTICLE_PARAMETERS, particleBundle } from './particle';
import { PET_PARAMETERS, petBundle } from './pet';
import { PORTAL_PARAMETERS, portalBundle } from './portal';
import { POT_PATTERN_PARAMETERS, potPatternBundle } from './pot-pattern';
import { POTION_PARAMETERS, potionBundle } from './potion';
import { RACE_PARAMETERS, raceBundle } from './race';
import { recipePackBundle } from './recipe-pack';
import { SCRIPTED_ITEM_PARAMETERS, scriptedItemBundle } from './scripted-item';
import { scriptedOreBundle } from './scripted-ore';
import { SIMPLE_BLOCK_PARAMETERS, simpleBlockBundle } from './simple-block';
import { SKY_ISLANDS_PARAMETERS, skyIslandsBundle } from './sky-islands';
import { SKYBLOCK_GAME_LISTED, SKYBLOCK_PARAMETERS, skyblockBundle } from './skyblock';
import { STATUS_EFFECT_PARAMETERS, statusEffectBundle } from './status-effect';
import { STONE_SET_PARAMETERS, stoneSetBundle } from './stone-set';
import { STORAGE_CRATE_PARAMETERS, storageCrateBundle } from './storage-crate';
import { THROWABLE_PARAMETERS, throwableBundle } from './throwable';
import { TOTEM_PARAMETERS, totemBundle } from './totem';
import { TREE_PARAMETERS, treeBundle } from './tree';
import { VEHICLE_BOAT_PARAMETERS, vehicleBoatBundle } from './vehicle-boat';
import { VEHICLE_CAR_PARAMETERS, vehicleCarBundle } from './vehicle-car';
import { VEHICLE_PLANE_PARAMETERS, vehiclePlaneBundle } from './vehicle-plane';
import { VEHICLE_TANK_PARAMETERS, vehicleTankBundle } from './vehicle-tank';
import { VILLAGE_JOB_PARAMETERS, villageJobBundle } from './village-job';
import { VILLAGER_LOOK_PARAMETERS, villagerLookBundle } from './villager-look';
import { VILLAGER_TRADE_PARAMETERS, villagerTradeBundle } from './villager-trade';
import { WANDERING_MERCHANT_PARAMETERS, wanderingMerchantBundle } from './wandering-merchant';
import { WATER_MOB_PARAMETERS, waterMobBundle } from './water-mob';
import { WEAPON_PARAMETERS, weaponBundle } from './weapon';
import { WOOD_SET_PARAMETERS, woodSetBundle } from './wood-set';
import { worldgenPackBundle } from './worldgen-pack';

export { ADVENTURE_MAP_PARAMETERS, adventureMapBundle, MAP_GAME_RULES } from './adventure-map';
export { ARENA_GAME_PARAMETERS, ARENA_TEAMS, arenaGameBundle } from './arena-game';
export { ARMOUR_TRIM_PARAMETERS, armourTrimBundle } from './armour-trim';
export { BACKPACK_PARAMETERS, backpackBundle } from './backpack';
export { BANNER_PATTERN_PARAMETERS, bannerPatternBundle } from './banner-pattern';
export { BED_DYES, BED_PARAMETERS, bedBundle } from './bed';
export { BOSS_PARAMETERS, bossBundle } from './boss';
export { CAKE_PARAMETERS, cakeBundle } from './cake';
export { CAVE_PLANT_KINDS, CAVE_PLANTS_PARAMETERS, cavePlantsBundle } from './cave-plants';
export { CONSUMABLE_PARAMETERS, consumableBundle } from './consumable';
export {
  AGE_STAGES,
  ageFamily,
  COPPER_SET_MEMBERS,
  COPPER_SET_PARAMETERS,
  copperSetBundle,
  stageId,
  waxedId,
} from './copper-set';
export { CREATIVE_TAB_PARAMETERS, creativeTabBundle } from './creative-tab';
export { CROP_PARAMETERS, cropBundle } from './crop';
export { customBiomeBundle, customBiomeContent, customBiomeIds } from './custom-biome';
export { CUSTOM_COMMAND_PARAMETERS, customCommandBundle } from './custom-command';
export { CUSTOM_MOB_PARAMETERS, customMobBundle } from './custom-mob';
export { CUSTOM_ORE_PARAMETERS, customOreBundle } from './custom-ore';
export { CUSTOM_SWORD_PARAMETERS, customSwordBundle } from './custom-sword';
export {
  START_ISLAND_WORDS,
  WORLD_CAVES_PARAMETERS,
  WORLD_DESIGN_KIND,
  WORLD_DESIGN_PRESETS,
  WORLD_DESIGNER_FLOW_ID,
  WORLD_DESIGNER_PARAMETERS,
  WORLD_EMPTY_SKY_PARAMETERS,
  WORLD_FLOW_IDS,
  WORLD_ISLANDS_PARAMETERS,
  WORLD_MOUNTAINS_PARAMETERS,
  WORLD_ONE_BIOME_PARAMETERS,
  type WorldFlowId,
  worldCavesBundle,
  worldDesignerBundle,
  worldDesignFromPreset,
  worldEmptySkyBundle,
  worldFlowDesign,
  worldIslandsBundle,
  worldMountainsBundle,
  worldOneBiomeBundle,
} from './custom-world';
export {
  DESERT_PLANT_KINDS,
  DESERT_PLANTS_PARAMETERS,
  desertPlantsBundle,
} from './desert-plants';
export {
  DIMENSION_PARAMETERS,
  dimensionBundle,
  dimensionContent,
  dimensionWorldParameters,
} from './dimension';
export { ENCHANTMENT_PARAMETERS, enchantmentBundle } from './enchantment';
export { EXTRA_DROP_PARAMETERS, EXTRA_DROP_TABLES, extraDropBundle } from './extra-drop';
export { FARM_ANIMAL_PARAMETERS, farmAnimalBundle } from './farm-animal';
export { FLOWER_POT_PARAMETERS, FLOWER_POT_PLANTS, flowerPotBundle } from './flower-pot';
export { FLUID_PARAMETERS, fluidBundle, fluidIds } from './fluid';
export { FLYING_MOB_PARAMETERS, flyingMobBundle } from './flying-mob';
export { FOOD_PARAMETERS, foodBundle } from './food';
export { functionStarterBundle } from './function-starter';
export { GAME_RULE_CATEGORIES, GAME_RULE_PARAMETERS, gameRuleBundle } from './game-rule';
export { GEAR_SET_PARAMETERS, gearSetBundle, gearSetIds, nearestTrimPalette } from './gear-set';
export { GLIDER_PARAMETERS, gliderBundle } from './glider';
export {
  GOAL_BACKGROUNDS,
  GOAL_CHOICES,
  GOAL_ICONS,
  GOALS_PARAMETERS,
  goalsBundle,
  goalsTabBundle,
} from './goals';
export { GOAT_HORN_PARAMETERS, goatHornBundle } from './goat-horn';
export { hamletIds, jigsawStructureBundle, jigsawStructureContent } from './jigsaw-structure';
export { LIGHTS_MEMBERS, LIGHTS_PARAMETERS, lightsBundle } from './lights';
export { LUCKY_BLOCK_PARAMETERS, luckyBlockBundle } from './lucky-block';
export {
  MACHINE_PARAMETERS,
  MACHINE_RECIPES,
  MACHINE_VANILLA_TYPES,
  machineBundle,
} from './machine';
export { MOB_SKIN_BIOMES, MOB_SKIN_PARAMETERS, mobSkinBundle } from './mob-skin';
export { MOUNT_PARAMETERS, mountBundle } from './mount';
export { musicDiscBundle, SONG } from './music-disc';
export { MUSIC_DISC_ITEM_PARAMETERS, musicDiscItemBundle } from './music-disc-item';
export { ONE_BLOCK_PARAMETERS, ONE_BLOCK_PHASES, oneBlockBundle } from './one-block';
export { blankBundle, combinedBundle, dataPackBundle, resourcePackBundle } from './packs';
export {
  PAINTING_MAX_BYTES,
  PAINTING_MAX_SIZE,
  PAINTING_PARAMETERS,
  paintingBundle,
} from './painting';
export { PARTICLE_PARAMETERS, particleBundle } from './particle';
export { PET_PARAMETERS, petBundle } from './pet';
export { PORTAL_PARAMETERS, portalBundle } from './portal';
export { POT_PATTERN_PARAMETERS, potPatternBundle } from './pot-pattern';
export {
  BREWING_INGREDIENTS,
  OWN_EFFECT,
  POTION_PARAMETERS,
  potionBundle,
} from './potion';
export { RACE_PARAMETERS, raceBundle } from './race';
export { recipePackBundle } from './recipe-pack';
export {
  SCRIPTED_ITEM_PARAMETERS,
  scriptedItemBundle,
  scriptedItemIds,
} from './scripted-item';
export { scriptedOreBundle, scriptedOreIds } from './scripted-ore';
export { SIMPLE_BLOCK_PARAMETERS, simpleBlockBundle } from './simple-block';
export { SKY_ISLAND_BIOMES, SKY_ISLANDS_PARAMETERS, skyIslandsBundle } from './sky-islands';
export {
  CHEST_CHOICES,
  GAME_FLOW_IDS,
  GAME_KINDS,
  ISLAND_SHAPES,
  islandTemplate,
  SKYBLOCK_PARAMETERS,
  skyblockBundle,
} from './skyblock';
export { STATUS_EFFECT_PARAMETERS, statusEffectBundle } from './status-effect';
export { STONE_SET_MEMBERS, STONE_SET_PARAMETERS, stoneSetBundle } from './stone-set';
export {
  STORAGE_CRATE_PARAMETERS,
  STORAGE_CRATE_SIZES,
  storageCrateBundle,
} from './storage-crate';
export { THROWABLE_PARAMETERS, throwableBundle } from './throwable';
export { TOTEM_PARAMETERS, totemBundle } from './totem';
export { TREE_PARAMETERS, treeBundle } from './tree';
export { VEHICLE_BOAT_PARAMETERS, vehicleBoatBundle } from './vehicle-boat';
export { VEHICLE_CAR_PARAMETERS, vehicleCarBundle } from './vehicle-car';
export { VEHICLE_PLANE_PARAMETERS, vehiclePlaneBundle } from './vehicle-plane';
export {
  TANK_SHELL_CAPACITY,
  TANK_SHELL_POWER,
  VEHICLE_TANK_PARAMETERS,
  vehicleTankBundle,
} from './vehicle-tank';
export {
  JOB_LEVELS,
  VANILLA_JOBS,
  VILLAGE_JOB_PARAMETERS,
  villageJobBundle,
  villageJobIds,
} from './village-job';
export {
  VILLAGER_LOOK_PARAMETERS,
  VILLAGER_LOOK_PLACES,
  villagerLookBundle,
  villagerLookIds,
} from './villager-look';
export { VILLAGER_TRADE_PARAMETERS, villagerTradeBundle } from './villager-trade';
export {
  MERCHANT_WARE_SLOTS,
  WANDERING_MERCHANT_PARAMETERS,
  WANDERING_TRADER_SETS,
  wanderingMerchantBundle,
} from './wandering-merchant';
export { WATER_MOB_PARAMETERS, waterMobBundle } from './water-mob';
export { WEAPON_PARAMETERS, WEAPON_TYPES, weaponBundle } from './weapon';
export { WOOD_SET_MEMBERS, WOOD_SET_PARAMETERS, woodSetBundle } from './wood-set';

export { worldgenPackBundle } from './worldgen-pack';

function starter(
  id: string,
  title: string,
  description: string,
  category: ProjectStarter['category'],
  layers: OutputLayer[],
  build: (context: BundleContext) => ContentBundle,
  options: {
    /** The targets the starter works on; omitted means every target (ADR 0036 D4). */
    supports?: (target: TargetFacts) => boolean;
    /** The wizard's questions (ADR 0040); omitted means no wizard. */
    parameters?: readonly StarterParameter[];
    /** Lists the starter in the Creator (ADR 0043 D1); omitted means New project only. */
    creator?: StarterCreatorInfo;
    /**
     * More answers whose bundles use kinds the default bundle does not (a choice that builds
     * different content); `requiresKinds` is the union over the default and these.
     */
    probeValues?: readonly Readonly<Record<string, Json>>[];
  } = {},
): ProjectStarter {
  const kinds = new Set(kindsOf(whileProbing(() => build(PROBE_CONTEXT))));
  for (const values of options.probeValues ?? []) {
    for (const kind of kindsOf(whileProbing(() => build({ ...PROBE_CONTEXT, values })))) {
      kinds.add(kind);
    }
  }
  const entry: ProjectStarter = {
    id,
    title,
    description,
    category,
    layers,
    requiresKinds: [...kinds].sort(),
    // The core is fetched before the first build in the app (B954); at once elsewhere.
    build: withArt(build),
  };
  if (options.parameters !== undefined) {
    entry.parameters = options.parameters.map((parameter) => structuredClone(parameter));
  }
  if (options.creator !== undefined) entry.creator = { ...options.creator };
  if (options.supports !== undefined) entry.supports = options.supports;
  return Object.freeze(entry);
}

/**
 * The game types of the Game and map Studio (ADR 0132 D2, D8; plan `docs/PLAN-game-studio.md`),
 * in the catalogue's order: one file each under `games/`, which says whether it is listed yet
 * (B721's stubs are not; B733 fills and lists batch 1's four). B741 added batch 2's eight as
 * stubs (B746 to B748 fill and list them), so this list never changes again for them. B881
 * added batch 3's four (B884, B885 and B888 fill and list them); Skyblock and One block, the
 * other two of the catalogue's eighteen, are flows below whose `game` field their flags add.
 */
const GAME_TYPE_STARTERS: readonly GameTypeStarterSpec[] = [
  lifestealStarter,
  manhuntStarter,
  bedWarsStarter,
  skyBattlesStarter,
  spleefStarter,
  tntRunStarter,
  hideAndSeekStarter,
  murderMysteryStarter,
  buildBattleStarter,
  parkourStarter,
  survivalGamesStarter,
  uhcStarter,
  captureTheFlagStarter,
  kingOfTheHillStarter,
  duelsStarter,
  prisonStarter,
];

/** The `game` field of the Skyblock and One block flows once they are game types (B887). */
const ISLAND_GAME: Partial<ProjectStarter> = Object.freeze({
  game: Object.freeze({ category: 'survival', players: [1, 8] as const }),
});

/** `made` with {@link ISLAND_GAME} copied over it when `listed` (a flow that becomes a game type). */
const asGameType = (made: ProjectStarter, listed: boolean): ProjectStarter =>
  listed ? Object.freeze({ ...made, ...ISLAND_GAME }) : made;

/** A game type's starter, with the fields its file adds (`extra`). */
function gameTypeStarter(spec: GameTypeStarterSpec): ProjectStarter {
  const options: Parameters<typeof starter>[6] = {};
  if (spec.supports !== undefined) options.supports = spec.supports;
  if (spec.parameters !== undefined) options.parameters = spec.parameters;
  if (spec.creator !== undefined) options.creator = spec.creator;
  if (spec.probeValues !== undefined) options.probeValues = spec.probeValues;
  const made = starter(
    spec.id,
    spec.title,
    spec.description,
    'content',
    [...spec.layers],
    spec.build,
    options,
  );
  return spec.extra === undefined ? made : Object.freeze({ ...made, ...spec.extra });
}

const BOTH: OutputLayer[] = ['resourcepack', 'datapack'];

/** The project starters, in list order. */
export const libraryStarters: readonly ProjectStarter[] = Object.freeze([
  starter(
    'blank',
    'Blank project',
    'An empty project with only its pack.mcmeta. Add elements yourself.',
    'blank',
    BOTH,
    blankBundle,
  ),
  starter(
    'resource_pack',
    'Resource pack',
    'A minimal resource pack: the vanilla stick gets a new model, texture and English name.',
    'pack',
    ['resourcepack'],
    resourcePackBundle,
  ),
  starter(
    'data_pack',
    'Data pack',
    'A minimal data pack: a load message, a function to run and one crafting recipe.',
    'pack',
    ['datapack'],
    dataPackBundle,
  ),
  starter(
    'combined',
    'Resource and data pack',
    'Both minimal packs in one project: the painted stick plus the load message, function and recipe.',
    'pack',
    BOTH,
    combinedBundle,
  ),
  starter(
    'custom_ore',
    'Custom ore',
    'A real ruby ore block that drops rubies when mined with an iron pickaxe, the ruby item and a block of ruby: textures, models, a loot table, recipes, an item tag, advancements and the mod metadata. New blocks and items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    customOreBundle,
    {
      parameters: CUSTOM_ORE_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'An ore that drops gems, the gem and a storage block, and recipes.',
      },
    },
  ),
  starter(
    'custom-sword',
    'Custom sword',
    'A new sword with its own name, colour, tier and durability: a handheld texture and model, a crafting recipe, its English name and the mod metadata. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    customSwordBundle,
    { parameters: CUSTOM_SWORD_PARAMETERS },
  ),
  starter(
    'gear-set',
    'Gear set',
    'Tools and armour of one new material: a sword, pickaxe, axe, shovel and hoe, a helmet, chestplate, leggings and boots (and, if you choose, a spear, mace, bow, crossbow, shield, horse armour and wolf armour), the material (from a new ore or as an ingot, optionally an armour trim material), recipes or smithing upgrades, the worn armour look and the vanilla tags. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    gearSetBundle,
    {
      parameters: GEAR_SET_PARAMETERS,
      // Its example is a Popular idea, offered where the target builds Fabric mods (B1394).
      supports: hasFabric,
      creator: {
        group: 'gear',
        blurb: 'Tools and armour of one material, with recipes and the worn look.',
      },
    },
  ),
  starter(
    'simple-block',
    'Simple block',
    'One new block with its own name, colour, hardness, tool, light level and drops, a texture and model, and an optional recipe. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    simpleBlockBundle,
    {
      parameters: SIMPLE_BLOCK_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'One block: how hard, what mines it, if it glows, what it drops.',
      },
    },
  ),
  starter(
    'wood-set',
    'Wood set',
    'A whole new kind of wood: log, wood, stripped log and wood, planks, stairs, slab, fence, fence gate, door, trapdoor, button, pressure plate, sign, hanging sign, leaves and a sapling that grows its own tree, with the vanilla recipes, tags, stripping, burning and composting, and if you choose the tree growing in the world and a boat and chest boat of the wood. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    woodSetBundle,
    {
      parameters: WOOD_SET_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A whole wood set, log to sapling, with tree, recipes and tags.',
      },
      probeValues: [{ boats: true }],
    },
  ),
  starter(
    'stone-set',
    'Stone set',
    'A new stone with its stairs, slab and wall, and if you choose a button, a pressure plate, polished stone, bricks and a pillar, with crafting and stonecutting recipes, and if you like ageing in four stages as copper does. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    stoneSetBundle,
    {
      parameters: STONE_SET_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A stone and its stairs, slab, wall and more, crafted or stonecut.',
      },
    },
  ),
  starter(
    'crop',
    'Crop',
    'A new crop that grows in stages on farmland or the soil you pick: planted from its own seeds with a new food as its produce, or from the produce itself as carrots are, with its loot, composting, villager farming and, if you choose, wild patches in the world; or a bush with berries you pick again and again. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    cropBundle,
    {
      parameters: CROP_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A crop to farm: its stages, seeds, produce and wild patches.',
      },
      probeValues: [{ wild: true }, { plant: 'berry_bush', wild: true }],
    },
  ),
  starter(
    'tree',
    'Tree',
    'A sapling that grows a tree of its own, from a new log and new leaves or vanilla ones, in the shape you pick, and if you choose growing in the world. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    treeBundle,
    {
      parameters: TREE_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A sapling and its tree, with new or vanilla logs and leaves.',
      },
    },
  ),
  starter(
    'cave-plants',
    'Cave plants',
    'A plant of the caves: vines that hang from the ceiling with glowing berries, hang down or grow up in long strands, a water plant that grows up as kelp, or a lichen that spreads over any side of a block and glows. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    cavePlantsBundle,
    {
      parameters: CAVE_PLANTS_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'Vines with glowing berries, long strands, kelp or glowing lichen.',
      },
    },
  ),
  starter(
    'desert-plants',
    'Desert plants',
    "A plant that grows tall: a cane by the water, a spiny cactus, a woody bamboo stalk with leaves, or a big leaf that tips when you stand on it, with the vanilla plant's uses if you like. New blocks need the Fabric mod jar export.",
    'content',
    ['resourcepack', 'datapack', 'msm'],
    desertPlantsBundle,
    {
      parameters: DESERT_PLANTS_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'Sugar cane, cactus, bamboo or a dripleaf of your own.',
      },
    },
  ),
  starter(
    'flower-pot',
    'Flower pot',
    'A flower pot of your own that takes the plants you pick, in the colour you like, with its recipe. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    flowerPotBundle,
    {
      parameters: FLOWER_POT_PARAMETERS,
      creator: { group: 'blocks', blurb: 'A pot that holds the plants you pick.' },
    },
  ),
  starter(
    'copper-set',
    'Copper set',
    'A new metal that ages as copper does: a block, a cut block with its slab and stairs, a door, a trapdoor and bars, and if you choose a rod, a button, a pressure plate, a fence, a fence gate, a wall and a chest that joins into a double chest, each in four stages that slowly turn the colour you pick, with waxed copies that stay as they are, honeycomb and axe rules, an ingot and the recipes. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    copperSetBundle,
    {
      parameters: COPPER_SET_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'Blocks that slowly turn green as copper, with waxed copies.',
      },
    },
  ),
  starter(
    'lights',
    'Lights',
    'A torch with its wall torch, a lantern, a chain and a candle of one look: the colour of the flame, the metal, the torch particle and the recipes. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    lightsBundle,
    {
      parameters: LIGHTS_PARAMETERS,
      creator: { group: 'blocks', blurb: 'Torches, lanterns, chains and candles of one look.' },
    },
  ),
  starter(
    'bed',
    'Bed',
    'A bed to sleep in and set your spawn, or a sleeping bag that follows the straw bed rule, in one of the sixteen dye colours, with its recipe. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    bedBundle,
    {
      parameters: BED_PARAMETERS,
      creator: { group: 'blocks', blurb: 'A bed or a sleeping bag.' },
    },
  ),
  starter(
    'fluid',
    'Fluid',
    'A new liquid with its bucket: whether it behaves like water or lava, its colour and pictures, how fast and far it flows, whether two pools make a new one, what happens to someone in it and, if you choose, what it turns into where water touches it, a cauldron and a bottle of it and lakes of it in the world. Fluids need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    fluidBundle,
    {
      supports: hasFabric,
      parameters: FLUID_PARAMETERS,
      creator: { group: 'blocks', blurb: 'A liquid of your own, with its bucket.' },
      probeValues: [{ lakes: true }],
    },
  ),
  starter(
    'storage-crate',
    'Storage crate',
    'A crate that stores items in a chest screen of one, three or six rows, opens its front while someone looks inside and, if you choose, keeps its contents when broken as a shulker box does, with a wood or stone look and a crafting recipe. Hoppers and comparators work with it. Containers need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    storageCrateBundle,
    {
      parameters: STORAGE_CRATE_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A crate that stores items in a chest screen, kept when broken.',
      },
      // Its own screen (ADR 0142 D2; B1012).
      probeValues: [{ own_screen: true }],
    },
  ),
  starter(
    'machine',
    'Machine',
    'A machine that works items in a furnace screen: it burns fuel, runs on a redstone signal or always works, at the speed you pick, with up to three recipes of its own and, if you choose, the recipes of a furnace, blast furnace, smoker or campfire, a front that lights up while it works and a crafting recipe. Machine recipes need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    machineBundle,
    {
      parameters: MACHINE_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A machine with its own recipes, run on fuel or on redstone.',
      },
      // Its own screen (ADR 0142 D2; B1012).
      probeValues: [{ own_screen: true }],
    },
  ),
  starter(
    'food',
    'Food',
    'A new food with its own name, colour, hunger and saturation, a texture and model, and an optional recipe. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    foodBundle,
    {
      parameters: FOOD_PARAMETERS,
      creator: { group: 'food', blurb: 'Something to eat: how much it fills and how it is made.' },
    },
  ),
  starter(
    'cake',
    'Cake',
    'A cake or a pie eaten a slice at a time: what each of its seven slices restores, its colours and a recipe with the flavour you pick. New blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    cakeBundle,
    {
      parameters: CAKE_PARAMETERS,
      creator: { group: 'food', blurb: 'A cake or pie eaten a slice at a time.' },
    },
  ),
  starter(
    'weapon',
    'Weapon',
    'One new weapon: a sword, spear, mace, bow, crossbow or shield with its own name, colour and stats, a texture and model, and an optional recipe. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    weaponBundle,
    {
      parameters: WEAPON_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'One weapon: a sword, spear, mace, bow, crossbow or shield.',
      },
    },
  ),
  starter(
    'consumable',
    'Consumable',
    'A food with effects, a potion-like drink or a charm that gives effects when used: its effects, eating time, cooldown, texture and model, and an optional recipe. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    consumableBundle,
    {
      parameters: CONSUMABLE_PARAMETERS,
      creator: {
        group: 'food',
        blurb: 'A food, drink or charm that gives mob effects.',
      },
      probeValues: [{ kind: 'charm' }],
    },
  ),
  starter(
    'totem',
    'Totem',
    'An item that saves its holder from death like a totem of undying and gives the effects you choose, with a texture, model and optional recipe. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    totemBundle,
    {
      parameters: TOTEM_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'A totem that saves its holder from death and gives effects.',
      },
    },
  ),
  starter(
    'backpack',
    'Backpack',
    'A bag that holds things: right-click it to open a screen of one to six rows, and what you put in stays in the bag, with its recipe and, if you choose, a dyed bag. Bags need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    backpackBundle,
    {
      parameters: BACKPACK_PARAMETERS,
      creator: { group: 'gear', blurb: 'A bag that holds things, with rows of slots.' },
    },
  ),
  starter(
    'status-effect',
    'Status effect',
    'A new status effect with its own name, colour and icon: what it does every few seconds, the stats it changes and how players get it (a drink or a throwable flask with an optional recipe, or a brewed potion). Custom effects need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    statusEffectBundle,
    {
      parameters: STATUS_EFFECT_PARAMETERS,
      creator: {
        group: 'magic',
        blurb: 'A status effect: its icon, what it does and a drink or potion.',
      },
      probeValues: [{ behaviour: 'function' }, { source: 'potion' }],
    },
  ),
  starter(
    'potion',
    'Potion',
    'A new potion for the brewing stand: the effect it gives (a vanilla one or a new one with its icon), how long and how strong, the ingredient that brews it, longer and stronger versions, and splash and lingering bottles with tipped arrows. Potions need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    potionBundle,
    {
      parameters: POTION_PARAMETERS,
      creator: {
        group: 'magic',
        blurb: 'A potion to brew: longer, stronger, splash and lingering kinds.',
      },
      probeValues: [{ effect: 'minecraft:speed' }],
    },
  ),
  starter(
    'particle',
    'Particle',
    'A particle of your own: a spark, orb, puff or leaf drawn in four frames in your colour, or your own picture, with its size, how long it lives, how it moves, whether it glows and fades, shown around a new block, sent by a new item when used, or alone for /particle and actions. Particles need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    particleBundle,
    {
      supports: hasFabric,
      parameters: PARTICLE_PARAMETERS,
      creator: { group: 'magic', blurb: 'Your own particle.' },
      probeValues: [{ show: 'item' }],
    },
  ),
  starter(
    'throwable',
    'Throwable',
    'An item you throw: a ball, a knife you pick up again, a boomerang that comes back or a bomb, with its damage, speed, weight and what happens when it hits, a texture and model, and an optional recipe. New items need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    throwableBundle,
    {
      parameters: THROWABLE_PARAMETERS,
      // Its example is a Popular idea, offered where the target builds Fabric mods (B1394).
      supports: hasFabric,
      creator: {
        group: 'gear',
        blurb: 'Something to throw: a ball, knife, boomerang or bomb.',
      },
    },
  ),
  starter(
    'enchantment',
    'Enchantment',
    'A new enchantment: what it goes on, its highest level, how rare it is and what it does, offered at the enchanting table. Works in a data pack.',
    'content',
    ['datapack'],
    enchantmentBundle,
    {
      parameters: ENCHANTMENT_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'An enchantment with one effect that grows with its level.',
      },
    },
  ),
  starter(
    'painting',
    'Painting',
    'A new painting with its title, author, size and your own picture (or a placeholder landscape). Works in vanilla packs.',
    'content',
    BOTH,
    paintingBundle,
    {
      parameters: PAINTING_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A painting of your own picture, from 1 by 1 to 4 by 4 blocks.',
      },
    },
  ),
  starter(
    'banner-pattern',
    'Banner pattern',
    'A new banner pattern for the loom: its shape on banners and shields, and the pattern item made from paper that offers it. Works in vanilla packs.',
    'content',
    BOTH,
    bannerPatternBundle,
    {
      parameters: BANNER_PATTERN_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A banner pattern for the loom, with its pattern item.',
      },
    },
  ),
  starter(
    'armour-trim',
    'Armour trim',
    'A new armour trim: how it looks on worn armour in every trim material, the smithing template that applies it and the recipe that copies the template. Works in vanilla packs.',
    'content',
    BOTH,
    armourTrimBundle,
    {
      parameters: ARMOUR_TRIM_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'A trim for armour, applied with a smithing template.',
      },
    },
  ),
  starter(
    'glider',
    'Glider',
    'Wings to wear on your chest and glide with, as an elytra does: how they look worn and held, how long they last, the recipe and the repair item. Works in vanilla packs.',
    'content',
    BOTH,
    gliderBundle,
    {
      parameters: GLIDER_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'Wings to glide with, worn like an elytra.',
      },
    },
  ),
  starter(
    'pot-pattern',
    'Pot pattern',
    'A new picture for decorated pots and the sherd that puts it on a pot. Works in vanilla packs.',
    'content',
    BOTH,
    potPatternBundle,
    {
      parameters: POT_PATTERN_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A picture for decorated pots, with its sherd.',
      },
    },
  ),
  starter(
    'music-disc-item',
    'Music disc',
    'A new jukebox song and a music disc that plays it: a real disc item in the Fabric mod jar, or music disc 13 with a new look in vanilla packs. Import your own .ogg to hear your song.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    musicDiscItemBundle,
    {
      parameters: MUSIC_DISC_ITEM_PARAMETERS,
      creator: {
        group: 'blocks',
        blurb: 'A jukebox song with its own music disc.',
      },
      probeValues: [{ disc_type: 'vanilla' }],
    },
  ),
  starter(
    'dimension',
    'Dimension',
    'A new dimension to explore: pick the terrain, the biome and the sky, and travel there and back with a key item or a portal (Fabric mod jar) or a command (vanilla packs).',
    'content',
    ['datapack', 'resourcepack', 'msm'],
    dimensionBundle,
    {
      parameters: DIMENSION_PARAMETERS,
      creator: {
        group: 'worlds',
        blurb: 'Your own world: terrain, biome, sky and a key or portal to it.',
      },
      probeValues: [{ travel: 'command' }, { terrain: 'flat' }, { travel: 'portal' }],
    },
  ),
  starter(
    'world-islands',
    'Islands',
    "A World Type of islands in the sea: how big they are, how much sea lies between them, what grows on them and how many trees. Its land is MSM's own recipe, so the live map draws it without your Minecraft files. Choose it under More > World Type when creating a world.",
    'content',
    ['datapack', 'resourcepack'],
    worldIslandsBundle,
    {
      parameters: WORLD_ISLANDS_PARAMETERS,
      supports: hasWorldDesigner,
      creator: {
        group: 'worlds',
        blurb: 'A world of islands in the sea, with the biomes you pick.',
      },
    },
  ),
  starter(
    'world-mountains',
    'Tall mountains',
    "A World Type of tall mountains: how tall, how jagged, where the snow starts and what grows on them. Its land is MSM's own recipe, so the live map draws it without your Minecraft files. Choose it under More > World Type when creating a world.",
    'content',
    ['datapack', 'resourcepack'],
    worldMountainsBundle,
    {
      parameters: WORLD_MOUNTAINS_PARAMETERS,
      supports: hasWorldDesigner,
      creator: {
        group: 'worlds',
        blurb: 'A world of towering peaks, with a snow line you choose.',
      },
    },
  ),
  starter(
    'world-one-biome',
    'One biome everywhere',
    'A World Type that is one biome everywhere, over gentle hills, flat land or land like the overworld. Choose it under More > World Type when creating a world.',
    'content',
    ['datapack', 'resourcepack'],
    worldOneBiomeBundle,
    {
      parameters: WORLD_ONE_BIOME_PARAMETERS,
      supports: hasWorldDesigner,
      creator: {
        group: 'worlds',
        blurb: 'A whole world of one biome, such as an endless cherry grove.',
      },
      probeValues: [{ shape: 'overworld' }],
    },
  ),
  starter(
    'world-caves',
    'Caves only',
    'A World Type that is all caves: a roof or an open top, the rock, lakes of water or lava, and what glows. It has its own dimension type without daylight under the roof. Choose it under More > World Type when creating a world.',
    'content',
    ['datapack', 'resourcepack'],
    worldCavesBundle,
    {
      parameters: WORLD_CAVES_PARAMETERS,
      supports: hasWorldDesigner,
      creator: { group: 'worlds', blurb: 'A world of caverns and tunnels, lit by glowing rock.' },
    },
  ),
  starter(
    'world-empty-sky',
    'Empty sky with a start island',
    'A World Type of empty sky, for a Skyblock: the biome of the sky. This makes the empty world only: the Skyblock flow, under Games, makes the start island, its chest and what you start with. Choose it under More > World Type when creating a world.',
    'content',
    ['datapack', 'resourcepack'],
    worldEmptySkyBundle,
    {
      parameters: WORLD_EMPTY_SKY_PARAMETERS,
      supports: hasWorldDesigner,
      creator: {
        group: 'worlds',
        blurb: 'An empty world of sky; the Skyblock flow adds the start island.',
      },
    },
  ),
  starter(
    WORLD_DESIGNER_FLOW_ID,
    'World designer',
    'A World Type of your own on one screen of plain controls over the live world map: how much land, how big the continents, how tall the mountains, which biomes and how much of each, caves, ores and more. Start from Blank, one of the Make a world flows or Like Minecraft; the World designer opens with it. Choose it under More > World Type when creating a world.',
    'content',
    ['datapack', 'resourcepack'],
    worldDesignerBundle,
    {
      parameters: WORLD_DESIGNER_PARAMETERS,
      supports: hasWorldDesigner,
      creator: {
        group: 'worlds',
        blurb: 'Design a world with sliders over a live map: land, biomes, caves.',
      },
    },
  ),
  starter(
    'portal',
    'Portal',
    'A portal players build a frame for, light and walk through to a new dimension, the Nether or the End and back: the frame block, what lights it, the scale, its colour, particles and sounds, and the screen wobble when entering. A new dimension also gets a travel function that works in vanilla packs. Portals need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    portalBundle,
    {
      supports: hasFabric,
      parameters: PORTAL_PARAMETERS,
      creator: { group: 'worlds', blurb: 'Portal to a dimension.' },
      probeValues: [{ igniter: 'key', destination: 'minecraft:the_nether' }],
    },
  ),
  starter(
    'villager-trade',
    'Villager trade',
    'A new trade for a vanilla villager or the wandering trader: what it costs, what it gives and which profession and level offer it. Each villager draws only a few trades from its list, so the new trade is a candidate, not a certainty. Works in a data pack.',
    'content',
    ['datapack'],
    villagerTradeBundle,
    {
      parameters: VILLAGER_TRADE_PARAMETERS,
      creator: {
        group: 'worlds',
        blurb: 'A villager trade: the profession, level, price and item.',
      },
    },
  ),
  starter(
    'village-job',
    'Village job',
    'A new job for villagers: the workbench where a villager takes the job, the apron it wears, what it buys and sells and, if you choose, the trades of a vanilla job at every level. Jobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    villageJobBundle,
    {
      supports: hasFabric,
      parameters: VILLAGE_JOB_PARAMETERS,
      creator: { group: 'worlds', blurb: 'A new job for villagers, with its workbench.' },
    },
  ),
  starter(
    'villager-look',
    'Villager look',
    'A new look for villagers and zombie villagers of the biomes you pick: clothes in your colours, drawn over the villager where the game reads them. It brings no trades of its own. Villager looks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    villagerLookBundle,
    {
      supports: hasFabric,
      parameters: VILLAGER_LOOK_PARAMETERS,
      creator: { group: 'worlds', blurb: 'New clothes for the villagers of a biome.' },
    },
  ),
  starter(
    'extra-drop',
    'Extra drop',
    'An extra item in the loot of a vanilla mob, block or chest, with a count, a chance and, for mobs, whether a player must make the kill. The vanilla drops stay. Extra drops need the Fabric mod jar export.',
    'content',
    ['msm'],
    extraDropBundle,
    {
      parameters: EXTRA_DROP_PARAMETERS,
      creator: {
        group: 'worlds',
        blurb: 'An extra drop from a vanilla mob, block or chest, and its chance.',
      },
    },
  ),
  starter(
    'mob-skin',
    'Mob skin',
    'A new skin for a vanilla wolf, cat, pig, cow, chicken or frog, with drawn textures of the right size to paint over, appearing in a biome you choose or everywhere. Works in vanilla packs.',
    'content',
    BOTH,
    mobSkinBundle,
    {
      parameters: MOB_SKIN_PARAMETERS,
      creator: {
        group: 'mobs',
        blurb: 'A new skin for a wolf, cat, pig, cow, chicken or frog.',
      },
      probeValues: ['cat', 'pig', 'cow', 'chicken', 'frog'].map((animal) => ({ animal })),
    },
  ),
  starter(
    'goat-horn',
    'Goat horn',
    'A new goat horn call: its name, a vanilla sound or your own .ogg, how long it plays and how far it is heard, a recipe and, if you choose, goats dropping it. Works in vanilla packs.',
    'content',
    BOTH,
    goatHornBundle,
    {
      parameters: GOAT_HORN_PARAMETERS,
      creator: {
        group: 'gear',
        blurb: 'A goat horn with its own call, length, range and where to get it.',
      },
    },
  ),
  starter(
    'recipe_pack',
    'Recipe pack',
    'Shaped, shapeless, smelting, blasting and stonecutting recipes, an item tag used as an ingredient and an advancement for crafting.',
    'content',
    ['datapack'],
    recipePackBundle,
  ),
  starter(
    'music_disc',
    'Custom music disc',
    'A new jukebox song on a music disc with its own texture, plus a function that gives the disc. It plays a vanilla track until you import your own .ogg.',
    'content',
    BOTH,
    musicDiscBundle,
  ),
  starter(
    'function_starter',
    'Functions',
    'Load and tick functions wired to #minecraft:load and #minecraft:tick, a scoreboard, and a function tag of your own.',
    'content',
    ['datapack'],
    functionStarterBundle,
  ),
  starter(
    'custom_biome',
    'Custom biome',
    'A new biome, Amber Woods, with its own tree and copper ore, reached through a World Type of its own: choose it under More > World Type when creating a world. A data pack cannot add a biome to the normal overworld, so the World Type lists the new biome beside a few vanilla ones.',
    'content',
    BOTH,
    customBiomeBundle,
  ),
  starter(
    'jigsaw_structure',
    'Jigsaw village-style structure',
    'A small hamlet built by jigsaw blocks: a centre hut, streets that follow the terrain and lamp posts, with four template pools, a structure set and a biome tag that places it in forests.',
    'content',
    ['datapack'],
    jigsawStructureBundle,
    {
      creator: {
        group: 'worlds',
        blurb: 'A small village of huts and lamp posts that appears in forests.',
      },
    },
  ),
  starter(
    'worldgen_pack',
    'Custom biome with a jigsaw structure',
    'Both worldgen starters in one project: the Amber Woods biome and World Type, and jigsaw hamlets that generate in Amber Woods and in every vanilla forest.',
    'content',
    BOTH,
    worldgenPackBundle,
  ),
  starter(
    'custom_mob',
    'Custom mob',
    'An animated Ruby Golem that wanders forests, fights back when hit and drops emeralds (or never fights, hunts players or shoots arrows at them): its model, animations, texture and spawn egg, a loot table, a death function and the mod metadata. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    customMobBundle,
    {
      supports: hasFabric,
      parameters: CUSTOM_MOB_PARAMETERS,
      creator: {
        group: 'mobs',
        blurb: 'An animated mob with behaviour, spawning, spawn egg and drops.',
      },
      probeValues: [{ behaviour: 'archer', variant_count: 3 }],
    },
  ),
  starter(
    'pet',
    'Pet',
    'An animal players tame with a food, which then sits when told, follows its owner, defends them, has babies and, if you choose, rides on either shoulder, brings you items or digs things up: its model (four-legged, bird, round flyer or two-legged), animations, skin, variants and spawn egg, and the mod metadata. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    petBundle,
    {
      supports: hasFabric,
      parameters: PET_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A pet to tame that sits, follows you and defends you.' },
      probeValues: [
        { preset: 'flyer', defends: false, babies: false, variant_count: 3 },
        { preset: 'bird', spawn_biomes: 'nowhere' },
        { preset: 'biped' },
      ],
    },
  ),
  starter(
    'farm-animal',
    'Farm animal',
    'An animal players breed with a food, with babies of the size you choose, that runs when hurt and drops meat (cooked when it burns) or another item, and if you choose can be ridden with a saddle: its model, animations, skin, variants, spawn egg and loot table. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    farmAnimalBundle,
    {
      supports: hasFabric,
      parameters: FARM_ANIMAL_PARAMETERS,
      creator: { group: 'mobs', blurb: 'An animal to breed and farm, with its babies and drops.' },
      probeValues: [{ preset: 'bird', rideable: true, drop: 'minecraft:feather' }],
    },
  ),
  starter(
    'mount',
    'Mount',
    'A mob players ride and steer, with or without a saddle: its speed and jump, whether only its owner may ride it, whether it flies, dashes or carries a chest, with its model, animations, skin, variants and spawn egg. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    mountBundle,
    {
      supports: hasFabric,
      parameters: MOUNT_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A mob to ride: on the ground or in the air.' },
      probeValues: [{ preset: 'flyer', owner_only: true, needs_saddle: false }],
    },
  ),
  starter(
    'wandering-merchant',
    'Wandering merchant',
    "A mob that trades with you: what it sells and for how many emeralds, whether it also sells the wandering trader's wares, how often and where it restocks, whether it remembers how you treat it or barters for gold and where it turns up, with its model, skin and spawn egg. New mobs need the Fabric mod jar export.",
    'content',
    ['resourcepack', 'datapack', 'msm'],
    wanderingMerchantBundle,
    {
      supports: hasFabric,
      parameters: WANDERING_MERCHANT_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A mob that trades with you.' },
    },
  ),
  starter(
    'flying-mob',
    'Flying mob',
    'A mob that flies about, floats above the ground or flies through walls, peaceful, neutral, hostile, swooping or shooting a projectile at players, and if you choose hangs under blocks by day: its model (round flyer or bird), animations, skin, variants and spawn egg. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    flyingMobBundle,
    {
      supports: hasFabric,
      parameters: FLYING_MOB_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A flying mob: friendly, or one that swoops or shoots.' },
      probeValues: [{ behaviour: 'shooter' }, { behaviour: 'hostile', preset: 'bird' }],
    },
  ),
  starter(
    'water-mob',
    'Water mob',
    'A fish that swims in schools, a dolphin-like swimmer or an axolotl-like amphibian, peaceful, neutral or hostile, spawning in oceans, rivers or swamps, and if you choose caught in a bucket or playing dead when hurt: its model, animations, skin, variants and spawn egg. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    waterMobBundle,
    {
      supports: hasFabric,
      parameters: WATER_MOB_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A fish, dolphin-like swimmer or amphibian for the water.' },
      probeValues: [
        { kind: 'dolphin', behaviour: 'neutral' },
        { kind: 'amphibian', preset: 'quadruped', behaviour: 'hostile' },
      ],
    },
  ),
  starter(
    'boss',
    'Boss',
    'A large monster with a boss bar: its health, size, melee or ranged attacks, bar colour and style, drops, model, animations, skin and spawn egg. It never spawns on its own: summon it with its egg. New mobs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    bossBundle,
    {
      supports: hasFabric,
      parameters: BOSS_PARAMETERS,
      creator: { group: 'mobs', blurb: 'A boss with a boss bar, big attacks and rich drops.' },
      probeValues: [{ attacks: 'both', preset: 'quadruped' }, { attacks: 'ranged' }],
    },
  ),
  starter(
    'vehicle-car',
    'Car',
    'A car to drive on the ground, with one to four seats, a horn, a boot, exhaust smoke and, if you choose, fuel: its boxed model, texture in your colour, paints, item picture and crafting recipe. Vehicles need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    vehicleCarBundle,
    {
      supports: hasFabric,
      parameters: VEHICLE_CAR_PARAMETERS,
      creator: { group: 'vehicles', blurb: 'A car to drive, with seats, a horn and a boot.' },
      probeValues: [{ needs_fuel: true, recipe: false, paints: true }],
    },
  ),
  starter(
    'vehicle-tank',
    'Tank',
    'A slow, tough tank that turns on the spot, with a turret that follows your view and a cannon firing exploding shells, which can need loading: its boxed model, texture in your colour, paints, item picture, the shell and crafting recipes. Vehicles need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    vehicleTankBundle,
    {
      supports: hasFabric,
      parameters: VEHICLE_TANK_PARAMETERS,
      creator: { group: 'vehicles', blurb: 'A tank with a turret and a cannon that fires shells.' },
      probeValues: [{ cannon: false, recipe: false }],
    },
  ),
  starter(
    'vehicle-plane',
    'Plane',
    'A biplane that takes off when it is fast enough and flies where you look, with one or two seats and fuel: its boxed model, texture in your colour, paints, item picture and crafting recipe. Vehicles need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    vehiclePlaneBundle,
    {
      supports: hasFabric,
      parameters: VEHICLE_PLANE_PARAMETERS,
      creator: { group: 'vehicles', blurb: 'A plane that takes off and flies where you look.' },
      probeValues: [{ needs_fuel: false, recipe: false }],
    },
  ),
  starter(
    'vehicle-boat',
    'Boat',
    'A motorboat that floats on water, with two to four seats, an engine or paddle sound, a horn and, if you choose, fuel: its boxed model, texture in your colour, paints, item picture and crafting recipe. Vehicles need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    vehicleBoatBundle,
    {
      supports: hasFabric,
      parameters: VEHICLE_BOAT_PARAMETERS,
      creator: { group: 'vehicles', blurb: 'A boat for two to four that you steer on water.' },
      probeValues: [{ needs_fuel: true, recipe: false }],
    },
  ),
  starter(
    'scripted_ore',
    'Scripted ore',
    'The Custom ore starter with scripts: sneak-using ruby ore gives a bonus ruby, standing on a block of ruby heals you through a run_script action, and joining players are greeted. Scripts need the Fabric mod jar export and are not part of the Java project export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    scriptedOreBundle,
  ),
  starter(
    'scripted-item',
    'Scripted behaviour',
    'An item that runs a script when used: it heals you, launches you upward, strikes lightning where you look or gives you an effect. The script opens in the Script Studio for editing. Scripts need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    scriptedItemBundle,
    {
      parameters: SCRIPTED_ITEM_PARAMETERS,
      creator: {
        group: 'scripts',
        blurb: 'An item whose use runs a script you can open and change.',
      },
    },
  ),
  starter(
    'custom-command',
    'Custom command',
    'A new command players type, such as /heal: who may use it, what it does (heal, an effect, an item or a launch), the message it says back and, if you choose, a game rule that turns it on and off. Commands need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    customCommandBundle,
    {
      supports: hasFabric,
      parameters: CUSTOM_COMMAND_PARAMETERS,
      creator: { group: 'scripts', blurb: 'A command players type that does something.' },
      probeValues: [{ own_rule: true }],
    },
  ),
  starter(
    'creative-tab',
    'Creative tab',
    'A tab of your own in the creative inventory, with its title, icon and order (by hand if you like), and a first block listed in it. Creative tabs need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    creativeTabBundle,
    {
      supports: hasFabric,
      parameters: CREATIVE_TAB_PARAMETERS,
      creator: { group: 'scripts', blurb: 'Your own tab in the creative inventory.' },
    },
  ),
  starter(
    'game-rule',
    'Game rule',
    'A world setting of your own that is on or off or holds a number, set with /gamerule and saved with each world, and if you choose a rule that greets players while it is on and counts the greetings as a statistic. Game rules need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'msm'],
    gameRuleBundle,
    {
      supports: hasFabric,
      parameters: GAME_RULE_PARAMETERS,
      creator: { group: 'scripts', blurb: 'A world setting of your own, set with /gamerule.' },
      probeValues: [{ counts: true }],
    },
  ),
  // The game types of the Game and map Studio (ADR 0132), each once its file lists it.
  ...GAME_TYPE_STARTERS.filter((spec) => spec.listed).map(gameTypeStarter),
  // The game flows (ADR 0117 D2, D3; B557), group `games`, in Home's order.
  asGameType(
    starter(
      'skyblock',
      'Skyblock',
      'A game in a world of empty sky: a World Type of your own where players start on a small island with a chest (a lava bucket and ice for a cobblestone generator, seeds, a sapling and bone meal), placed when the first player joins, with extra wandering trader trades, recipes for sand and gravel, and goals. It works in a vanilla data pack; choose the World Type under More > World Type when creating a world, or use Play my game.',
      'content',
      ['datapack', 'resourcepack'],
      skyblockBundle,
      {
        parameters: SKYBLOCK_PARAMETERS,
        creator: { group: 'games', blurb: 'Start on a small island in an empty sky.' },
        probeValues: [{ generator: true }],
      },
    ),
    SKYBLOCK_GAME_LISTED,
  ),
  asGameType(
    starter(
      'one-block',
      'One block',
      'A game on one magic block that turns into the next block each time it is broken, phase after phase (plains, underground, the deep dark, the Nether, the ocean, the End), with a chest and a mob now and then, in an empty sky or high above your world. It works in a vanilla data pack.',
      'content',
      ['datapack', 'resourcepack'],
      oneBlockBundle,
      {
        parameters: ONE_BLOCK_PARAMETERS,
        creator: {
          group: 'games',
          blurb: 'One block that turns into the next each time you break it.',
        },
      },
    ),
    ONE_BLOCK_GAME_LISTED,
  ),
  starter(
    'sky-islands',
    'Sky islands',
    "A World Type of islands floating over the void, of the overworld's biomes or of one biome, with a start island where players begin. It works in a vanilla data pack; choose it under More > World Type when creating a world.",
    'content',
    ['datapack', 'resourcepack'],
    skyIslandsBundle,
    {
      parameters: SKY_ISLANDS_PARAMETERS,
      creator: { group: 'games', blurb: 'A world of islands floating in the sky.' },
    },
  ),
  starter(
    'lucky-block',
    'Lucky block',
    'A block of your own that does something random when broken: prizes from a loot table, a mob, an explosion, a small building or an effect, each as often as you choose, made with a Rule book. Lucky blocks need the Fabric mod jar export.',
    'content',
    ['resourcepack', 'datapack', 'msm'],
    luckyBlockBundle,
    {
      supports: hasFabric,
      parameters: LUCKY_BLOCK_PARAMETERS,
      creator: { group: 'games', blurb: 'A block that does something random when you break it.' },
    },
  ),
  starter(
    'adventure-map',
    'Adventure map',
    'The start of an adventure map: players start in adventure mode with a welcome message or screen, the game rules you pick are set when the world starts, checkpoints set where players respawn, and goals mark the way. Build the map in the game. It works in a vanilla data pack.',
    'content',
    ['datapack'],
    adventureMapBundle,
    {
      parameters: ADVENTURE_MAP_PARAMETERS,
      creator: { group: 'games', blurb: 'A map with a welcome, checkpoints and goals.' },
      probeValues: [{ welcome: 'dialog' }],
    },
  ),
  starter(
    'arena-game',
    'Arena game',
    'Teams fighting rounds in an arena: two to four teams, defeats on the sidebar, a round timer on the boss bar and an arena rebuilt for each round, started with a function. It works in a vanilla data pack.',
    'content',
    ['datapack'],
    arenaGameBundle,
    {
      parameters: ARENA_GAME_PARAMETERS,
      creator: { group: 'games', blurb: 'Teams, points and rounds in an arena.' },
    },
  ),
  starter(
    'race',
    'Race',
    'A race from a start through checkpoints to a finish, timed on the action bar, with the best times on the sidebar. It works in a vanilla data pack.',
    'content',
    ['datapack'],
    raceBundle,
    {
      parameters: RACE_PARAMETERS,
      creator: { group: 'games', blurb: 'A timed race through checkpoints.' },
    },
  ),
  starter(
    'goals',
    'Goals',
    'A tab of goals in the advancements screen: get an item, craft something, defeat a mob, visit a place or reach a height, with a flag, a timer or an item on the tab. It works in a vanilla data pack.',
    'content',
    ['datapack', 'resourcepack'],
    goalsBundle,
    {
      parameters: GOALS_PARAMETERS,
      creator: { group: 'games', blurb: 'A tab of goals in the advancements screen.' },
    },
  ),
  // Made for Bedrock (ADR 0160 D2; B1440): their bundles load on the first build.
  ...bedrockStarters,
]);
