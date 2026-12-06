/**
 * Blockloom's block pictures (ADR 0135; the only drawer since ADR 0141): which recipes Blockloom
 * draws and how an MSM look (recipe, colour, detail, seed, description) becomes a request to
 * `@blockloom/core`.
 *
 * `@blockloom/core` is the texture engine of Blockloom (https://github.com/MEZTKING/blockloom,
 * MIT Licence, Copyright (c) 2026 Lelouch), vendored unchanged in `vendor/blockloom-core/` at the
 * tag `core-v1.17.0`. This file only adapts MSM's looks to it; MSM encodes the PNGs itself.
 * Since core 1.17.0 (B950 with B966) Blockloom also draws items, plants, worn layers, masks, the
 * effect icon and particles (`shapes.ts`); this file dispatches a look to the face or the shape
 * and writes and reads the notes of both.
 *
 * @packageDocumentation
 */

import type {
  FaceVariant,
  Finish,
  GenerateOptions,
  MaterialRecipe,
  ParsedPrompt,
  PromptColor,
  ResolvedRecipe,
} from '@blockloom/core';
import type { Rgb } from '../../assets/png';
import { colourDistance } from '../colour';
import { ART_RECIPE_IDS, type ArtDetail, type ArtRecipeId } from '../info';
import { applyPalette, normalisePalette } from '../taste/palette';
import type { ArtKnobs, ArtPalette, BlockloomKnobs } from '../taste/types';
import { blockloomCore } from './core';
import {
  type BlockloomShapeKind,
  blockloomDrawsShape,
  drawShapeCall,
  keepsFixedGreys,
  MOB_SKIN_RECIPE,
  type MobSkinLayout,
  mobSkinCall,
  type ShapeCall,
  shapeCall,
} from './shapes';

/**
 * The engine versions of the vendored `@blockloom/core` 1.17.0 (block, item art, skin, mask
 * and icon), written out so that a picture cache key needs no core (B954, the core is fetched
 * on first use in the app); `art-blockloom.test.ts` pins them to the core's own exports, so a
 * re-vendored core that changes one fails there until it is updated here.
 */
export const BLOCKLOOM_ENGINE_VERSIONS: Readonly<{
  block: string;
  itemArt: string;
  skin: string;
  mask: string;
  icon: string;
}> = Object.freeze({
  block: '2.0.0',
  itemArt: '1.2.0',
  skin: '1.0.0',
  mask: '1.0.0',
  icon: '1.0.0',
});

/**
 * The block engine version of the vendored `@blockloom/core`: the same inputs draw the same
 * pixels.
 */
export const BLOCKLOOM_ENGINE_VERSION: string = BLOCKLOOM_ENGINE_VERSIONS.block;

/**
 * The part of a picture cache key that names who draws (ADR 0141 D8): `blockloom@<block engine
 * version>`, and since core 1.17.0 the item, skin, mask and icon engines' versions after a `+`
 * each, so a cached picture is redrawn when any engine that draws a slot changes.
 */
export function blockPictureCacheKey(): string {
  const { block, itemArt, skin, mask, icon } = BLOCKLOOM_ENGINE_VERSIONS;
  return `blockloom@${block}+item${itemArt}+skin${skin}+mask${mask}+icon${icon}`;
}

/** How a recipe is drawn in the Blockloom style. */
interface BlockloomRecipe {
  readonly material: string;
  readonly face: 'side' | 'top' | 'bottom';
  /** A shaped face drawn from the material's ramp (core 1.13.0, U14): a door, a pillar. */
  readonly variant?: FaceVariant;
  /** One step smoother than the detail asks (the plain block). */
  readonly smoother?: true;
  /** The colour picks the ore (the nearest vein colour), in stone or in deepslate (U3). */
  readonly ore?: 'stone' | 'deepslate';
  /**
   * The colour picks the nearest of Blockloom's metal blocks and tints it (a storage block,
   * ADR 0141 D4); a grey picks the nearer of iron and netherite and keeps its colours.
   */
  readonly storage?: true;
  /** The lightest the tint may make the face (HSL lightness, 0 to 1): pale colours go flat. */
  readonly lightest?: number;
  /** The core's grain for this face when no knobs say otherwise (its default is 58). */
  readonly grain?: number;
  /** The core's contrast for this face when no knobs say otherwise (its default is 55). */
  readonly contrast?: number;
  /** The recipe's finishes Blockloom draws; any other finish is not Blockloom's. */
  readonly finishes?: readonly string[];
}

