/**
 * Mob skins drawn by Blockloom (B955): a coat painted by `@blockloom/core`'s `generateSkin` on
 * the layout of the mob's own model (its box-UV cubes at its texture size, or the core's
 * `humanoid` and `quadruped` layouts where the model is one of them), with a face on the head,
 * the saddle in leather, and the look's coat, colours, seed, knobs and palette. A mob skin is not
 * one of the picture slots of the recipe table: its size and boxes are the model's, so it is
 * drawn here beside them, under the id `mob_skin` in its note and in the Draw dialog. While the
 * library works out kinds nothing is drawn: the placeholder box skin stands in (ADR 0141 D6).
 *
 * @packageDocumentation
 */

import { boxSkinPng, DEFAULT_COLOUR, encodePng, mobSkinPng, type Rgb } from '../assets/png';
import { isProbing } from './blockloom/core';
import type { MobSkinLayout } from './blockloom/shapes';
import {
  type BlockloomLook,
  blockloomDrawingNote,
  blockloomMobSkinDrawing,
} from './blockloom/style';
import type { ArtPixels } from './info';

/** A mob skin's look: its layout, colours, coat (the finish), seed, and the taste loop's knobs. */
export interface ArtSkinLook
  extends Omit<BlockloomLook, 'recipe' | 'detail' | 'description' | 'colour'> {
  /** The main colour; defaults to the placeholder's. */
  readonly colour?: Rgb | undefined;
  /** The model's boxes and texture size. */
  readonly layout: MobSkinLayout;
}

/** The pixels of a mob skin drawn by Blockloom, one frame of the layout's size, with its note. */
export function artSkinPixels(look: ArtSkinLook): ArtPixels {
  const drawn = blockloomMobSkinDrawing({ ...look, colour: look.colour ?? DEFAULT_COLOUR });
  return {
    width: drawn.width,
    height: drawn.height,
    frames: 1,
    data: drawn.data,
    note: blockloomDrawingNote(drawn),
  };
}

/**
 * A byte-stable PNG of a mob skin (with its `blockloom` note). While the library works out
 * kinds, the placeholder skin: the box skin of the layout's boxes, or the two-tone checker of
 * a sheet without boxes (vanilla mob variants).
 */
export function artSkinPng(look: ArtSkinLook): Uint8Array {
  const { width, height, boxes } = look.layout;
  if (isProbing()) {
    const colour = look.colour ?? DEFAULT_COLOUR;
    return boxes.length === 0
      ? mobSkinPng(width, height, { colour })
      : boxSkinPng([...boxes], width, height, { colour });
  }
  const pixels = artSkinPixels(look);
  return encodePng(pixels.data, pixels.width, pixels.height, {
    blockloom: pixels.note ?? '',
  });
}
