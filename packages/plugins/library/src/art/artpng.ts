/**
 * Placeholder patterns as pictures (ADR 0092 D14, ADR 0141 D3): every one of the 70
 * {@link PlaceholderPattern}s maps to a recipe ({@link PATTERN_RECIPES}), and {@link artPng}
 * draws a pattern with Blockloom where Blockloom draws its recipe, and otherwise gives
 * {@link placeholderPng}, byte for byte. `placeholderPng` and its patterns stay as they are.
 *
 * The picture notes (ADR 0140 D7): a Draw dialog variant drawn by Blockloom with knobs or a
 * palette ({@link artVariantPng}) carries them in its `blockloom` note, and
 * {@link redrawArtNote} draws the same bytes again from that note alone. {@link readArtNote}
 * reads the `blockloom` note (older ones too) and, for reporting only, an `msm-art` note of
 * MSM's earlier drawer (ADR 0141 D9); MSM never writes one. A look without knobs or palette is
 * drawn and noted as before.
 *
 * @packageDocumentation
 */

import {
  DEFAULT_COLOUR,
  encodePng,
  type PlaceholderOptions,
  type PlaceholderPattern,
  placeholderPng,
} from '../assets/png';
import {
  type BlockloomNote,
  type BlockloomShapeNote,
  blockloomDrawing,
  blockloomDrawingNote,
  blockloomDraws,
  blockloomRedraw,
  readBlockloomNote,
  readNotePalette,
} from './blockloom/style';
import { artPixels, textOf } from './draw';
import type { ArtDetail, ArtLook, ArtPixels, ArtRecipeId } from './info';
import { artRecipeInfo } from './table';
import type { ArtKnobs, ArtPalette, BlockloomKnobs } from './taste/types';

/** The recipe of every placeholder pattern; only `egg` is named differently (`spawn_egg`). */
export const PATTERN_RECIPES: Readonly<Record<PlaceholderPattern, ArtRecipeId>> = Object.freeze({
  plain: 'plain',
  ore: 'ore',
  gem: 'gem',
  disc: 'disc',
  egg: 'spawn_egg',
  sword: 'sword',
  pickaxe: 'pickaxe',
  axe: 'axe',
  shovel: 'shovel',
  hoe: 'hoe',
  helmet: 'helmet',
  chestplate: 'chestplate',
  leggings: 'leggings',
  boots: 'boots',
  ingot: 'ingot',
  armor_layer_1: 'armor_layer_1',
  armor_layer_2: 'armor_layer_2',
  bow: 'bow',
  bow_pulling_0: 'bow_pulling_0',
  bow_pulling_1: 'bow_pulling_1',
  bow_pulling_2: 'bow_pulling_2',
  crossbow: 'crossbow',
  crossbow_pulling_0: 'crossbow_pulling_0',
  crossbow_pulling_1: 'crossbow_pulling_1',
  crossbow_pulling_2: 'crossbow_pulling_2',
  crossbow_arrow: 'crossbow_arrow',
  crossbow_firework: 'crossbow_firework',
  shield: 'shield',
  spear: 'spear',
  mace: 'mace',
  bottle: 'bottle',
  totem: 'totem',
  smithing_template: 'smithing_template',
  horse_armor: 'horse_armor',
  wolf_armor: 'wolf_armor',
  horse_armor_layer: 'horse_armor_layer',
  wolf_armor_layer: 'wolf_armor_layer',
  ball: 'ball',
  knife: 'knife',
  boomerang: 'boomerang',
  flask: 'flask',
  effect_icon: 'effect_icon',
  bark: 'bark',
  log_top: 'log_top',
  stripped_log: 'stripped_log',
  stripped_log_top: 'stripped_log_top',
  planks: 'planks',
  door_top: 'door_top',
  door_bottom: 'door_bottom',
  trapdoor: 'trapdoor',
  leaves: 'leaves',
  sapling: 'sapling',
  stone: 'stone',
  polished_stone: 'polished_stone',
  bricks: 'bricks',
  pillar_side: 'pillar_side',
  pillar_top: 'pillar_top',
  crop_stage0: 'crop_stage0',
  crop_stage1: 'crop_stage1',
  crop_stage2: 'crop_stage2',
  crop_stage3: 'crop_stage3',
  seeds: 'seeds',
  produce: 'produce',
  block_front: 'block_front',
  portal: 'portal',
  portal_frame: 'portal_frame',
  particle_spark: 'particle_spark',
  particle_orb: 'particle_orb',
  particle_puff: 'particle_puff',
  particle_leaf: 'particle_leaf',
});

/** Options for {@link artPng}: the placeholder's options and the look's seed, finish and detail. */
export type ArtPngOptions = PlaceholderOptions & {
  /** The variation; defaults to 0. */
  seed?: number | undefined;
  /** One of the recipe's finishes; defaults to its first. */
  finish?: string | undefined;
  /** How rough; defaults to `normal`. */
  detail?: ArtDetail | undefined;
};