/**
 * The block faces Blockloom draws (ADR 0135 D3, ADR 0141 D4, B950); the other slots it draws
 * are in `shapes.ts`. Measured by the picture quality report (ADR 0140 D9) at B945:
 * - `leaves` draws the opaque `leaves` material: `leaves_cutout` cut one stray shape out of
 *   the face, not a leafy one.
 * - `bark` and `log_top` hold a tint at lightness 0.55 at most (a pale tint flattened the log
 *   side to three shades of almost one lightness) and the bark is drawn with grain 80 (four
 *   shades in place of three).
 * - `grass_top` holds a tint at lightness 0.63 at most, with contrast 60 so a pale top keeps
 *   its spread; `grass_side` takes the same tint, which since core 1.6.0 colours only its grass
 *   fringe (U19), so the top and its side match.
 * - `block` (the storage block, finishes gem and metal) draws the nearest metal block, tinted.
 * - `deepslate_ore` draws the core's deepslate ore nearest the colour (core 1.6.0, U3).
 * - The shaped faces of core 1.13.0 (U14): polished stone and stone brick pillars, the stripped
 *   log, doors and trapdoors of oak planks, a cobblestone furnace front and an obsidian portal
 *   and portal frame, each from its material's ramp, so they take the colour as the others do.
 */
const BLOCKLOOM_RECIPES: Readonly<Partial<Record<ArtRecipeId, BlockloomRecipe>>> = Object.freeze({
  plain: { material: 'stone', face: 'side', smoother: true },
  stone: { material: 'stone', face: 'side' },
  cobblestone: { material: 'cobblestone', face: 'side' },
  bricks: { material: 'bricks', face: 'side' },
  ore: { material: 'gold_ore', face: 'side', ore: 'stone' },
  deepslate_ore: { material: 'deepslate_gold_ore', face: 'side', ore: 'deepslate' },
  block: { material: 'iron_block', face: 'side', storage: true, finishes: ['gem', 'metal'] },
  dirt: { material: 'dirt', face: 'side' },
  grass_top: { material: 'grass_block', face: 'top', lightest: 0.63, contrast: 60 },
  grass_side: { material: 'grass_block', face: 'side', lightest: 0.63 },
  sand: { material: 'sand', face: 'side' },
  gravel: { material: 'gravel', face: 'side' },
  planks: { material: 'oak_planks', face: 'side' },
  bark: { material: 'oak_log', face: 'side', lightest: 0.55, grain: 80 },
  log_top: { material: 'oak_log', face: 'top', lightest: 0.55 },
  leaves: { material: 'leaves', face: 'side' },
  polished_stone: { material: 'stone', face: 'side', variant: 'polished' },
  pillar_side: { material: 'stone_bricks', face: 'side', variant: 'pillar_side' },
  pillar_top: { material: 'stone_bricks', face: 'top', variant: 'pillar_top' },
  block_front: { material: 'cobblestone', face: 'side', variant: 'block_front' },
  stripped_log: { material: 'oak_log', face: 'side', variant: 'stripped_side' },
  stripped_log_top: { material: 'oak_log', face: 'top', variant: 'stripped_top' },
  door_top: { material: 'oak_planks', face: 'side', variant: 'door_top' },
  door_bottom: { material: 'oak_planks', face: 'side', variant: 'door_bottom' },
  trapdoor: { material: 'oak_planks', face: 'side', variant: 'trapdoor' },
  portal: { material: 'obsidian', face: 'side', variant: 'portal' },
  portal_frame: { material: 'obsidian', face: 'side', variant: 'portal_frame' },
});

/** Whether Blockloom draws `recipe` as a material face (in `finish`, when one is given). */
function drawsFace(recipe: string, finish?: string): boolean {
  if (!Object.hasOwn(BLOCKLOOM_RECIPES, recipe)) return false;
  const finishes = BLOCKLOOM_RECIPES[recipe as ArtRecipeId]?.finishes;
  return finish === undefined || finishes === undefined || finishes.includes(finish);
}

/**
 * Whether `recipe` is a block face Blockloom draws from a material (it reads **Describe it**,
 * effects and the core's finish); the rest of its slots are items, sprites, layers and masks.
 */
export function blockloomDrawsFace(recipe: string): boolean {
  return drawsFace(recipe);
}

/** The recipes Blockloom draws, faces and shapes, in the table's order (`ART_RECIPE_IDS`). */
export const BLOCKLOOM_RECIPE_IDS: readonly ArtRecipeId[] = Object.freeze(
  ART_RECIPE_IDS.filter((id) => drawsFace(id) || blockloomDrawsShape(id)),
);

/**
 * Whether Blockloom draws `recipe` (else the recipe's placeholder stands in, ADR 0141); with a
 * `finish`, whether it draws the recipe in that finish (a rough storage block, a strand's tip
 * or a chest boat it does not).
 */
export function blockloomDraws(recipe: string, finish?: string): boolean {
  return drawsFace(recipe, finish) || blockloomDrawsShape(recipe, finish);
}

/** Blockloom's materials (96 in core 1.17.0), as `listMaterials` gives them. */
export function blockloomMaterials(): MaterialRecipe[] {
  return blockloomCore().listMaterials();
}

/** A description read by Blockloom's parser: the material, effects and colour it names. */
export function parseBlockDescription(text: string): ParsedPrompt {
  return blockloomCore().parsePrompt(text);
}

const FINISH_OF_DETAIL: Readonly<Record<ArtDetail, Finish>> = Object.freeze({
  smooth: 'smooth',
  normal: 'balanced',
  rough: 'rugged',
});

const SMOOTHER: Readonly<Record<Finish, Finish>> = Object.freeze({
  rugged: 'balanced',
  balanced: 'smooth',
  smooth: 'smooth',
});

