/**
 * Lowering of `msm:screen` (ADR 0142 D2): the runtime definition `msm/<ns>/screen/<path>.json`
 * (layer `msm`, the Fabric mod jar only). The background and bar pictures are the project's
 * ordinary resource pack pictures and a label is a language key or plain text, so the screen
 * writes nothing else. Also the slot facts of the blocks that name a screen: how many slots a
 * container or machine has and what each machine slot is for (ADR 0142 D3), read by the screen
 * and display validators and by the Studios.
 */
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { DEFINITION_FORMAT } from './block';
import { BlocksItemsLoweringError, isRecord, splitResourceLocation } from './paths';
import { containerOf, machineOf } from './types';

/** The runtime folder `msm/<namespace>/screen/<path>.json` (ADR 0142 D2). */
export function screenPath(namespace: string, path: string): string {
  return `msm/${namespace}/screen/${path}.json`;
}

/** The size of a screen without `size`: a chest's, 176 by 166 (ADR 0142 D2). */
export const DEFAULT_SCREEN_SIZE = Object.freeze({ width: 176, height: 166 });

/** Where the title goes without `title`: 8, 6 (ADR 0142 D2). */
export const DEFAULT_SCREEN_TITLE = Object.freeze({ x: 8, y: 6 });

/** The side of a slot's item area in GUI pixels (ADR 0142 D2). */
export const SCREEN_ITEM_AREA = 16;

/**
 * The default place of the player's inventory: 8 from the left and 82 above the bottom, so 8, 84
 * in a 176 by 166 screen (ADR 0142 D2; B1001's `ScreenDefinition`).
 */
export const DEFAULT_INVENTORY_LEFT = 8;
/** The default inventory's distance above the screen's bottom edge (82). */
export const DEFAULT_INVENTORY_ABOVE_BOTTOM = 82;

/** What a slot of a screen is for (`::msm::screen::ScreenSlotRole`). */
export type ScreenSlotRole = 'storage' | 'input' | 'fuel' | 'output';

/**
 * The definition of a screen: the element data with `format` set to the format this plugin
 * writes; every other field passes through unchanged (the element has no editor-only fields).
 *
 * @throws {@link BlocksItemsLoweringError} If the data is not an object.
 */
export function screenDefinition(element: Element): JsonObject {
  if (!isRecord(element.data)) {
    throw new BlocksItemsLoweringError(`Element ${element.id}: screen data must be an object.`);
  }
  const definition = structuredClone(element.data);
  definition.format = DEFINITION_FORMAT;
  return definition;
}

/**
 * Lowers an `msm:screen` element to its definition (layer `msm`, schema
 * `msm:screen_definition`). Vanilla packs leave it out (`blocks-items.screen-needs-jar`).
 *
 * @throws {@link BlocksItemsLoweringError} If the id is unsafe or the data is not an object.
 */
export function lowerScreen(element: Element): OutputFile[] {
  const { namespace, path } = splitResourceLocation(element.id);
  return [
    {
      path: screenPath(namespace, path),
      contents: screenDefinition(element),
      layer: 'msm',
      schema: MSM_SCHEMA_REFS.screenDefinition,
    },
  ];
}

/** The screen a container or machine of block data names, when it names one. */
export function blockScreenOf(data: Json | undefined): string | undefined {
  const component = machineOf(data) ?? containerOf(data);
  const screen = component?.screen;
  return typeof screen === 'string' && screen.length > 0 ? screen : undefined;
}

const count = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback;

/** Whether a machine burns fuel (`power` absent or `fuel`). */
export function machineBurnsFuel(machine: JsonObject): boolean {
  return machine.power === undefined || machine.power === 'fuel';
}

/**
 * What each slot of a machine is for, by index (ADR 0142 D3): the inputs first, then the fuel
 * slot with `power` `fuel`, then the outputs. A machine without `slots` keeps the furnace's
 * three slots (input 0, fuel 1, output 2) whatever its power, as the runtime has done since ADR
 * 0075.
 */
export function machineSlotRoles(machine: JsonObject): ScreenSlotRole[] {
  const slots = isRecord(machine.slots) ? machine.slots : undefined;
  if (slots === undefined) return ['input', 'fuel', 'output'];
  const inputs = count(slots.inputs, 1);
  const outputs = count(slots.outputs, 1);
  return [
    ...Array.from({ length: inputs }, (): ScreenSlotRole => 'input'),
    ...(machineBurnsFuel(machine) ? (['fuel'] as ScreenSlotRole[]) : []),
    ...Array.from({ length: outputs }, (): ScreenSlotRole => 'output'),
  ];
}

/** Slots of a container layout (ADR 0074 D1): a chest's rows of nine, a hopper's 5, a dispenser's 9, a holder's `size`. */
function containerSlotCount(container: JsonObject): number {
  switch (container.layout) {
    case 'hopper':
      return 5;
    case 'dispenser':
      return 9;
    case 'none':
      return count(container.size, 1);
    default:
      // A double chest's screen shows both halves (ADR 0104 D4).
      return count(container.rows, 3) * 9 * (container.double === true ? 2 : 1);
  }
}

/**
 * How many slots a block's `msm:machine` or `msm:container` has, or `undefined` for a block
 * with neither: the slots a screen's `index` and a display's `slot` may name.
 */
export function blockSlotCount(data: Json | undefined): number | undefined {
  const machine = machineOf(data);
  if (machine !== undefined) return machineSlotRoles(machine).length;
  const container = containerOf(data);
  return container === undefined ? undefined : containerSlotCount(container);
}
