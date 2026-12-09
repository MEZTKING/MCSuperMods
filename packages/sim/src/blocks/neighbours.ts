/**
 * States that follow the neighbours (B387): fence, wall and pane connections, a fence gate in a
 * wall, stairs corners, the two halves of a door, and blocks that fall off when what holds them
 * goes. Written from the game's observable behaviour (ADR 0085 D5's first level); wall posts
 * and tall sides are approximate (see {@link wallState}).
 */
import type { BlockPos, BlockState, Face } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import type { BlockCatalogue, CatalogueBlock } from './catalogue.js';
import {
  clockwise,
  counterClockwise,
  FACES,
  HORIZONTALS,
  type Horizontal,
  isHorizontal,
  offset,
  opposite,
} from './directions.js';
import {
  bottomHoldsMiddle,
  connected2,
  faceHolds,
  holdsAt,
  supported2,
  topHoldsMiddle,
  vineFaces,
  vineHeld,
} from './types2/neighbours.js';
import { connected3, supported3 } from './types3/neighbours.js';

/** One block set by an operation: its position and new state (`null` for air). */
export interface BlockChange {
  readonly pos: BlockPos;
  readonly state: BlockState | null;
}

/** The block at a position with its catalogue entry; the floor counts as a solid cube. */
interface Neighbour {
  readonly state: BlockState | null;
  readonly block: CatalogueBlock | undefined;
  readonly floor: boolean;
}

function neighbourAt(world: SimWorld, catalogue: BlockCatalogue, pos: BlockPos): Neighbour {
  const state = world.get(pos);
  return {
    state,
    block: state === null ? undefined : catalogue.blockFor(state.name),
    floor: world.isFloor(pos),
  };
}

const facingOf = (state: BlockState | null): Horizontal | undefined => {
  const value = state?.properties.facing;
  return value !== undefined && isHorizontal(value) ? value : undefined;
};

const axisOf = (direction: Horizontal): 'x' | 'z' =>
  direction === 'east' || direction === 'west' ? 'x' : 'z';

/** Whether a fence gate lets a fence or wall join it from `direction` (its sides, not its front). */
function gateJoins(neighbour: Neighbour, direction: Horizontal): boolean {
  const facing = facingOf(neighbour.state);
  return (
    neighbour.block?.type === 'fence_gate' &&
    facing !== undefined &&
    axisOf(facing) !== axisOf(direction)
  );
}

function solid(catalogue: BlockCatalogue, neighbour: Neighbour): boolean {
  if (neighbour.floor) return true;
  return neighbour.state !== null && catalogue.isSolidCube(neighbour.state);
}

/** Whether a fence of `self` joins the neighbour in `direction`. */
function fenceJoins(
  catalogue: BlockCatalogue,
  self: CatalogueBlock,
  neighbour: Neighbour,
  direction: Horizontal,
): boolean {
  const other = neighbour.block;
  if (other?.type === 'fence') return (other.woodenFence ?? false) === (self.woodenFence ?? false);
  if (gateJoins(neighbour, direction)) return true;
  return solid(catalogue, neighbour) && !neighbour.floor;
}

/** Whether a wall joins the neighbour in `direction`. */
function wallJoins(
  catalogue: BlockCatalogue,
  neighbour: Neighbour,
  direction: Horizontal,
): boolean {
  const type = neighbour.block?.type;
  if (type === 'wall' || type === 'pane') return true;
  if (gateJoins(neighbour, direction)) return true;
  return solid(catalogue, neighbour) && !neighbour.floor;
}

/** Whether a pane joins the neighbour. */
function paneJoins(catalogue: BlockCatalogue, neighbour: Neighbour): boolean {
  const type = neighbour.block?.type;
  if (type === 'pane' || type === 'wall') return true;
  return solid(catalogue, neighbour) && !neighbour.floor;
}

/** A fence's or pane's sides. */
function crossState(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
  joins: (neighbour: Neighbour, direction: Horizontal) => boolean,
): BlockState {
  const changes: Record<string, string> = {};
  for (const direction of HORIZONTALS) {
    changes[direction] = String(
      joins(neighbourAt(world, catalogue, offset(pos, direction)), direction),
    );
  }
  return catalogue.withProperties(state, changes);
}

/**
 * A wall's sides and post. Approximate: a side is `tall` under a solid cube or under a wall
 * with that side joined, else `low`; the post shows unless the wall runs straight through
 * (exactly two opposite sides of the same height) with no wall post above.
 */
