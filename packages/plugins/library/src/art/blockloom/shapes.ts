/**
 * Blockloom's pictures that are not material faces (ADR 0141 D11, B950 with B966): items and
 * their drawn states, plant sprites, worn layers, boat bodies and villager clothes, pattern and
 * trim masks, the effect icon and particles, drawn by the vendored `@blockloom/core` 1.17.0
 * (https://github.com/MEZTKING/blockloom, MIT Licence, Copyright (c) 2026 Lelouch). This file
 * only says which of MSM's picture slots map to which of the core's calls and how a look (its
 * colour, second colour, finish, seed and a Draw dialog variant's knobs) becomes that call; the
 * core draws every pixel.
 *
 * The knobs of a variant (ADR 0140 D2) were made for block faces. For these pictures the seed
 * is the core's seed (MSM's seed plus one, as for a face), the hue turns the colours asked and
 * the contrast lightens or darkens them; finish, grain and effects change nothing. Pattern and
 * trim masks keep the greys the game dyes or recolours, whatever the colour or the knobs.
 *
 * @packageDocumentation
 */

import type { MaskTarget, PaintingScene, SkinLayoutName } from '@blockloom/core';
import type { Rgb } from '../../assets/png';
import type { ArtRecipeId } from '../info';
import { generateRamp } from '../ramp';
import { PATTERN_MASK_GREY, TRIM_KEY_GREY, trimKeyColours } from '../recipes';
import type { BlockloomKnobs } from '../taste/types';
import { blockloomCore, isProbing } from './core';

/** The core's family a picture slot is drawn by. */
export type BlockloomShapeKind = 'item' | 'plant' | 'skin' | 'mask' | 'icon' | 'particle';

/** How one picture slot is drawn by the core. */
interface ShapeRecipe {
  readonly kind: BlockloomShapeKind;
  /**
   * The core's shape, layout or mask target; for a recipe whose finish names the shape (the
   * banner shapes, trim styles, pot pictures and effect icons), the finish is used instead.
   */
  readonly shape?: string;
  /** The recipe's finishes the core draws (a strand's tip it does not); undefined: all. */
  readonly finishes?: readonly string[];
}

const item = (shape: string, finishes?: readonly string[]): ShapeRecipe =>
  finishes === undefined ? { kind: 'item', shape } : { kind: 'item', shape, finishes };
const plant = (shape: string, finishes?: readonly string[]): ShapeRecipe =>
  finishes === undefined ? { kind: 'plant', shape } : { kind: 'plant', shape, finishes };
const skin = (layout: SkinLayoutName, finishes?: readonly string[]): ShapeRecipe =>
  finishes === undefined
    ? { kind: 'skin', shape: layout }
    : { kind: 'skin', shape: layout, finishes };
const mask = (target: MaskTarget): ShapeRecipe => ({ kind: 'mask', shape: target });

/** The core's item shapes MSM's item slots are (the slot ids of the drawn states included). */
const ITEM_SLOTS = [
  'gem',
  'ingot',
  'disc',
  'spawn_egg',
  'sword',
  'pickaxe',
  'axe',
  'shovel',
  'hoe',
  'spear',
  'mace',
  'knife',
  'boomerang',
  'ball',
  'bow',
  'bow_pulling_0',
  'bow_pulling_1',
  'bow_pulling_2',
  'crossbow',
  'crossbow_pulling_0',
  'crossbow_pulling_1',
  'crossbow_pulling_2',
  'crossbow_arrow',
  'crossbow_firework',
  'shield',
  'bottle',
  'flask',
  'totem',
  'smithing_template',
  'horse_armor',
  'wolf_armor',
  'helmet',
  'chestplate',
  'leggings',
  'boots',
  'fruit',
  'pie',
  'seeds',
  'produce',
  'pattern_sheet',
  'pottery_sherd',
  'glider',
  'flag',
  'timer',
] as const satisfies readonly ArtRecipeId[];

