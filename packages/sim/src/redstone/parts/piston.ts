/**
 * Pistons (the B900 spike's R8): a piston powered from any side but its front starts moving in
 * the block-events phase (`timing.pistonStartsInPhase`) and finishes `timing.pistonMove` ticks
 * later in the block-entities phase. Pushing, the base shows `extended=true` at once, the head's
 * place and every pushed block's new place hold `moving_piston` until the move ends; it pushes at
 * most `pistons.pushLimit` blocks, breaks what `pistons.breaks` names (and plants, torches, dust)
 * and will not move what `pistons.willNotMove` names. Pulling back, the base itself is
 * `moving_piston`; a sticky piston pulls the block in front of its head unless the pulse was so
 * short its push had not finished (`pistons.stickyDropsBlockOnPulseShorterThan`), when the pushed
 * blocks land at once and it pulls nothing. Quasi-connectivity and slime and honey pulling their
 * neighbours are left to a later brief (B913); they are said.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import { DIR_NAMES, type Dir, dirOf, on, type Part, type PartContext, step } from './part.js';

const BASES = new Set(['minecraft:piston', 'minecraft:sticky_piston']);

function isSticky(state: BlockState): boolean {
  return state.name === 'minecraft:sticky_piston';
}

function facingOf(state: BlockState): Dir {
  return dirOf(state.properties.facing) ?? 1;
}

/** Whether the piston gets a signal on any side but its front. */
function poweredPiston(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  return ctx.bestSignal(pos, facingOf(state)) > 0;
}

/** The blocks a push moves (from the head's place outward) and those it breaks, or `undefined`. */
function resolvePush(
  ctx: PartContext,
  pos: BlockPos,
  facing: Dir,
): { moves: BlockPos[]; breaks: BlockPos[] } | undefined {
  const moves: BlockPos[] = [];
  const breaks: BlockPos[] = [];
  let at = step(pos, facing);
  for (;;) {
    if (!ctx.inBounds(at)) return undefined;
    const state = ctx.get(at);
    if (state === null) break;
    const treat = ctx.facts.pistonTreats(state);
    if (treat === 'stays') return undefined;
    if (treat === 'breaks') {
      breaks.push(at);
      break;
    }
    if (ctx.facts.familyOf(state.name) === 'sticky') {
      ctx.say(
        'piston.sticky',
        'slime and honey blocks pulling the blocks beside them happen only in Minecraft',
      );
    }
    moves.push(at);
    if (moves.length > ctx.facts.facts.pistons.pushLimit) return undefined;
    at = step(at, facing);
  }
  return { moves, breaks };
}

function movingState(facing: Dir, sticky: boolean): BlockState {
  const props: Record<string, string> = {
    facing: DIR_NAMES[facing],
    type: sticky ? 'sticky' : 'normal',
  };
  return { name: 'minecraft:moving_piston', properties: props };
}

function headState(facing: Dir, sticky: boolean): BlockState {
  return {
    name: 'minecraft:piston_head',
    properties: { facing: DIR_NAMES[facing], short: 'false', type: sticky ? 'sticky' : 'normal' },
  };
}

function extend(ctx: PartContext, pos: BlockPos, state: BlockState): void {
  const facing = facingOf(state);
  const plan = resolvePush(ctx, pos, facing);
  if (plan === undefined) return;
  const sticky = isSticky(state);
  for (const at of plan.breaks) ctx.set(at, null);
  const blocks = plan.moves.map((from) => ({
    from,
    to: step(from, facing),
    state: ctx.get(from) as BlockState,
  }));
  const base = ctx.with(state, { extended: 'true' });
  ctx.set(pos, base);
  const head = step(pos, facing);
  // What lands where: the pushed blocks one on, the head in front of the base.
  const landing = new Set(blocks.map((one) => `${one.to.x},${one.to.y},${one.to.z}`));
  for (const one of blocks) {
    const key = `${one.from.x},${one.from.y},${one.from.z}`;
    if (!landing.has(key) && key !== `${head.x},${head.y},${head.z}`) ctx.set(one.from, null);
  }
  for (const one of [...blocks].reverse()) ctx.set(one.to, movingState(facing, false));
  ctx.set(head, movingState(facing, sticky));
  ctx.piston.start({
    piston: pos,
    extending: true,
    blocks,
    base,
    head: { pos: head, state: headState(facing, sticky) },
    started: ctx.now,
    ends: ctx.now + ctx.facts.facts.timing.pistonMove,
  });
  ctx.line(
    `${ctx.nameOf(state)} pushes${blocks.length > 0 ? ` ${blocks.length} block${blocks.length === 1 ? '' : 's'}` : ''}.`,
  );
}

function retract(ctx: PartContext, pos: BlockPos, state: BlockState, drop: boolean): void {
  const facing = facingOf(state);
  const sticky = isSticky(state);
  const head = step(pos, facing);
  if (drop) {
    // The push had not finished: its blocks land at once and nothing is pulled.
    const move = ctx.piston.moveOf(pos);
    if (move !== undefined) ctx.piston.finish(pos);
  }
  const blocks: { from: BlockPos; to: BlockPos; state: BlockState }[] = [];
  if (sticky && !drop) {
    const from = step(pos, facing, 2);
    const pulled = ctx.inBounds(from) ? ctx.get(from) : null;
    if (pulled !== null && ctx.facts.pistonTreats(pulled) === 'moves') {
      blocks.push({ from, to: head, state: pulled });
    }
  }
  const base: BlockState = {
    name: state.name,
    properties: { ...state.properties, extended: 'false' },
  };
  ctx.set(pos, movingState(facing, sticky));
  if (blocks.length > 0) {
    ctx.set(head, movingState(facing, false));
    ctx.set((blocks[0] as { from: BlockPos }).from, null);
  } else {
    const at = ctx.get(head);
    if (
      at !== null &&
      (at.name === 'minecraft:piston_head' || at.name === 'minecraft:moving_piston')
    )
      ctx.set(head, null);
  }
  ctx.piston.start({
    piston: pos,
    extending: false,
    blocks,
    base,
    started: ctx.now,
    ends: ctx.now + ctx.facts.facts.timing.pistonMove,
  });
  ctx.line(`${ctx.nameOf(state)} pulls back${blocks.length > 0 ? ' with its block' : ''}.`);
}

export const pistonPart: Part = {
  family: 'piston',
  update(ctx, pos, state) {
    if (!BASES.has(state.name)) return;
    const powered = poweredPiston(ctx, pos, state);
    const extended = on(state, 'extended');
    if (powered && !extended) {
      if (resolvePush(ctx, pos, facingOf(state)) !== undefined) ctx.event(pos, 'extend');
    } else if (!powered && extended) {
      // A push that moved blocks and has not finished ends at once (the short pulse of R8).
      const move = ctx.piston.moveOf(pos);
      ctx.event(pos, move?.extending === true && move.blocks.length > 0 ? 'drop' : 'retract');
    }
    if (ctx.facts.facts.quasiConnectivity.pistonsPoweredFromAbove && !powered && !extended) {
      if (ctx.bestSignal(step(pos, 1)) > 0) {
        ctx.say(
          'piston.qc',
          'a piston powered from the block above it (quasi-connectivity) moves only in Minecraft',
        );
      }
    }
  },
  event(ctx, pos, state, type) {
    if (!BASES.has(state.name)) return;
    const powered = poweredPiston(ctx, pos, state);
    if (type === 'extend') {
      if (!powered || on(state, 'extended')) return;
      extend(ctx, pos, state);
      return;
    }
    if (powered || !on(state, 'extended')) return;
    retract(ctx, pos, state, type === 'drop');
  },
};
