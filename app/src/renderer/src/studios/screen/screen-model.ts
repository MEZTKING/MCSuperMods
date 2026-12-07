/**
 * The Screen Studio's model (ADR 0142 D2, D14): the blocks that open a screen, the edits the
 * Studio makes (a slot, a bar, a label or the inventory moved, a row of slots added) and Run it's
 * machine for a block. Pure: no React, no session.
 *
 * @packageDocumentation
 */

import type { Element, Json, JsonObject, Project } from '@msm/plugin-api';
import {
  BLOCK_KIND,
  blockScreenOf,
  blockSlotCount,
  containerOf,
  machineOf,
  machineRecipeEntries,
  machineSlotRoles,
} from '@msm/plugin-blocks-items';
import { type RunKind, type RunMachine, runMachineOf } from './run-it';
import {
  type Pair,
  type ScreenGeometry,
  type ScreenSlotRole,
  screenGeometry,
  screenSizeOf,
  screenSlotsOf,
} from './screen-layout';

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A block that opens the screen. */
export interface ScreenUser {
  /** The block's id. */
  id: string;
  /** The block's name. */
  name: string;
  kind: RunKind;
  /** How many slots the block has (the slots a screen's index may name). */
  slotCount: number;
  /** What each of a machine's slots is for, by index; `undefined` for a container. */
  roles: ScreenSlotRole[] | undefined;
  /** Run it's machine, for a machine. */
  machine: RunMachine | undefined;
  /** Whether Run it uses a sample recipe (the machine has none of its own). */
  sampleRecipe: boolean;
}

/** The words of an id's path: `demo:iron_crate` reads "Iron crate". */
export function wordsOfId(id: string): string {
  const path = id.slice(id.indexOf(':') + 1);
  const last = path.split('/').pop() ?? path;
  const words = last.replace(/[_-]+/g, ' ').trim();
  return words === '' ? 'Block' : words.charAt(0).toUpperCase() + words.slice(1);
}

/** A block's name: its `display_name`, else the words of its id. */
export function blockNameOf(element: Element): string {
  const data = isRecord(element.data) ? element.data : {};
  const name = data.display_name;
  return typeof name === 'string' && name.trim() !== '' ? name : wordsOfId(element.id);
}

/** The blocks of `project` whose container or machine names screen `screenId`, in project order. */
export function screenUsers(project: Project, screenId: string): ScreenUser[] {
  const out: ScreenUser[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== BLOCK_KIND || blockScreenOf(element.data) !== screenId) continue;
      const data = isRecord(element.data) ? element.data : {};
      const machine = machineOf(data);
      const container = machine === undefined ? containerOf(data) : undefined;
      if (machine === undefined && container === undefined) continue;
      const roles = machine === undefined ? undefined : machineSlotRoles(machine);
      const run =
        machine === undefined || roles === undefined
          ? undefined
          : runMachineOf(machine, machineRecipeEntries(data), roles);
      out.push({
        id: element.id,
        name: blockNameOf(element),
        kind: machine === undefined ? 'container' : 'machine',
        slotCount: blockSlotCount(data) ?? 0,
        roles,
        machine: run?.machine,
        sampleRecipe: run?.sample ?? false,
      });
    }
  }
  return out;
}

/** Keeps a thing of `width` by `height` at `x`, `y` on the background (whole pixels). */
export function clampPlace(
  x: number,
  y: number,
  width: number,
  height: number,
  size: { width: number; height: number },
): Pair {
  const room = (value: number, extent: number, of: number): number => {
    const most = Math.max(0, Math.min(256, of - extent));
    return Math.min(most, Math.max(0, Math.round(value)));
  };
  return [room(x, width, size.width), room(y, height, size.height)];
}

/**
 * The data at `pointer` with its place moved to `x`, `y`: a slot, a bar or a label (`/slots/2`),
 * the title (`/title`, from its default place) or the player's inventory (`/player_inventory`).
 */
export function movedValue(data: Json, pointer: string, x: number, y: number): Json | undefined {
  if (!isRecord(data)) return undefined;
  if (pointer === '/title') {
    const title = isRecord(data.title) ? data.title : {};
    return { ...title, x, y };
  }
  if (pointer === '/player_inventory') return { x, y };
  const match = /^\/(slots|bars|labels)\/(\d+)$/.exec(pointer);
  if (match === null) return undefined;
  const list = data[match[1] as string];
  const entry = Array.isArray(list) ? list[Number(match[2])] : undefined;
  return isRecord(entry) ? { ...entry, x, y } : undefined;
}

