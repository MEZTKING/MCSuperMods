/**
 * The project's own blocks (R18, F10): a block whose kind says it gives a signal powers weakly on
 * all six sides (never strongly, so a conductor beside it passes nothing on to dust); a block
 * that hears its power (`on_powered`, `on_unpowered`, a machine run by redstone) has its
 * `powered` property (and a machine's `lit`) set in the tick the signal changes, and the host
 * fires its events from the engine's call in that same tick. A project container is read by a
 * comparator by the fill rule.
 *
 * @packageDocumentation
 */

import { fillSignal, slotsAt } from './hopper.js';
import type { Part } from './part.js';

export const projectPart: Part = {
  family: 'project',
  weak: (ctx, _pos, state) => ctx.project?.emit?.(state) ?? 0,
  // Dust joins a block that gives a signal (the game's signal sources), not one that only hears.
  connects: (state, _towards, ctx) => ctx?.project?.emit?.(state) !== undefined,
  update(ctx, pos, state) {
    const project = ctx.project;
    if (project?.listens?.(state) !== true) return;
    const powered = ctx.bestSignal(pos) > 0;
    // The block keeps what it heard in `powered` (and a machine in `lit`), where it has them.
    const props: Record<string, string> = {};
    if (state.properties.powered !== undefined) props.powered = String(powered);
    if (project.machine?.(state) === true && state.properties.lit !== undefined)
      props.lit = String(powered);
    const next = ctx.with(state, props);
    if (next !== state) ctx.set(pos, next);
  },
  analog(ctx, pos, state) {
    const slots = slotsAt(ctx, state);
    return slots === undefined ? undefined : fillSignal(ctx, pos, slots);
  },
  strength: (ctx, _pos, state) => ctx.project?.emit?.(state) ?? 0,
};
