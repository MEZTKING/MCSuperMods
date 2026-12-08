/**
 * Pistons (the B900 spike's R8; ADR 0138 D7, D8 and D10): a piston powered from any side but its
 * front starts moving in the block-events phase (`timing.pistonStartsInPhase`) and finishes
 * `timing.pistonMove` ticks later in the block-entities phase. Pushing, the base shows
 * `extended=true` at once, the head's place and every moved block's new place hold
 * `moving_piston` until the move ends. What moves is `piston-structure.ts`' question: the line in
 * front of the head and, through slime and honey, every block stuck to it, at most
 * `pistons.pushLimit` blocks in all; what breaks breaks, and a block that will not move stops the
 * push. Pulling back, the base itself is `moving_piston`; a sticky piston pulls the structure in
 * front of its head the same way, unless the pulse was so short its push had not finished
 * (`pistons.stickyDropsBlockOnPulseShorterThan`), when the pushed blocks land at once and it pulls
 * nothing.
 *
 * Quasi-connectivity (D7, `quasi.ts`): a piston is also powered by what would power a piston in the
 * block above it, but acts on that only on a neighbour update; a block next to its head counts as
 * next to it (the head passes the update on, B900's `order_bud`). Parts on a moved block, and on
 * the sides of a base that extends, drop off (D10, `attached`).
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import {
  DIR_NAMES,
  type Dir,
  dirOf,
  on,
  opposite,
  type Part,
  type PartContext,
  step,
} from './part.js';
import {
  droppingOff,
  type MovedBlock,
  resolveStructure,
  type StructurePlan,
} from './piston-structure.js';
import { forgetQuasi, poweredNow, quasiPower } from './quasi.js';

const BASES = new Set(['minecraft:piston', 'minecraft:sticky_piston']);

function isSticky(state: BlockState): boolean {
  return state.name === 'minecraft:sticky_piston';
}

function facingOf(state: BlockState): Dir {
  return dirOf(state.properties.facing) ?? 1;
}

/** The power the piston gets itself: a signal on any side but its front. */
function directPower(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  return ctx.bestSignal(pos, facingOf(state)) > 0;
}

const keyOf = (pos: BlockPos): string => `${pos.x},${pos.y},${pos.z}`;

/** Says what the resolver cannot run, and the pulling of sticky blocks without the facts. */
function sayPlan(ctx: PartContext, plan: StructurePlan): void {
  if (!plan.ok && plan.why === 'edge') {
    ctx.say(
      'piston.edge',
      'blocks a piston would move past the edge of the area: the push stops at the edge here, in Minecraft it may keep going (RL14)',
    );
  }
  if (
    plan.ok &&
    !ctx.facts.hasSticking &&
    plan.moves.some((one) => ctx.facts.familyOf(one.state.name) === 'sticky')
  ) {
    ctx.say(
      'piston.sticky',
      'slime and honey blocks pulling the blocks beside them happen only in Minecraft',
    );
  }
}

/** The blocks a push moves and breaks, or `undefined` when the piston cannot push. */
function planPush(ctx: PartContext, pos: BlockPos, facing: Dir): StructurePlan {
  const plan = resolveStructure(ctx, pos, facing, true);
  sayPlan(ctx, plan);
  return plan;
}

/**
 * Whether a block moving into the way stopped the push and the facts say the piston does not try
 * again when it lands (`sticking.blockedByMovingBlockRetries` false, R29: `structures_meet`).
 */
