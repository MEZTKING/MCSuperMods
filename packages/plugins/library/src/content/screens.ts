/**
 * Screens of a project's own for the library's flows and examples (`msm:screen`, ADR 0142 D2,
 * D3; B1012): a crate's rows of nine and a furnace-like machine screen of up to four inputs, a
 * fuel slot and up to four outputs, each with MSM's own pictures (`assets/gui.ts`): the
 * background `<ns>:gui/container/<id>` and, for a machine, the full bars
 * `<ns>:gui/container/<id>_arrow` and `<ns>:gui/container/<id>_flame`. The screen element is
 * `<ns>:<id>_screen`; the block names it in its container's or machine's `screen`.
 */
import type { ContentBundleAsset, ContentBundleElement, JsonObject } from '@msm/plugin-api';
import {
  fuelFlamePng,
  type GuiSlotFrame,
  progressArrowPng,
  screenBackgroundPng,
} from '../assets/gui';
import { element, KINDS, rl } from './bundle';

/** A screen element and the pictures it names. */
export interface ScreenParts {
  /** The screen's id, `<ns>:<id>_screen`: the value of the block's `screen`. */
  id: string;
  element: ContentBundleElement;
  assets: ContentBundleAsset[];
}

/** One slot of a screen. */
interface Slot {
  role: 'storage' | 'input' | 'fuel' | 'output';
  index: number;
  x: number;
  y: number;
}

/** The background picture's id and asset path. */
const backgroundId = (namespace: string, id: string): string =>
  rl(namespace, `gui/container/${id}`);
const asset = (namespace: string, path: string, bytes: Uint8Array): ContentBundleAsset => ({
  namespace,
  path: `textures/${path}.png`,
  bytes,
});

/** A screen's height for `rows` rows of nine above the player's inventory (166 for three). */
export function crateScreenHeight(rows: number): number {
  return 112 + rows * 18;
}

/**
 * A crate's own screen: `rows` rows of nine storage slots from 8, 18 and the player's inventory
 * in its default place (8, and 82 above the bottom), on MSM's own panel.
 */
export function crateScreen(
  namespace: string,
  id: string,
  displayName: string,
  rows: number,
): ScreenParts {
  const height = crateScreenHeight(rows);
  const slots: Slot[] = Array.from({ length: rows * 9 }, (_unused, index) => ({
    role: 'storage',
    index,
    x: 8 + (index % 9) * 18,
    y: 18 + Math.floor(index / 9) * 18,
  }));
  const screenId = rl(namespace, `${id}_screen`);
  const background = backgroundId(namespace, id);
  const data: JsonObject = {
    format: 1,
    size: { width: 176, height },
    background,
    title: { x: 8, y: 6 },
    slots: slots.map((slot) => ({ ...slot })),
  };
  return {
    id: screenId,
    element: element(
      screenId,
      KINDS.screen,
      data,
      `The ${displayName}'s own screen (msm:screen): ${rows} row${rows === 1 ? '' : 's'} of nine slots over the player's inventory, on a picture of MSM's own drawing (${background}, a grey panel with sunken slot frames). It replaces the vanilla chest screen in the Fabric mod jar; a vanilla game, which cannot load it, opens the chest screen. Change the picture, the slots' places or the title in the Screen Studio.`,
    ),
    assets: [
      asset(
        namespace,
        `gui/container/${id}`,
        screenBackgroundPng({
          width: 176,
          height,
          slots: slots.map(({ x, y }) => ({ x, y })),
          inventory: { x: 8, y: height - 82 },
        }),
      ),
    ],
  };
}

/** What a machine's screen holds: its inputs, whether it burns fuel, and its outputs. */
export interface MachineScreenShape {
  inputs: number;
  fuel: boolean;
  outputs: number;
  /**
   * A machine without `slots`: it keeps the furnace's three slots, input 0, fuel 1 and output 2,
   * whatever its power (ADR 0142 D3), so a machine that burns no fuel still has its output at 2.
   */
  furnace?: boolean;
}

