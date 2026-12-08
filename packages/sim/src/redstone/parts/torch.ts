/**
 * Redstone torches (the B900 spike's R4): a torch turns off `timing.torch` ticks after the block
 * it stands on is powered and on again as long after it is not; it gives 15 on every side but
 * the block it stands on, and strongly powers the block above it. A torch that turned off
 * `torchBurnout.offsBeforeBurnout` times within `torchBurnout.windowTicks` burns out (R33): it
 * lights again by itself `relightCheckAfter` ticks after the off that burnt it out if its block is
 * unpowered then, and while that check waits a neighbour changing does not light it sooner. A
 * torch whose burning out unpowers its own block (a clock) looks again at once instead, stays dark
 * while the window holds its offs, and lights on the next neighbour change after (B900's
 * `torch_burnout`). On a target without the relight facts the window is B900's (RL8).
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

/** Each torch's recent turn-offs and, burnt out, the tick of the off that burnt it, by engine. */
interface TorchMemory {
  offs: number[];
  burnt?: number | undefined;
  /** The tick its relight check was scheduled in, while that check waits. */
  relightSetAt?: number | undefined;
}
const memories = new WeakMap<PartContext, Map<string, TorchMemory>>();

function peekMemory(ctx: PartContext, pos: BlockPos): TorchMemory | undefined {
  return memories.get(ctx)?.get(`${pos.x},${pos.y},${pos.z}`);
}

function memoryOf(ctx: PartContext, pos: BlockPos): TorchMemory {
  let byTorch = memories.get(ctx);
  if (byTorch === undefined) {
    byTorch = new Map();
    memories.set(ctx, byTorch);
  }
  const key = `${pos.x},${pos.y},${pos.z}`;
  let memory = byTorch.get(key);
  if (memory === undefined) {
    memory = { offs: [] };
    byTorch.set(key, memory);
  }
  return memory;
}

/**
 * The window the offs are counted in: `torchBurnout.windowTicks` (R33); on a target without it,
 * twice the span the B900 spike saw them in (RL8).
 */
function windowOf(ctx: PartContext): number {
  return ctx.facts.burnoutWindowTicks() ?? ctx.facts.facts.torchBurnout.observedWithinTicks * 2;
}

/** The torch's turn-offs within the window, oldest first. */
function recentOffs(ctx: PartContext, memory: TorchMemory): number[] {
  const window = windowOf(ctx);
  memory.offs = memory.offs.filter((t) => ctx.now - t <= window);
  return memory.offs;
}

export const torchPart: Part = {
  family: 'torch',
  weak: (ctx, _pos, state, towards) =>
    on(state, 'lit') && towards !== attached(state) ? ctx.facts.facts.dust.max : 0,
  strong: (ctx, _pos, state, towards) =>
    on(state, 'lit') && towards === 1 ? ctx.facts.facts.dust.max : 0,
  connects: () => true,
  update(ctx, pos, state) {
    if (on(state, 'lit') !== input(ctx, pos, state)) return;
    if (!ctx.scheduled(pos)) {
      ctx.schedule(pos, ctx.facts.facts.timing.torch, ctx.facts.facts.priorities.torch);
      return;
    }
    // A torch that burns out unpowering its own block (a torch clocking itself) looks again
    // `timing.torch` ticks on, as any torch would, in place of the relight check: the B900
    // `torch_burnout` trace lights it on the next neighbour change once the window is clear.
    const memory = peekMemory(ctx, pos);
    if (memory !== undefined && memory.relightSetAt === ctx.stamp) {
      memory.relightSetAt = undefined;
      ctx.unschedule(pos);
      ctx.schedule(pos, ctx.facts.facts.timing.torch, ctx.facts.facts.priorities.torch);
    }
  },
  tick(ctx, pos, state) {
    const powered = input(ctx, pos, state);
    const lit = on(state, 'lit');
    const memory = memoryOf(ctx, pos);
    const list = recentOffs(ctx, memory);
    const relight = ctx.facts.burnoutRelightTicks();
    if (lit && powered) {
      ctx.set(pos, ctx.with(state, { lit: 'false' }));
      list.push(ctx.now);
      if (list.length >= ctx.facts.facts.torchBurnout.offsBeforeBurnout) {
        // Burnt out (R33): it looks at its block again `relightCheckAfter` ticks on, and only then.
        memory.burnt = ctx.now;
        ctx.line(`${ctx.nameOf(state)} burns out.`);
        ctx.say('torch.burnout', 'a burnt-out redstone torch smoking is only in Minecraft');
        if (relight !== undefined && !ctx.scheduled(pos)) {
          ctx.schedule(pos, relight, ctx.facts.facts.priorities.torch);
          memory.relightSetAt = ctx.stamp;
        }
      }
    } else if (!lit && !powered) {
      // Burnt out, it stays dark while the window still holds the offs that burnt it out; the
      // relight check comes after the window, and while it waits no neighbour change gets the
      // torch to look sooner (one tick waits for a block at a time, `burnout_recovery`).
      if (
        memory.burnt !== undefined &&
        list.length >= ctx.facts.facts.torchBurnout.offsBeforeBurnout
      )
        return;
      memory.burnt = undefined;
      ctx.set(pos, ctx.with(state, { lit: 'true' }));
    }
  },
  removed(ctx, pos) {
    memories.get(ctx)?.delete(`${pos.x},${pos.y},${pos.z}`);
  },
  strength: (ctx, _pos, state) => (on(state, 'lit') ? ctx.facts.facts.dust.max : 0),
};
