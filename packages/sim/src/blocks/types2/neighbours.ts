/**
 * What holds the twenty types of vanilla parity 2 in place (B1174, ADR 0147 D14, ADR 0094), as
 * the runtime's blocks keep them (written from the game's observable behaviour, "about right"
 * where the game asks more of the support than Try it knows):
 *
 * - a torch stands on a block whose top holds its middle; its wall block, a ladder, needs the
 *   face it hangs on; a lantern stands like a torch or hangs under a block;
 * - a vine keeps only the faces with a block behind them (or the same face on its vine above),
 *   and its top face only under a block; with no face left it goes;
 * - a cocoa pod needs the block it grows on; a carpet, a berry bush, a stem and a tall plant's
 *   lower half need a block under them, a tall plant's upper half its lower half;
 * - scaffolding counts its distance again from what is around it (B446's rule) and falls at 7,
 *   as the runtime's does; the preview takes it away (the game drops it as a falling block).
 *
 * Every other type stays where it was put.
 */
import type { BlockPos, BlockState, Box, Face } from '../../types.js';
import type { SimWorld } from '../../world/sim-world.js';
import type { BlockCatalogue, CatalogueBlock } from '../catalogue.js';
import { HORIZONTALS, isHorizontal, offset, opposite } from '../directions.js';
import { SCAFFOLDING_MAX_DISTANCE } from './facts.js';
import { scaffoldingBottom, scaffoldingDistance } from './placement.js';

/** Whether a box list covers the whole of one face of the cell. */
export function coversFace(boxes: readonly Box[], face: Face): boolean {
  return boxes.some((b) => {
    const xs = b[0] <= 0 && b[3] >= 1;
    const ys = b[1] <= 0 && b[4] >= 1;
    const zs = b[2] <= 0 && b[5] >= 1;
    switch (face) {
      case 'down':
        return b[1] <= 0 && xs && zs;
      case 'up':
        return b[4] >= 1 && xs && zs;
      case 'north':
        return b[2] <= 0 && xs && ys;
      case 'south':
        return b[5] >= 1 && xs && ys;
      case 'west':
        return b[0] <= 0 && ys && zs;
      case 'east':
        return b[3] >= 1 && ys && zs;
    }
    return false;
  });
}

/**
 * A vanilla block Try it has no measured facts for (no client jar read yet): its shape is a
 * guess, so it holds whatever leans on it, as before B1174.
 */
function unmeasuredProp(catalogue: BlockCatalogue, state: BlockState): boolean {
  return catalogue.blockFor(state.name)?.prop === true && !catalogue.stateFacts.has(state.name);
}

/** Whether the cell at `pos` holds something: the floor, or a block that is no liquid. */
export function holdsAt(world: SimWorld, catalogue: BlockCatalogue, pos: BlockPos): boolean {
  if (world.isFloor(pos)) return true;
  const state = world.get(pos);
  return state !== null && !catalogue.isLiquid(state);
}

/**
 * Whether the block at `pos` has its `face` whole (a wall torch or ladder hangs on it): its top
 * by the sturdy top, its other faces by its outline.
 */
export function faceHolds(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  face: Face,
): boolean {
  if (world.isFloor(pos)) return face === 'up';
  const state = world.get(pos);
  if (state === null || catalogue.isLiquid(state)) return false;
  if (unmeasuredProp(catalogue, state)) return true;
  // A top face holds by the measured sturdy top (a honey block's does, though its collision is
  // smaller); a side or the underside by the outline, the block's whole look.
  if (face === 'up') return catalogue.hasSturdyTop(state);
  return coversFace(catalogue.outline(state), face);
}

/** Whether the block under `pos` holds a torch or a lantern by its middle. */
export function topHoldsMiddle(world: SimWorld, catalogue: BlockCatalogue, pos: BlockPos): boolean {
  const below = offset(pos, 'down');
  if (world.isFloor(below)) return true;
  const state = world.get(below);
  if (state === null || catalogue.isLiquid(state)) return false;
  if (unmeasuredProp(catalogue, state)) return true;
  return catalogue.hasSturdyTop(state) || catalogue.supportsCentre(state);
}

