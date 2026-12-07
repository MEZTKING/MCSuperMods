/**
 * What Home's gallery shows on each starter's and Creator flow's card (ADR 0129 D1, D2): the
 * library example that shows what the flow makes (the library's `FLOW_EXAMPLE_IDS`; the app
 * test pins the two together), a clip of it where the example has something with a body to put
 * in Try it's area (blocks, mobs, vehicles, a world), and a drawn picture for every card, which
 * is the card's still where it has no clip (rules, commands, recipes, data, items only) and the
 * fallback while its example loads.
 *
 * - A card's clip here is its index line (id, title, sentence, example, **Make this**); its
 *   script (ground, set-up, steps, camera, captions) is `scripts/flow-scripts.ts`, loaded with
 *   the clip view and never by Home's first paint (B1031). The clips follow the showcase's
 *   format (`clip.ts`, ADR 0118 D4) and are checked by `validateClip` and played to their end on
 *   both targets by the app's tests; they are not showcase cards (`showcases.ts` keeps the
 *   fourteen featured ones, whose clips the wood set, crop, machine, portal and world cards here
 *   reuse).
 * - The pictures are looks drawn by the library's `artLookPng` (`@msm/plugin-library`): since
 *   ADR 0141 D8 Blockloom's drawing where it draws the look's recipe (block faces), else the
 *   recipe's placeholder pattern (items, patterns, icons, particles); no card is removed. This
 *   file imports only the library's types, so Home's first paint does not load the library.
 * - Words are plain, with no ids (ADR 0118 D11).
 *
 * @packageDocumentation
 */

import type { ArtLook, ArtRecipeId, Rgb } from '@msm/plugin-library';
import type { ShowcaseClip, ShowcaseMake } from './clip';
import { SHOWCASES } from './showcases';

/** One gallery card's example, clip and picture. */
export interface FlowCard {
  /** The starter or Creator flow id. */
  readonly flowId: string;
  /** The library example that shows what it makes; `null` for the blank project. */
  readonly exampleId: string | null;
  /** The clip of the example (its index line), or `null` where the card shows its drawn still. */
  readonly clip: ShowcaseClip | null;
  /**
   * A picture of what the flow makes (Blockloom's or a placeholder, ADR 0141 D8): the still
   * without a clip, else the fallback.
   */
  readonly picture: ArtLook;
}

/** `#rrggbb` as a colour. */
function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const look = (recipe: ArtRecipeId, colour: string, accent?: string): ArtLook =>
  accent === undefined
    ? { recipe, colour: rgb(colour) }
    : { recipe, colour: rgb(colour), accent: rgb(accent) };

/** The Make this of a flow's card (a starter that is not a flow is added from the chooser). */
function makeOf(flowId: string, isFlow: boolean): ShowcaseMake {
  return isFlow
    ? { type: 'flows', flowIds: [flowId] }
    : { type: 'flows', flowIds: [], starterIds: [flowId] };
}

/** A card's own clip's words; the script is `scripts/flow-scripts.ts`' of `flow-<flowId>`. */
interface OwnClip {
  readonly title: string;
  readonly sentence: string;
  /** Whether the starter is a Creator flow (default true). */
  readonly isFlow: boolean;
}

const own = (title: string, sentence: string, isFlow = true): OwnClip => ({
  title,
  sentence,
  isFlow,
});

/** A showcase card's clip, reused for the card of the same flow. */
function showcase(id: string): ShowcaseClip {
  const clip = SHOWCASES.find((one) => one.id === id);
  if (clip === undefined) throw new Error(`No showcase clip ${id}`);
  return clip;
}

/** A card's own clip's index line, `flow-<flowId>`. */
function ownLine(flowId: string, exampleId: string | null, clip: OwnClip): ShowcaseClip {
  if (exampleId === null) throw new Error(`No example for the clip of ${flowId}`);
  return {
    id: `flow-${flowId}`,
    title: clip.title,
    sentence: clip.sentence,
    exampleId,
    make: makeOf(flowId, clip.isFlow),
  };
}

const card = (
  flowId: string,
  exampleId: string | null,
  clip: OwnClip | ShowcaseClip | null,
  picture: ArtLook,
): FlowCard => ({
  flowId,
  exampleId,
  clip: clip === null || 'id' in clip ? clip : ownLine(flowId, exampleId, clip),
  picture,
});

