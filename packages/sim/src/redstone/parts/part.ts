/**
 * What every redstone part shares (plan brief B902): the six directions, the context the engine
 * hands a part, and the part's own hooks. A part file implements the hooks of one family; the
 * engine calls them in the tick phases of R1.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, RedstonePartFamily } from '@msm/plugin-api';
import type { Actor } from '../../events/actions.js';
import type { BlockPos, BlockState, Box, Vec3 } from '../../types.js';
import type { RedstoneFactsIndex } from '../facts.js';
import type { RedstoneThings } from '../things.js';
import type { RedstoneEntity, RedstoneProjectBlocks } from '../types.js';

/** A direction: 0 down, 1 up, 2 north, 3 south, 4 west, 5 east (the opposite is `d ^ 1`). */
export type Dir = 0 | 1 | 2 | 3 | 4 | 5;

/** The six directions in order. */
export const DIRS: readonly Dir[] = [0, 1, 2, 3, 4, 5];

/** The four horizontal directions. */
export const HORIZONTAL: readonly Dir[] = [2, 3, 4, 5];

/** Direction names as block states write them. */
export const DIR_NAMES = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

const DX = [0, 0, 0, 0, -1, 1];
const DY = [-1, 1, 0, 0, 0, 0];
const DZ = [0, 0, -1, 1, 0, 0];

/** The direction a name stands for, or `undefined`. */
export function dirOf(name: string | undefined): Dir | undefined {
  const i = DIR_NAMES.indexOf(name as (typeof DIR_NAMES)[number]);
  return i < 0 ? undefined : (i as Dir);
}

/** The opposite direction. */
export function opposite(d: Dir): Dir {
  return (d ^ 1) as Dir;
}

/** The block next to `pos` in direction `d` (`n` steps). */
export function step(pos: BlockPos, d: Dir, n = 1): BlockPos {
  return {
    x: pos.x + (DX[d] as number) * n,
    y: pos.y + (DY[d] as number) * n,
    z: pos.z + (DZ[d] as number) * n,
  };
}

/** The horizontal directions at a direction's left and right (none for up and down). */
export function sidesOf(d: Dir): readonly Dir[] {
  return d === 2 || d === 3 ? [4, 5] : d === 4 || d === 5 ? [2, 3] : [];
}

/** The direction from `a` to the next block `b`, or `undefined` when they do not touch. */
export function dirBetween(a: BlockPos, b: BlockPos): Dir | undefined {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) !== 1) return undefined;
  if (dy === -1) return 0;
  if (dy === 1) return 1;
  if (dz === -1) return 2;
  if (dz === 1) return 3;
  return dx === -1 ? 4 : 5;
}

/** What the engine hands a part. */
export interface PartContext {
  readonly facts: RedstoneFactsIndex;
  /** The game tick scheduling counts from (see `RedstoneTimingFacts.note`). */
  readonly now: number;
  /** The tick the trace writes changes made now in. */
  readonly stamp: number;
  get(pos: BlockPos): BlockState | null;
  /** Sets a block, writes it to the trace and wakes the parts around it. */
  set(pos: BlockPos, state: BlockState | null): void;
  /** A state with some properties changed (those it has or the part's family lists). */
  with(state: BlockState, props: Readonly<Record<string, string>>): BlockState;
  /** Schedules the part's tick `delay` ticks on, unless one waits. */
  schedule(pos: BlockPos, delay: number, priority: number): void;
  /** Whether the part has a tick waiting. */
  scheduled(pos: BlockPos): boolean;
  /** Drops the part's waiting tick, if any. */
  unschedule(pos: BlockPos): void;
  /** Queues a block event for the block-events phase. */
  event(pos: BlockPos, type: string): void;
  blockEntity(pos: BlockPos): Record<string, Json> | undefined;
  setBlockEntity(pos: BlockPos, data: JsonObject | undefined): void;
  /** Whether the block at `pos` conducts (a full, solid block). */
  conducts(pos: BlockPos): boolean;
  /** The signal the block at `from` gives the block in direction `towards` (0 to 15). */
  signalFrom(from: BlockPos, towards: Dir): number;
  /** The strongest signal reaching `pos` from its six neighbours (but `except`). */
  bestSignal(pos: BlockPos, except?: Dir): number;
  /** The signal a diode's side gets from the block in direction `side` (only parts, no blocks). */
  sideSignal(pos: BlockPos, side: Dir): number;
  /**
   * A comparator's reading of the block at `pos` (a container, a cake), or `undefined`;
   * `towards` is the side the reading comparator is on (a shelf is read from its back only).
   */
  analog(pos: BlockPos, towards?: Dir): number | undefined;
  /** The things inside a box (area coordinates). */
  entitiesIn(box: Box): readonly RedstoneEntity[];
  /** Says once that something is only in Minecraft. */
  say(key: string, what: string): void;
  /** A plain line for What happened. */
  line(text: string): void;
  /** A block's name in words ("the lever", "the oak door"). */
  nameOf(state: BlockState): string;
  readonly project: RedstoneProjectBlocks | undefined;
  timeOfDay(): number;
  positionOf(actor: Actor): Vec3 | undefined;
  maxStackOf(item: string): number;
  /** The part a state belongs to, or `undefined`. */
  partAt(state: BlockState): Part | undefined;
  /** Whether `pos` lies inside the area. */
  inBounds(pos: BlockPos): boolean;
  /**
   * Something at `pos` changed that is no block state (a container's items, a trapped chest's
   * openers): the parts near it look again.
   */
  notify(pos: BlockPos): void;
  /** What the piston part needs of the engine. */
  readonly piston: PistonHost;
  /** The things the engine runs (lit TNT, items, arrows; ADR 0138 D13, `things.ts`). */
  readonly things: RedstoneThings;
  /**
   * Whether the part at `pos` is looking at its power because a block next to it changed (or it
   * changed itself, or, for a piston, a block next to its head): the game's neighbour update, which
   * a quasi-connected part needs before it acts on power from above (ADR 0138 D7). False when
   * only a change two blocks away woke it.
   */
  neighbourUpdated(pos: BlockPos): boolean;
  /**
   * What a comparator reads from an item frame hanging in the empty cell `pos`, read from the side
   * `towards` (ADR 0138 D11), or `undefined` when there is none (`frames.ts`).
   */
  frameReading(pos: BlockPos, towards: Dir | undefined): number | undefined;
}