function wallState(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): BlockState {
  const above = neighbourAt(world, catalogue, offset(pos, 'up'));
  const aboveSolid = above.state !== null && catalogue.isSolidCube(above.state);
  const aboveWall = above.block?.type === 'wall' ? above.state : null;
  const changes: Record<string, string> = {};
  for (const direction of HORIZONTALS) {
    const joined = wallJoins(
      catalogue,
      neighbourAt(world, catalogue, offset(pos, direction)),
      direction,
    );
    const tall =
      aboveSolid || (aboveWall !== null && (aboveWall.properties[direction] ?? 'none') !== 'none');
    changes[direction] = joined ? (tall ? 'tall' : 'low') : 'none';
  }
  const n = changes.north;
  const s = changes.south;
  const e = changes.east;
  const w = changes.west;
  const straightNS = n !== 'none' && n === s && e === 'none' && w === 'none';
  const straightEW = e !== 'none' && e === w && n === 'none' && s === 'none';
  const postAbove = aboveWall !== null && aboveWall.properties.up === 'true';
  changes.up = String(!(straightNS || straightEW) || postAbove);
  return catalogue.withProperties(state, changes);
}

/** A fence gate is `in_wall` when a wall stands on either of its sides. */
function gateState(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): BlockState {
  const facing = facingOf(state) ?? 'north';
  const sides = [clockwise(facing), counterClockwise(facing)];
  const inWall = sides.some(
    (side) => neighbourAt(world, catalogue, offset(pos, side)).block?.type === 'wall',
  );
  return catalogue.withProperties(state, { in_wall: String(inWall) });
}

/** The stairs at a position, as `facing` and `half`, when there are any. */
function stairsAt(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
): { facing: Horizontal; half: string } | undefined {
  const neighbour = neighbourAt(world, catalogue, pos);
  if (neighbour.block?.type !== 'stairs' || neighbour.state === null) return undefined;
  const facing = facingOf(neighbour.state);
  if (facing === undefined) return undefined;
  return { facing, half: neighbour.state.properties.half ?? 'bottom' };
}

/**
 * Stairs corners, as the game shapes them: stairs behind (in the facing direction) that turn
 * across make an outer corner; stairs in front that turn across make an inner corner; left
 * or right is the side the other stairs face, seen from these stairs' facing. A corner is not
 * taken when stairs facing the same way on that side would be cut by it.
 */
export function stairsShape(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): string {
  const facing = facingOf(state) ?? 'north';
  const half = state.properties.half ?? 'bottom';
  const sameAs = (at: BlockPos): boolean => {
    const other = stairsAt(world, catalogue, at);
    return other !== undefined && other.facing === facing && other.half === half;
  };
  const behind = stairsAt(world, catalogue, offset(pos, facing));
  if (behind !== undefined && behind.half === half && axisOf(behind.facing) !== axisOf(facing)) {
    if (!sameAs(offset(pos, opposite(behind.facing)))) {
      return behind.facing === counterClockwise(facing) ? 'outer_left' : 'outer_right';
    }
  }
  const front = stairsAt(world, catalogue, offset(pos, opposite(facing)));
  if (front !== undefined && front.half === half && axisOf(front.facing) !== axisOf(facing)) {
    if (!sameAs(offset(pos, front.facing))) {
      return front.facing === counterClockwise(facing) ? 'inner_left' : 'inner_right';
    }
  }
  return 'straight';
}

/**
 * A state with its neighbour-dependent properties worked out for its position: connections
 * for fences, walls and panes, `in_wall` for gates and the corner shape for stairs. Any other
 * state comes back unchanged.
 */
export function connectedState(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): BlockState {
  const block = catalogue.blockFor(state.name);
  // The five types of vanilla parity 3 and double chests (B519).
  if (block !== undefined && (block.types3 !== undefined || block.storage?.double === true)) {
    return connected3(world, catalogue, pos, state, block);
  }
  // Vines and scaffolding of the twenty types (B1174).
  if (block?.types2 !== undefined) return connected2(world, catalogue, pos, state, block);
  // Vanilla's vine keeps only its held faces (B1174).
  if (block?.prop === true && state.name === VANILLA_VINE) {
    const changes = vineFaces(world, catalogue, pos, state);
    return Object.keys(changes).length === 0 ? state : catalogue.withProperties(state, changes);
  }
  switch (block?.type) {
    case 'fence':
      return crossState(world, catalogue, pos, state, (neighbour, direction) =>
        fenceJoins(catalogue, block, neighbour, direction),
      );
    case 'pane':
      return crossState(world, catalogue, pos, state, (neighbour) =>
        paneJoins(catalogue, neighbour),
      );
    case 'wall':
      return wallState(world, catalogue, pos, state);
    case 'fence_gate':
      return gateState(world, catalogue, pos, state);
    case 'stairs':
      return catalogue.withProperties(state, {
        shape: stairsShape(world, catalogue, pos, state),
      });
    default:
      return state;
  }
}