/**
 * The slots the core draws that are not material faces, by MSM recipe id. Finishes the core
 * does not tell apart are left out, so those finishes keep their placeholder: the boat item has
 * no chest, a strand is drawn as a hanging body (not its tip or berries), a stalk as a cane, a
 * dripleaf from the side and the villager clothes with a hem (no sash).
 */
const SHAPE_RECIPES: Readonly<Partial<Record<ArtRecipeId, ShapeRecipe>>> = Object.freeze({
  ...Object.fromEntries(ITEM_SLOTS.map((id) => [id, item(id)])),
  boat: item('boat', ['boat']),
  sapling: plant('sapling'),
  crop_stage0: plant('crop_stage0'),
  crop_stage1: plant('crop_stage1'),
  crop_stage2: plant('crop_stage2'),
  crop_stage3: plant('crop_stage3'),
  strand: plant('strand', ['body']),
  stalk: plant('stalk', ['cane']),
  lichen: plant('lichen'),
  dripleaf: plant('dripleaf', ['side']),
  pot: plant('pot'),
  armor_layer_1: skin('armor_layer_1'),
  armor_layer_2: skin('armor_layer_2'),
  horse_armor_layer: skin('horse_armor_layer'),
  wolf_armor_layer: skin('wolf_armor_layer'),
  boat_layer: skin('boat_layer'),
  chest_boat_layer: skin('chest_boat_layer'),
  villager_robe: skin('villager_robe', ['hem']),
  banner_pattern: mask('banner_pattern'),
  shield_pattern: mask('shield_pattern'),
  trim_layer_1: mask('trim_layer_1'),
  trim_layer_2: mask('trim_layer_2'),
  glider_wings: mask('glider_wings'),
  pot_pattern: mask('pot_pattern'),
  effect_icon: { kind: 'icon' },
  particle_spark: { kind: 'particle', shape: 'spark' },
  particle_orb: { kind: 'particle', shape: 'orb' },
  particle_puff: { kind: 'particle', shape: 'puff' },
  particle_leaf: { kind: 'particle', shape: 'leaf' },
});

/** The slots drawn by the core's item, plant, skin, mask, icon and particle calls. */
export const BLOCKLOOM_SHAPE_RECIPE_IDS: readonly ArtRecipeId[] = Object.freeze(
  Object.keys(SHAPE_RECIPES) as ArtRecipeId[],
);

/** The masks whose finish names the core's shape (and the effect icon's). */
const SHAPE_BY_FINISH: ReadonlySet<string> = new Set([
  'banner_pattern',
  'shield_pattern',
  'trim_layer_1',
  'trim_layer_2',
  'pot_pattern',
]);

/** The masks drawn in greys the game dyes or recolours, never in the colour asked. */
const FIXED_GREYS: ReadonlySet<string> = new Set([
  'banner_pattern',
  'shield_pattern',
  'trim_layer_1',
  'trim_layer_2',
]);

/** The shape recipe of `recipe`, or `undefined` when the core draws it as a face or not at all. */
function shapeRecipe(recipe: string): ShapeRecipe | undefined {
  return Object.hasOwn(SHAPE_RECIPES, recipe) ? SHAPE_RECIPES[recipe as ArtRecipeId] : undefined;
}

/** Whether the core draws `recipe` as a shape (in `finish`, when one is given). */
export function blockloomDrawsShape(recipe: string, finish?: string): boolean {
  const entry = shapeRecipe(recipe);
  if (entry === undefined) return false;
  return finish === undefined || entry.finishes === undefined || entry.finishes.includes(finish);
}

/** The core's family that draws `recipe`, or `undefined` when it is not a shape. */
export function blockloomShapeKind(recipe: string): BlockloomShapeKind | undefined {
  return shapeRecipe(recipe)?.kind;
}

/** Whether the picture of `recipe` keeps fixed greys (banner, shield and trim masks). */
export function keepsFixedGreys(recipe: string): boolean {
  return FIXED_GREYS.has(recipe);
}