/** The cards, by starter or flow id, in the library's starter order. */
const CARDS: readonly FlowCard[] = [
  card('blank', null, null, look('plain', '#9aa4ae')),
  card('resource_pack', 'starter_resource_pack', null, look('block', '#7aa0d0')),
  card('data_pack', 'starter_data_pack', null, look('pattern_sheet', '#c8a060')),
  card('combined', 'starter_combined', null, look('smithing_template', '#7aa0d0')),
  card(
    'custom_ore',
    'starter_custom_ore',
    own('An ore of your own', 'An ore in the rock that drops gems, and a block of them.'),
    look('ore', '#c41c34'),
  ),
  card('custom-sword', 'example_flow_frost_blade', null, look('sword', '#8fd3ff')),
  card(
    'gear-set',
    'example_popular_glowshard',
    own('Tools and armour', 'A material with its own tools, armour, ore and block.'),
    look('pickaxe', '#5ad0e0'),
  ),
  card(
    'simple-block',
    'example_flow_moss_bricks',
    own('A block', 'A block of your own to build with.'),
    look('bricks', '#5a8a3c'),
  ),
  card('wood-set', 'example_msm_wood_set', showcase('wood-set'), look('planks', '#a87850')),
  card(
    'stone-set',
    'example_msm_stone_set',
    own('A set of stone', 'A stone with its bricks, stairs, slabs and walls.'),
    look('bricks', '#6c6a72'),
  ),
  card('crop', 'example_msm_crop', showcase('crop'), look('crop_stage3', '#c89040')),
  card(
    'tree',
    'example_msm_tree',
    own('A tree', 'A tree of your own that grows from its sapling.'),
    look('leaves', '#a8c878'),
  ),
  card(
    'cave-plants',
    'example_msm_ember_vines',
    own('Cave plants', 'Plants that hang, climb and glow under the ground.'),
    look('strand', '#e07030'),
  ),
  card(
    'desert-plants',
    'example_msm_dune_reed',
    own('Desert plants', 'Reeds, cacti and bamboo that grow tall.'),
    look('stalk', '#c8c070'),
  ),
  card(
    'flower-pot',
    'example_msm_clay_planter',
    own('A flower pot', 'A pot of your own that holds flowers and saplings.'),
    look('pot', '#b06a48'),
  ),
  card(
    'copper-set',
    'example_msm_bronze_fittings',
    own('A metal that ages', 'Blocks that weather with time, like copper.'),
    look('block', '#c87840'),
  ),
  card(
    'lights',
    'example_flow_amethyst_lights',
    own('Lights', 'Torches, lanterns, chains and candles of your own.'),
    look('block_front', '#6a4a9a', '#c890ff'),
  ),
  card(
    'bed',
    'example_flow_camp_sleeping_bag',
    own('A bed', 'A bed or a sleeping bag to sleep in.'),
    look('block', '#4c8a3c'),
  ),
  card(
    'fluid',
    'example_flow_glow_honey',
    own('A liquid', 'A liquid of your own with its bucket.'),
    look('bottle', '#e8a828'),
  ),
  card(
    'storage-crate',
    'example_msm_shulker_crate',
    own('A storage crate', 'A block that holds items, like a chest.'),
    look('block_front', '#8c5a2e'),
  ),
  card('machine', 'example_msm_ore_crusher', showcase('machine'), look('block_front', '#6c6a72')),
  card('food', 'example_flow_golden_pear', null, look('fruit', '#e8c040')),
  card(
    'cake',
    'example_flow_chocolate_pie',
    own('A cake', 'A cake or pie you eat slice by slice.'),
    look('pie', '#d0a070', '#5a3420'),
  ),
  card('weapon', 'example_flow_storm_mace', null, look('mace', '#5c8cd0')),
  card('consumable', 'example_flow_sky_tonic', null, look('bottle', '#78b8f0')),
  card('totem', 'example_flow_ember_totem', null, look('totem', '#e05a20')),
  card('backpack', 'example_flow_explorer_pack', null, look('block_front', '#5a6e3a')),
  card('status-effect', 'example_flow_frost_skin', null, look('effect_icon', '#a0e0ff')),
  card('potion', 'example_flow_feather_fall', null, look('bottle', '#f0ecd0')),
  card(
    'particle',
    'example_flow_snow_glitter',
    own('Particles', 'Sparkles of your own on a block.'),
    look('particle_spark', '#d8f0ff'),
  ),
  card('throwable', 'example_popular_boomerang', null, look('boomerang', '#a87850')),
  card('enchantment', 'example_flow_venom_edge', null, look('gem', '#8040b0')),
  card('painting', 'example_flow_mountain_dawn', null, look('pattern_sheet', '#e07840')),
  card('banner-pattern', 'example_flow_ocean_ring', null, look('banner_pattern', '#2c7cc0')),
  card('armour-trim', 'example_flow_frost_studs', null, look('smithing_template', '#58c8d0')),
  card('glider', 'example_flow_leaf_glider', null, look('glider', '#4c9a3c')),
  card('pot-pattern', 'example_flow_fish_tale', null, look('pottery_sherd', '#3c8cc8')),
  card('music-disc-item', 'example_flow_night_drive', null, look('disc', '#2c3c8c')),
  card('dimension', 'example_flow_frost_realm', null, look('portal', '#8fd3ff')),
  card(
    'world-islands',
    'example_world_coral_isles',
    showcase('world-islands'),
    look('sand', '#e0d090'),
  ),
  card(
    'world-mountains',
    'example_world_frost_peaks',
    showcase('world-mountains'),
    look('stone', '#e8eef4'),
  ),
  card('world-one-biome', 'example_world_endless_blossom', null, look('leaves', '#f0a0c0')),
  card(
    'world-caves',
    'example_world_ember_caverns',
    showcase('world-caves'),
    look('stone', '#5a4a4a'),
  ),
  card('world-empty-sky', 'example_world_cloud_realm', null, look('grass_side', '#78b048')),
  card(
    'world_designer',
    'example_world_four_climes',
    showcase('world-designer'),
    look('grass_side', '#5a9a40'),
  ),
  card('portal', 'example_msm_sky_portal', showcase('portal'), look('portal', '#78a7ff')),
  card('villager-trade', 'example_flow_spyglass_trade', null, look('gem', '#3cb060')),
  card(
    'village-job',
    'example_flow_beekeeper',
    own('A village job', 'A job of your own with its work site and trades.'),
    look('block_front', '#d8a030'),
  ),
  card(
    'villager-look',
    'example_flow_desert_rose_villagers',
    null,
    look('villager_robe', '#c86040'),
  ),
  card('extra-drop', 'example_flow_skeleton_bones', null, look('produce', '#e8e0c8')),
  card('mob-skin', 'example_flow_snow_coat_cat', null, look('spawn_egg', '#e8eef4', '#9aa4ae')),
  card('goat-horn', 'example_flow_mountain_echo', null, look('flask', '#c8b898')),
  card('recipe_pack', 'starter_recipe_pack', null, look('ingot', '#c8c8c8')),
  card('music_disc', 'starter_music_disc', null, look('disc', '#8040b0')),
  card('function_starter', 'starter_function_starter', null, look('timer', '#c8a060')),
  card('custom_biome', 'starter_custom_biome', null, look('grass_top', '#d0a040')),
  card('jigsaw_structure', 'starter_jigsaw_structure', null, look('bricks', '#a87850')),
  card('worldgen_pack', 'starter_worldgen_pack', null, look('leaves', '#d0a040')),
  card(
    'custom_mob',
    'example_flow_stone_sentinel',
    own('A mob', 'A creature of your own with its model and spawn egg.'),
    look('spawn_egg', '#7a7f86', '#3c4046'),
  ),
  card(
    'pet',
    'example_flow_frost_wolf',
    own('A pet', 'An animal you tame, that follows you and has babies.'),
    look('spawn_egg', '#d0e4f0'),
  ),
  card(
    'farm-animal',
    'example_flow_clover_sheep',
    own('A farm animal', 'An animal you breed for what it drops.'),
    look('spawn_egg', '#ece8dc'),
  ),
  card(
    'mount',
    'example_popular_ember_drake',
    own('A mount', 'A creature you saddle and ride.'),
    look('spawn_egg', '#d05020'),
  ),
  card(
    'wandering-merchant',
    'example_flow_spice_trader',
    own('A trader', 'Someone who sells you things for emeralds.'),
    look('villager_robe', '#c06030'),
  ),
  card(
    'flying-mob',
    'example_flow_ember_bat',
    own('A flying mob', 'A creature that flies, hovers or roosts.'),
    look('spawn_egg', '#d05020', '#3c2420'),
  ),
  card(
    'water-mob',
    'example_flow_lantern_fish',
    own('A water mob', 'A fish or other creature of the water.'),
    look('spawn_egg', '#f0c040', '#2454c4'),
  ),
  card(
    'boss',
    'example_flow_frost_giant',
    own('A boss', 'A huge foe with a boss bar.'),
    look('spawn_egg', '#a0d0f0', '#2454c4'),
  ),
  card(
    'vehicle-car',
    'example_flow_ember_kart',
    own('A car', 'A car of your own to drive.'),
    look('block', '#e05a20'),
  ),
  card(
    'vehicle-tank',
    'example_flow_desert_tank',
    own('A tank', 'A tank with a cannon.'),
    look('block', '#c8a060'),
  ),
  card(
    'vehicle-plane',
    'example_flow_sky_hopper',
    own('A plane', 'A plane of your own to fly.'),
    look('block', '#c41c34'),
  ),
  card(
    'vehicle-boat',
    'example_flow_paddle_steamer',
    own('A boat', 'A boat of your own with seats and a horn.'),
    look('boat', '#8c5a2e'),
  ),
  card(
    'scripted_ore',
    'starter_scripted_ore',
    own('An ore with scripts', 'An ore that does something when you mine it.', false),
    look('ore', '#c41c34'),
  ),
  card('scripted-item', 'example_flow_storm_staff', null, look('spear', '#5c8cd0')),
  card('custom-command', 'example_flow_feast_command', null, look('pattern_sheet', '#c8a060')),
  card(
    'creative-tab',
    'example_flow_garden_tab',
    own('A creative tab', 'A tab of your own in the creative inventory.'),
    look('block', '#5aa03c'),
  ),
  card('game-rule', 'example_flow_night_greeting', null, look('timer', '#2c3c8c')),
  card('lifesteal', 'lifesteal', null, look('effect_icon', '#c42c34')),
  card('manhunt', 'manhunt', null, look('flag', '#9698a0')),
  card('bed-wars', 'bed-wars', null, look('block', '#ba3030')),
  card('spleef', 'spleef', null, look('shovel', '#54d6c8')),
  card('sky-battles', 'sky-battles', null, look('sword', '#78b048')),
  card('survival-games', 'survival-games', null, look('bow', '#b9770e')),
  card('uhc', 'uhc', null, look('effect_icon', '#e0b020')),
  card('hide-and-seek', 'hide-and-seek', null, look('leaves', '#4f8a3a')),
  card('build-battle', 'build-battle', null, look('bricks', '#b05a3a')),
  card('tnt-run', 'tnt-run', null, look('block', '#d23a2a')),
  card('parkour', 'parkour', null, look('flag', '#4a8fd8')),
  card('murder-mystery', 'murder-mystery', null, look('sword', '#7a2a2a')),
  card('prison', 'prison', null, look('block', '#8a8a8a')),
  card('capture-the-flag', 'capture-the-flag', null, look('flag', '#c03030')),
  card('king-of-the-hill', 'king-of-the-hill', null, look('grass_top', '#e0b020')),
  card('duels', 'duels', null, look('sword', '#a8acb4')),
  card('skyblock', 'example_game_cloud_farm', null, look('grass_top', '#78b048')),
  card('one-block', 'example_game_deep_block', null, look('grass_side', '#78b048')),
  card('sky-islands', 'example_game_blossom_isles', null, look('leaves', '#f0a0c0')),
  card(
    'lucky-block',
    'example_game_star_block',
    own('A lucky block', 'A block that gives a surprise when broken.'),
    look('lucky_block', '#3c78d8'),
  ),
  card('adventure-map', 'example_game_crystal_road', null, look('flag', '#5ad0e0')),
  card('arena-game', 'example_game_four_kingdoms', null, look('flag', '#d0a020')),
  card('race', 'example_game_canyon_dash', null, look('timer', '#c86040')),
  card('goals', 'example_game_explorer', null, look('flag', '#3cb060')),
];

/** The gallery cards' examples, clips and pictures, by starter or flow id. */
export const FLOW_CARDS: Readonly<Record<string, FlowCard>> = Object.freeze(
  Object.fromEntries(CARDS.map((entry) => [entry.flowId, entry])),
);
