/**
 * Comparators (the B900 spike's R6): compare passes the back's strength unless a side is
 * stronger (then 0); subtract gives the back minus the stronger side; the output changes
 * `timing.comparator` ticks after its inputs. The back reads a container or another block with a
 * reading (a cake, a composter, a copper bulb: `comparator.otherBlocks`) directly, or through one
 * conducting block; the sides take only parts (dust, a redstone block, a diode pointing in).
 * Using it switches the mode at once. The output is kept as the game keeps it, in the block's
 * data (`OutputSignal`).
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import type { BlockPos, BlockState } from '../../types.js';
import { type Part, type PartContext, sidesOf, step } from './part.js';
import { inputSide, intoDiode, outputSide } from './repeater.js';

/** A comparator's kept output. */
export function outputOf(ctx: PartContext, pos: BlockPos): number {
  const value = ctx.blockEntity(pos)?.OutputSignal;
  return typeof value === 'number' ? value : 0;
}

function back(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const side = inputSide(state);
  const behind = step(pos, side);
  const reading = ctx.analog(behind);
  if (reading !== undefined) return reading;
  let signal = ctx.signalFrom(behind, outputSide(state));
  const max = ctx.facts.facts.dust.max;
  if (signal < max && ctx.facts.facts.comparator.readsThroughConductor && ctx.conducts(behind)) {
    const further = ctx.analog(step(behind, side));
    if (further !== undefined) signal = Math.max(signal, further);
  }
  return signal;
}

/** What a comparator's output should be now. */
export function wantedOutput(ctx: PartContext, pos: BlockPos, state: BlockState): number {
  const rear = back(ctx, pos, state);
  let side = 0;
  for (const s of sidesOf(outputSide(state))) side = Math.max(side, ctx.sideSignal(pos, s));
  if (state.properties.mode === 'subtract') return Math.max(rear - side, 0);
  return rear >= side ? rear : 0;
}

function setOutput(ctx: PartContext, pos: BlockPos, state: BlockState, output: number): void {
  const before = outputOf(ctx, pos);
  if (before !== output) {
    const data: JsonObject = { ...((ctx.blockEntity(pos) as JsonObject | undefined) ?? {}) };
    data.OutputSignal = output;
    ctx.setBlockEntity(pos, data);
  }
  const next = ctx.with(state, { powered: String(output > 0) });
  if (next !== state) ctx.set(pos, next);
  else if (before !== output) ctx.notify(pos);
}

export const comparatorPart: Part = {
  family: 'comparator',
  weak: (ctx, pos, state, towards) => (towards === outputSide(state) ? outputOf(ctx, pos) : 0),
  strong: (ctx, pos, state, towards) => (towards === outputSide(state) ? outputOf(ctx, pos) : 0),
  connects: () => true,
  update(ctx, pos, state) {
    if (ctx.scheduled(pos)) return;
    const wanted = wantedOutput(ctx, pos, state);
    if (wanted !== outputOf(ctx, pos) || wanted > 0 !== (state.properties.powered === 'true')) {
      ctx.schedule(
        pos,
        ctx.facts.facts.timing.comparator,
        ctx.facts.diodePriority('comparator', intoDiode(ctx, pos, state), false),
      );
    }
  },
  tick(ctx, pos, state) {
    setOutput(ctx, pos, state, wantedOutput(ctx, pos, state));
  },
  use(ctx, pos, state) {
    const mode = state.properties.mode === 'subtract' ? 'compare' : 'subtract';
    const next = ctx.with(state, { mode });
    ctx.set(pos, next);
    setOutput(ctx, pos, next, wantedOutput(ctx, pos, next));
    ctx.line(
      mode === 'subtract'
        ? 'The comparator takes away the side signal.'
        : 'The comparator compares its signals.',
    );
    return true;
  },
  strength: (ctx, pos) => outputOf(ctx, pos),
};