/** A look as a shape takes it. */
export interface ShapeLook {
  readonly recipe: string;
  readonly colour: Rgb;
  /** The second colour (a spawn egg's spots, a crop's fruit, the villager clothes' hem). */
  readonly accent?: Rgb | undefined;
  readonly finish?: string | undefined;
  readonly seed?: number | undefined;
  /** A Draw dialog variant's knobs: the seed, hue and contrast are used. */
  readonly knobs?: BlockloomKnobs | undefined;
}

/** What is called: the core's function and its options, JSON only (a note keeps it). */
export interface ShapeCall {
  readonly kind: BlockloomShapeKind;
  /** The options passed to the core (`generate`, `generateSkin` or `generateMask`). */
  readonly options: Readonly<Record<string, unknown>>;
}

const hexOf = (colour: Rgb): string =>
  `#${colour.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** A colour in HSL (hue in degrees, saturation and lightness 0 to 1). */
function hslOf(colour: Rgb): [number, number, number] {
  const [r, g, b] = colour.map((channel) => channel / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function rgbOfHsl(hue: number, sat: number, light: number): Rgb {
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const h = (((hue % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const [r, g, b] =
    h < 1
      ? [c, x, 0]
      : h < 2
        ? [x, c, 0]
        : h < 3
          ? [0, c, x]
          : h < 4
            ? [0, x, c]
            : h < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = light - c / 2;
  return [r, g, b].map((channel) => Math.round((channel + m) * 255)) as unknown as Rgb;
}

/** The core's own contrast, around which a variant's contrast lightens or darkens a colour. */
const CORE_CONTRAST = 55;

/**
 * `colour` under a variant's knobs: its hue turned by the hue knob and its lightness moved by a
 * quarter of the contrast knob's distance from the core's own (55), kept inside 0.08 to 0.92.
 * Without knobs, or with the look's own (hue 0, contrast 55), the colour as it is.
 */
export function knobColour(colour: Rgb, knobs: BlockloomKnobs | undefined): Rgb {
  if (knobs === undefined) return colour;
  const lift = (knobs.contrast - CORE_CONTRAST) / 250;
  if (knobs.hue === 0 && lift === 0) return colour;
  const [h, s, l] = hslOf(colour);
  return rgbOfHsl(h + knobs.hue, s, Math.min(0.92, Math.max(0.08, clamp01(l + lift))));
}

/** The core's seed of a look: MSM's seed (or the knobs' seed) plus one, as for a face. */
function coreSeed(look: ShapeLook): number {
  return ((Math.trunc(look.knobs?.seed ?? look.seed ?? 0) >>> 0) % 999_999_999) + 1;
}

/** The trim key greys, dark to light, as the core takes them: MSM's own key (`recipes.ts`). */
export function trimKeyGreys(): string[] {
  return trimKeyColours(TRIM_KEY_GREY).map(hexOf).reverse();
}

/**
 * The core call of a look, or `undefined` when the core does not draw its recipe (or not in its
 * finish). Pure: the same look always gives the same call.
 */
export function shapeCall(look: ShapeLook): ShapeCall | undefined {
  const entry = shapeRecipe(look.recipe);
  if (entry === undefined || !blockloomDrawsShape(look.recipe, look.finish)) return undefined;
  const seed = coreSeed(look);
  const colour = hexOf(knobColour(look.colour, look.knobs));
  const accent = look.accent === undefined ? undefined : hexOf(knobColour(look.accent, look.knobs));
  const second = accent === undefined ? {} : { secondColor: accent };
  switch (entry.kind) {
    case 'item':
      return {
        kind: 'item',
        options: { kind: 'item', shape: entry.shape, colour, ...second, seed, size: 16 },
      };
    case 'plant':
      return {
        kind: 'plant',
        options: { kind: 'plant', shape: entry.shape, colour, ...second, seed, size: 16 },
      };
    case 'skin':
      return {
        kind: 'skin',
        options: {
          layout: entry.shape,
          colour,
          ...(accent === undefined ? {} : { accent }),
          seed,
        },
      };
    case 'mask': {
      const target = entry.shape as MaskTarget;
      const shape = SHAPE_BY_FINISH.has(look.recipe) ? look.finish : undefined;
      const options: Record<string, unknown> = {
        target,
        ...(shape === undefined ? {} : { shape }),
      };
      if (target === 'banner_pattern' || target === 'shield_pattern') {
        // The grey the flows ask and the game dyes (ADR 0141 D6), whatever the colour.
        options.grey = hexOf(PATTERN_MASK_GREY);
      } else if (target === 'trim_layer_1' || target === 'trim_layer_2') {
        // Only the shades of MSM's trim key, which the game recolours with the material's.
        options.greys = trimKeyGreys();
      } else {
        options.colour = colour;
        if (accent !== undefined) options.accent = accent;
      }
      return { kind: 'mask', options: { ...options, seed } };
    }
    case 'icon':
      return {
        kind: 'icon',
        options: {
          kind: 'icon',
          ...(look.finish === undefined ? {} : { shape: look.finish }),
          colour,
        },
      };
    case 'particle':
      return {
        kind: 'particle',
        options: { kind: 'particle', shape: entry.shape, colour, frames: 4, seed },
      };
  }
}

/** A shape drawn by the core: its pixels (frames one under the other) and sizes. */
export interface ShapeDrawing {
  readonly data: Uint8Array;
  /** One frame's width and height. */
  readonly width: number;
  readonly height: number;
  readonly frames: number;
  /** The engine version of the family that drew it. */
  readonly version: string;
}

/** The core call drawn: `generate`, `generateSkin` or `generateMask` with its options. */
export function drawShapeCall(call: ShapeCall): ShapeDrawing {
  // The options are the core's own, as `shapeCall` made them (or a note kept them).
  const options = call.options as never;
  const core = blockloomCore();
  const drawn =
    call.kind === 'skin'
      ? core.generateSkin(options)
      : call.kind === 'mask'
        ? core.generateMask(options)
        : core.generate(options as Parameters<typeof core.generate>[0]);
  const frames = 'frames' in drawn && typeof drawn.frames === 'number' ? drawn.frames : 1;
  return {
    data: new Uint8Array(drawn.rgba.buffer, drawn.rgba.byteOffset, drawn.rgba.byteLength),
    width: drawn.width,
    height: drawn.height / frames,
    frames,
    version: drawn.version,
  };
}

/** The painting scene MSM asks for (the Painting flow's landscape, ADR 0044 D6). */
export const BLOCKLOOM_PAINTING_SCENE: PaintingScene = 'landscape';

/**
 * A painting of `width` by `height` blocks (1 to 4 each, 16 pixels a block) drawn by the core's
 * painting engine in the colours of `colour` (a six-shade ramp, darkest first, replaces the
 * scene's own), or `undefined` for a size the core does not draw. Its pixels, row-major RGBA.
 */
export function blockloomPaintingPixels(
  width: number,
  height: number,
  colour: Rgb,
  seed = 0,
): Uint8Array | undefined {
  const fits = (blocks: number): boolean => Number.isInteger(blocks) && blocks >= 1 && blocks <= 4;
  if (!fits(width) || !fits(height)) return undefined;
  // Working out kinds draws nothing (B954): a clear picture of the size stands in.
  if (isProbing()) return new Uint8Array(width * 16 * height * 16 * 4);
  const palette = generateRamp(colour, { count: 6 }).map(hexOf);
  const drawn = blockloomCore().generatePainting({
    width: width * 16,
    height: height * 16,
    scene: BLOCKLOOM_PAINTING_SCENE,
    palette,
    seed: ((Math.trunc(seed) >>> 0) % 999_999_999) + 1,
  });
  return new Uint8Array(drawn.rgba.buffer, drawn.rgba.byteOffset, drawn.rgba.byteLength);
}
