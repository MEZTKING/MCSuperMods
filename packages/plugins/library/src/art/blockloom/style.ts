/**
 * Blockloom's block pictures (ADR 0135; the only drawer since ADR 0141): which recipes Blockloom
 * draws and how an MSM look (recipe, colour, detail, seed, description) becomes a request to
 * `@blockloom/core`. The block picture style functions remain as no-ops until the setting goes
 * (B964).
 *
 * `@blockloom/core` is the texture engine of Blockloom (https://github.com/MEZTKING/blockloom,
 * MIT Licence, Copyright (c) 2026 Lelouch), vendored unchanged in `vendor/blockloom-core/` at the
 * tag `core-v1.1.0`. This file only adapts MSM's looks to it; MSM encodes the PNGs itself.
 *
 * @packageDocumentation
 */

import {
  ENGINE_VERSION,
  type Finish,
  type GenerateOptions,
  generate,
  getMaterial,
  listMaterials,
  type MaterialRecipe,
  type ParsedPrompt,
  type PromptColor,
  parsePrompt,
  type ResolvedRecipe,
} from '@blockloom/core';
import type { Rgb } from '../../assets/png';
import { colourDistance } from '../colour';
import type { ArtDetail, ArtRecipeId } from '../info';
import { applyPalette, normalisePalette } from '../taste/palette';
import type { ArtKnobs, ArtPalette, BlockloomKnobs } from '../taste/types';

/** The engine version of the vendored `@blockloom/core`: the same inputs draw the same pixels. */
export const BLOCKLOOM_ENGINE_VERSION: string = ENGINE_VERSION;

/**
 * @deprecated The block picture style of ADR 0135 D5. Since ADR 0141 Blockloom is the only
 * drawer and `classic` draws as Blockloom; removed with the setting (B964).
 */
export type BlockPictureStyle = 'blockloom' | 'classic';

/** @deprecated The styles, the default first; removed with the setting (B964). */
export const BLOCK_PICTURE_STYLES: readonly BlockPictureStyle[] = Object.freeze([
  'blockloom',
  'classic',
]);

/** @deprecated The styles in words, for the Settings choice; removed with it (B964). */
export const BLOCK_PICTURE_STYLE_LABELS: Readonly<Record<BlockPictureStyle, string>> =
  Object.freeze({ blockloom: 'Blockloom', classic: 'Classic' });

let current: BlockPictureStyle = 'blockloom';

/**
 * @deprecated Remembers the Settings choice (ADR 0135 D5) and changes nothing else: every
 * picture is Blockloom's or a placeholder since ADR 0141. Removed with the setting (B964).
 */
export function setBlockPictureStyle(style: BlockPictureStyle | string): void {
  current = style === 'classic' ? 'classic' : 'blockloom';
}

/** @deprecated The Settings choice last set; it changes no picture (ADR 0141). */
export function blockPictureStyle(): BlockPictureStyle {
  return current;
}

/**
 * The part of a picture cache key that names who draws block faces (ADR 0141 D8):
 * `blockloom@<engine version>`, so a cached picture is redrawn when the engine changes. The
 * argument is ignored (B964 removes it).
 */
export function blockPictureCacheKey(_style?: BlockPictureStyle): string {
  return `blockloom@${BLOCKLOOM_ENGINE_VERSION}`;
}

