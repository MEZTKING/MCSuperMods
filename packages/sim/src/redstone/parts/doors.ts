/**
 * Doors, trapdoors and fence gates (the B900 spike's R9): they open and shut in the same tick as
 * their signal (`timing.doorsTrapdoorsGates`), a door with both halves; used by hand they open
 * and shut, but iron doors and trapdoors take no hand; a fence gate opened by hand swings away
 * from whoever opened it (RL3).
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import { type Dir, dirOf, on, opposite, type Part, type PartContext, step } from './part.js';

/** The other half of a door, if it stands there. */
function otherHalf(ctx: PartContext, pos: BlockPos, state: BlockState): BlockPos | undefined {
  if (state.properties.half !== 'lower' && state.properties.half !== 'upper') return undefined;
  const at = step(pos, state.properties.half === 'lower' ? 1 : 0);
  const other = ctx.get(at);
  return other !== null && other.name === state.name ? at : undefined;
}

function isIron(state: BlockState): boolean {
  const id = state.name.startsWith('minecraft:') ? state.name.slice(10) : state.name;
  return id.startsWith('iron_');
}

function setBoth(
  ctx: PartContext,
  pos: BlockPos,
  state: BlockState,
  props: Record<string, string>,
): void {
  const other = otherHalf(ctx, pos, state);
  ctx.set(pos, ctx.with(state, props));
  if (other !== undefined) {
    const otherState = ctx.get(other);
    if (otherState !== null) ctx.set(other, ctx.with(otherState, props));
  }
}

function makePart(family: 'door' | 'trapdoor' | 'fence_gate'): Part {
  return {
    family,
    update(ctx, pos, state) {
      const other = family === 'door' ? otherHalf(ctx, pos, state) : undefined;
      const powered = ctx.bestSignal(pos) > 0 || (other !== undefined && ctx.bestSignal(other) > 0);
      if (powered === on(state, 'powered')) return;
      setBoth(ctx, pos, state, { powered: String(powered), open: String(powered) });
    },
    use(ctx, pos, state, actor) {
      if (isIron(state)) {
        ctx.line(`${ctx.nameOf(state)} opens only with a redstone signal.`);
        return false;
      }
      const open = !on(state, 'open');
      const props: Record<string, string> = { open: String(open) };
      if (family === 'fence_gate' && open) {
        const where = ctx.positionOf(actor);
        const facing = dirOf(state.properties.facing);
        if (where !== undefined && facing !== undefined) {
          const dx = where.x - (pos.x + 0.5);
          const dz = where.z - (pos.z + 0.5);
          // The gate swings away from the one who opens it.
          const towardsActor: Dir = Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 4 : 5) : dz < 0 ? 2 : 3;
          if (towardsActor === facing)
            props.facing = ['down', 'up', 'north', 'south', 'west', 'east'][
              opposite(facing)
            ] as string;
        }
      }
      setBoth(ctx, pos, state, props);
      return true;
    },
  };
}

export const doorPart = makePart('door');
export const trapdoorPart = makePart('trapdoor');
export const fenceGatePart = makePart('fence_gate');