/**
 * Whether a block still has what holds it: a door's other half and the block under its lower
 * half, a button's block, a plate's support, the block under a crop or sapling; the twenty types
 * by their own rules ({@link supported2}) and vanilla's props by {@link vanillaSupported}
 * (B1174). Other blocks always stay.
 */
export function isSupported(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): boolean {
  const block = catalogue.blockFor(state.name);
  if (block?.types3 !== undefined) return supported3(world, catalogue, pos, state, block);
  if (block?.types2 !== undefined) return supported2(world, catalogue, pos, state, block);
  if (block?.prop === true) return vanillaSupported(world, catalogue, pos, state);
  const below = neighbourAt(world, catalogue, offset(pos, 'down'));
  switch (block?.type) {
    case 'door': {
      const upper = state.properties.half === 'upper';
      const other = world.get(offset(pos, upper ? 'down' : 'up'));
      if (other?.name !== state.name || other.properties.half === state.properties.half) {
        return false;
      }
      return upper || below.floor || (below.state !== null && catalogue.hasSturdyTop(below.state));
    }
    case 'button': {
      const face = state.properties.face ?? 'wall';
      const facing = facingOf(state) ?? 'north';
      const toward: Face = face === 'floor' ? 'down' : face === 'ceiling' ? 'up' : opposite(facing);
      const held = neighbourAt(world, catalogue, offset(pos, toward));
      return held.floor || held.state !== null;
    }
    case 'pressure_plate':
      return (
        below.floor ||
        (below.state !== null &&
          (catalogue.hasSturdyTop(below.state) || catalogue.supportsCentre(below.state)))
      );
    case 'crop':
    case 'sapling':
      return below.floor || below.state !== null;
    default:
      return true;
  }
}

/** Vanilla's vine (its faces as booleans, like a project vine). */
const VANILLA_VINE = 'minecraft:vine';

/** How a vanilla prop is held, by the family of its id (B1174); `undefined` stays put. */
export type VanillaHold =
  | 'standing'
  | 'wall'
  | 'lantern'
  | 'vine'
  | 'cocoa'
  | 'carpet'
  | 'rail'
  | 'face'
  | 'plant';

/** Full cubes and bases that share a plant's or lantern's name but stand on their own. */
const NOT_HELD = new Set([
  'jack_o_lantern',
  'sea_lantern',
  'mangrove_roots',
  'muddy_mangrove_roots',
  'hanging_roots',
]);

const PLANT = new RegExp(
  `^(.*_)?(${[
    'sapling',
    'tulip',
    'mushroom',
    'fungus',
    'roots',
    'bush',
    'grass',
    'fern',
    'petals',
    'sprouts',
    'dandelion',
    'poppy',
    'blue_orchid',
    'allium',
    'azure_bluet',
    'oxeye_daisy',
    'cornflower',
    'lily_of_the_valley',
    'wither_rose',
    'torchflower',
    'sunflower',
    'lilac',
    'peony',
    'pitcher_plant',
    'wildflowers',
    'eyeblossom',
    'cactus_flower',
    'leaf_litter',
    'wheat',
    'carrots',
    'potatoes',
    'beetroots',
  ].join('|')})$`,
);

/**
 * The family a vanilla block id is held by (B1174, ADR 0147 D14): read from the id alone, since
 * the measured facts give shapes and the sturdy top but not what a block needs to stay; the
 * shapes then decide whether the block beside holds it. `undefined` for a block that stays put.
 */
export function vanillaHoldOf(id: string): VanillaHold | undefined {
  if (!id.startsWith('minecraft:')) return undefined;
  const path = id.slice('minecraft:'.length);
  if (NOT_HELD.has(path)) return undefined;
  if (/(^|_)wall_torch$/.test(path)) return 'wall';
  if (/(^|_)torch$/.test(path)) return 'standing';
  if (/(^|_)lantern$/.test(path)) return 'lantern';
  if (path === 'vine') return 'vine';
  if (path === 'cocoa') return 'cocoa';
  if (/(^|_)carpet$/.test(path)) return 'carpet';
  if (/(^|_)rail$/.test(path)) return 'rail';
  if (/_button$/.test(path) || path === 'lever') return 'face';
  if (PLANT.test(path)) return 'plant';
  return undefined;
}

