/**
 * Buttons, pressure plates and tripwire (the B900 spike's R11): a button stays pressed for its
 * kind's time (`timing.buttonStone`, `buttonWood`, `buttonPolishedBlackstone`); a plate is
 * pressed in the entities phase by what stands on it and rechecks every `timing.plateStoneWood`
 * or `plateWeighted` ticks, rising at the first check after the last thing leaves; a weighted
 * plate gives `min(n, 15)` (light) or `min(ceil(n / 10), 15)` (heavy). Tripwire string is pressed
 * the same way and powers the two hooks at its ends; the hooks join when the line between them
 * is whole, `timing.tripwire` ticks after a string is placed, and a broken string powers them
 * once before they let go (RL4: only strings in a straight line are joined).
 *
 * What presses them is the host's entities and the engine's things (`things.ts`, R37): an arrow
 * holds a wooden button down (`buttons.arrowHoldsWooden`) and the button, rechecking every
 * `timing.buttonWood` ticks, lets go at its first recheck after the arrow is gone (so B900's
 * one tick and B1076's four after the arrow went are both where that recheck fell; the
 * `buttons.releaseAfterArrowGone` fact is not read). Items press every plate but the stone ones.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState, Box } from '../../types.js';
import type { RedstoneEntity } from '../types.js';
import { attachedSide } from './lever.js';
import {
  DIR_NAMES,
  type Dir,
  dirOf,
  HORIZONTAL,
  on,
  opposite,
  type Part,
  type PartContext,
  step,
} from './part.js';

// -----------------------------------------------------------------------------------------------
// Buttons.

/** A button's shape in its cell (the game's, pressed or not; approximations). */
function buttonBox(pos: BlockPos, state: BlockState): Box {
  const lo = 5 / 16;
  const hi = 11 / 16;
  const thick = 2 / 16;
  const face = state.properties.face ?? 'wall';
  const { x, y, z } = pos;
  if (face === 'floor') return [x + lo, y, z + lo, x + hi, y + thick, z + hi];
  if (face === 'ceiling') return [x + lo, y + 1 - thick, z + lo, x + hi, y + 1, z + hi];
  // On a wall: against the block it hangs on, behind its facing.
  const facing = dirOf(state.properties.facing) ?? 2;
  const near = (d: Dir) => (d === 2 || d === 4 ? 1 - thick : 0);
  const far = (d: Dir) => (d === 2 || d === 4 ? 1 : thick);
  if (facing === 2 || facing === 3) {
    return [x + lo, y + 6 / 16, z + near(facing), x + hi, y + 10 / 16, z + far(facing)];
  }
  return [x + near(facing), y + 6 / 16, z + lo, x + far(facing), y + 10 / 16, z + hi];
}

/** Whether an arrow is inside a wooden button that arrows press (R37). */
function arrowIn(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  if (ctx.facts.facts.buttons.arrowHoldsWooden !== true) return false;
  if (ctx.facts.buttonTicks(state.name) !== ctx.facts.facts.timing.buttonWood) return false;
  if (ctx.facts.thingFacts() === undefined) return false;
  const box = buttonBox(pos, state);
  return ctx.entitiesIn(box).some((one) => one.kind === 'arrow');
}

export const buttonPart: Part = {
  family: 'button',
  weak: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
  strong: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === attachedSide(state) ? ctx.facts.facts.dust.max : 0,
  connects: () => true,
  use(ctx, pos, state) {
    if (on(state, 'powered')) return true;
    ctx.set(pos, ctx.with(state, { powered: 'true' }));
    ctx.schedule(pos, ctx.facts.buttonTicks(state.name), 0);
    return true;
  },
  entities(ctx, pos, state) {
    // An arrow inside an unpressed wooden button presses it (the game's "inside" check).
    if (on(state, 'powered') || !arrowIn(ctx, pos, state)) return;
    ctx.set(pos, ctx.with(state, { powered: 'true' }));
    ctx.schedule(pos, ctx.facts.buttonTicks(state.name), 0);
    ctx.line('An arrow presses the wooden button.');
  },
  tick(ctx, pos, state) {
    if (!on(state, 'powered')) return;
    if (arrowIn(ctx, pos, state)) {
      ctx.schedule(pos, ctx.facts.buttonTicks(state.name), 0);
      return;
    }
    ctx.set(pos, ctx.with(state, { powered: 'false' }));
  },
  strength: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
};

// -----------------------------------------------------------------------------------------------
// Pressure plates.

type PlateKind = 'stone' | 'wood' | 'light_weighted' | 'heavy_weighted';

