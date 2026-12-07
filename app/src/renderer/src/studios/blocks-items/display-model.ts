/**
 * Pure helpers of the Block Studio's **What it shows** section (ADR 0142 D4, D14; B1011): the
 * `msm:display` component's items and model as the section edits them, which slots a block has,
 * the animation each toggle plays (the simulation's `displayAnimation`, shared with Try it), the
 * warning at the target's `client.displays.warnItemsInView`, and where each shown item is drawn
 * in the section's picture. No React, no session.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { DISPLAY_COMPONENT } from '@msm/plugin-blocks-items';
import { blocksInViewBeforeSlow, type DisplayStates } from '@msm/sim';
import { asObject } from './blocks-items-model';

type JsonObject = { [key: string]: Json };

/** The element path of the display component. */
export const DISPLAY_PATH: readonly string[] = Object.freeze(['components', DISPLAY_COMPONENT]);

/** The most items a block shows without the target's facts (B1000: 9). */
export const DEFAULT_MAX_ITEMS = 9;
/** The warning's number of shown items in view without the target's facts (B1000: 200). */
export const DEFAULT_WARN_ITEMS = 200;

/** How a shown item is drawn, in words. */
export const DISPLAY_HOW_LABELS: Readonly<Record<string, string>> = Object.freeze({
  item: 'As an item',
  block: 'As a block',
  flat: 'Flat, like an item frame',
});

/** The display toggles of the section's picture, in order. */
export const DISPLAY_TOGGLES: readonly { key: keyof DisplayStates; label: string }[] =
  Object.freeze([
    { key: 'open', label: 'Open' },
    { key: 'lit', label: 'Working' },
    { key: 'powered', label: 'Powered' },
  ]);

/** The block states each `play` key is played in, in words. */
export const PLAY_LABELS: Readonly<Record<string, string>> = Object.freeze({
  idle: 'Always (idle)',
  open: 'While open',
  lit: 'While working',
  powered: 'While powered',
});

/** The display component of block data, as an object (empty when absent). */
export function displayOf(data: Json | undefined): JsonObject {
  return asObject(asObject(asObject(data).components)[DISPLAY_COMPONENT]);
}

/** Whether block data has a display. */
export function hasDisplay(data: Json | undefined): boolean {
  return asObject(asObject(data).components)[DISPLAY_COMPONENT] !== undefined;
}

/** The shown items of a display component. */
export function displayItems(display: Json | undefined): JsonObject[] {
  const items = asObject(display).items;
  if (!Array.isArray(items)) return [];
  return items.filter(
    (entry): entry is JsonObject =>
      typeof entry === 'object' && entry !== null && !Array.isArray(entry),
  );
}

const positive = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback;

/**
 * How many slots the block's container or machine has, or `undefined` for neither: a machine's
 * inputs, fuel slot (when it burns fuel) and outputs; a chest's rows of nine (both halves when
 * double), a hopper's 5, a dispenser's 9, a holder's `size`. The same count as the plugin's
 * `blockSlotCount`, which `@msm/plugin-blocks-items` does not export (a follow-up).
 */
export function slotsOf(data: Json | undefined): number | undefined {
  const components = asObject(asObject(data).components);
  const machine = components['msm:machine'];
  if (typeof machine === 'object' && machine !== null && !Array.isArray(machine)) {
    const slots = asObject(machine.slots);
    const fuel = machine.power === undefined || machine.power === 'fuel' ? 1 : 0;
    return positive(slots.inputs, 1) + fuel + positive(slots.outputs, 1);
  }
  const container = components['msm:container'];
  if (typeof container !== 'object' || container === null || Array.isArray(container))
    return undefined;
  switch (container.layout) {
    case 'hopper':
      return 5;
    case 'dispenser':
      return 9;
    case 'none':
      return positive(container.size, 1);
    default:
      return positive(container.rows, 3) * 9 * (container.double === true ? 2 : 1);
  }
}

/** A new shown item: the first slot not shown yet, a little above the block's top centre. */
export function newDisplayItem(items: readonly JsonObject[]): JsonObject {
  const used = new Set(items.map((item) => item.slot));
  let slot = 0;
  while (used.has(slot)) slot += 1;
  return { offset: [0.5, 1.1, 0.5], slot };
}

