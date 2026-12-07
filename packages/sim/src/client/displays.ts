/**
 * Block displays (ADR 0142 D4, `msm:display`, the Studio's **What it shows**): what a block shows
 * on itself, read from the lowered block definitions as the runtime reads them, and what each
 * display block in the area shows now: the items of its shown slots (the preview's containers
 * hold what commands put in them, `commands/containers.ts`) and the animation its model plays by
 * the block's state: `open` while the block's `open` state is true, then `lit`, then `powered`,
 * and `idle` otherwise (ADR 0142 D4).
 *
 * Also the warning of **What it shows** (ADR 0142 D4 as amended): about
 * `warnItemsInView / shown items` blocks in view at once can slow the game
 * ({@link blocksInViewBeforeSlow}).
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import { containerItems } from '../commands/containers.js';
import type { BlockPos, BlockState, SimFiles, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import { readVec3 } from './emitters.js';

/** How a shown item is drawn (the format's `DisplayHow`). */
export type DisplayHow = 'item' | 'block' | 'flat';

/** A shown item's size without `scale` (B1001's default). */
export const DISPLAY_ITEM_SCALE = 0.5;

/** One shown item with its defaults resolved. */
export interface DisplayItemLook {
  readonly slot: number;
  /** From the block's corner, in blocks. */
  readonly offset: Vec3;
  /** In degrees. */
  readonly rotation: Vec3;
  readonly scale: number;
  /** Turns a second about the vertical axis. */
  readonly spin: number;
  readonly how: DisplayHow;
}

/** The animation each state plays (`play`). */
export interface DisplayPlay {
  readonly idle?: string;
  readonly open?: string;
  readonly lit?: string;
  readonly powered?: string;
}

/** A block's display. */
export interface DisplayLook {
  readonly items: readonly DisplayItemLook[];
  readonly model?: {
    readonly geometry: string;
    readonly texture: string;
    readonly animations?: string;
    readonly play: DisplayPlay;
  };
}

/** The block states that drive a display's model. */
export interface DisplayStates {
  readonly open: boolean;
  readonly lit: boolean;
  readonly powered: boolean;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** A display component, read as the runtime reads it; `undefined` when it shows nothing. */
export function readDisplay(component: Json | undefined): DisplayLook | undefined {
  if (!isRecord(component)) return undefined;
  const items = (Array.isArray(component.items) ? component.items : []).flatMap(
    (entry): DisplayItemLook[] => {
      if (!isRecord(entry) || typeof entry.slot !== 'number' || !Number.isInteger(entry.slot)) {
        return [];
      }
      const how: DisplayHow = entry.how === 'block' || entry.how === 'flat' ? entry.how : 'item';
      return [
        Object.freeze({
          slot: entry.slot,
          offset: readVec3(entry.offset),
          rotation: readVec3(entry.rotation),
          scale:
            typeof entry.scale === 'number' && entry.scale > 0 ? entry.scale : DISPLAY_ITEM_SCALE,
          spin: typeof entry.spin === 'number' && Number.isFinite(entry.spin) ? entry.spin : 0,
          how,
        }),
      ];
    },
  );
  const modelRaw = isRecord(component.model) ? component.model : undefined;
  const geometry = nonEmpty(modelRaw?.geometry);
  const texture = nonEmpty(modelRaw?.texture);
  const animations = nonEmpty(modelRaw?.animations);
  const playRaw = isRecord(modelRaw?.play) ? (modelRaw?.play as JsonObject) : {};
  const play: DisplayPlay = Object.freeze(
    Object.fromEntries(
      (['idle', 'open', 'lit', 'powered'] as const).flatMap((key) => {
        const name = nonEmpty(playRaw[key]);
        return name === undefined ? [] : [[key, name]];
      }),
    ),
  );
  const model =
    geometry === undefined || texture === undefined
      ? undefined
      : Object.freeze({
          geometry,
          texture,
          ...(animations === undefined ? {} : { animations }),
          play,
        });
  if (items.length === 0 && model === undefined) return undefined;
  return Object.freeze({ items, ...(model === undefined ? {} : { model }) });
}

/** The animation a display's model plays in `states` (`undefined`: it stands still). */
export function displayAnimation(look: DisplayLook, states: DisplayStates): string | undefined {
  const play = look.model?.play;
  if (play === undefined) return undefined;
  if (states.open && play.open !== undefined) return play.open;
  if (states.lit && play.lit !== undefined) return play.lit;
  if (states.powered && play.powered !== undefined) return play.powered;
  return play.idle;
}

/** The display states of a block state (its `open`, `lit` and `powered` properties). */
export function displayStatesOf(state: BlockState): DisplayStates {
  const on = (name: string): boolean => state.properties[name] === 'true';
  return { open: on('open'), lit: on('lit'), powered: on('powered') };
}

const BLOCK_PATH = /^msm\/([a-z0-9_.-]+)\/block\/([a-z0-9_./-]+)\.json$/;

/** Every project block with a display, by block id. */
export function readDisplays(files: SimFiles): Map<string, DisplayLook> {
  const out = new Map<string, DisplayLook>();
  for (const path of [...files.keys()].sort()) {
    const match = BLOCK_PATH.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    const components =
      isRecord(definition) && isRecord(definition.components) ? definition.components : {};
    const look = readDisplay(components['msm:display']);
    if (look !== undefined) out.set(`${match[1]}:${match[2]}`, look);
  }
  return out;
}

/** One shown item in the area: its place and what its slot holds now. */
export interface ShownItem extends DisplayItemLook {
  /** The item in the slot, or `undefined` for an empty slot (nothing is drawn). */
  readonly item?: string;
}

/** A display block in the area and what it shows now. */
export interface DisplayInArea {
  readonly pos: BlockPos;
  readonly block: string;
  readonly look: DisplayLook;
  readonly states: DisplayStates;
  /** The model's animation by the block's state. */
  readonly animation?: string;
  readonly items: readonly ShownItem[];
}

/** Every display block in `world` and what it shows now, in position order. */
export function displaysIn(
  world: SimWorld,
  looks: ReadonlyMap<string, DisplayLook>,
): DisplayInArea[] {
  if (looks.size === 0) return [];
  const out: DisplayInArea[] = [];
  for (let y = 0; y < world.sizeY; y += 1) {
    for (let z = 0; z < world.sizeZ; z += 1) {
      for (let x = 0; x < world.sizeX; x += 1) {
        const pos = { x, y, z };
        const state = world.get(pos);
        if (state === null) continue;
        const look = looks.get(state.name);
        if (look === undefined) continue;
        const states = displayStatesOf(state);
        const held = containerItems(world.blockEntity(pos) as JsonObject | undefined);
        const animation = displayAnimation(look, states);
        out.push({
          pos,
          block: state.name,
          look,
          states,
          ...(animation === undefined ? {} : { animation }),
          items: look.items.map((item) => {
            const stack = held.find((entry) => entry.slot === item.slot)?.stack;
            return stack === undefined ? item : { ...item, item: stack.id };
          }),
        });
      }
    }
  }
  return out;
}

/**
 * How many blocks with `shownItems` items each can be in view at once before the game may slow
 * (ADR 0142 D4 as amended): `warnItemsInView` (the target's 200) over the block's items, rounded
 * down; 22 for a block that shows nine. `undefined` for a block that shows no items.
 */
export function blocksInViewBeforeSlow(
  shownItems: number,
  warnItemsInView: number,
): number | undefined {
  if (shownItems <= 0) return undefined;
  return Math.floor(warnItemsInView / shownItems);
}
