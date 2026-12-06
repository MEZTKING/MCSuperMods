/**
 * The picture slots (ADR 0092 D7 as amended by ADR 0141 D2): every recipe's row (its id, label,
 * kind, size, frames, colours, finishes and the placeholder pattern it stands for), in table
 * order, and the data the flows share with them (the key greys of banner, shield and trim
 * pictures, the shapes, styles and pictures the flows offer). Nothing here draws: Blockloom
 * draws the block faces it has a material for (`blockloom/style.ts`) and every other slot gets
 * its placeholder (`draw.ts`). A slot whose own pattern does not fit its layout gets a flat
 * stand-in of the layout's used area here (ADR 0141 D6): the banner and shield faces in the
 * colour asked, a trim layer in one shade of its palette key, the glider wings and the villager
 * clothes as placeholder box skins; the boat bodies repeat the planks pattern.
 *
 * @packageDocumentation
 */

import {
  boxSkinPixels,
  DEFAULT_COLOUR,
  type PlaceholderPattern,
  placeholderPixels,
  type Rgb,
  type SkinBox,
} from '../assets/png';
import type { RecipeLayout, RecipeRow } from './info';
import { ART_HUE_SHIFT, generateRamp } from './ramp';

/** The pale grey the flows ask banner and shield pattern pictures in (the game dyes them). */
export const PATTERN_MASK_GREY: Rgb = Object.freeze([228, 228, 224]) as Rgb;

/** The grey the Armour trim flow asks its layers and their palette key in. */
export const TRIM_KEY_GREY: Rgb = Object.freeze([150, 150, 150]) as Rgb;

/** The banner pattern shapes the Banner pattern flow offers (the first is the default). */
export const BANNER_SHAPES = Object.freeze(['diamond', 'ring', 'chevrons', 'star'] as const);

/** The trim styles the Armour trim flow offers (the first is the default). */
export const TRIM_STYLES = Object.freeze(['bands', 'edges', 'studs'] as const);

/** The pot face pictures the Pot pattern flow offers (the first is the default). */
export const POT_PICTURES = Object.freeze(['sun', 'fish', 'leaf'] as const);

/** The boat item's finishes: a boat, or one with a chest in it. */
export const BOAT_ITEM_FINISHES = Object.freeze(['boat', 'chest'] as const);

/** The villager clothes' finishes: a hem, or a hem and a sash. */
export const VILLAGER_ROBE_FINISHES = Object.freeze(['hem', 'sash'] as const);

/** The lucky block's finishes: its mark. */
export const LUCKY_BLOCK_FINISHES = Object.freeze(['question', 'star'] as const);

/** The strand's finishes (B518): its body, its tip and each with berries. */
export const STRAND_FINISHES = Object.freeze(['body', 'tip', 'berries', 'berrytip']);

/** The stalk's finishes (B518). */
export const STALK_FINISHES = Object.freeze(['cane', 'cactus', 'cactustop', 'bamboo', 'leaves']);

/** The dripleaf's finishes (B518). */
export const DRIPLEAF_FINISHES = Object.freeze(['top', 'side', 'stem']);

/** The sizes of the boat bodies, as the game reads them (ADR 0110; B524). */
export const BOAT_BODY_SIZES = Object.freeze({
  boat: Object.freeze({ width: 128, height: 64 }),
  chest_boat: Object.freeze({ width: 128, height: 128 }),
});

/**
 * The eight shades of a trim layer's palette key, lightest first: an eight-shade ramp of
 * `colour` (no two equal, so each shade names one place in a trim material's palette). The
 * Armour trim flow writes them as the key and its layers use only them.
 */
export function trimKeyColours(colour: Rgb, hueShift: number = ART_HUE_SHIFT): Rgb[] {
  return generateRamp(colour, { count: 8, anchor: 4, hueShift }).reverse();
}

// Layouts --------------------------------------------------------------------------------------