/** A colour as Blockloom's HSL: hue in degrees, saturation and lightness 0 to 1. */
function hsl(colour: Rgb): { h: number; s: number; l: number } {
  const [r, g, b] = colour.map((channel) => channel / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

const rgbOfHex = (value: string): Rgb => [
  Number.parseInt(value.slice(1, 3), 16),
  Number.parseInt(value.slice(3, 5), 16),
  Number.parseInt(value.slice(5, 7), 16),
];

/** Below this saturation a colour is a grey: the material keeps its own colours. */
const GREY_SATURATION = 0.12;

/**
 * The look's colour as Blockloom's `promptColor` over `material`: its hue and saturation, and
 * its lightness as a shift from the material's; `undefined` for a grey (Blockloom lifts every
 * tint to a saturation of at least 0.24, so a grey would turn red).
 */
export function colourTint(colour: Rgb, material: string): PromptColor | undefined {
  const own = hsl(colour);
  if (own.s < GREY_SATURATION) return undefined;
  const base = hsl(rgbOfHex(blockloomCore().getMaterial(material).base));
  return { hue: own.h, sat: own.s, light: own.l - base.l };
}

let materialsByType: {
  ores: MaterialRecipe[];
  metals: MaterialRecipe[];
  greyMetals: MaterialRecipe[];
} | null = null;

/** The core's ores, metal blocks and grey metal blocks (iron and netherite), read once. */
function materialsOfType(): {
  ores: MaterialRecipe[];
  metals: MaterialRecipe[];
  greyMetals: MaterialRecipe[];
} {
  if (materialsByType === null) {
    const all = blockloomCore().listMaterials();
    const metals = all.filter((entry) => entry.type === 'metal');
    materialsByType = {
      ores: all.filter((entry) => entry.type === 'ore'),
      metals,
      // The metal blocks without a colour of their own, for a grey.
      greyMetals: metals.filter((entry) => hsl(rgbOfHex(entry.base)).s < GREY_SATURATION),
    };
  }
  return materialsByType;
}

/**
 * The ore whose vein colour is nearest `colour`: its veins and shape draw the ore; in stone, or
 * with `host` `deepslate` among the core's deepslate ores (core 1.6.0, U3).
 */
export function nearestOre(colour: Rgb, host: 'stone' | 'deepslate' = 'stone'): string {
  let best = host === 'deepslate' ? 'deepslate_gold_ore' : 'gold_ore';
  let distance = Number.POSITIVE_INFINITY;
  for (const entry of materialsOfType().ores) {
    if ((entry.host === 'deepslate') !== (host === 'deepslate')) continue;
    const d = colourDistance(colour, rgbOfHex(entry.accent ?? '#b8e264'));
    if (d < distance) {
      distance = d;
      best = entry.id;
    }
  }
  return best;
}

/**
 * The metal block whose colour is nearest `colour` (ADR 0141 D4): a grey picks the nearer of
 * the grey ones (iron, netherite), so a grey storage block never turns blue.
 */
export function nearestStorageBlock(colour: Rgb): string {
  const grey = hsl(colour).s < GREY_SATURATION;
  let best = 'iron_block';
  let distance = Number.POSITIVE_INFINITY;
  const { metals, greyMetals } = materialsOfType();
  for (const entry of grey ? greyMetals : metals) {
    const d = colourDistance(colour, rgbOfHex(entry.base));
    if (d < distance) {
      distance = d;
      best = entry.id;
    }
  }
  return best;
}

/** The look's colour as a tint of `material`, no lighter than `lightest` (HSL lightness). */
function tintOf(
  colour: Rgb,
  material: string,
  lightest: number | undefined,
): PromptColor | undefined {
  const tint = colourTint(colour, material);
  if (tint === undefined || lightest === undefined) return tint;
  const base = hsl(rgbOfHex(blockloomCore().getMaterial(material).base)).l;
  return { ...tint, light: Math.min(base + (tint.light ?? 0), lightest) - base };
}

/** A look as the Blockloom style takes it. */
export interface BlockloomLook {
  readonly recipe: string;
  readonly colour: Rgb;
  /** The second colour, for the slots that take one (items, plants, the villager clothes). */
  readonly accent?: Rgb | undefined;
  readonly detail?: ArtDetail | undefined;
  /** One of the recipe's finishes; a finish Blockloom does not draw gives no options. */
  readonly finish?: string | undefined;
  readonly seed?: number | undefined;
  /** Words such as "mossy cobblestone with cyan crystals" (ADR 0135 D4). */
  readonly description?: string | undefined;
  /**
   * The knobs of a Draw dialog variant (ADR 0140 D2): Blockloom knobs replace the seed and are
   * passed to the core over what the look gives.
   */
  readonly knobs?: ArtKnobs | undefined;
  /**
   * Match my picture's colours (ADR 0140 D6): mapped onto a face after the core; items and
   * plants are drawn in them by the core (B955), other shapes have them mapped after.
   */
  readonly palette?: ArtPalette | undefined;
  /**
   * How far the colour moves the drawing's own (`@blockloom/core` `tintStrength`, 0 to 1; B955):
   * a face passes it to the core, a shape moves its colour that far from its own. None: all the
   * way, as before.
   */
  readonly tintStrength?: number | undefined;
  /**
   * How deep the shading is (`@blockloom/core` `depth`, 0 to 3, 1 the finish's own; B955): a
   * face passes it to the core, a shape spreads its colours that much. None: as before.
   */
  readonly depth?: number | undefined;
}

/** The look's Blockloom knobs, or `undefined` when it has none. */
function blockloomKnobsOf(look: BlockloomLook): BlockloomKnobs | undefined {
  return look.knobs?.engine === 'blockloom' ? look.knobs : undefined;
}

/** The look's palette, cleaned, or `undefined` when it has no colour. */
function paletteOf(look: BlockloomLook): ArtPalette | undefined {
  if (look.palette === undefined) return undefined;
  const palette = normalisePalette(look.palette);
  return palette.length === 0 ? undefined : palette;
}

/**
 * The `@blockloom/core` options of a block face look, or `undefined` when Blockloom does not
 * draw its recipe as a material face (an item or a mask is {@link blockloomShapeCall}'s). The
 * recipe names the material and face; the colour tints it (an ore's colour picks
 * the ore); the detail picks the finish; MSM's seed `s` is Blockloom's `s + 1`. A description
 * is passed as the prompt: a material it names replaces the recipe's with its own colours, its
 * effects are added, and its colour word tints the block or colours the effects. Blockloom
 * knobs (ADR 0140 D2) replace the seed and set the finish, grain, contrast, hue, effects and
 * effect colour over all of that.
 */
export function blockloomOptions(look: BlockloomLook): GenerateOptions | undefined {
  const options = withDepthAndTint(lookOptions(look), look);
  const knobs = blockloomKnobsOf(look);
  if (options === undefined || knobs === undefined) return options;
  // ADR 0140 D2: the knobs go where the core reads them first; inside a recipe object its own
  // fields win over the top-level ones (a deepslate ore's effects would otherwise be ignored).
  // A grass side's fringe takes the look's colour by the hue knob (B945): the knobs' hue does
  // not turn it, so a note's knobs given back as a look's knobs draw the same picture.
  const recipe = options.recipe;
  const ownHue = typeof recipe === 'object' && 'hue' in recipe ? recipe.hue : undefined;
  const fields = {
    finish: knobs.finish,
    grain: knobs.grain,
    contrast: knobs.contrast,
    hue: ownHue ?? knobs.hue,
    modifiers: [...knobs.modifiers],
    ...(knobs.accent === undefined ? {} : { accent: knobs.accent }),
  };
  return typeof recipe === 'object'
    ? { ...options, recipe: { ...recipe, ...fields } }
    : { ...options, ...fields };
}

/**
 * `options` with the look's `tintStrength` (0 to 1) and `depth` (0 to 3) for the core (B955),
 * each only when the look gives it, so a plain look's options are as before.
 */
function withDepthAndTint(
  options: GenerateOptions | undefined,
  look: BlockloomLook,
): GenerateOptions | undefined {
  if (options === undefined) return undefined;
  const tintStrength = finiteIn(look.tintStrength, 0, 1);
  const depth = finiteIn(look.depth, 0, 3);
  if (tintStrength === undefined && depth === undefined) return options;
  return {
    ...options,
    ...(tintStrength === undefined ? {} : { tintStrength }),
    ...(depth === undefined ? {} : { depth }),
  };
}

/** `value` held to `low` to `high`, or `undefined` for none or a number that is not finite. */
function finiteIn(value: number | undefined, low: number, high: number): number | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  return Math.min(high, Math.max(low, value));
}

/** {@link blockloomOptions} without the knobs: the look as ADR 0135 draws it. */
function lookOptions(look: BlockloomLook): GenerateOptions | undefined {
  if (!drawsFace(look.recipe, look.finish)) return undefined;
  const recipe = BLOCKLOOM_RECIPES[look.recipe as ArtRecipeId];
  if (recipe === undefined) return undefined;
  const prompt = look.description?.trim() ?? '';
  const words = prompt === '' ? undefined : blockloomCore().parsePrompt(prompt);
  const finish = FINISH_OF_DETAIL[look.detail ?? 'normal'] ?? 'balanced';
  const seed =
    ((Math.trunc(blockloomKnobsOf(look)?.seed ?? look.seed ?? 0) >>> 0) % 999_999_999) + 1;
  const common = {
    seed,
    size: 16,
    face: recipe.face,
    finish: recipe.smoother === true ? SMOOTHER[finish] : finish,
    ...(recipe.variant === undefined ? {} : { variant: recipe.variant }),
    ...(recipe.grain === undefined ? {} : { grain: recipe.grain }),
    ...(recipe.contrast === undefined ? {} : { contrast: recipe.contrast }),
  };
  if (words?.materialId != null) return { ...common, prompt };
  // A colour word in the words tints the block in place of the look's colour.
  const ownColour = !(words?.color != null && !words.colorAsAccent);
  let materialId = recipe.material;
  let promptColor: PromptColor | undefined;
  if (recipe.ore !== undefined) materialId = nearestOre(look.colour, recipe.ore);
  else {
    if (recipe.storage === true) materialId = nearestStorageBlock(look.colour);
    if (ownColour) promptColor = tintOf(look.colour, materialId, recipe.lightest);
  }
  return {
    ...common,
    ...(prompt === '' ? {} : { prompt }),
    recipe: {
      materialId,
      ...(promptColor === undefined ? {} : { promptColor }),
    },
  };
}

/**
 * The core call of a look Blockloom draws as an item, plant, layer, mask, icon or particle
 * (`shapes.ts`), with its Blockloom knobs, or `undefined` for any other look.
 */
export function blockloomShapeCall(look: BlockloomLook): ShapeCall | undefined {
  const palette = paletteOf(look);
  return shapeCall({
    recipe: look.recipe,
    colour: look.colour,
    accent: look.accent,
    finish: look.finish,
    seed: look.seed,
    knobs: blockloomKnobsOf(look),
    ...(palette === undefined || keepsFixedGreys(look.recipe) ? {} : { palette }),
    ...(look.tintStrength === undefined ? {} : { tintStrength: look.tintStrength }),
    ...(look.depth === undefined ? {} : { depth: look.depth }),
  });
}

/** What a drawing of Blockloom shares, whatever drew it. */
interface DrawingBase {
  /** RGBA pixels, frames one under the other. */
  readonly data: Uint8Array;
  /** One frame's width and height in pixels. */
  readonly width: number;
  readonly height: number;
  /** The number of frames (4 for a particle, else 1). */
  readonly frames: number;
  /** The palette mapped onto it after the core (ADR 0140 D6), when the look had one. */
  readonly palette?: ArtPalette | undefined;
  /**
   * Whether the look carried Blockloom knobs (ADR 0140 D2), or its recipe drew with a grain,
   * contrast or hue of its own (B945): its note records the knobs.
   */
  readonly knobbed?: true | undefined;
}

/** A block face drawn by Blockloom: its pixels and the recipe the core resolved. */
export interface BlockloomFaceDrawing extends DrawingBase {
  readonly kind: 'face';
  readonly recipe: ResolvedRecipe;
}

/** An item, plant, layer, mask, icon or particle drawn by Blockloom, with the call it took. */
export interface BlockloomShapeDrawing extends DrawingBase {
  readonly kind: BlockloomShapeKind;
  /** MSM's recipe id. */
  readonly msmRecipe: string;
  readonly call: ShapeCall;
  /** The engine version of the core's family that drew it. */
  readonly version: string;
}

/** A picture drawn by Blockloom: a block face or a shape. */
export type BlockloomDrawing = BlockloomFaceDrawing | BlockloomShapeDrawing;

/**
 * A look drawn by `@blockloom/core` at its slot's size, or `undefined` (not a Blockloom recipe,
 * or not in its finish). A look with a palette has the core's shades mapped onto it by
 * lightness, alpha kept (ADR 0140 D6), except the banner, shield and trim masks, whose greys
 * the game reads.
 */
export function blockloomDrawing(look: BlockloomLook): BlockloomDrawing | undefined {
  return blockloomFaceDrawing(look) ?? shapeDrawing(look);
}

/** {@link blockloomDrawing} of a block face only: `undefined` for any other look. */
export function blockloomFaceDrawing(look: BlockloomLook): BlockloomFaceDrawing | undefined {
  const options = blockloomOptions(look);
  if (options === undefined) return undefined;
  return drawnWith(options, paletteOf(look), blockloomKnobsOf(look) !== undefined);
}

function shapeDrawing(look: BlockloomLook): BlockloomShapeDrawing | undefined {
  const call = blockloomShapeCall(look);
  if (call === undefined) return undefined;
  return drawnShape(look.recipe, call, paletteOf(look), blockloomKnobsOf(look) !== undefined);
}

function drawnShape(
  recipe: string,
  call: ShapeCall,
  palette: ArtPalette | undefined,
  knobbed: boolean,
): BlockloomShapeDrawing {
  const drawn = drawShapeCall(call);
  const used = palette !== undefined && !keepsFixedGreys(recipe);
  // Since B955 the call carries the palette (the core's own for items and plants, MSM's mapping
  // after the core for the rest); a note of B950 has it only beside the call, so it is mapped here.
  const inCall = 'palette' in call.options || 'msmPalette' in call.options;
  return {
    kind: call.kind,
    msmRecipe: recipe,
    call,
    version: drawn.version,
    data: used && !inCall ? applyPalette(drawn.data, palette) : drawn.data,
    width: drawn.width,
    height: drawn.height,
    frames: drawn.frames,
    ...(used ? { palette } : {}),
    ...(knobbed ? { knobbed: true as const } : {}),
  };
}

/**
 * A mob skin drawn by Blockloom (B955) on a model's layout ({@link mobSkinCall}), with its call
 * and, for a look of the taste loop, its knobs and palette; its note is a shape's
 * ({@link blockloomShapeNote}) with the recipe `mob_skin`.
 */
export function blockloomMobSkinDrawing(
  look: Omit<BlockloomLook, 'recipe' | 'detail' | 'description'> & {
    readonly layout: MobSkinLayout;
  },
): BlockloomShapeDrawing {
  const knobs = blockloomKnobsOf({ ...look, recipe: MOB_SKIN_RECIPE });
  const palette = paletteOf({ ...look, recipe: MOB_SKIN_RECIPE });
  const call = mobSkinCall({
    layout: look.layout,
    colour: look.colour,
    accent: look.accent,
    finish: look.finish,
    seed: look.seed,
    knobs,
    ...(palette === undefined ? {} : { palette }),
    ...(look.tintStrength === undefined ? {} : { tintStrength: look.tintStrength }),
    ...(look.depth === undefined ? {} : { depth: look.depth }),
  });
  return drawnShape(MOB_SKIN_RECIPE, call, palette, knobs !== undefined);
}

/** The core's own grain and contrast, which a note without knobs is redrawn with. */
const CORE_GRAIN = 58;
const CORE_CONTRAST = 55;

/**
 * Whether a picture was drawn with a grain, contrast or hue other than the core's own (knobs,
 * or a recipe's own: the bark, the grass top and side, B945): its note then records the
 * knobs, so it redraws exactly.
 */
function ownKnobs(recipe: ResolvedRecipe): boolean {
  return recipe.grain !== CORE_GRAIN || recipe.contrast !== CORE_CONTRAST || recipe.hue !== 0;
}

function drawnWith(
  options: GenerateOptions,
  palette: ArtPalette | undefined,
  knobbed: boolean,
): BlockloomFaceDrawing {
  const drawn = blockloomCore().generate(options);
  const data = new Uint8Array(drawn.rgba.buffer, drawn.rgba.byteOffset, drawn.rgba.byteLength);
  return {
    kind: 'face',
    width: drawn.width,
    height: drawn.height / drawn.recipe.frames,
    frames: drawn.recipe.frames,
    data: palette === undefined ? data : applyPalette(data, palette),
    recipe: drawn.recipe,
    ...(palette === undefined ? {} : { palette }),
    ...(knobbed || ownKnobs(drawn.recipe) ? { knobbed: true as const } : {}),
  };
}

/**
 * The knobs a resolved recipe was drawn with, as {@link BlockloomKnobs}: MSM's seed (the core's
 * less one), the finish, grain, contrast, hue, the effects (sorted) and the effect colour.
 */
export function resolvedKnobs(recipe: ResolvedRecipe): BlockloomKnobs {
  return {
    engine: 'blockloom',
    seed: Math.max(0, recipe.seed - 1),
    finish: recipe.finish,
    grain: recipe.grain,
    contrast: recipe.contrast,
    hue: recipe.hue,
    modifiers: [...recipe.modifiers].sort(),
    ...(recipe.accent === null ? {} : { accent: recipe.accent }),
  };
}

/** What a {@link blockloomPictureNote} gains for a picture of the taste loop (ADR 0140 D7). */
export interface BlockloomNoteExtras {
  /** Record the knobs the picture was drawn with (the resolved ones, so it redraws exactly). */
  readonly knobs?: boolean | undefined;
  /** The palette mapped onto it. */
  readonly palette?: ArtPalette | undefined;
}

/** Characters outside printable ASCII as `\uXXXX`, so a note fits a PNG `tEXt` entry. */
export function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[^\x20-\x7e]/g,
    (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * What is stored with a Blockloom picture (ADR 0135 D8), as the PNG's `tEXt` entry
 * `blockloom`: the engine version, the words, the material, effects, seed, face and finish, so
 * the same picture can be drawn again. A picture drawn with knobs or a palette (ADR 0140 D7)
 * also records `knobs` (the finish, grain, contrast, hue, effects and effect colour the core
 * resolved) and `palette`; a plain look's note is as before. ASCII JSON (other characters escaped). Readers that do not
 * know a field ignore it.
 */
export function blockloomPictureNote(
  recipe: ResolvedRecipe,
  extras: BlockloomNoteExtras = {},
): string {
  const palette =
    extras.palette === undefined || extras.palette.length === 0 ? undefined : extras.palette;
  const note = {
    engineVersion: recipe.engineVersion,
    prompt: recipe.prompt,
    materialId: recipe.materialId,
    modifiers: recipe.modifiers,
    seed: recipe.seed,
    face: recipe.face,
    finish: recipe.finish,
    ...(recipe.promptColor === null ? {} : { promptColor: recipe.promptColor }),
    ...(recipe.variant === null || recipe.variant === undefined ? {} : { variant: recipe.variant }),
    ...(recipe.tintStrength === null || recipe.tintStrength === undefined
      ? {}
      : { tintStrength: recipe.tintStrength }),
    ...(recipe.depth === null || recipe.depth === undefined ? {} : { depth: recipe.depth }),
    ...(extras.knobs === true || palette !== undefined ? { knobs: resolvedKnobs(recipe) } : {}),
    ...(palette === undefined ? {} : { palette: [...palette] }),
  };
  return asciiJson(note);
}

/**
 * The note of a drawing: {@link blockloomPictureNote} with its knobs and palette for a face;
 * for a shape, {@link blockloomShapeNote}.
 */
export function blockloomDrawingNote(drawing: BlockloomDrawing): string {
  if (drawing.kind !== 'face') return blockloomShapeNote(drawing);
  return blockloomPictureNote(drawing.recipe, {
    knobs: drawing.knobbed === true,
    palette: drawing.palette,
  });
}

/**
 * What is stored with a shape drawn by Blockloom (B950), as the PNG's `tEXt` entry `blockloom`
 * like a face's: the family's engine version, the family (`kind`), MSM's recipe, the core call's
 * options (`call`, so the same picture is drawn again byte for byte), the core's seed, the colour
 * asked and, for a variant of the taste loop, its knobs and palette. ASCII JSON.
 */
export function blockloomShapeNote(drawing: BlockloomShapeDrawing): string {
  const options = drawing.call.options;
  const palette =
    drawing.palette === undefined || drawing.palette.length === 0 ? undefined : drawing.palette;
  const seed = typeof options.seed === 'number' ? options.seed : 1;
  const colour = typeof options.colour === 'string' ? options.colour : undefined;
  return asciiJson({
    engineVersion: drawing.version,
    kind: drawing.kind,
    recipe: drawing.msmRecipe,
    call: options,
    seed,
    ...(colour === undefined ? {} : { colour }),
    ...(drawing.knobbed === true || palette !== undefined ? { knobs: shapeKnobs(seed) } : {}),
    ...(palette === undefined ? {} : { palette: [...palette] }),
  });
}

/**
 * The knobs a shape's note records: its seed (MSM's), the rest the core's own; the colours the
 * knobs turned are in the call itself.
 */
function shapeKnobs(seed: number): BlockloomKnobs {
  return {
    engine: 'blockloom',
    seed: Math.max(0, seed - 1),
    finish: 'balanced',
    grain: CORE_GRAIN,
    contrast: CORE_CONTRAST,
    hue: 0,
    modifiers: [],
  };
}

/** A shape's `blockloom` note as {@link readBlockloomNote} reads it (B950). */
export interface BlockloomShapeNote {
  readonly engineVersion: string;
  readonly kind: BlockloomShapeKind;
  /** MSM's recipe id. */
  readonly recipe: string;
  /** The core call's options. */
  readonly call: Readonly<Record<string, unknown>>;
  /** The core's seed (MSM's seed plus one; 1 for an effect icon, which has none). */
  readonly seed: number;
  /** The colour asked (`#rrggbb`), when the call has one. */
  readonly colour?: string | undefined;
  readonly knobs?: BlockloomKnobs | undefined;
  readonly palette?: ArtPalette | undefined;
}

/** A block face's `blockloom` note as {@link readBlockloomNote} reads it. */
export interface BlockloomNote {
  readonly engineVersion: string;
  readonly prompt: string;
  readonly materialId: string;
  readonly modifiers: readonly string[];
  /** The core's seed (MSM's seed plus one). */
  readonly seed: number;
  readonly face: 'side' | 'top' | 'bottom';
  readonly finish: Finish;
  readonly promptColor?: PromptColor | undefined;
  /** The core's face variant (a door, a pillar, a portal: core 1.6.0, B950), when it has one. */
  readonly variant?: FaceVariant | undefined;
  /** The resolved knobs (ADR 0140 D7); absent in notes written before it and for plain looks. */
  readonly knobs?: BlockloomKnobs | undefined;
  readonly palette?: ArtPalette | undefined;
  /** The core's `tintStrength` and `depth` (B955), when the look gave them. */
  readonly tintStrength?: number | undefined;
  readonly depth?: number | undefined;
}

const FACES = ['side', 'top', 'bottom'];
const FINISHES_OF_CORE = ['rugged', 'balanced', 'smooth'];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const HEX_COLOUR = /^#[0-9a-f]{6}$/;

function readKnobs(value: unknown): BlockloomKnobs | undefined {
  if (!isRecord(value) || value.engine !== 'blockloom') return undefined;
  const { seed, finish, grain, contrast, hue, modifiers, accent } = value;
  if (!isNumber(seed) || !isNumber(grain) || !isNumber(contrast) || !isNumber(hue)) {
    return undefined;
  }
  if (typeof finish !== 'string' || !FINISHES_OF_CORE.includes(finish)) return undefined;
  if (!isStrings(modifiers)) return undefined;
  if (accent !== undefined && (typeof accent !== 'string' || !HEX_COLOUR.test(accent))) {
    return undefined;
  }
  return {
    engine: 'blockloom',
    seed,
    finish: finish as Finish,
    grain,
    contrast,
    hue,
    modifiers,
    ...(accent === undefined ? {} : { accent }),
  };
}

/** A note's palette: its `#rrggbb` colours, or `undefined` when it has none or a bad one. */
export function readNotePalette(value: unknown): ArtPalette | undefined {
  if (!isStrings(value) || value.length === 0) return undefined;
  return value.every((colour) => HEX_COLOUR.test(colour)) ? value : undefined;
}

const SHAPE_KINDS: readonly string[] = ['item', 'plant', 'skin', 'mask', 'icon', 'particle'];

/** A shape's note as data, or `undefined` when it is not one. */
function readShapeNote(value: Record<string, unknown>): BlockloomShapeNote | undefined {
  const { engineVersion, kind, recipe, call, seed, colour } = value;
  if (typeof engineVersion !== 'string' || typeof kind !== 'string') return undefined;
  if (!SHAPE_KINDS.includes(kind) || typeof recipe !== 'string' || !isRecord(call)) {
    return undefined;
  }
  if (!isNumber(seed)) return undefined;
  const knobs = readKnobs(value.knobs);
  const palette = readNotePalette(value.palette);
  return {
    engineVersion,
    kind: kind as BlockloomShapeKind,
    recipe,
    call,
    seed,
    ...(typeof colour === 'string' && HEX_COLOUR.test(colour) ? { colour } : {}),
    ...(knobs === undefined ? {} : { knobs }),
    ...(palette === undefined ? {} : { palette }),
  };
}

/** Whether a note is a shape's (an item, a mask...) rather than a block face's. */
export function isShapeNote(note: BlockloomNote | BlockloomShapeNote): note is BlockloomShapeNote {
  return 'kind' in note && 'call' in note;
}

/**
 * A `blockloom` note's text as data, or `undefined` when it is not one: a block face's note
 * (notes written before ADR 0140, without `knobs` or `palette`, too) or a shape's (B950).
 * Unknown fields are ignored.
 */
export function readBlockloomNote(text: string): BlockloomNote | BlockloomShapeNote | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  if (typeof value.kind === 'string' && 'call' in value) return readShapeNote(value);
  const { engineVersion, prompt, materialId, modifiers, seed, face, finish, promptColor } = value;
  if (typeof engineVersion !== 'string' || typeof prompt !== 'string') return undefined;
  if (typeof materialId !== 'string' || !isStrings(modifiers) || !isNumber(seed)) return undefined;
  if (typeof face !== 'string' || !FACES.includes(face)) return undefined;
  if (typeof finish !== 'string' || !FINISHES_OF_CORE.includes(finish)) return undefined;
  const colour =
    isRecord(promptColor) && isNumber(promptColor.hue) && isNumber(promptColor.sat)
      ? (promptColor as unknown as PromptColor)
      : undefined;
  const knobs = readKnobs(value.knobs);
  const palette = readNotePalette(value.palette);
  const variant =
    typeof value.variant === 'string' &&
    (blockloomCore().FACE_VARIANTS as readonly string[]).includes(value.variant)
      ? (value.variant as FaceVariant)
      : undefined;
  return {
    engineVersion,
    prompt,
    materialId,
    modifiers,
    seed,
    face: face as BlockloomNote['face'],
    finish: finish as Finish,
    ...(colour === undefined ? {} : { promptColor: colour }),
    ...(variant === undefined ? {} : { variant }),
    ...(isNumber(value.tintStrength) ? { tintStrength: value.tintStrength } : {}),
    ...(isNumber(value.depth) ? { depth: value.depth } : {}),
    ...(knobs === undefined ? {} : { knobs }),
    ...(palette === undefined ? {} : { palette }),
  };
}

/**
 * A picture drawn again from its `blockloom` note alone (ADR 0140 D7), 16 by 16. A note with
 * knobs redraws byte for byte; an older note redraws with the core's own grain, contrast and
 * hue (which MSM never changed before) and the effect colour its words or effects give (a
 * deepslate ore's colour, which the older note does not keep, is lost).
 */
export function blockloomRedraw(note: BlockloomNote | BlockloomShapeNote): BlockloomDrawing {
  if (isShapeNote(note)) {
    const palette = note.palette === undefined ? undefined : normalisePalette(note.palette);
    return drawnShape(
      note.recipe,
      { kind: note.kind, options: note.call },
      palette === undefined || palette.length === 0 ? undefined : palette,
      note.knobs !== undefined,
    );
  }
  const knobs = note.knobs;
  const options: GenerateOptions = {
    ...(note.prompt === '' ? {} : { prompt: note.prompt }),
    seed: note.seed,
    size: 16,
    face: note.face,
    finish: note.finish,
    ...(note.variant === undefined ? {} : { variant: note.variant }),
    ...(note.tintStrength === undefined ? {} : { tintStrength: note.tintStrength }),
    ...(note.depth === undefined ? {} : { depth: note.depth }),
    recipe: {
      materialId: note.materialId,
      modifiers: [...note.modifiers],
      ...(note.promptColor === undefined ? {} : { promptColor: { ...note.promptColor } }),
      ...(knobs === undefined
        ? {}
        : {
            grain: knobs.grain,
            contrast: knobs.contrast,
            hue: knobs.hue,
            ...(knobs.accent === undefined ? {} : { accent: knobs.accent }),
          }),
    },
  };
  const palette = note.palette === undefined ? undefined : normalisePalette(note.palette);
  return drawnWith(
    options,
    palette === undefined || palette.length === 0 ? undefined : palette,
    knobs !== undefined,
  );
}
