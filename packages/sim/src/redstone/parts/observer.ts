/**
 * Observers (the B900 spike's R7): an observer sees any change of the block it faces (`facing`
 * names the side it watches) and, `timing.observerDelay` ticks later, gives a pulse of
 * `timing.observerPulse` ticks out of its back, strongly. While it gives its pulse or waits it
 * sees nothing more. Observers in a build placed at once fire once (RL13).
 *
 * @packageDocumentation
 */

import { dirOf, on, opposite, type Part } from './part.js';

export const observerPart: Part = {
  family: 'observer',
  weak: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === opposite(dirOf(state.properties.facing) ?? 2)
      ? ctx.facts.facts.dust.max
      : 0,
  strong: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === opposite(dirOf(state.properties.facing) ?? 2)
      ? ctx.facts.facts.dust.max
      : 0,
  connects: (state, towards) => towards === opposite(dirOf(state.properties.facing) ?? 2),
  // Called only when the watched block changes.
  update(ctx, pos, state) {
    if (on(state, 'powered') || ctx.scheduled(pos)) return;
    ctx.schedule(pos, ctx.facts.facts.timing.observerDelay, ctx.facts.facts.priorities.observer);
  },
  tick(ctx, pos, state) {
    if (on(state, 'powered')) ctx.set(pos, ctx.with(state, { powered: 'false' }));
    else {
      ctx.set(pos, ctx.with(state, { powered: 'true' }));
      ctx.schedule(pos, ctx.facts.facts.timing.observerPulse, ctx.facts.facts.priorities.observer);
    }
  },
  settle(ctx, pos, state) {
    if (on(state, 'powered') || ctx.scheduled(pos)) return;
    ctx.schedule(pos, ctx.facts.facts.timing.observerDelay, ctx.facts.facts.priorities.observer);
  },
  landed(ctx, pos, state) {
    if (on(state, 'powered')) ctx.set(pos, ctx.with(state, { powered: 'false' }));
    else if (!ctx.scheduled(pos))
      ctx.schedule(pos, ctx.facts.facts.timing.observerDelay, ctx.facts.facts.priorities.observer);
  },
  strength: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
};