/** How a recipe is drawn in the Blockloom style. */
interface BlockloomRecipe {
  readonly material: string;
  readonly face: 'side' | 'top' | 'bottom';
  /** One step smoother than the detail asks (the plain block). */
  readonly smoother?: true;
  /** The colour picks the ore (the nearest vein colour); on deepslate, crystals and flecks. */
  readonly ore?: 'stone' | 'deepslate';
  /**
   * The colour picks the nearest of Blockloom's metal blocks and tints it (a storage block,
   * ADR 0141 D4); a grey picks the nearer of iron and netherite and keeps its colours.
   */
  readonly storage?: true;
  /**
   * The grass side (B945): the colour turns the grass fringe's hue (the core draws the fringe
   * from its own green, which only the `hue` knob turns) and the dirt keeps its own colour.
   */
  readonly fringe?: true;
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
 * The recipes Blockloom draws (ADR 0135 D3, ADR 0141 D4); every other recipe is MSM's in both
 * styles. Measured by the picture quality report (ADR 0140 D9) at B945:
 * - `leaves` draws the opaque `leaves` material: `leaves_cutout` cut one stray shape out of
 *   the face, not a leafy one.
 * - `bark` and `log_top` hold a tint at lightness 0.55 at most (a pale tint flattened the log
 *   side to three shades of almost one lightness) and the bark is drawn with grain 80 (four
 *   shades in place of three).
 * - `grass_top` holds a tint at lightness 0.63 at most, with contrast 60 so a pale top keeps
 *   its spread, and `grass_side` turns its fringe to the colour's hue, so the top and its side
 *   match (a red top had sat over a green fringe).
 * - `block` (the storage block, finishes gem and metal) draws the nearest metal block, tinted.
 */
const BLOCKLOOM_RECIPES: Readonly<Partial<Record<ArtRecipeId, BlockloomRecipe>>> = Object.freeze({
  plain: { material: 'stone', face: 'side', smoother: true },
  stone: { material: 'stone', face: 'side' },
  cobblestone: { material: 'cobblestone', face: 'side' },
  bricks: { material: 'bricks', face: 'side' },
  ore: { material: 'gold_ore', face: 'side', ore: 'stone' },
  deepslate_ore: { material: 'deepslate', face: 'side', ore: 'deepslate' },
  block: { material: 'iron_block', face: 'side', storage: true, finishes: ['gem', 'metal'] },
  dirt: { material: 'dirt', face: 'side' },
  grass_top: { material: 'grass_block', face: 'top', lightest: 0.63, contrast: 60 },
  grass_side: { material: 'grass_block', face: 'side', fringe: true },
  sand: { material: 'sand', face: 'side' },
  gravel: { material: 'gravel', face: 'side' },
  planks: { material: 'oak_planks', face: 'side' },
  bark: { material: 'oak_log', face: 'side', lightest: 0.55, grain: 80 },
  log_top: { material: 'oak_log', face: 'top', lightest: 0.55 },
  leaves: { material: 'leaves', face: 'side' },
});

/** The recipes Blockloom draws. */
export const BLOCKLOOM_RECIPE_IDS: readonly ArtRecipeId[] = Object.freeze(
  Object.keys(BLOCKLOOM_RECIPES) as ArtRecipeId[],
);

/**
 * Whether Blockloom draws `recipe` (else the recipe's placeholder stands in, ADR 0141); with a
 * `finish`, whether it draws the recipe in that finish (a rough storage block it does not).
 */
export function blockloomDraws(recipe: string, finish?: string): boolean {
  if (!Object.hasOwn(BLOCKLOOM_RECIPES, recipe)) return false;
  const finishes = BLOCKLOOM_RECIPES[recipe as ArtRecipeId]?.finishes;
  return finish === undefined || finishes === undefined || finishes.includes(finish);
}

/** Blockloom's materials (89 in core 1.1.0), as `listMaterials` gives them. */
export function blockloomMaterials(): MaterialRecipe[] {
  return listMaterials();
}

/** A description read by Blockloom's parser: the material, effects and colour it names. */
export function parseBlockDescription(text: string): ParsedPrompt {
  return parsePrompt(text);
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

const hexOf = (colour: Rgb): string =>
  `#${colour.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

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
  const base = hsl(rgbOfHex(getMaterial(material).base));
  return { hue: own.h, sat: own.s, light: own.l - base.l };
}

const ORES = listMaterials().filter((entry) => entry.type === 'ore');

/** The ore whose vein colour is nearest `colour`: its veins and shape draw the ore. */
export function nearestOre(colour: Rgb): string {
  let best = 'gold_ore';
  let distance = Number.POSITIVE_INFINITY;
  for (const entry of ORES) {
    const d = colourDistance(colour, rgbOfHex(entry.accent ?? '#b8e264'));
    if (d < distance) {
      distance = d;
      best = entry.id;
    }
  }
  return best;
}

const METAL_BLOCKS = listMaterials().filter((entry) => entry.type === 'metal');

/** The metal blocks without a colour of their own (iron and netherite), for a grey. */
const GREY_METAL_BLOCKS = METAL_BLOCKS.filter(
  (entry) => hsl(rgbOfHex(entry.base)).s < GREY_SATURATION,
);

/**
 * The metal block whose colour is nearest `colour` (ADR 0141 D4): a grey picks the nearer of
 * the grey ones (iron, netherite), so a grey storage block never turns blue.
 */
export function nearestStorageBlock(colour: Rgb): string {
  const grey = hsl(colour).s < GREY_SATURATION;
  let best = 'iron_block';
  let distance = Number.POSITIVE_INFINITY;
  for (const entry of grey ? GREY_METAL_BLOCKS : METAL_BLOCKS) {
    const d = colourDistance(colour, rgbOfHex(entry.base));
    if (d < distance) {
      distance = d;
      best = entry.id;
    }
  }
  return best;
}

/** The core's own green of a grass side's fringe (`NATURAL_GREEN`, engine 1.0.0). */
const FRINGE_GREEN: Rgb = [0x68, 0x89, 0x3e];

/** `degrees` as a whole number of degrees from -180 to 180 (the core's `hue` knob). */
const hueTurn = (degrees: number): number => {
  const turned = Math.round((((degrees % 360) + 540) % 360) - 180);
  return turned === -180 ? 180 : turned;
};

/**
 * How a grass side takes the look's colour (B945): the `hue` knob turns the fringe from the
 * core's green to the colour's hue, and a tint of no saturation turned back by the same amount
 * keeps the dirt its own brown (the core lifts a tint's saturation only up to the dirt's own).
 * `undefined` for a grey, which leaves the side as it is.
 */
function fringeOptions(colour: Rgb): { hue: number; promptColor: PromptColor } | undefined {
  const own = hsl(colour);
  if (own.s < GREY_SATURATION) return undefined;
  const hue = hueTurn(own.h - hsl(FRINGE_GREEN).h);
  const dirt = hsl(rgbOfHex(getMaterial('grass_block').dirt ?? '#79573d'));
  return { hue, promptColor: { hue: dirt.h - hue, sat: 0, light: 0 } };
}

/** The look's colour as a tint of `material`, no lighter than `lightest` (HSL lightness). */
function tintOf(
  colour: Rgb,
  material: string,
  lightest: number | undefined,
): PromptColor | undefined {
  const tint = colourTint(colour, material);
  if (tint === undefined || lightest === undefined) return tint;
  const base = hsl(rgbOfHex(getMaterial(material).base)).l;
  return { ...tint, light: Math.min(base + (tint.light ?? 0), lightest) - base };
}

/** A look as the Blockloom style takes it. */
export interface BlockloomLook {
  readonly recipe: string;
  readonly colour: Rgb;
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
  /** Match my picture's colours (ADR 0140 D6), mapped onto the drawing after the core. */
  readonly palette?: ArtPalette | undefined;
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
 * The `@blockloom/core` options of a look, or `undefined` when Blockloom does not draw its
 * recipe. The recipe names the material and face; the colour tints it (an ore's colour picks
 * the ore); the detail picks the finish; MSM's seed `s` is Blockloom's `s + 1`. A description
 * is passed as the prompt: a material it names replaces the recipe's with its own colours, its
 * effects are added, and its colour word tints the block or colours the effects. Blockloom
 * knobs (ADR 0140 D2) replace the seed and set the finish, grain, contrast, hue, effects and
 * effect colour over all of that.
 */
export function blockloomOptions(look: BlockloomLook): GenerateOptions | undefined {
  const options = lookOptions(look);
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

/** {@link blockloomOptions} without the knobs: the look as ADR 0135 draws it. */
function lookOptions(look: BlockloomLook): GenerateOptions | undefined {
  if (!blockloomDraws(look.recipe, look.finish)) return undefined;
  const recipe = BLOCKLOOM_RECIPES[look.recipe as ArtRecipeId];
  if (recipe === undefined) return undefined;
  const prompt = look.description?.trim() ?? '';
  const words = prompt === '' ? undefined : parsePrompt(prompt);
  const finish = FINISH_OF_DETAIL[look.detail ?? 'normal'] ?? 'balanced';
  const seed =
    ((Math.trunc(blockloomKnobsOf(look)?.seed ?? look.seed ?? 0) >>> 0) % 999_999_999) + 1;
  const common = {
    seed,
    size: 16,
    face: recipe.face,
    finish: recipe.smoother === true ? SMOOTHER[finish] : finish,
    ...(recipe.grain === undefined ? {} : { grain: recipe.grain }),
    ...(recipe.contrast === undefined ? {} : { contrast: recipe.contrast }),
  };
  if (words?.materialId != null) return { ...common, prompt };
  // A colour word in the words tints the block in place of the look's colour.
  const ownColour = !(words?.color != null && !words.colorAsAccent);
  let materialId = recipe.material;
  let promptColor: PromptColor | undefined;
  let hue: number | undefined;
  let deepslateOre: { modifiers: string[]; accent: string } | undefined;
  if (recipe.ore === 'stone') materialId = nearestOre(look.colour);
  else if (recipe.ore === 'deepslate') {
    // Blockloom has no deepslate ore: deepslate with crystals and flecks in the ore's colour.
    deepslateOre = {
      modifiers: [...new Set(['crystal', 'flecked', ...(words?.modifiers ?? [])])],
      accent: hexOf(look.colour),
    };
  } else if (recipe.fringe === true) {
    const fringe = ownColour ? fringeOptions(look.colour) : undefined;
    hue = fringe?.hue;
    promptColor = fringe?.promptColor;
  } else {
    if (recipe.storage === true) materialId = nearestStorageBlock(look.colour);
    if (ownColour) promptColor = tintOf(look.colour, materialId, recipe.lightest);
  }
  return {
    ...common,
    ...(prompt === '' ? {} : { prompt }),
    recipe: {
      materialId,
      ...(hue === undefined ? {} : { hue }),
      ...(promptColor === undefined ? {} : { promptColor }),
      ...(deepslateOre === undefined ? {} : deepslateOre),
    },
  };
}

/** A face drawn by Blockloom: its RGBA pixels and the recipe Blockloom resolved. */
export interface BlockloomDrawing {
  readonly data: Uint8Array;
  readonly recipe: ResolvedRecipe;
  /** The palette mapped onto it after the core (ADR 0140 D6), when the look had one. */
  readonly palette?: ArtPalette | undefined;
  /**
   * Whether the look carried Blockloom knobs (ADR 0140 D2), or its recipe drew with a grain,
   * contrast or hue of its own (B945): its note records the knobs.
   */
  readonly knobbed?: true | undefined;
}

/**
 * A look drawn by `@blockloom/core`, 16 by 16, or `undefined` (not a Blockloom recipe). A look
 * with a palette has the core's shades mapped onto it by lightness, alpha kept (ADR 0140 D6).
 */
export function blockloomDrawing(look: BlockloomLook): BlockloomDrawing | undefined {
  const options = blockloomOptions(look);
  if (options === undefined) return undefined;
  return drawnWith(options, paletteOf(look), blockloomKnobsOf(look) !== undefined);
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
): BlockloomDrawing {
  const drawn = generate(options);
  const data = new Uint8Array(drawn.rgba.buffer, drawn.rgba.byteOffset, drawn.rgba.byteLength);
  return {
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
    ...(extras.knobs === true || palette !== undefined ? { knobs: resolvedKnobs(recipe) } : {}),
    ...(palette === undefined ? {} : { palette: [...palette] }),
  };
  return asciiJson(note);
}

/** The note of a drawing: {@link blockloomPictureNote} with its knobs and palette. */
export function blockloomDrawingNote(drawing: BlockloomDrawing): string {
  return blockloomPictureNote(drawing.recipe, {
    knobs: drawing.knobbed === true,
    palette: drawing.palette,
  });
}

/** A `blockloom` note as {@link readBlockloomNote} reads it. */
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
  /** The resolved knobs (ADR 0140 D7); absent in notes written before it and for plain looks. */
  readonly knobs?: BlockloomKnobs | undefined;
  readonly palette?: ArtPalette | undefined;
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

/**
 * A `blockloom` note's text as data, or `undefined` when it is not one. Notes written before
 * ADR 0140 (no `knobs` or `palette`) are read too; unknown fields are ignored.
 */
export function readBlockloomNote(text: string): BlockloomNote | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) return undefined;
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
  return {
    engineVersion,
    prompt,
    materialId,
    modifiers,
    seed,
    face: face as BlockloomNote['face'],
    finish: finish as Finish,
    ...(colour === undefined ? {} : { promptColor: colour }),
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
export function blockloomRedraw(note: BlockloomNote): BlockloomDrawing {
  const knobs = note.knobs;
  const options: GenerateOptions = {
    ...(note.prompt === '' ? {} : { prompt: note.prompt }),
    seed: note.seed,
    size: 16,
    face: note.face,
    finish: note.finish,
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