/** A rectangle of a texture: its corner and size in pixels. */
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** `rects` of a `width` by `height` picture filled with one flat colour, the rest clear. */
function flatFill(width: number, height: number, rects: readonly Rect[], rgb: Rgb): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (const { x, y, w, h } of rects) {
    for (let py = y; py < y + h; py += 1) {
      for (let px = x; px < x + w; px += 1)
        data.set([rgb[0], rgb[1], rgb[2], 255], (py * width + px) * 4);
    }
  }
  return data;
}

/** The banner pattern: the flag's front (1, 1) and back (22, 1), 20 by 40, in the colour. */
const bannerLayout: RecipeLayout = (colour) =>
  flatFill(
    64,
    64,
    [
      { x: 1, y: 1, w: 20, h: 40 },
      { x: 22, y: 1, w: 20, h: 40 },
    ],
    colour,
  );

/** The shield pattern: the shield plate's front (1, 1), 12 by 22, in the colour. */
const shieldLayout: RecipeLayout = (colour) =>
  flatFill(64, 64, [{ x: 1, y: 1, w: 12, h: 22 }], colour);

/**
 * A trim layer: where the worn armour placeholder `pattern` fills, one shade of the palette key
 * of the colour (its fourth, the colour itself), so the game recolours it with the trim material.
 */
function trimLayout(pattern: PlaceholderPattern): RecipeLayout {
  return (colour) => {
    const region = placeholderPixels(pattern, { colour: DEFAULT_COLOUR });
    const shade = trimKeyColours(colour)[3] as Rgb;
    const data = new Uint8Array(region.length);
    for (let i = 0; i < region.length; i += 4) {
      if ((region[i + 3] ?? 0) > 0) data.set([shade[0], shade[1], shade[2], 255], i);
    }
    return data;
  };
}

/** The glider wings' box in the 64 by 32 elytra layout. */
const WING_BOX: SkinBox = Object.freeze({ u: 22, v: 0, w: 10, h: 20, d: 2 });

/** The villager's body box and its long coat, in the 64 by 64 villager layout. */
const VILLAGER_BODY: SkinBox = Object.freeze({ u: 16, v: 20, w: 8, h: 12, d: 6 });
const VILLAGER_COAT: SkinBox = Object.freeze({ u: 0, v: 38, w: 8, h: 20, d: 6 });

/** A layout of model boxes as a placeholder box skin in the colour (`boxSkinPixels`). */
function boxesLayout(boxes: readonly SkinBox[]): RecipeLayout {
  return (colour, _accent, width, height) => boxSkinPixels(boxes, width, height, { colour });
}

// The rows -------------------------------------------------------------------------------------

/**
 * Every recipe's row, in the order of `ART_RECIPE_IDS` (blocks, plants and pots, items, the
 * pattern items, the boat, worn pictures, pattern pictures, the boat bodies and the villager
 * clothes, the effect icon and particles, and the game pictures).
 */
