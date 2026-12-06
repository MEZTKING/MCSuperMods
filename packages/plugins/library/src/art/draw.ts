/**
 * Drawing a look (ADR 0141 D3): Blockloom draws the block faces it has a material for (ADR
 * 0135) and, since core 1.17.0 (B950), items, plants, worn layers, masks, the effect icon and
 * particles; every other slot gets its placeholder in the look's colours: the slot's own
 * layout where it has one, else its placeholder pattern, repeated over the slot when the slot
 * is larger (the boat bodies). Output is a pure function of the look: no `Math.random`, no
 * clock, no locale.
 *
 * @packageDocumentation
 */

import { DEFAULT_COLOUR, encodePng, placeholderPixels, placeholderSize } from '../assets/png';
import { isProbing } from './blockloom/core';
import { blockloomDrawing, blockloomDrawingNote } from './blockloom/style';
import type { ArtLook, ArtPixels, ArtRecipeEntry } from './info';
import { artRecipe } from './table';

/**
 * The placeholder of a slot: every frame, one after the other (a vertical strip), each of the
 * slot's width and height, in `colour` and `accent`.
 */
export function placeholderStrip(
  entry: ArtRecipeEntry,
  colour: ArtLook['colour'],
  accent: ArtLook['accent'],
): Uint8Array {
  const { width, height, frames } = entry.info;
  const frameSize = width * height * 4;
  const data = new Uint8Array(frameSize * frames);
  for (let frame = 0; frame < frames; frame += 1) {
    if (entry.layout !== undefined) {
      data.set(entry.layout(colour, accent, width, height), frame * frameSize);
      continue;
    }
    const tile = placeholderPixels(entry.fallback, {
      colour,
      ...(accent === undefined ? {} : { accent }),
      frame,
    });
    const size = placeholderSize(entry.fallback);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const from = ((y % size.height) * size.width + (x % size.width)) * 4;
        data.set(tile.subarray(from, from + 4), frame * frameSize + (y * width + x) * 4);
      }
    }
  }
  return data;
}

/**
 * The pixels of a look: every frame of the slot, one after the other (a vertical strip), each
 * of the slot's width and height. Blockloom's drawing where it draws the recipe (with its
 * note), else the slot's placeholder in the look's colour and second colour.
 */
export function artPixels(look: ArtLook): ArtPixels {
  const entry = artRecipe(look.recipe);
  const { width, height, frames } = entry.info;
  const colour = look.colour ?? DEFAULT_COLOUR;
  // Working out a starter's or example's kinds draws nothing (B954): the placeholder stands in.
  if (isProbing())
    return { width, height, frames, data: placeholderStrip(entry, colour, look.accent) };
  // ADR 0135 D3, ADR 0141 D3, B950: Blockloom draws the block faces it has a material for and
  // the items, plants, layers, masks, icon and particles of core 1.17.0.
  const drawn = blockloomDrawing({
    recipe: look.recipe,
    colour,
    accent: look.accent,
    detail: look.detail,
    finish: look.finish,
    seed: look.seed,
    description: look.description,
  });
  if (drawn !== undefined) {
    return { width, height, frames, data: drawn.data, note: blockloomDrawingNote(drawn) };
  }
  return { width, height, frames, data: placeholderStrip(entry, colour, look.accent) };
}

/** The PNG text of a drawing: Blockloom's note (ADR 0135 D8), or none. */
export function textOf(pixels: ArtPixels): Readonly<Record<string, string>> | undefined {
  return pixels.note === undefined ? undefined : { blockloom: pixels.note };
}

/** A byte-stable PNG of a look: the picture, or for several frames the whole strip. */
export function artLookPng(look: ArtLook): Uint8Array {
  const pixels = artPixels(look);
  return encodePng(pixels.data, pixels.width, pixels.height * pixels.frames, textOf(pixels));
}

/** Byte-stable PNGs of a look, one per frame (particles have four, other recipes one). */
export function artFramePngs(look: ArtLook): Uint8Array[] {
  const pixels = artPixels(look);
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