/** Whether the block over `pos` holds a hanging lantern by the middle of its underside. */
export function bottomHoldsMiddle(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
): boolean {
  const above = world.get(offset(pos, 'up'));
  if (above === null || catalogue.isLiquid(above)) return false;
  if (unmeasuredProp(catalogue, above)) return true;
  return catalogue
    .collision(above)
    .some((b) => b[1] <= 0 && b[0] <= 0.5 && b[3] >= 0.5 && b[2] <= 0.5 && b[5] >= 0.5);
}

const facingOf = (state: BlockState): (typeof HORIZONTALS)[number] | undefined => {
  const facing = state.properties.facing;
  return facing !== undefined && isHorizontal(facing) ? facing : undefined;
};

/** A vine's faces with what holds them worked out (vanilla's `minecraft:vine` too). */
export function vineFaces(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): Record<string, string> {
  const changes: Record<string, string> = {};
  const above = world.get(offset(pos, 'up'));
  for (const side of HORIZONTALS) {
    if (state.properties[side] !== 'true') continue;
    const held =
      faceHolds(world, catalogue, offset(pos, side), opposite(side)) ||
      (above?.name === state.name && above.properties[side] === 'true');
    if (!held) changes[side] = 'false';
  }
  if (state.properties.up === 'true' && !faceHolds(world, catalogue, offset(pos, 'up'), 'down')) {
    changes.up = 'false';
  }
  return changes;
}

/** Whether a vine still has a face that something holds (its faces as {@link vineFaces} keeps them). */
export function vineHeld(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): boolean {
  const dropped = vineFaces(world, catalogue, pos, state);
  return ['up', ...HORIZONTALS].some(
    (side) => state.properties[side] === 'true' && dropped[side] === undefined,
  );
}

/** The state of a block of the twenty types with its neighbours worked out (vines, scaffolding). */
export function connected2(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
  block: CatalogueBlock,
): BlockState {
  if (block.type === 'vine' && block.types2?.companion === undefined) {
    const changes = vineFaces(world, catalogue, pos, state);
    return Object.keys(changes).length === 0 ? state : catalogue.withProperties(state, changes);
  }
  if (block.type === 'scaffolding' && state.name === block.id) {
    const distance = scaffoldingDistance(world, catalogue, block.id, pos);
    const bottom = scaffoldingBottom(world, block.id, pos, distance);
    const next = { distance: String(distance), bottom: String(bottom) };
    return state.properties.distance === next.distance && state.properties.bottom === next.bottom
      ? state
      : catalogue.withProperties(state, next);
  }
  return state;
}

/** Whether a block of the twenty types still has what holds it (see the module comment). */
export function supported2(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
  block: CatalogueBlock,
): boolean {
  const below = offset(pos, 'down');
  const onWall = block.types2?.companion?.kind === 'wall';
  switch (block.type) {
    case 'torch': {
      if (!onWall) return topHoldsMiddle(world, catalogue, pos);
      const facing = facingOf(state);
      return (
        facing === undefined || faceHolds(world, catalogue, offset(pos, opposite(facing)), facing)
      );
    }
    case 'ladder': {
      const facing = facingOf(state);
      return (
        facing === undefined || faceHolds(world, catalogue, offset(pos, opposite(facing)), facing)
      );
    }
    case 'lantern':
      return state.properties.hanging === 'true'
        ? bottomHoldsMiddle(world, catalogue, pos)
        : topHoldsMiddle(world, catalogue, pos);
    case 'vine':
      return vineHeld(world, catalogue, pos, state);
    case 'cocoa': {
      const facing = facingOf(state);
      return facing === undefined || holdsAt(world, catalogue, offset(pos, facing));
    }
    case 'carpet':
    case 'berry_bush':
    case 'stem':
      return holdsAt(world, catalogue, below);
    case 'tall_plant': {
      if (state.properties.half !== 'upper') return holdsAt(world, catalogue, below);
      const lower = world.get(below);
      return lower?.name === state.name && lower.properties.half !== 'upper';
    }
    case 'scaffolding':
      return (
        Number(state.properties.distance ?? SCAFFOLDING_MAX_DISTANCE) < SCAFFOLDING_MAX_DISTANCE
      );
    default:
      return true;
  }
}

/** The types {@link supported2} holds to a rule; the rest stay where they were put. */
export const SUPPORTED_TYPES_2: readonly string[] = Object.freeze([
  'torch',
  'ladder',
  'lantern',
  'vine',
  'cocoa',
  'carpet',
  'berry_bush',
  'stem',
  'tall_plant',
  'scaffolding',
]);
