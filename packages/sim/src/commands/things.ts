/**
 * The things games summon that Try it draws and acts for (B744, ADR 0132 K22, K23 and GL18):
 *
 * - `minecraft:marker`: kept for commands and never seen, as in the game (no line).
 * - `minecraft:block_display`: drawn as an outline of one block at its corner (`block_state`
 *   names the block); it has no box of its own, cannot be hit or used, as K22 measured.
 * - `minecraft:interaction`: drawn as its box (`width` by `height`, centred on its position, from
 *   its feet up); you can hit and use it. A hit writes its `attack` record and a use its
 *   `interaction` record (`{player: <UUID as four ints>, timestamp: <tick>}`), as the game keeps
 *   them, so `execute on attacker`, `execute on target` and `nbt=` tests read who it was.
 * - `minecraft:falling_block`: drawn as an outline of its block, falls each tick with the game's
 *   numbers (0.04 a tick down, 2 % drag) and lands on the first block or the floor below: it
 *   becomes its block where it lands, or vanishes with `CancelDrop` (K23: no block and no item
 *   was left).
 *
 * Approximations: a display's transformation, scale, brightness, billboard and interpolation, an
 * interaction's own response, and a falling block's drop as an item, its hurting and its
 * sideways motion are the game's (one "Only in Minecraft" line each kind).
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { CommandActor } from '../players/actor.js';
import type { BlockPos, BlockState, Box, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import type { GamesCommandState, SimThing } from './games-commands.js';

/** The ids of the things this module knows. */
export const MARKER = 'minecraft:marker';
export const BLOCK_DISPLAY = 'minecraft:block_display';
export const INTERACTION = 'minecraft:interaction';
export const FALLING_BLOCK = 'minecraft:falling_block';

/** How fast a falling block gains speed down, and its drag (the game's falling block). */
export const FALL_GRAVITY = 0.04;
export const FALL_DRAG = 0.98;

/** A falling block that has fallen this many ticks without landing is gone (the game's 600). */
export const FALL_MOST_TICKS = 600;

/** How a thing shows in the view. */
export type ThingLook = 'hidden' | 'outline' | 'box';

/** The look of a thing type, or `undefined` when the preview does not draw it. */
export function thingLook(type: string): ThingLook | undefined {
  if (type === MARKER) return 'hidden';
  if (type === BLOCK_DISPLAY || type === FALLING_BLOCK) return 'outline';
  if (type === INTERACTION) return 'box';
  return undefined;
}

