/**
 * Repeaters (the B900 spike's R5): a repeater passes its back's signal on at full strength after
 * its delay (`timing.repeater` by its `delay` setting), on and off alike; a pulse shorter than
 * its delay is stretched to the delay; a powered repeater or comparator pointing into its side
 * locks it (it keeps its output until unlocked). It powers the block in front strongly and
 * nothing at its sides. `facing` names the side its input comes from.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import {
  type Dir,
  dirOf,
  on,
  opposite,
  type Part,
  type PartContext,
  sidesOf,
  step,
} from './part.js';

/** The side a diode's input comes from. */
export function inputSide(state: BlockState): Dir {
  return dirOf(state.properties.facing) ?? 2;
}

/** The side a diode puts its signal out of. */
export function outputSide(state: BlockState): Dir {
  return opposite(inputSide(state));
}

/** Whether a diode's output points into another diode that does not point back (it goes first). */
export function intoDiode(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  const out = outputSide(state);
  const front = ctx.get(step(pos, out));
  if (front === null) return false;
  const family = ctx.facts.familyOf(front.name);
  if (family !== 'repeater' && family !== 'comparator') return false;
  return dirOf(front.properties.facing) !== out;
}

/**
 * The priority a diode's tick is scheduled with: by `priorities.rules` (R34: a repeater facing a
 * repeater or comparator -3, a repeater turning on -1, a comparator facing a diode -1, else 0;
 * equal priorities run in the order they were scheduled). Where only the rules' `otherwise`
 * matches, B900's values (`diodePriority`): R34 did not measure a repeater turning off, and B900
 * saw it at -2 (the spike's README, R34; its traces `repeater_short_pulse`, `clock_repeater_loop`
 * and `repeater_delay_line` need it). On a target without the rules, B900's values throughout.
 */
export function diodeTickPriority(
  ctx: PartContext,
  family: 'repeater' | 'comparator',
  facingDiode: boolean,
  turningOn: boolean,
): number {
  const ruled = ctx.facts.priorityFor(family, { facingDiode, turningOn }, false);
  return ruled ?? ctx.facts.diodePriority(family, facingDiode, !turningOn);
}

/** The signal at a diode's back. */
export function backSignal(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const side = inputSide(state);
  return ctx.signalFrom(step(pos, side), opposite(side));
}

/** Whether a powered diode points into this repeater's side. */
function locked(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  for (const side of sidesOf(outputSide(state))) {
    const other = ctx.get(step(pos, side));
    if (other === null) continue;
    const family = ctx.facts.familyOf(other.name);
    if (family !== 'repeater' && family !== 'comparator') continue;
    if (ctx.sideSignal(pos, side) > 0) return true;
  }
  return false;
}

function delayOf(ctx: PartContext, state: BlockState): number {
  return ctx.facts.repeaterDelay(state.properties.delay);
}

export const repeaterPart: Part = {
  family: 'repeater',
  weak: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === outputSide(state) ? ctx.facts.facts.dust.max : 0,
  strong: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === outputSide(state) ? ctx.facts.facts.dust.max : 0,
  connects: (state, towards) => towards === outputSide(state) || towards === inputSide(state),
  update(ctx, pos, state) {
    const isLocked = locked(ctx, pos, state);
    let now = state;
    if (on(state, 'locked') !== isLocked) {
      now = ctx.with(state, { locked: String(isLocked) });
      ctx.set(pos, now);
    }
    if (isLocked) return;
    const powered = on(now, 'powered');
    const input = backSignal(ctx, pos, now) > 0;
    if (powered !== input && !ctx.scheduled(pos)) {
      ctx.schedule(
        pos,
        delayOf(ctx, now),
        diodeTickPriority(ctx, 'repeater', intoDiode(ctx, pos, now), !powered),
      );
    }
  },
  tick(ctx, pos, state) {
    if (on(state, 'locked')) return;
    const powered = on(state, 'powered');
    const input = backSignal(ctx, pos, state) > 0;
    if (powered && !input) ctx.set(pos, ctx.with(state, { powered: 'false' }));
    else if (!powered) {
      const next = ctx.with(state, { powered: 'true' });
      ctx.set(pos, next);
      // A pulse shorter than the delay is stretched to the delay (R5).
      if (!input)
        ctx.schedule(
          pos,
          delayOf(ctx, next),
          diodeTickPriority(ctx, 'repeater', intoDiode(ctx, pos, next), false),
        );
    }
  },
  use(ctx, pos, state) {
    const values = ctx.facts.facts.parts.repeater.properties.delay ?? ['1', '2', '3', '4'];
    const at = values.indexOf(state.properties.delay ?? '1');
    const next = values[(at + 1) % values.length] ?? '1';
    ctx.set(pos, ctx.with(state, { delay: next }));
    ctx.line(`The repeater waits ${ctx.facts.repeaterDelay(next)} ticks.`);
    return true;
  },
  strength: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
};
