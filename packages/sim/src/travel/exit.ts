/**
 * Where a traveller arrives in the destination's window (ADR 0077 D6, ADR 0147 A8), as the
 * runtime's `ExitPortals` and `PortalTravel.surface` decide it, inside the test area:
 *
 * - `arrival: "portal"`: a new exit with a 2 by 3 inside of the portal, framed by the frame block
 *   (corners too: 14 frame and 6 portal blocks), built on the closest build site within 16 blocks
 *   (x and z) of the target, the entry's axis first; else forced at the target on a platform of
 *   the frame block with the sides of the inside cleared.
 * - `arrival: "surface"`: the first standing spot of the target's column from the top down, with
 *   room for the player above; lava is never ground.
 *
 * A build site: the whole frame fits in blocks that can be replaced and hold no fluid, the four
 * blocks under it are sturdy on top, and the two blocks on each side of the bottom two inside rows
 * are free the same way. The closest site wins (squared distance; on a tie the column nearer in x
 * and z, then the lower y). The area's floor counts as sturdy ground.
 */
import type { BlockCatalogue } from '../blocks/catalogue.js';
import type { BlockPos, BlockState, Vec3 } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import { type PortalAxis, type PortalRectangle, portalCell, portalStep } from './frame.js';

/** How far (x and z) from the target a build site is looked for. */
export const EXIT_SEARCH = 16;
/** An exit's inside width. */
export const EXIT_WIDTH = 2;
/** An exit's inside height. */
export const EXIT_HEIGHT = 3;

/** What an exit is built of. */
export interface ExitBlocks {
  /** The frame block's state. */
  readonly frame: BlockState;
  /** The portal block's state on the exit's axis. */
  portal(axis: PortalAxis): BlockState;
}

/** The direction across a portal (perpendicular to its axis). */
const across = (pos: BlockPos, axis: PortalAxis, by: number): BlockPos =>
  axis === 'x' ? { x: pos.x, y: pos.y, z: pos.z + by } : { x: pos.x + by, y: pos.y, z: pos.z };

/** Whether a position holds a block that can be replaced and no fluid (air, grass, snow). */
function isFree(world: SimWorld, catalogue: BlockCatalogue, pos: BlockPos): boolean {
  if (!world.inBounds(pos)) return false;
  const state = world.get(pos);
  if (state === null) return true;
  return !catalogue.isLiquid(state) && catalogue.replaceable(state, 'plain');
}

/** Whether a position is sturdy on top: a block with a sturdy top, or the area's floor. */
function isSturdy(world: SimWorld, catalogue: BlockCatalogue, pos: BlockPos): boolean {
  if (world.isFloor(pos)) return true;
  const state = world.get(pos);
  return state !== null && catalogue.hasSturdyTop(state);
}

/** Whether an exit with its lowest inside block at `min` on `axis` can be built there. */
export function isExitSite(
  world: SimWorld,
  catalogue: BlockCatalogue,
  min: BlockPos,
  axis: PortalAxis,
): boolean {
  for (let i = -1; i <= EXIT_WIDTH; i += 1) {
    const column = portalStep(min, axis, i);
    if (!isSturdy(world, catalogue, portalStep(column, axis, 0, -2))) return false;
    if (!isFree(world, catalogue, portalStep(column, axis, 0, -1))) return false;
  }
  for (let i = -1; i <= EXIT_WIDTH; i += 1) {
    for (let up = 0; up <= EXIT_HEIGHT; up += 1) {
      if (!isFree(world, catalogue, portalStep(min, axis, i, up))) return false;
    }
  }
  for (let i = 0; i < EXIT_WIDTH; i += 1) {
    for (let up = 0; up < 2; up += 1) {
      const inside = portalStep(min, axis, i, up);
      if (!isFree(world, catalogue, across(inside, axis, 1))) return false;
      if (!isFree(world, catalogue, across(inside, axis, -1))) return false;
    }
  }
  return true;
}

