/**
 * Redstone torches (the B900 spike's R4): a torch turns off `timing.torch` ticks after the block
 * it stands on is powered and on again as long after it is not; it gives 15 on every side but
 * the block it stands on, and strongly powers the block above it. A torch that turned off
 * `torchBurnout.offsBeforeBurnout` times in a short while burns out: it stays dark until a
 * neighbour changes once its clock is broken (RL8).
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import { type Dir, dirOf, on, opposite, type Part, type PartContext, step } from './part.js';

/** The side a torch is fixed to: down for a standing torch, the wall for a wall torch. */
function attached(state: BlockState): Dir {
  const facing = dirOf(state.properties.facing);
  return facing === undefined ? 0 : opposite(facing);
}

/** Whether the block the torch stands on is powered. */
function input(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  const side = attached(state);
  return ctx.signalFrom(step(pos, side), opposite(side)) > 0;
}

/** Turn-offs of each torch in the recent past, by engine. */
const offs = new WeakMap<PartContext, Map<string, number[]>>();

/**
 * The torch's recent turn-offs. The window the game counts them in was not measured (the facts'
 * `torchBurnout`, verify at implementation): the engine counts the offs within twice the span the
 * spike saw them in, which holds a clocking torch dark until its clock is broken, as the spike
 * saw (RL8).
 */
function recentOffs(ctx: PartContext, pos: BlockPos): number[] {
  let byTorch = offs.get(ctx);
  if (byTorch === undefined) {
    byTorch = new Map();
    offs.set(ctx, byTorch);
  }
  const key = `${pos.x},${pos.y},${pos.z}`;
  const window = ctx.facts.facts.torchBurnout.observedWithinTicks * 2;
  const list = (byTorch.get(key) ?? []).filter((t) => ctx.now - t <= window);
  byTorch.set(key, list);
  return list;
}

export const torchPart: Part = {
  family: 'torch',
  weak: (ctx, _pos, state, towards) =>
    on(state, 'lit') && towards !== attached(state) ? ctx.facts.facts.dust.max : 0,
  strong: (ctx, _pos, state, towards) =>
    on(state, 'lit') && towards === 1 ? ctx.facts.facts.dust.max : 0,
  connects: () => true,
  update(ctx, pos, state) {
    if (on(state, 'lit') === input(ctx, pos, state) && !ctx.scheduled(pos)) {
      ctx.schedule(pos, ctx.facts.facts.timing.torch, ctx.facts.facts.priorities.torch);
    }
  },
  tick(ctx, pos, state) {
    const powered = input(ctx, pos, state);
    const lit = on(state, 'lit');
    const list = recentOffs(ctx, pos);
    if (lit && powered) {
      ctx.set(pos, ctx.with(state, { lit: 'false' }));
      list.push(ctx.now);
    } else if (!lit && !powered) {
      if (list.length >= ctx.facts.facts.torchBurnout.offsBeforeBurnout) {
        ctx.line(`${ctx.nameOf(state)} burns out.`);
        ctx.say(
          'torch.burnout',
          'a burnt-out redstone torch smoking and the exact time it stays dark are only in Minecraft (the preview keeps it dark until something next to it changes)',
        );
        return;
      }
      ctx.set(pos, ctx.with(state, { lit: 'true' }));
    }
  },
  removed(ctx, pos) {
    offs.get(ctx)?.delete(`${pos.x},${pos.y},${pos.z}`);
  },
  strength: (ctx, _pos, state) => (on(state, 'lit') ? ctx.facts.facts.dust.max : 0),
};