/** The role a new slot at block slot `index` gets: the machine's role there, else storage. */
export function roleForIndex(index: number, user: ScreenUser | undefined): ScreenSlotRole {
  return user?.roles?.[index] ?? 'storage';
}

/** A new row of slots, or why there is no room for one. */
export type NewRow = { slots: Json[] } | { reason: string };

/**
 * The screen's slots with a row added under the lowest one (8 from the left, 18 apart; the first
 * row at 18, under the title): up to a row of nine, as many as fit across, as the screen may still
 * have and, for a block that opens it, as many of the block's slots as no slot shows yet.
 */
export function addRowOfSlots(
  data: Json,
  user: ScreenUser | undefined,
  geometry: ScreenGeometry = screenGeometry(),
): NewRow {
  const list = isRecord(data) && Array.isArray(data.slots) ? data.slots : [];
  const slots = screenSlotsOf(data);
  const size = screenSizeOf(data, geometry);
  const { slotSize, itemArea } = geometry;
  const left = geometry.inventory.left;
  const y = slots.length === 0 ? 18 : Math.max(...slots.map((slot) => slot.y)) + slotSize;
  if (y + itemArea > size.height) {
    return { reason: 'There is no room under the lowest slots. Make the screen taller first.' };
  }
  const across = Math.min(
    geometry.inventory.columns,
    Math.floor((size.width - left - itemArea) / slotSize) + 1,
  );
  const room = geometry.maxSlots - list.length;
  const used = new Set(slots.map((slot) => slot.index));
  const free: number[] = [];
  const limit = user === undefined ? geometry.maxSlots : user.slotCount;
  for (let index = 0; index < limit && free.length < Math.min(across, room); index += 1) {
    if (!used.has(index)) free.push(index);
  }
  if (room <= 0) return { reason: `A screen holds at most ${String(geometry.maxSlots)} slots.` };
  if (free.length === 0) {
    return {
      reason: `Every one of the ${String(user?.slotCount ?? 0)} slots of ${user?.name ?? 'the block'} is on the screen already.`,
    };
  }
  if (across <= 0) return { reason: 'The screen is too narrow for a slot.' };
  const added = free.map(
    (index, column): Json => ({
      index,
      role: roleForIndex(index, user),
      x: left + column * slotSize,
      y,
    }),
  );
  return { slots: [...list, ...added] };
}

/** The ids of every texture the screen draws: the background and the bar pictures. */
export function screenPictureIds(data: Json | undefined): string[] {
  if (!isRecord(data)) return [];
  const out: string[] = [];
  if (typeof data.background === 'string' && data.background !== '') out.push(data.background);
  if (Array.isArray(data.bars)) {
    for (const bar of data.bars) {
      if (isRecord(bar) && typeof bar.picture === 'string' && bar.picture !== '')
        out.push(bar.picture);
    }
  }
  return [...new Set(out)];
}

/** The jar path of a texture id: `ns:gui/container/x` is `assets/ns/textures/gui/container/x.png`. */
export function texturePath(id: string, textures = 'textures'): string {
  const colon = id.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : id.slice(0, colon);
  const path = colon < 0 ? id : id.slice(colon + 1);
  return `assets/${namespace}/${textures}/${path}.png`;
}

/** The words of what a slot is for. */
export const SLOT_ROLE_WORDS: Readonly<Record<ScreenSlotRole, string>> = Object.freeze({
  storage: 'Holds items',
  input: 'Takes what the block works on',
  fuel: 'Takes fuel',
  output: 'Gives out what is made',
});

/** The words of what a bar shows. */
export const BAR_SOURCE_WORDS: Readonly<Record<'progress' | 'fuel', string>> = Object.freeze({
  progress: 'How far the work is',
  fuel: 'Fuel left',
});

/** The words of which way a bar fills. */
export const BAR_DIRECTION_WORDS: Readonly<Record<'right' | 'left' | 'up' | 'down', string>> =
  Object.freeze({
    right: 'To the right',
    left: 'To the left',
    up: 'Upwards',
    down: 'Downwards',
  });