export const RECIPE_ROWS: readonly RecipeRow[] = Object.freeze([
  { id: 'plain', label: 'Plain block', kind: 'block', fallback: 'plain', tiles: true },
  { id: 'stone', label: 'Stone', kind: 'block', fallback: 'stone', tiles: true },
  { id: 'cobblestone', label: 'Cobblestone', kind: 'block', fallback: 'stone', tiles: true },
  { id: 'polished_stone', label: 'Polished stone', kind: 'block', fallback: 'polished_stone' },
  { id: 'bricks', label: 'Bricks', kind: 'block', fallback: 'bricks', tiles: true },
  { id: 'pillar_side', label: 'Pillar side', kind: 'block', fallback: 'pillar_side', tiles: true },
  { id: 'pillar_top', label: 'Pillar top', kind: 'block', fallback: 'pillar_top' },
  { id: 'ore', label: 'Ore', kind: 'block', fallback: 'ore', tiles: true },
  { id: 'deepslate_ore', label: 'Deepslate ore', kind: 'block', fallback: 'ore', tiles: true },
  {
    id: 'block',
    label: 'Storage block',
    kind: 'block',
    fallback: 'plain',
    finishes: ['gem', 'metal', 'rough'],
  },
  { id: 'block_front', label: 'Furnace front', kind: 'block', fallback: 'block_front' },
  { id: 'bark', label: 'Bark', kind: 'block', fallback: 'bark', tiles: true },
  { id: 'log_top', label: 'Log end', kind: 'block', fallback: 'log_top' },
  {
    id: 'stripped_log',
    label: 'Stripped log',
    kind: 'block',
    fallback: 'stripped_log',
    tiles: true,
  },
  {
    id: 'stripped_log_top',
    label: 'Stripped log end',
    kind: 'block',
    fallback: 'stripped_log_top',
  },
  { id: 'planks', label: 'Planks', kind: 'block', fallback: 'planks', tiles: true },
  { id: 'door_top', label: 'Door top', kind: 'block', fallback: 'door_top' },
  { id: 'door_bottom', label: 'Door bottom', kind: 'block', fallback: 'door_bottom' },
  { id: 'trapdoor', label: 'Trapdoor', kind: 'block', fallback: 'trapdoor' },
  { id: 'leaves', label: 'Leaves', kind: 'block', fallback: 'leaves', tiles: true },
  { id: 'sapling', label: 'Sapling', kind: 'block', fallback: 'sapling' },
  { id: 'crop_stage0', label: 'Crop, sprouts', kind: 'block', fallback: 'crop_stage0' },
  { id: 'crop_stage1', label: 'Crop, young', kind: 'block', fallback: 'crop_stage1' },
  { id: 'crop_stage2', label: 'Crop, growing', kind: 'block', fallback: 'crop_stage2' },
  { id: 'crop_stage3', label: 'Crop, ripe', kind: 'block', fallback: 'crop_stage3', colours: 2 },
  { id: 'portal', label: 'Portal surface', kind: 'block', fallback: 'portal', tiles: true },
  { id: 'portal_frame', label: 'Portal frame', kind: 'block', fallback: 'portal_frame' },
  { id: 'dirt', label: 'Dirt', kind: 'block', fallback: 'plain', tiles: true },
  { id: 'grass_top', label: 'Grass top', kind: 'block', fallback: 'plain', tiles: true },
  { id: 'grass_side', label: 'Grass side', kind: 'block', fallback: 'plain' },
  { id: 'sand', label: 'Sand', kind: 'block', fallback: 'plain', tiles: true },
  { id: 'gravel', label: 'Gravel', kind: 'block', fallback: 'stone', tiles: true },
  {
    id: 'strand',
    label: 'Strand',
    kind: 'block',
    fallback: 'sapling',
    colours: 2,
    finishes: STRAND_FINISHES,
  },
  { id: 'stalk', label: 'Stalk', kind: 'block', fallback: 'sapling', finishes: STALK_FINISHES },
  { id: 'lichen', label: 'Lichen', kind: 'block', fallback: 'leaves', colours: 2 },
  {
    id: 'dripleaf',
    label: 'Dripleaf',
    kind: 'block',
    fallback: 'leaves',
    finishes: DRIPLEAF_FINISHES,
  },
  { id: 'pot', label: 'Flower pot', kind: 'block', fallback: 'plain' },
  { id: 'gem', label: 'Gem', kind: 'item', fallback: 'gem' },
  { id: 'ingot', label: 'Ingot', kind: 'item', fallback: 'ingot' },
  { id: 'disc', label: 'Music disc', kind: 'item', fallback: 'disc', colours: 2 },
  { id: 'spawn_egg', label: 'Spawn egg', kind: 'item', fallback: 'egg', colours: 2 },
  { id: 'sword', label: 'Sword', kind: 'item', fallback: 'sword' },
  { id: 'pickaxe', label: 'Pickaxe', kind: 'item', fallback: 'pickaxe' },
  { id: 'axe', label: 'Axe', kind: 'item', fallback: 'axe' },
  { id: 'shovel', label: 'Shovel', kind: 'item', fallback: 'shovel' },
  { id: 'hoe', label: 'Hoe', kind: 'item', fallback: 'hoe' },
  { id: 'spear', label: 'Spear', kind: 'item', fallback: 'spear' },
  { id: 'mace', label: 'Mace', kind: 'item', fallback: 'mace' },
  { id: 'knife', label: 'Throwing knife', kind: 'item', fallback: 'knife' },
  { id: 'boomerang', label: 'Boomerang', kind: 'item', fallback: 'boomerang' },
  { id: 'ball', label: 'Ball', kind: 'item', fallback: 'ball' },
  { id: 'bow', label: 'Bow', kind: 'item', fallback: 'bow' },
  { id: 'bow_pulling_0', label: 'Bow, pulled a little', kind: 'item', fallback: 'bow_pulling_0' },
  { id: 'bow_pulling_1', label: 'Bow, pulled further', kind: 'item', fallback: 'bow_pulling_1' },
  {
    id: 'bow_pulling_2',
    label: 'Bow, pulled all the way',
    kind: 'item',
    fallback: 'bow_pulling_2',
  },
  { id: 'crossbow', label: 'Crossbow', kind: 'item', fallback: 'crossbow' },
  {
    id: 'crossbow_pulling_0',
    label: 'Crossbow, pulled a little',
    kind: 'item',
    fallback: 'crossbow_pulling_0',
  },
  {
    id: 'crossbow_pulling_1',
    label: 'Crossbow, pulled further',
    kind: 'item',
    fallback: 'crossbow_pulling_1',
  },
  {
    id: 'crossbow_pulling_2',
    label: 'Crossbow, pulled all the way',
    kind: 'item',
    fallback: 'crossbow_pulling_2',
  },
  { id: 'crossbow_arrow', label: 'Crossbow with a bolt', kind: 'item', fallback: 'crossbow_arrow' },
  {
    id: 'crossbow_firework',
    label: 'Crossbow with a rocket',
    kind: 'item',
    fallback: 'crossbow_firework',
    colours: 2,
  },
  { id: 'shield', label: 'Shield', kind: 'item', fallback: 'shield' },
  { id: 'bottle', label: 'Bottle', kind: 'item', fallback: 'bottle' },
  { id: 'flask', label: 'Flask', kind: 'item', fallback: 'flask' },
  { id: 'totem', label: 'Totem', kind: 'item', fallback: 'totem' },
  {
    id: 'smithing_template',
    label: 'Smithing template',
    kind: 'item',
    fallback: 'smithing_template',
  },
  { id: 'horse_armor', label: 'Horse armour', kind: 'item', fallback: 'horse_armor' },
  { id: 'wolf_armor', label: 'Wolf armour', kind: 'item', fallback: 'wolf_armor' },
  { id: 'helmet', label: 'Helmet', kind: 'item', fallback: 'helmet' },
  { id: 'chestplate', label: 'Chestplate', kind: 'item', fallback: 'chestplate' },
  { id: 'leggings', label: 'Leggings', kind: 'item', fallback: 'leggings' },
  { id: 'boots', label: 'Boots', kind: 'item', fallback: 'boots' },
  { id: 'fruit', label: 'Fruit', kind: 'item', fallback: 'produce', colours: 2 },
  { id: 'pie', label: 'Pie', kind: 'item', fallback: 'produce' },
  { id: 'seeds', label: 'Seeds', kind: 'item', fallback: 'seeds' },
  { id: 'produce', label: 'Vegetable', kind: 'item', fallback: 'produce', colours: 2 },
  {
    id: 'pattern_sheet',
    label: 'Banner pattern sheet',
    kind: 'item',
    fallback: 'smithing_template',
  },
  { id: 'pottery_sherd', label: 'Pottery sherd', kind: 'item', fallback: 'gem' },
  { id: 'glider', label: 'Glider', kind: 'item', fallback: 'chestplate' },
  { id: 'boat', label: 'Boat', kind: 'item', fallback: 'ingot', finishes: BOAT_ITEM_FINISHES },
  {
    id: 'armor_layer_1',
    label: 'Worn armour: helmet, chestplate and boots',
    kind: 'entity',
    fallback: 'armor_layer_1',
    width: 64,
    height: 32,
  },
  {
    id: 'armor_layer_2',
    label: 'Worn armour: leggings',
    kind: 'entity',
    fallback: 'armor_layer_2',
    width: 64,
    height: 32,
  },
  {
    id: 'horse_armor_layer',
    label: 'Worn horse armour',
    kind: 'entity',
    fallback: 'horse_armor_layer',
    width: 64,
    height: 64,
  },
  {
    id: 'wolf_armor_layer',
    label: 'Worn wolf armour',
    kind: 'entity',
    fallback: 'wolf_armor_layer',
    width: 64,
    height: 32,
  },
  {
    id: 'banner_pattern',
    label: 'Banner pattern',
    kind: 'entity',
    fallback: 'horse_armor_layer',
    width: 64,
    height: 64,
    finishes: BANNER_SHAPES,
    layout: bannerLayout,
  },
  {
    id: 'shield_pattern',
    label: 'Shield pattern',
    kind: 'entity',
    fallback: 'horse_armor_layer',
    width: 64,
    height: 64,
    finishes: BANNER_SHAPES,
    layout: shieldLayout,
  },
  {
    id: 'trim_layer_1',
    label: 'Armour trim: helmet, chestplate and boots',
    kind: 'entity',
    fallback: 'armor_layer_1',
    width: 64,
    height: 32,
    finishes: TRIM_STYLES,
    layout: trimLayout('armor_layer_1'),
  },
  {
    id: 'trim_layer_2',
    label: 'Armour trim: leggings',
    kind: 'entity',
    fallback: 'armor_layer_2',
    width: 64,
    height: 32,
    finishes: TRIM_STYLES,
    layout: trimLayout('armor_layer_2'),
  },
  {
    id: 'glider_wings',
    label: 'Glider wings',
    kind: 'entity',
    fallback: 'wolf_armor_layer',
    width: 64,
    height: 32,
    layout: boxesLayout([WING_BOX]),
  },
  {
    id: 'pot_pattern',
    label: 'Pot pattern',
    kind: 'entity',
    fallback: 'plain',
    finishes: POT_PICTURES,
  },
  {
    id: 'boat_layer',
    label: 'Boat body',
    kind: 'entity',
    fallback: 'planks',
    width: 128,
    height: 64,
  },
  {
    id: 'chest_boat_layer',
    label: 'Chest boat body',
    kind: 'entity',
    fallback: 'planks',
    width: 128,
    height: 128,
  },
  {
    id: 'villager_robe',
    label: 'Villager clothes',
    kind: 'entity',
    fallback: 'horse_armor_layer',
    width: 64,
    height: 64,
    colours: 2,
    finishes: VILLAGER_ROBE_FINISHES,
    layout: boxesLayout([VILLAGER_BODY, VILLAGER_COAT]),
  },
  {
    id: 'effect_icon',
    label: 'Effect icon',
    kind: 'icon',
    fallback: 'effect_icon',
    width: 18,
    height: 18,
    finishes: ['drop', 'heart', 'star', 'flame', 'swirl'],
  },
  {
    id: 'particle_spark',
    label: 'Spark',
    kind: 'particle',
    fallback: 'particle_spark',
    width: 8,
    height: 8,
    frames: 4,
  },
  {
    id: 'particle_orb',
    label: 'Glowing orb',
    kind: 'particle',
    fallback: 'particle_orb',
    width: 8,
    height: 8,
    frames: 4,
  },
  {
    id: 'particle_puff',
    label: 'Puff of smoke',
    kind: 'particle',
    fallback: 'particle_puff',
    width: 8,
    height: 8,
    frames: 4,
  },
  {
    id: 'particle_leaf',
    label: 'Falling leaf',
    kind: 'particle',
    fallback: 'particle_leaf',
    width: 8,
    height: 8,
    frames: 4,
  },
  {
    id: 'lucky_block',
    label: 'Lucky block',
    kind: 'block',
    fallback: 'plain',
    colours: 2,
    finishes: LUCKY_BLOCK_FINISHES,
  },
  { id: 'flag', label: 'Flag', kind: 'item', fallback: 'ingot' },
  { id: 'timer', label: 'Timer', kind: 'item', fallback: 'disc' },
]);