function plateKind(state: BlockState): PlateKind {
  const id = state.name.startsWith('minecraft:') ? state.name.slice(10) : state.name;
  if (id === 'light_weighted_pressure_plate') return 'light_weighted';
  if (id === 'heavy_weighted_pressure_plate') return 'heavy_weighted';
  if (id === 'stone_pressure_plate' || id === 'polished_blackstone_pressure_plate') return 'stone';
  return 'wood';
}

function weighted(kind: PlateKind): boolean {
  return kind === 'light_weighted' || kind === 'heavy_weighted';
}

function plateSignal(state: BlockState): number {
  return weighted(plateKind(state))
    ? Number(state.properties.power ?? '0')
    : on(state, 'powered')
      ? 15
      : 0;
}

function plateBox(pos: BlockPos): Box {
  return [pos.x + 1 / 16, pos.y, pos.z + 1 / 16, pos.x + 15 / 16, pos.y + 0.25, pos.z + 15 / 16];
}

function counts(kind: PlateKind, one: RedstoneEntity): boolean {
  if (kind === 'stone') return one.kind === 'player' || one.kind === 'mob';
  return true;
}

/** What the plate would give now (the facts' rule for its kind). */
function wantedPlate(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const kind = plateKind(state);
  const on = ctx.entitiesIn(plateBox(pos)).filter((one) => counts(kind, one));
  const max = ctx.facts.facts.dust.max;
  if (kind === 'light_weighted') return Math.min(on.length, max);
  if (kind === 'heavy_weighted') return Math.min(Math.ceil(on.length / 10), max);
  return on.length > 0 ? max : 0;
}

function checkPlate(ctx: PartContext, pos: BlockPos, state: BlockState): void {
  const kind = plateKind(state);
  const now = plateSignal(state);
  const want = wantedPlate(ctx, pos, state);
  if (want !== now) {
    const props: Record<string, string> = weighted(kind)
      ? { power: String(want) }
      : { powered: String(want > 0) };
    ctx.set(pos, ctx.with(state, props));
  }
  if (want > 0) {
    const { timing } = ctx.facts.facts;
    ctx.schedule(pos, weighted(kind) ? timing.plateWeighted : timing.plateStoneWood, 0);
  }
}

export const platePart: Part = {
  family: 'plate',
  weak: (_ctx, _pos, state) => plateSignal(state),
  strong: (_ctx, _pos, state, towards) => (towards === 0 ? plateSignal(state) : 0),
  connects: () => true,
  entities(ctx, pos, state) {
    // A plate feels what stands on it only while it is up; while pressed its own recheck runs.
    if (plateSignal(state) !== 0) return;
    checkPlate(ctx, pos, state);
  },
  tick(ctx, pos, state) {
    if (plateSignal(state) > 0) checkPlate(ctx, pos, state);
  },
  strength: (_ctx, _pos, state) => plateSignal(state),
};

// -----------------------------------------------------------------------------------------------
// Tripwire.

/** The longest line of string between two hooks, as the game searches it. */
const LINE = 42;

function isHook(state: BlockState | null): state is BlockState {
  return (
    state !== null && (state.name === 'minecraft:tripwire_hook' || state.name === 'tripwire_hook')
  );
}

function isString(state: BlockState | null): boolean {
  return state !== null && (state.name === 'minecraft:tripwire' || state.name === 'tripwire');
}

/**
 * A hook works out whether it is joined and powered and sets itself, the hook across from it
 * and the string between (the game's `calculateState`). `at` is a string position being changed
 * (counted with `asState`, which may be gone), or -1.
 */
function calculate(
  ctx: PartContext,
  pos: BlockPos,
  hook: BlockState,
  at: number,
  asState: BlockState | undefined,
): void {
  const facing = dirOf(hook.properties.facing);
  if (facing === undefined) return;
  const wasAttached = on(hook, 'attached');
  const wasPowered = on(hook, 'powered');
  let attached = true;
  let powered = false;
  let other = 0;
  const strings: (BlockState | null)[] = new Array(LINE).fill(null);
  for (let i = 1; i < LINE; i++) {
    const p = step(pos, facing, i);
    let s = ctx.get(p);
    if (isHook(s)) {
      if (dirOf(s.properties.facing) === opposite(facing)) other = i;
      break;
    }
    if (!isString(s) && i !== at) {
      strings[i] = null;
      attached = false;
    } else {
      if (i === at && asState !== undefined) s = asState;
      if (s === null) {
        attached = false;
        continue;
      }
      const armed = !on(s, 'disarmed');
      if (armed && on(s, 'powered')) powered = true;
      strings[i] = s;
      if (i === at) {
        ctx.schedule(pos, ctx.facts.facts.timing.tripwire, 0);
        attached = attached && armed;
      }
    }
  }
  attached = attached && other > 1;
  powered = powered && attached;
  const props = { attached: String(attached), powered: String(powered) };
  if (other > 0) {
    const otherPos = step(pos, facing, other);
    const otherState = ctx.get(otherPos);
    if (isHook(otherState)) ctx.set(otherPos, ctx.with(otherState, props));
  }
  ctx.set(pos, ctx.with(hook, props));
  if (wasAttached !== attached) {
    for (let i = 1; i < other; i++) {
      const s = strings[i];
      const p = step(pos, facing, i);
      const now = ctx.get(p);
      if (s !== null && s !== undefined && now !== null && isString(now))
        ctx.set(p, ctx.with(now, { attached: String(attached) }));
    }
  }
  if (wasPowered !== powered) {
    ctx.line(
      powered ? 'The tripwire hooks give a signal.' : 'The tripwire hooks stop giving a signal.',
    );
  }
}