/** The display after adding an item (nothing past `max`). */
export function withItemAdded(display: Json | undefined, max = DEFAULT_MAX_ITEMS): JsonObject {
  const out = { ...asObject(display) };
  const items = displayItems(display);
  if (items.length >= max) return out;
  out.items = [...items, newDisplayItem(items)];
  return out;
}

/** The display after removing item `index`; the list goes when it is empty. */
export function withItemRemoved(display: Json | undefined, index: number): JsonObject {
  const out = { ...asObject(display) };
  const items = displayItems(display).filter((_, at) => at !== index);
  if (items.length === 0) delete out.items;
  else out.items = items;
  return out;
}

/** The display after setting one field of item `index` (`undefined` removes it). */
export function withItemField(
  display: Json | undefined,
  index: number,
  key: string,
  value: Json | undefined,
): JsonObject {
  const out = { ...asObject(display) };
  out.items = displayItems(display).map((item, at) => {
    if (at !== index) return item;
    const next = { ...item };
    if (value === undefined) delete next[key];
    else next[key] = value;
    return next;
  });
  return out;
}

/** One coordinate of a `[x, y, z]` value (0 when absent). */
export function coordinate(value: Json | undefined, axis: 0 | 1 | 2): number {
  if (!Array.isArray(value)) return 0;
  const part = value[axis];
  return typeof part === 'number' ? part : 0;
}

/** A `[x, y, z]` value after setting one coordinate. */
export function withCoordinate(
  value: Json | undefined,
  axis: 0 | 1 | 2,
  next: number,
  fallback: readonly [number, number, number] = [0, 0, 0],
): number[] {
  const out = [0, 1, 2].map((i) =>
    Array.isArray(value) ? coordinate(value, i as 0 | 1 | 2) : (fallback[i] ?? 0),
  );
  out[axis] = next;
  return out;
}

/** The display after turning the model on (a geometry and texture to fill in) or off. */
export function withModel(display: Json | undefined, on: boolean): JsonObject {
  const out = { ...asObject(display) };
  if (on)
    out.model =
      asObject(out.model).geometry === undefined
        ? { geometry: '', texture: '' }
        : (out.model ?? {});
  else delete out.model;
  return out;
}

/** The display after setting one model field; a `play` key goes through {@link withPlay}. */
export function withModelField(display: Json | undefined, key: string, value: string): JsonObject {
  const out = { ...asObject(display) };
  const model = { ...asObject(out.model) };
  if (value === '' && key === 'animations') delete model.animations;
  else model[key] = value;
  if (key === 'animations') delete model.play;
  out.model = model;
  return out;
}

/** The display after choosing the animation one state plays (`''` removes it). */
export function withPlay(display: Json | undefined, state: string, animation: string): JsonObject {
  const out = { ...asObject(display) };
  const model = { ...asObject(out.model) };
  const play = { ...asObject(model.play) };
  if (animation === '') delete play[state];
  else play[state] = animation;
  if (Object.keys(play).length === 0) delete model.play;
  else model.play = play;
  out.model = model;
  return out;
}

/**
 * The warning of **What it shows** (ADR 0142 D4 as amended): "About N of these in view at once
 * can slow the game", N the target's `warnItemsInView` over the block's shown items (22 for
 * nine); `undefined` when the block shows no items.
 */
export function displayWarning(
  shownItems: number,
  warnItemsInView = DEFAULT_WARN_ITEMS,
): string | undefined {
  const blocks = blocksInViewBeforeSlow(shownItems, warnItemsInView);
  return blocks === undefined
    ? undefined
    : `About ${blocks} of these in view at once can slow the game.`;
}

/** Where the picture draws a shown item: x right, y up, z towards the viewer, in blocks. */
export interface PicturePoint {
  readonly left: number;
  readonly top: number;
}

/**
 * The picture's place of an offset `[x, y, z]` from the block's corner: a front three-quarter
 * view with the block's corner cube drawn `size` pixels a block, origin at the cube's front
 * bottom-left corner `origin`.
 */
export function picturePoint(
  offset: readonly [number, number, number],
  size: number,
  origin: { x: number; y: number },
): PicturePoint {
  const [x, y, z] = offset;
  // x goes right, z goes towards the viewer and down-left a half, y goes up.
  return {
    left: origin.x + x * size + (1 - z) * size * 0.5,
    top: origin.y - y * size - (1 - z) * size * 0.35,
  };
}