/**
 * A byte-stable PNG of a placeholder pattern, of the size the pattern has
 * ({@link placeholderSize}): Blockloom's drawing where Blockloom draws the pattern's recipe
 * (with the finish asked), otherwise the bytes of {@link placeholderPng} with the same options
 * (for a particle pattern, the frame `options.frame` asks for).
 *
 * @param pattern - The pattern to draw.
 * @param options - The colours, the frame, and the look's seed, finish and detail.
 */
export function artPng(pattern: PlaceholderPattern, options: ArtPngOptions = {}): Uint8Array {
  const recipe = PATTERN_RECIPES[pattern];
  if (!blockloomDraws(recipe, options.finish)) return placeholderPng(pattern, options);
  const pixels = artPixels({
    recipe,
    colour: options.colour ?? DEFAULT_COLOUR,
    accent: options.accent,
    finish: options.finish,
    detail: options.detail,
    seed: options.seed,
  });
  // A particle's frames: the one `options.frame` asks for, as the placeholder gives.
  const size = pixels.width * pixels.height * 4;
  const frame = Math.min(pixels.frames - 1, Math.max(0, Math.trunc(options.frame ?? 0)));
  return encodePng(
    pixels.data.subarray(frame * size, (frame + 1) * size),
    pixels.width,
    pixels.height,
    textOf(pixels),
  );
}

/** The `tEXt` keyword of a Blockloom picture's note (ADR 0135 D8). */
export const BLOCKLOOM_NOTE_KEYWORD = 'blockloom';

/** The `tEXt` keyword of MSM's earlier drawer's note, read for reporting only (ADR 0141 D9). */
export const CLASSIC_NOTE_KEYWORD = 'msm-art';

/** A look of the taste loop (ADR 0140 D2, D6): a look with a variant's knobs and a palette. */
export interface ArtVariantLook extends ArtLook {
  /** The variant's knobs; only Blockloom knobs are used. */
  readonly knobs?: ArtKnobs | undefined;
  /**
   * Match my picture's colours: mapped onto a face by lightness (alpha kept); items and plants
   * are drawn in them by the core (B955).
   */
  readonly palette?: ArtPalette | undefined;
  /** How far the colour moves the drawing's own, 0 to 1 (B955; none: all the way). */
  readonly tintStrength?: number | undefined;
  /** How deep the shading is, 0 to 3 (B955; none: the finish's own). */
  readonly depth?: number | undefined;
}

/**
 * An `msm-art` note of MSM's earlier drawer as read (for reporting only; nothing writes one,
 * ADR 0141 D9): the recipe and whichever of the colour, seed, detail, hue shift and palette it
 * names.
 */
export interface ClassicArtNote {
  readonly recipe: string;
  readonly colour?: string | undefined;
  readonly seed?: number | undefined;
  readonly detail?: ArtDetail | undefined;
  readonly hueShift?: number | undefined;
  readonly palette?: ArtPalette | undefined;
}

/** A picture's note as {@link readArtNote} reads it: which engine drew it and how. */
export type ArtNote =
  | {
      readonly engine: 'blockloom';
      /** A block face's note, or since B950 a shape's (an item, a mask, a particle). */
      readonly note: BlockloomNote | BlockloomShapeNote;
      /** Absent for a plain look's note and notes written before ADR 0140. */
      readonly knobs?: BlockloomKnobs | undefined;
      readonly palette?: ArtPalette | undefined;
    }
  | {
      readonly engine: 'classic';
      readonly note: ClassicArtNote;
    };

/**
 * The pixels of a Draw dialog variant (ADR 0140 D2, D6, D7). Where Blockloom draws the look,
 * its Blockloom knobs and palette go to {@link blockloomDrawing} and the `blockloom` note
 * records them. Every other look (no knobs and no palette, or a recipe Blockloom does not draw)
 * is drawn and noted exactly as {@link artPixels} does.
 */
export function artVariantPixels(look: ArtVariantLook): ArtPixels {
  const { knobs: givenKnobs, palette, tintStrength, depth, ...plain } = look;
  const knobs = givenKnobs?.engine === 'blockloom' ? givenKnobs : undefined;
  if (!blockloomDraws(look.recipe, look.finish)) return artPixels(plain);
  if (
    knobs === undefined &&
    (palette === undefined || palette.length === 0) &&
    tintStrength === undefined &&
    depth === undefined
  ) {
    return artPixels(plain);
  }
  const { width, height, frames } = artRecipeInfo(look.recipe);
  const drawn = blockloomDrawing({
    recipe: look.recipe,
    colour: look.colour ?? DEFAULT_COLOUR,
    accent: look.accent,
    detail: look.detail,
    finish: look.finish,
    seed: look.seed,
    description: look.description,
    knobs,
    palette,
    tintStrength,
    depth,
  });
  if (drawn === undefined) throw new Error(`Blockloom does not draw ${look.recipe}.`);
  return { width, height, frames, data: drawn.data, note: blockloomDrawingNote(drawn) };
}

/**
 * A byte-stable PNG of a Draw dialog variant (ADR 0140 D7): {@link artVariantPixels} with its
 * note, the whole strip for a recipe of several frames. Without Blockloom knobs or a palette,
 * the bytes of `artLookPng`.
 */