/**
 * Whether a vanilla prop still has what holds it, by {@link vanillaHoldOf}: a torch, lantern or
 * rail on a top that holds it (the measured sturdy top, or a middle that reaches the top), a wall
 * torch, button or lever on a whole face (the measured shapes), a vine on a face, a pod on its
 * block, a carpet or plant on any block (the upper half of a tall plant on its lower half).
 */
export function vanillaSupported(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
  state: BlockState,
): boolean {
  const hold = vanillaHoldOf(state.name);
  const below = offset(pos, 'down');
  const facing = facingOf(state);
  switch (hold) {
    case undefined:
      return true;
    case 'standing':
      return topHoldsMiddle(world, catalogue, pos);
    case 'wall':
      return (
        facing === undefined || faceHolds(world, catalogue, offset(pos, opposite(facing)), facing)
      );
    case 'lantern':
      return state.properties.hanging === 'true'
        ? bottomHoldsMiddle(world, catalogue, pos)
        : topHoldsMiddle(world, catalogue, pos);
    case 'vine':
      return vineHeld(world, catalogue, pos, state);
    case 'cocoa':
      return facing === undefined || holdsAt(world, catalogue, offset(pos, facing));
    case 'carpet':
      return holdsAt(world, catalogue, below);
    case 'rail': {
      if (world.isFloor(below)) return true;
      const ground = world.get(below);
      return ground !== null && !catalogue.isLiquid(ground) && catalogue.hasSturdyTop(ground);
    }
    case 'face': {
      const face = state.properties.face ?? 'wall';
      if (face === 'floor') return faceHolds(world, catalogue, below, 'up');
      if (face === 'ceiling') return faceHolds(world, catalogue, offset(pos, 'up'), 'down');
      return (
        facing === undefined || faceHolds(world, catalogue, offset(pos, opposite(facing)), facing)
      );
    }
    case 'plant': {
      if (state.properties.half === 'upper') {
        const lower = world.get(below);
        return lower?.name === state.name && lower.properties.half !== 'upper';
      }
      return holdsAt(world, catalogue, below);
    }
  }
}

/**
 * After the block at `pos` changed, brings its six neighbours up to date: connections and
 * corners are worked out again, a door's halves follow each other, and blocks that lost what
 * holds them are removed (nothing drops, ADR 0085 L8). Applies every change to the world and
 * returns them in order; changes spread on to the neighbours of what changed.
 */
export function updateNeighbours(
  world: SimWorld,
  catalogue: BlockCatalogue,
  pos: BlockPos,
): BlockChange[] {
  const out: BlockChange[] = [];
  const queue: BlockPos[] = [pos];
  // A generous bound: one change can only spread through connected blocks.
  let budget = world.sizeX * world.sizeY * world.sizeZ;
  while (queue.length > 0 && budget > 0) {
    budget -= 1;
    const from = queue.shift() as BlockPos;
    for (const face of FACES) {
      const at = offset(from, face);
      const state = world.get(at);
      if (state === null) continue;
      let next: BlockState | null = connectedState(world, catalogue, at, state);
      if (!isSupported(world, catalogue, at, next)) next = null;
      else if (catalogue.blockFor(state.name)?.type === 'door') next = doorFollows(world, at, next);
      if (world.set(at, next)) {
        out.push({ pos: at, state: next });
        queue.push(at);
      }
    }
  }
  return out;
}

/** An upper door half copies the lower half's facing, hinge and open state. */
function doorFollows(world: SimWorld, pos: BlockPos, state: BlockState): BlockState {
  if (state.properties.half !== 'upper') return state;
  const lower = world.get(offset(pos, 'down'));
  if (lower === null) return state;
  const { facing, hinge, open } = lower.properties;
  if (
    facing === state.properties.facing &&
    hinge === state.properties.hinge &&
    open === state.properties.open
  ) {
    return state;
  }
  return {
    name: state.name,
    properties: {
      ...state.properties,
      ...(facing !== undefined ? { facing } : {}),
      ...(hinge !== undefined ? { hinge } : {}),
      ...(open !== undefined ? { open } : {}),
    },
  };
}
