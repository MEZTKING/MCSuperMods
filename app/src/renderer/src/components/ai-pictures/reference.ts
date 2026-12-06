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
      return { image, png, recipe, by: 'blockloom' };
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