export function artVariantPng(look: ArtVariantLook): Uint8Array {
  const pixels = artVariantPixels(look);
  return encodePng(pixels.data, pixels.width, pixels.height * pixels.frames, textOf(pixels));
}

/**
 * A Draw dialog variant as one byte-stable PNG a frame (a particle's four frames as four
 * pictures, as the Particle Studio keeps them); one PNG, the bytes of {@link artVariantPng},
 * for a recipe of one frame.
 */
export function artVariantFramePngs(look: ArtVariantLook): Uint8Array[] {
  const pixels = artVariantPixels(look);
  if (pixels.frames <= 1) {
    return [encodePng(pixels.data, pixels.width, pixels.height, textOf(pixels))];
  }
  const size = pixels.width * pixels.height * 4;
  return Array.from({ length: pixels.frames }, (_, frame) =>
    encodePng(
      pixels.data.subarray(frame * size, (frame + 1) * size),
      pixels.width,
      pixels.height,
      textOf(pixels),
    ),
  );
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The `tEXt` entries of a PNG (keyword to Latin-1 text); empty for anything but a PNG. */
export function pngTextEntries(png: Uint8Array): Readonly<Record<string, string>> {
  const entries: Record<string, string> = {};
  if (png.length < 8 || PNG_SIGNATURE.some((byte, i) => png[i] !== byte)) return entries;
  let at = 8;
  while (at + 12 <= png.length) {
    const length =
      (((png[at] ?? 0) << 24) |
        ((png[at + 1] ?? 0) << 16) |
        ((png[at + 2] ?? 0) << 8) |
        (png[at + 3] ?? 0)) >>>
      0;
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    const start = at + 8;
    const end = start + length;
    if (end + 4 > png.length) break;
    if (type === 'tEXt') {
      const data = png.subarray(start, end);
      const nul = data.indexOf(0);
      if (nul > 0) {
        const keyword = String.fromCharCode(...data.subarray(0, nul));
        let text = '';
        for (const byte of data.subarray(nul + 1)) text += String.fromCharCode(byte);
        if (!Object.hasOwn(entries, keyword)) entries[keyword] = text;
      }
    }
    if (type === 'IEND') break;
    at = end + 4;
  }
  return entries;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const DETAILS: readonly string[] = ['smooth', 'normal', 'rough'];

/**
 * An `msm-art` note's text as data, for reporting (ADR 0141 D9), or `undefined` when it names
 * no recipe. Fields of the wrong kind are left out; unknown fields are ignored.
 */
export function readClassicNote(text: string): ClassicArtNote | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || typeof value.recipe !== 'string' || value.recipe === '') {
    return undefined;
  }
  const { colour, seed, detail, hueShift } = value;
  const palette = readNotePalette(value.palette);
  return {
    recipe: value.recipe,
    ...(typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? { colour } : {}),
    ...(typeof seed === 'number' && Number.isInteger(seed) ? { seed } : {}),
    ...(typeof detail === 'string' && DETAILS.includes(detail)
      ? { detail: detail as ArtDetail }
      : {}),
    ...(typeof hueShift === 'number' && Number.isFinite(hueShift) ? { hueShift } : {}),
    ...(palette === undefined ? {} : { palette }),
  };
}

/**
 * The note a picture carries (ADR 0135 D8, ADR 0140 D7): the `blockloom` note (with knobs and
 * palette when it has them; older notes too) or, for reporting, an `msm-art` note; or
 * `undefined` for a picture with neither (or a file that is not a PNG). The `blockloom` note
 * wins when a picture has both. Unknown fields are ignored.
 */
export function readArtNote(png: Uint8Array): ArtNote | undefined {
  const entries = pngTextEntries(png);
  const blockloomText = entries[BLOCKLOOM_NOTE_KEYWORD];
  if (blockloomText !== undefined) {
    const note = readBlockloomNote(blockloomText);
    if (note !== undefined) {
      return {
        engine: 'blockloom',
        note,
        ...(note.knobs === undefined ? {} : { knobs: note.knobs }),
        ...(note.palette === undefined ? {} : { palette: note.palette }),
      };
    }
  }
  const classicText = entries[CLASSIC_NOTE_KEYWORD];
  if (classicText !== undefined) {
    const note = readClassicNote(classicText);
    if (note !== undefined) return { engine: 'classic', note };
  }
  return undefined;
}

/**
 * A Blockloom picture drawn again from its note alone (ADR 0140 D7), as a PNG with the same
 * note: a picture drawn with knobs or a palette ({@link artVariantPng}) comes back byte for
 * byte; an older note redraws as `blockloomRedraw` says. An `msm-art` note is only reported,
 * never redrawn: `undefined`.
 */
export function redrawArtNote(note: ArtNote): Uint8Array | undefined {
  if (note.engine !== 'blockloom') return undefined;
  const drawn = blockloomRedraw(note.note);
  return encodePng(drawn.data, drawn.width, drawn.height * drawn.frames, {
    [BLOCKLOOM_NOTE_KEYWORD]: blockloomDrawingNote(drawn),
  });
}