/**
 * The slots of a furnace-like machine screen (ADR 0142 D3's order: inputs, then fuel, then
 * outputs): the inputs in a row ending at 56, 17 (centred at 56, 35 without fuel), the fuel at
 * 56, 53, the main output in a big frame at 116, 35 and the byproducts in a column at 146.
 */
export function machineScreenSlots(shape: MachineScreenShape): Slot[] {
  const slots: Slot[] = [];
  const inputY = shape.fuel ? 17 : 35;
  for (let n = 0; n < shape.inputs; n += 1) {
    slots.push({ role: 'input', index: n, x: 56 - (shape.inputs - 1 - n) * 18, y: inputY });
  }
  if (shape.fuel) slots.push({ role: 'fuel', index: shape.inputs, x: 56, y: 53 });
  const first = shape.inputs + (shape.fuel || shape.furnace === true ? 1 : 0);
  slots.push({ role: 'output', index: first, x: 116, y: 35 });
  const extra = shape.outputs - 1;
  for (let n = 0; n < extra; n += 1) {
    slots.push({
      role: 'output',
      index: first + 1 + n,
      x: 146,
      y: Math.round(35 + (n - (extra - 1) / 2) * 18),
    });
  }
  return slots;
}

/**
 * A machine's own screen: {@link machineScreenSlots} with the progress arrow at 79, 34 and, for a
 * machine that burns fuel, the flame at 56, 36, on MSM's own panel and bars.
 */
export function machineScreen(
  namespace: string,
  id: string,
  displayName: string,
  shape: MachineScreenShape,
): ScreenParts {
  const slots = machineScreenSlots(shape);
  const screenId = rl(namespace, `${id}_screen`);
  const background = backgroundId(namespace, id);
  const arrow = rl(namespace, `gui/container/${id}_arrow`);
  const flame = rl(namespace, `gui/container/${id}_flame`);
  const bars: JsonObject[] = [{ source: 'progress', x: 79, y: 34, picture: arrow }];
  if (shape.fuel) bars.push({ source: 'fuel', x: 56, y: 36, picture: flame });
  const data: JsonObject = {
    format: 1,
    size: { width: 176, height: 166 },
    background,
    slots: slots.map((slot) => ({ ...slot })),
    bars,
  };
  const frames: GuiSlotFrame[] = slots.map((slot) => ({
    x: slot.x,
    y: slot.y,
    ...(slot.role === 'output' && slot.x === 116 ? { big: true } : {}),
  }));
  const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
  const assets = [
    asset(
      namespace,
      `gui/container/${id}`,
      screenBackgroundPng({
        width: 176,
        height: 166,
        slots: frames,
        inventory: { x: 8, y: 84 },
        arrow: { x: 79, y: 34 },
        ...(shape.fuel ? { flame: { x: 56, y: 36 } } : {}),
      }),
    ),
    asset(namespace, `gui/container/${id}_arrow`, progressArrowPng()),
  ];
  if (shape.fuel) assets.push(asset(namespace, `gui/container/${id}_flame`, fuelFlamePng()));
  return {
    id: screenId,
    element: element(
      screenId,
      KINDS.screen,
      data,
      `The ${displayName}'s own screen (msm:screen): ${plural(shape.inputs, 'input')}${shape.fuel ? ', a fuel slot' : ''} and ${plural(shape.outputs, 'output')} (the inputs first, then the fuel, then the outputs, as the machine numbers its slots), with a progress arrow${shape.fuel ? ' and a fuel flame' : ''} drawn cut by the machine's values, on pictures of MSM's own drawing (${background}). It replaces the vanilla furnace screen in the Fabric mod jar; a vanilla game cannot load it. Change the pictures, the slots' places or add labels in the Screen Studio.`,
    ),
    assets,
  };
}