/** A string changed: the hook to its south or west works the line out again (the game's `updateSource`). */
function updateSource(ctx: PartContext, pos: BlockPos, as: BlockState): void {
  for (const d of [3, 4] as Dir[]) {
    for (let i = 1; i < LINE; i++) {
      const p = step(pos, d, i);
      const s = ctx.get(p);
      if (isHook(s)) {
        if (dirOf(s.properties.facing) === opposite(d)) calculate(ctx, p, s, i, as);
        break;
      }
      if (!isString(s)) break;
    }
  }
}

function stringBox(pos: BlockPos, state: BlockState): Box {
  const top = on(state, 'attached') ? 2.5 / 16 : 0.5;
  const bottom = on(state, 'attached') ? 1 / 16 : 0;
  return [pos.x, pos.y + bottom, pos.z, pos.x + 1, pos.y + top, pos.z + 1];
}

function checkString(ctx: PartContext, pos: BlockPos, state: BlockState): void {
  const pressed = ctx.entitiesIn(stringBox(pos, state)).length > 0;
  if (pressed !== on(state, 'powered')) {
    const next = ctx.with(state, { powered: String(pressed) });
    ctx.set(pos, next);
    updateSource(ctx, pos, next);
  }
  if (pressed) ctx.schedule(pos, ctx.facts.facts.timing.tripwire, 0);
}

/** The string's shape: it joins string and hooks facing it on each side. */
function stringShape(ctx: PartContext, pos: BlockPos, state: BlockState): BlockState {
  const sides: Record<string, string> = {};
  for (const d of HORIZONTAL) {
    const n = ctx.get(step(pos, d));
    const joins = isString(n) || (isHook(n) && dirOf(n.properties.facing) === opposite(d));
    sides[DIR_NAMES[d]] = String(joins);
  }
  return ctx.with(state, sides);
}

export const tripwirePart: Part = {
  family: 'tripwire',
  weak: (ctx, _pos, state) =>
    isHook(state) && on(state, 'powered') ? ctx.facts.facts.dust.max : 0,
  strong: (ctx, _pos, state, towards) =>
    isHook(state) &&
    on(state, 'powered') &&
    towards === opposite(dirOf(state.properties.facing) ?? 2)
      ? ctx.facts.facts.dust.max
      : 0,
  connects: (state, towards) => isHook(state) && towards !== dirOf(state.properties.facing),
  update(ctx, pos, state) {
    if (!isString(state)) return;
    const shaped = stringShape(ctx, pos, state);
    if (shaped !== state) ctx.set(pos, shaped);
  },
  entities(ctx, pos, state) {
    if (!isString(state) || on(state, 'powered')) return;
    checkString(ctx, pos, state);
  },
  tick(ctx, pos, state) {
    if (isHook(state)) calculate(ctx, pos, state, -1, undefined);
    else if (isString(state) && on(state, 'powered')) checkString(ctx, pos, state);
  },
  settle(ctx, pos, state) {
    // A hook placed with a build looks along its line a little later (the strings placed after
    // it schedule that look in the game).
    if (isHook(state)) ctx.schedule(pos, ctx.facts.facts.timing.tripwire, 0);
  },
  removed(ctx, pos, before) {
    if (!isString(before) || on(before, 'disarmed')) return;
    // A broken string (not disarmed) powers the hooks once, then they let go (the game's onRemove).
    updateSource(ctx, pos, {
      name: 'minecraft:tripwire',
      properties: { attached: 'true', disarmed: 'false', powered: 'true' },
    });
  },
  strength: (ctx, _pos, state) =>
    isHook(state) && on(state, 'powered') ? ctx.facts.facts.dust.max : 0,
};