function blockedByMoving(ctx: PartContext, plan: StructurePlan): boolean {
  if (plan.ok || plan.at === undefined) return false;
  if (ctx.facts.facts.pistons.sticking?.blockedByMovingBlockRetries !== false) return false;
  return ctx.get(plan.at)?.name === 'minecraft:moving_piston';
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

/** Drops the parts on the given faces of `moved` (D10), now or when the facts say. */
function dropParts(
  ctx: PartContext,
  moved: BlockPos,
  keep: (pos: BlockPos) => boolean,
  faces?: (d: Dir) => boolean,
  travel?: Dir,
): void {
  for (const one of droppingOff(ctx, moved, keep, faces, travel)) {
    if (one.after > 0) {
      ctx.piston.dropLater(one.pos, one.state, one.after);
      continue;
    }
    ctx.set(one.pos, null);
    ctx.line(`${capital(ctx.nameOf(one.state))} drops off the block it was on.`);
  }
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Lands a move's blocks: each place it leaves empty turns to air, each place it fills to a moving piston. */
function startMoving(
  ctx: PartContext,
  blocks: readonly MovedBlock[],
  facing: Dir,
  skip: BlockPos | undefined,
): void {
  const landing = new Set(blocks.map((one) => keyOf(one.to)));
  const skipped = skip === undefined ? undefined : keyOf(skip);
  for (const one of blocks) {
    const key = keyOf(one.from);
    if (!landing.has(key) && key !== skipped) ctx.set(one.from, null);
  }
  for (const one of [...blocks].reverse()) ctx.set(one.to, movingState(facing, false));
}

function extend(ctx: PartContext, pos: BlockPos, state: BlockState): void {
  const facing = facingOf(state);
  const plan = planPush(ctx, pos, facing);
  if (!plan.ok) return;
  const sticky = isSticky(state);
  const moving = new Set(plan.moves.map((one) => keyOf(one.from)));
  const breaking = new Set(plan.breaks.map(keyOf));
  const keep = (at: BlockPos) => moving.has(keyOf(at)) || breaking.has(keyOf(at));
  // Parts on the blocks that move away drop off (D10).
  for (const one of plan.moves) dropParts(ctx, one.from, keep, undefined, facing);
  for (const at of plan.breaks) ctx.set(at, null);
  const base = ctx.with(state, { extended: 'true' });
  ctx.set(pos, base);
  // The extended base is whole only at its back: the parts on its other faces drop too (B1079's
  // rule, not in R31's table; verify at implementation).
  dropParts(ctx, pos, keep, (d) => d !== opposite(facing) && d !== facing);
  const head = step(pos, facing);
  startMoving(ctx, plan.moves, facing, head);
  ctx.set(head, movingState(facing, sticky));
  ctx.piston.start({
    piston: pos,
    extending: true,
    blocks: plan.moves,
    base,
    head: { pos: head, state: headState(facing, sticky) },
    started: ctx.now,
    ends: ctx.now + ctx.facts.facts.timing.pistonMove,
  });
  const count = plan.moves.length;
  ctx.line(
    `${ctx.nameOf(state)} pushes${count > 0 ? ` ${count} block${count === 1 ? '' : 's'}` : ''}${plan.stuck ? ', slime and honey taking their neighbours along' : ''}.`,
  );
  if (!directPower(ctx, pos, base)) {
    ctx.line(
      `${capital(ctx.nameOf(state))} is powered from the block above it (quasi-connectivity).`,
    );
  }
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
  let blocks: readonly MovedBlock[] = [];
  let breaks: readonly BlockPos[] = [];
  if (sticky && !drop) {
    const plan = resolveStructure(ctx, pos, facing, false);
    sayPlan(ctx, plan);
    if (plan.ok) {
      blocks = plan.moves;
      breaks = plan.breaks;
    }
  }
  const base: BlockState = {
    name: state.name,
    properties: { ...state.properties, extended: 'false' },
  };
  const moving = new Set(blocks.map((one) => keyOf(one.from)));
  const breaking = new Set(breaks.map(keyOf));
  const keep = (at: BlockPos) =>
    moving.has(keyOf(at)) || breaking.has(keyOf(at)) || keyOf(at) === keyOf(head);
  for (const one of blocks) dropParts(ctx, one.from, keep, undefined, opposite(facing));
  for (const at of breaks) ctx.set(at, null);
  ctx.set(pos, movingState(facing, sticky));
  if (blocks.length > 0) {
    startMoving(ctx, blocks, facing, undefined);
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
  const count = blocks.length;
  ctx.line(
    `${ctx.nameOf(state)} pulls back${count === 1 ? ' with its block' : count > 1 ? ` with ${count} blocks` : ''}.`,
  );
}

export const pistonPart: Part = {
  family: 'piston',
  update(ctx, pos, state) {
    if (!BASES.has(state.name)) return;
    const extended = on(state, 'extended');
    const { powered } = quasiPower(ctx, pos, 'piston', directPower(ctx, pos, state), extended);
    ctx.piston.stall(pos, false);
    if (powered && !extended) {
      const plan = planPush(ctx, pos, facingOf(state));
      if (plan.ok) ctx.event(pos, 'extend');
      else if (blockedByMoving(ctx, plan)) ctx.piston.stall(pos, true);
    } else if (!powered && extended) {
      // A push that moved blocks and has not finished ends at once (the short pulse of R8).
      const move = ctx.piston.moveOf(pos);
      ctx.event(pos, move?.extending === true && move.blocks.length > 0 ? 'drop' : 'retract');
    }
  },
  event(ctx, pos, state, type) {
    if (!BASES.has(state.name)) return;
    const powered = poweredNow(ctx, pos, 'piston', directPower(ctx, pos, state));
    if (type === 'extend') {
      if (!powered || on(state, 'extended')) return;
      extend(ctx, pos, state);
      return;
    }
    if (powered || !on(state, 'extended')) return;
    retract(ctx, pos, state, type === 'drop');
  },
  removed(ctx, pos) {
    ctx.piston.stall(pos, false);
    forgetQuasi(ctx, pos);
  },
};