/** The closest build site on `axis` within {@link EXIT_SEARCH} blocks of `target`, or `undefined`. */
export function findExitSite(
  world: SimWorld,
  catalogue: BlockCatalogue,
  target: BlockPos,
  axis: PortalAxis,
): PortalRectangle | undefined {
  const lowest = 1;
  const highest = world.sizeY - 1 - EXIT_HEIGHT;
  if (lowest > highest) return undefined;
  const columns: [number, number][] = [];
  for (let dx = -EXIT_SEARCH; dx <= EXIT_SEARCH; dx += 1) {
    for (let dz = -EXIT_SEARCH; dz <= EXIT_SEARCH; dz += 1) columns.push([dx, dz]);
  }
  columns.sort(
    (a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || a[0] - b[0] || a[1] - b[1],
  );
  let best = Number.POSITIVE_INFINITY;
  let bestPos: BlockPos | undefined;
  for (const [dx, dz] of columns) {
    const flat = dx * dx + dz * dz;
    if (flat > best) break;
    for (let y = lowest; y <= highest; y += 1) {
      const dy = y - target.y;
      const distance = flat + dy * dy;
      if (distance >= best) {
        if (y > target.y) break;
        continue;
      }
      const pos = { x: target.x + dx, y, z: target.z + dz };
      if (isExitSite(world, catalogue, pos, axis)) {
        best = distance;
        bestPos = pos;
      }
    }
  }
  return bestPos === undefined
    ? undefined
    : Object.freeze({ min: bestPos, axis, width: EXIT_WIDTH, height: EXIT_HEIGHT });
}

/** The frame around a rectangle, corners included. */
export function placeExitFrame(
  world: SimWorld,
  rectangle: PortalRectangle,
  frame: BlockState,
): void {
  for (let i = -1; i <= rectangle.width; i += 1) {
    world.set(portalCell(rectangle, i, -1), frame);
    world.set(portalCell(rectangle, i, rectangle.height), frame);
  }
  for (let up = 0; up < rectangle.height; up += 1) {
    world.set(portalCell(rectangle, -1, up), frame);
    world.set(portalCell(rectangle, rectangle.width, up), frame);
  }
}

/** Fills a rectangle's inside with the portal. */
export function fillPortal(world: SimWorld, rectangle: PortalRectangle, portal: BlockState): void {
  for (let up = 0; up < rectangle.height; up += 1) {
    for (let right = 0; right < rectangle.width; right += 1) {
      world.set(portalCell(rectangle, right, up), portal);
    }
  }
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/**
 * Builds an exit near `target`: on the closest build site (the given axis first, then the other),
 * else forced at the target, kept inside the area: a platform of the frame block three blocks
 * across under the frame, the blocks on both sides of the inside cleared, the frame and the
 * portal.
 */
export function buildExit(
  world: SimWorld,
  catalogue: BlockCatalogue,
  target: BlockPos,
  axis: PortalAxis,
  blocks: ExitBlocks,
): PortalRectangle {
  const other: PortalAxis = axis === 'x' ? 'z' : 'x';
  const site =
    findExitSite(world, catalogue, target, axis) ?? findExitSite(world, catalogue, target, other);
  if (site !== undefined) {
    placeExitFrame(world, site, blocks.frame);
    fillPortal(world, site, blocks.portal(site.axis));
    return site;
  }
  const along = axis === 'x' ? world.sizeX : world.sizeZ;
  const side = axis === 'x' ? world.sizeZ : world.sizeX;
  const a = clamp(axis === 'x' ? target.x : target.z, 1, along - 1 - EXIT_WIDTH);
  const c = clamp(axis === 'x' ? target.z : target.x, 1, side - 2);
  const y = clamp(target.y, 1, world.sizeY - 1 - EXIT_HEIGHT);
  const min = axis === 'x' ? { x: a, y, z: c } : { x: c, y, z: a };
  const rectangle: PortalRectangle = Object.freeze({
    min,
    axis,
    width: EXIT_WIDTH,
    height: EXIT_HEIGHT,
  });
  for (let i = -1; i <= EXIT_WIDTH; i += 1) {
    for (let s = -1; s <= 1; s += 1) {
      world.set(across(portalCell(rectangle, i, -1), axis, s), blocks.frame);
    }
  }
  for (let i = 0; i < EXIT_WIDTH; i += 1) {
    for (let up = 0; up < EXIT_HEIGHT; up += 1) {
      const inside = portalCell(rectangle, i, up);
      world.set(across(inside, axis, 1), null);
      world.set(across(inside, axis, -1), null);
    }
  }
  placeExitFrame(world, rectangle, blocks.frame);
  fillPortal(world, rectangle, blocks.portal(axis));
  return rectangle;
}

/** Where the player stands in an exit: the middle of its bottom row, half a block across. */
export function placeInExit(rectangle: PortalRectangle): Vec3 {
  const along = rectangle.width / 2;
  return rectangle.axis === 'x'
    ? { x: rectangle.min.x + along, y: rectangle.min.y, z: rectangle.min.z + 0.5 }
    : { x: rectangle.min.x + 0.5, y: rectangle.min.y, z: rectangle.min.z + along };
}

/** Whether a state is lava (a vanilla lava block or a waterlogged-free fluid named so). */
function isLava(catalogue: BlockCatalogue, state: BlockState): boolean {
  return catalogue.isLiquid(state) && state.name === 'minecraft:lava';
}

/**
 * The first standing spot in the column of (`x`, `z`) from the top down: a block that collides or
 * a fluid other than lava, with room for a player (two blocks without collision or lava) above;
 * `undefined` when the first spot with room is lava. The area's floor stands in for the ground of
 * an empty column.
 */
export function surfaceSpot(
  world: SimWorld,
  catalogue: BlockCatalogue,
  x: number,
  z: number,
): Vec3 | undefined {
  const room = 2;
  const blocks = (y: number): BlockState | null => world.get({ x, y, z });
  const hasRoom = (feet: number): boolean => {
    for (let i = 0; i < room; i += 1) {
      const state = blocks(feet + i);
      if (state !== null && (catalogue.collision(state).length > 0 || isLava(catalogue, state))) {
        return false;
      }
    }
    return true;
  };
  for (let y = world.sizeY - 1 - room; y >= 0; y -= 1) {
    const ground = blocks(y);
    if (ground === null) continue;
    const boxes = catalogue.collision(ground);
    if (boxes.length === 0 && !catalogue.isLiquid(ground)) continue;
    if (!hasRoom(y + 1)) continue;
    if (isLava(catalogue, ground)) return undefined;
    const top = boxes.length === 0 ? 1 : Math.max(...boxes.map((box) => box[4]));
    return { x: x + 0.5, y: y + top, z: z + 0.5 };
  }
  return world.isFloor({ x, y: -1, z }) && hasRoom(0)
    ? { x: x + 0.5, y: 0, z: z + 0.5 }
    : undefined;
}
