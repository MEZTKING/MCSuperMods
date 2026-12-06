/**
 * Levers (the B900 spike's R12): 15 at once on every side, strongly into the block the lever is
 * on; using one flips it.
 *
 * @packageDocumentation
 */

import type { BlockState } from '../../types.js';
import { type Dir, dirOf, on, opposite, type Part } from './part.js';

/** The side a lever, button or hook is fixed to (`face` and `facing`). */
export function attachedSide(state: BlockState): Dir {
  const face = state.properties.face;
  if (face === 'floor') return 0;
  if (face === 'ceiling') return 1;
  return opposite(dirOf(state.properties.facing) ?? 2);
}

export const leverPart: Part = {
  family: 'lever',
  weak: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
  strong: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === attachedSide(state) ? ctx.facts.facts.dust.max : 0,
  connects: () => true,
  use(ctx, pos, state) {
    ctx.set(pos, ctx.with(state, { powered: String(!on(state, 'powered')) }));
    return true;
  },
  strength: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
};
