/**
 * The reference picture of the thing an AI picture is for (ADR 0093, 2026-11-22; ADR 0141 D8,
 * 2026-12-06): Blockloom's drawing of the slot's recipe where Blockloom draws it (the block
 * faces of ADR 0135 D3 and B945's matches), else the recipe's placeholder pattern (ADR 0020 D3)
 * in the asked colour. MSM's own drawer is gone (ADR 0141 D1), so a sword, an armour piece or a
 * gem starts from its flat placeholder: it carries the silhouette, not the shading.
 *
 * It is the reference the service starts from (Retro Diffusion's `input_image`), the shape every
 * result is checked against, and the picture shown in place of a result that fails. Loaded
 * lazily with the library, so the renderer's main chunk does not carry it (ADR 0092 D17).
 *
 * @packageDocumentation
 */

import {
  type ArtRecipeId,
  artPixels,
  artRecipeInfo,
  blockloomDrawing,
  blockloomDrawingNote,
  encodePng,
  PATTERN_RECIPES,
  type PlaceholderPattern,
  placeholderPixels,
  placeholderSize,
} from '@msm/plugin-library';
import type { RgbaImage } from '../texture-editor/pixels';
import type { AiSlot } from './prompt';

/** The reference: its pixels, its PNG, its recipe and who drew it. */
export interface DrawnReference {
  image: RgbaImage;
  png: Uint8Array;
  recipe: string;
  /** `blockloom` for Blockloom's drawing, `placeholder` for the recipe's placeholder pattern. */
  by: 'blockloom' | 'placeholder';
  /**
   * The part of Blockloom's drawing that takes the asked colour (B955), when only a part does:
   * a tool's head without its brown handle. The pixels that change when the same drawing is
   * made in a far-off colour; the rest are clear. Undefined when the whole picture takes it.
   */
  head?: RgbaImage;
}

/** A colour far from `colour`: its hue turned half way round, its lightness kept. */
function farColour(colour: readonly [number, number, number]): [number, number, number] {
  const [r, g, b] = colour;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // A grey or nearly grey colour is compared with a strong blue.
  if (max - min < 24) return [40, 80, 200];
  return [max + min - r, max + min - g, max + min - b];
}

/**
 * The head of a drawing (B955): its pixels that change when it is drawn again in `other`, the
 * rest clear; `undefined` when every drawn pixel changes (the whole picture is in the colour)
 * or none does.
 */
export function headOf(
  image: RgbaImage,
  other: Uint8Array | Uint8ClampedArray,
): RgbaImage | undefined {
  const data = new Uint8ClampedArray(image.data.length);
  let drawnCount = 0;
  let changed = 0;
  for (let at = 0; at < image.data.length; at += 4) {
    if ((image.data[at + 3] ?? 0) < 128) continue;
    drawnCount += 1;
    const same =
      image.data[at] === other[at] &&
      image.data[at + 1] === other[at + 1] &&
      image.data[at + 2] === other[at + 2];
    if (same) continue;
    changed += 1;
    data.set(image.data.subarray(at, at + 4), at);
  }
  if (changed === 0 || changed === drawnCount) return undefined;
  return { width: image.width, height: image.height, data };
}

/** The placeholder pattern each recipe stands for, from the library's pattern table. */
function patternOf(recipe: ArtRecipeId): PlaceholderPattern {
  for (const [pattern, of] of Object.entries(PATTERN_RECIPES)) {
    if (of === recipe) return pattern as PlaceholderPattern;
  }
  // The storage block (`block`) and the rest of the recipes no pattern is named after stand
  // for the plain pattern.
  return 'plain';
}

/** One frame of `width` by `height` as an image the checks read. */
function imageOf(data: Uint8Array, width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8ClampedArray(data.subarray(0, width * height * 4)) };
}

/**
 * The reference of `slot` in `colour` (seed `seed`), at the recipe's own size (16 by 16 for items
 * and block faces, the layer's own for a worn layer, the first frame of a particle), or `null`
 * when the slot has no recipe.
 */
export function drawnReference(
  slot: AiSlot | undefined,
  colour: readonly [number, number, number],
  seed = 0,
): DrawnReference | null {
  if (slot?.recipe === undefined) return null;
  const recipe = slot.recipe as ArtRecipeId;
  const rgb = [colour[0], colour[1], colour[2]] as [number, number, number];
  try {
    const drawn = blockloomDrawing({ recipe, colour: rgb, seed });
    if (drawn !== undefined) {
      // The first frame at the drawing's own size (a particle's first of four).
      const frame = drawn.data.subarray(0, drawn.width * drawn.height * 4);
      const image = imageOf(frame, drawn.width, drawn.height);
      const png = encodePng(frame, drawn.width, drawn.height, {
        blockloom: blockloomDrawingNote(drawn),
      });
      // The part in the asked colour (a tool's head, not its handle): what a far colour changes.
      const other =
        drawn.kind === 'item'
          ? blockloomDrawing({ recipe, colour: farColour(rgb), seed })
          : undefined;
      const head = other === undefined ? undefined : headOf(image, other.data);
      return { image, png, recipe, by: 'blockloom', ...(head === undefined ? {} : { head }) };
    }
    if (!artRecipeInfo(recipe).drawn) {
      // A stub already draws its own placeholder, at the recipe's size.
      const pixels = artPixels({ recipe, colour: rgb, seed });
      const frame = pixels.data.subarray(0, pixels.width * pixels.height * 4);
      const image = imageOf(frame, pixels.width, pixels.height);
      const png = encodePng(frame, pixels.width, pixels.height);
      return { image, png, recipe, by: 'placeholder' };
    }
    const pattern = patternOf(recipe);
    const { width, height } = placeholderSize(pattern);
    const data = placeholderPixels(pattern, { colour: rgb });
    return {
      image: imageOf(data, width, height),
      png: encodePng(data, width, height),
      recipe,
      by: 'placeholder',
    };
  } catch {
    return null;
  }
}