/** What the piston part needs of the engine beyond the context. */
export interface PistonHost {
  /** Registers a move that finishes in the block-entities phase `ticks` on. */
  start(move: PistonMove): void;
  /** The move of a piston, if it is moving. */
  moveOf(piston: BlockPos): PistonMove | undefined;
  /** Ends a move at once (its blocks land where they were going). */
  finish(piston: BlockPos): void;
  /**
   * A part that drops off a moved block `ticks` after the move starts (`attached`, ADR 0138 D10):
   * it becomes air then, unless something else stands there by then.
   */
  dropLater(pos: BlockPos, state: BlockState, ticks: number): void;
  /**
   * Marks a piston whose push a block moving into its way stopped (R29): where
   * `sticking.blockedByMovingBlockRetries` is false, that block landing does not wake it to try
   * again. `false` clears the mark.
   */
  stall(piston: BlockPos, stalled: boolean): void;
}

/** One piston move (see `MovingPiston`). */
export interface PistonMove {
  readonly piston: BlockPos;
  readonly extending: boolean;
  readonly blocks: readonly { from: BlockPos; to: BlockPos; state: BlockState }[];
  /** The state the base ends in. */
  readonly base: BlockState;
  /** The head's state and where it lands (extending). */
  readonly head?: { pos: BlockPos; state: BlockState };
  readonly started: number;
  readonly ends: number;
}

/** One family's hooks; every hook is optional. */
export interface Part {
  readonly family: RedstonePartFamily | 'project';
  /** The weak signal the part gives the block in direction `towards`. */
  weak?(ctx: PartContext, pos: BlockPos, state: BlockState, towards: Dir): number;
  /** The strong signal it gives that block (it powers dust beside that block if a conductor). */
  strong?(ctx: PartContext, pos: BlockPos, state: BlockState, towards: Dir): number;
  /** Whether dust in direction `towards` joins this part. */
  connects?(state: BlockState, towards: Dir, ctx?: PartContext): boolean;
  /** Something near changed: the part looks at its power and reacts. */
  update?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /** Its scheduled tick. */
  tick?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /** Its block event. */
  event?(ctx: PartContext, pos: BlockPos, state: BlockState, type: string): void;
  /** The entities phase (plates and strings feel what stands on them). */
  entities?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /** The block-entities phase (hoppers move items, daylight detectors look at the sky). */
  blockEntity?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /** Used by hand; true when it took the use. */
  use?(ctx: PartContext, pos: BlockPos, state: BlockState, actor: Actor): boolean;
  /** A comparator's reading of it, by a comparator on its side `towards` when known. */
  analog?(ctx: PartContext, pos: BlockPos, state: BlockState, towards?: Dir): number | undefined;
  /** The strength it shows (dust's power, a comparator's output). */
  strength?(ctx: PartContext, pos: BlockPos, state: BlockState): number;
  /** A build holding it was placed at once (observers fire once, RL13). */
  settle?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /**
   * It has just landed where a piston moved it (the move's end, after every block of the move
   * landed).
   */
  landed?(ctx: PartContext, pos: BlockPos, state: BlockState): void;
  /** It is gone (broken, replaced): forget what the part kept about it. */
  removed?(ctx: PartContext, pos: BlockPos, before: BlockState): void;
}

/** Whether a boolean property is `true`. */
export function on(state: BlockState, property: string): boolean {
  return state.properties[property] === 'true';
}

/** A whole-number property, or `fallback`. */
export function num(state: BlockState, property: string, fallback = 0): number {
  const n = Number(state.properties[property]);
  return Number.isFinite(n) ? n : fallback;
}

/** Whether two boxes overlap. */
export function overlaps(a: Box, b: Box): boolean {
  return a[0] < b[3] && a[3] > b[0] && a[1] < b[4] && a[4] > b[1] && a[2] < b[5] && a[5] > b[2];
}