/** What the game does with a thing that the preview leaves out, said once per type. */
export function thingApproximation(type: string): string | undefined {
  if (type === BLOCK_DISPLAY) {
    return "a block display's look (Try it outlines its block; its transformation, scale, brightness and movement between places are the game's)";
  }
  if (type === INTERACTION) {
    return "an interaction's own response to a click (Try it keeps who hit and used it)";
  }
  if (type === FALLING_BLOCK) {
    return "a falling block's look, its drop as an item and the harm it does (Try it outlines it as it falls and lands)";
  }
  return undefined;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const named = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/**
 * The block of a display or falling block: `{id, properties}` (the 26.x form K23 read),
 * `{Name, Properties}` read the same way, or a bare id.
 */
export function thingBlock(thing: SimThing): BlockState | undefined {
  const raw = thing.type === FALLING_BLOCK ? thing.data.BlockState : thing.data.block_state;
  if (typeof raw === 'string' && raw !== '') return { name: named(raw), properties: {} };
  if (!isRecord(raw)) return thing.type === FALLING_BLOCK ? sand() : undefined;
  const id = raw.id ?? raw.Name;
  // K23: a falling block whose state the game cannot read is sand.
  if (typeof id !== 'string') return thing.type === FALLING_BLOCK ? sand() : undefined;
  const props = raw.properties ?? raw.Properties;
  const properties: Record<string, string> = {};
  if (isRecord(props)) {
    for (const [key, value] of Object.entries(props)) properties[key] = String(value);
  }
  return { name: named(id), properties };
}

const sand = (): BlockState => ({ name: 'minecraft:sand', properties: {} });

const numberOf = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** A thing's box in area coordinates (`[minX, minY, minZ, maxX, maxY, maxZ]`), when it has one. */
export function thingBox(thing: SimThing): Box | undefined {
  const { x, y, z } = thing.pos;
  if (thing.type === INTERACTION) {
    const w = numberOf(thing.data.width, 1) / 2;
    const h = numberOf(thing.data.height, 1);
    return [x - w, y, z - w, x + w, y + h, z + w];
  }
  if (thing.type === BLOCK_DISPLAY) return [x, y, z, x + 1, y + 1, z + 1];
  if (thing.type === FALLING_BLOCK) return [x - 0.5, y, z - 0.5, x + 0.5, y + 1, z + 0.5];
  return undefined;
}

/** A thing as the view draws it. */
export interface ThingView {
  readonly id: number;
  readonly type: string;
  readonly look: ThingLook;
  readonly box: Box;
  /** The block a display or falling block shows. */
  readonly block?: BlockState;
}

/** The things the view draws (displays, interactions, falling blocks), by id. */
export function thingViews(games: GamesCommandState): ThingView[] {
  const out: ThingView[] = [];
  for (const thing of games.things.values()) {
    const look = thingLook(thing.type);
    const box = thingBox(thing);
    if (look === undefined || look === 'hidden' || box === undefined) continue;
    const block = thingBlock(thing);
    out.push({ id: thing.id, type: thing.type, look, box, ...(block ? { block } : {}) });
  }
  return out;
}

/** The interactions you can point at, with their boxes. */
export function interactionBoxes(games: GamesCommandState): [number, Box][] {
  const out: [number, Box][] = [];
  for (const thing of games.things.values()) {
    if (thing.type !== INTERACTION) continue;
    const box = thingBox(thing);
    if (box !== undefined) out.push([thing.id, box]);
  }
  return out;
}

/** A UUID as the four ints the game writes (`[I; a, b, c, d]`). */
export function uuidInts(uuid: string): number[] {
  const hex = uuid.replaceAll('-', '').padStart(32, '0').slice(-32);
  const out: number[] = [];
  for (let i = 0; i < 4; i += 1) out.push(Number.parseInt(hex.slice(i * 8, i * 8 + 8), 16) | 0);
  return out;
}

/**
 * An interaction is hit (`attack`) or used (`interaction`) by a player: its record is written
 * and `execute on attacker` or `execute on target` names them.
 */
export function touchInteraction(
  thing: SimThing,
  how: 'attack' | 'interaction',
  who: CommandActor,
  uuid: string,
  now: number,
): void {
  (thing.data as Record<string, Json>)[how] = { player: uuidInts(uuid), timestamp: now };
  if (how === 'attack') thing.attacker = who;
  else thing.target = who;
}

/** What a tick of the things did, for the log. */
export interface ThingsTick {
  /** Falling blocks that became blocks, with where. */
  readonly landed: readonly { readonly pos: BlockPos; readonly block: BlockState }[];
  /** Falling blocks that vanished (`CancelDrop`, or fell too long). */
  readonly vanished: number;
}

/** Falling blocks keep their speed here (the game keeps it in `Motion`). */
function fallSpeed(thing: SimThing): number {
  const motion = thing.data.Motion;
  return Array.isArray(motion) ? numberOf(motion[1], 0) : 0;
}

/**
 * One tick of the things (B744): falling blocks fall and land. `place` sets the landed block
 * (false when it cannot be placed: the thing then vanishes, as the game drops it).
 */
export function tickThings(
  games: GamesCommandState,
  world: SimWorld,
  place: (pos: BlockPos, block: BlockState) => boolean,
): ThingsTick {
  const landed: { pos: BlockPos; block: BlockState }[] = [];
  let vanished = 0;
  for (const thing of [...games.things.values()]) {
    if (thing.type !== FALLING_BLOCK) continue;
    const data = thing.data as Record<string, Json>;
    const time = numberOf(data.Time, 0) + 1;
    data.Time = time;
    const speed = fallSpeed(thing) - FALL_GRAVITY;
    const next = thing.pos.y + speed;
    const cell = { x: Math.floor(thing.pos.x), y: Math.floor(next), z: Math.floor(thing.pos.z) };
    const solid = world.isFloor(cell) || (world.inBounds(cell) && world.get(cell) !== null);
    if (!solid) {
      thing.pos = { ...thing.pos, y: next };
      data.Motion = [0, speed * FALL_DRAG, 0];
      if (time > FALL_MOST_TICKS || next < -64) {
        games.things.delete(thing.id);
        vanished += 1;
      }
      continue;
    }
    games.things.delete(thing.id);
    const at = { ...cell, y: cell.y + 1 };
    const block = thingBlock(thing);
    const cancel = data.CancelDrop === true || numberOf(data.CancelDrop, 0) !== 0;
    if (!cancel && block !== undefined && world.inBounds(at) && world.get(at) === null) {
      if (place(at, block)) {
        landed.push({ pos: at, block });
        continue;
      }
    }
    vanished += 1;
  }
  return { landed, vanished };
}

/** Where a thing is, for words. */
export function thingWhere(pos: Vec3): string {
  return [pos.x, pos.y, pos.z].map((n) => Math.round(n * 100) / 100).join(', ');
}
