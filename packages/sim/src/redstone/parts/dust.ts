/**
 * Redstone dust (the B900 spike's R2): its strength falls by `dust.loss` a block and a whole line
 * changes in the same tick as its source (the engine settles a network at once); it powers the
 * block under it and the blocks it points into, weakly; a dot powers nothing beside it and a
 * cross all four sides. Going up a step is cut by a conductor over the lower dust; going down a
 * step carries only when the upper dust stands on a conductor. Its shape (`side`, `up`, `none`)
 * follows the blocks around it as the game shapes it: a line with one end joined runs straight
 * through, a dot set by a build stays a dot until something joins it, and using a dot or a cross
 * with nothing joined switches between the two.
 *
 * @packageDocumentation
 */

import type { Actor } from '../../events/actions.js';
import type { BlockPos, BlockState } from '../../types.js';
import {
  DIR_NAMES,
  type Dir,
  HORIZONTAL,
  opposite,
  type Part,
  type PartContext,
  step,
} from './part.js';

/** Whether a state is dust (by the facts' `dust` family). */
export function isDust(ctx: Pick<PartContext, 'facts'>, state: BlockState | null): boolean {
  return state !== null && ctx.facts.familyOf(state.name) === 'dust';
}

/** A link from one dust to another: whether power goes in, out, or both. */
export interface DustLink {
  readonly pos: BlockPos;
  /** The dust at the link's start gets power from `pos`. */
  readonly into: boolean;
  /** `pos` gets power from the dust at the link's start. */
  readonly out: boolean;
}

/** The dust a piece of dust is linked to, with the way power goes (see the file's comment). */
export function dustLinks(ctx: PartContext, pos: BlockPos): DustLink[] {
  const out: DustLink[] = [];
  const aboveConducts = ctx.conducts(step(pos, 1));
  const belowConducts = ctx.conducts(step(pos, 0));
  for (const d of HORIZONTAL) {
    const n = step(pos, d);
    if (isDust(ctx, ctx.get(n))) {
      out.push({ pos: n, into: true, out: true });
      continue;
    }
    const nConducts = ctx.conducts(n);
    const up = step(n, 1);
    if (isDust(ctx, ctx.get(up))) {
      const into = nConducts && !aboveConducts;
      const outward = !aboveConducts;
      if (into || outward) out.push({ pos: up, into, out: outward });
    }
    const down = step(n, 0);
    if (isDust(ctx, ctx.get(down))) {
      const into = !nConducts;
      const outward = belowConducts && !nConducts;
      if (into || outward) out.push({ pos: down, into, out: outward });
    }
  }
  return out;
}

/** Whether dust can stand on the block at `pos`. */
function standsOn(ctx: PartContext, pos: BlockPos): boolean {
  const state = ctx.get(pos);
  const kind = ctx.facts.blockKind(state);
  if (kind === 'part' && state !== null) {
    const family = ctx.facts.familyOf(state.name);
    if (family === 'sticky')
      return state.name !== 'minecraft:honey_block' || ctx.facts.facts.honeySupports;
    return family === 'observer' || family === 'redstone_block' || family === 'piston';
  }
  return ctx.facts.dustStandsOn(kind);
}

/**
 * Whether dust going up the block at `pos` shows `up` rather than `side`: every block dust stands
 * on but a top slab and a hopper (as the spike saw on stairs, observers, pistons, ice and glass).
 */
function wholeFace(ctx: PartContext, pos: BlockPos): boolean {
  const kind = ctx.facts.blockKind(ctx.get(pos));
  return kind !== 'slab_top' && kind !== 'hopper';
}

/** How dust at `pos` joins the side in direction `d`. */
function sideOf(ctx: PartContext, pos: BlockPos, d: Dir): string {
  const n = step(pos, d);
  if (!ctx.conducts(step(pos, 1))) {
    if (standsOn(ctx, n) && isDust(ctx, ctx.get(step(n, 1))))
      return wholeFace(ctx, n) ? 'up' : 'side';
  }
  const ns = ctx.get(n);
  if (ns !== null && (isDust(ctx, ns) || ctx.partAt(ns)?.connects?.(ns, opposite(d), ctx) === true))
    return 'side';
  if (!ctx.conducts(n) && isDust(ctx, ctx.get(step(n, 0)))) return 'side';
  return 'none';
}

function allNone(state: BlockState): boolean {
  return HORIZONTAL.every((d) => (state.properties[DIR_NAMES[d]] ?? 'none') === 'none');
}

/** The shape dust at `pos` takes from the blocks around it (see the file's comment). */
export function dustShape(ctx: PartContext, pos: BlockPos, state: BlockState): BlockState {
  const sides: Record<string, string> = {};
  for (const d of HORIZONTAL) sides[DIR_NAMES[d]] = sideOf(ctx, pos, d);
  const joined = (d: Dir) => sides[DIR_NAMES[d]] !== 'none';
  const wasDot = allNone(state);
  const isDot = HORIZONTAL.every((d) => !joined(d));
  if (!(wasDot && isDot)) {
    const noNorthSouth = !joined(2) && !joined(3);
    const noEastWest = !joined(4) && !joined(5);
    if (noNorthSouth) {
      if (!joined(4)) sides.west = 'side';
      if (!joined(5)) sides.east = 'side';
    }
    if (noEastWest) {
      if (!joined(2)) sides.north = 'side';
      if (!joined(3)) sides.south = 'side';
    }
  }
  return ctx.with(state, sides);
}

/** Dust's power. */
function powerOf(state: BlockState): number {
  return Number(state.properties.power ?? '0');
}

export const dustPart: Part = {
  family: 'dust',
  weak(_ctx, _pos, state, towards) {
    const p = powerOf(state);
    if (p === 0 || towards === 1) return 0;
    if (towards === 0) return p;
    return (state.properties[DIR_NAMES[towards]] ?? 'none') !== 'none' ? p : 0;
  },
  connects: () => true,
  strength: (_ctx, _pos, state) => powerOf(state),
  use(ctx: PartContext, pos: BlockPos, state: BlockState, _actor: Actor) {
    // Only dust with nothing joined switches between a dot and a cross.
    const joinedAny = HORIZONTAL.some((d) => sideOf(ctx, pos, d) !== 'none');
    if (joinedAny) return false;
    const dot = allNone(state);
    const value = dot ? 'side' : 'none';
    ctx.set(pos, ctx.with(state, { north: value, south: value, east: value, west: value }));
    return true;
  },
};
