/**
 * A portal's frame (ADR 0077 D2, ADR 0147 A8), as the runtime's `PortalFrame` finds it: a
 * vertical rectangle on axis x or z whose inside is 2 to 21 blocks wide and 3 to 21 high, with
 * frame blocks along all four sides (corners never read) and only air, fire or the portal's own
 * block inside. The search goes from the inside down to the bottom frame, along the bottom row to
 * both side frames, then row by row up to a row that is frame all the way across. B1156 measured
 * the same sizes filling and refused on both targets (`portals.json`).
 *
 * Pure: it reads and writes only the {@link SimWorld} it is given.
 */
import type { BlockPos, BlockState } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';

/** The narrowest inside a frame may have. */
export const PORTAL_MIN_WIDTH = 2;
/** The widest inside. */
export const PORTAL_MAX_WIDTH = 21;
/** The lowest inside. */
export const PORTAL_MIN_HEIGHT = 3;
/** The highest inside. */
export const PORTAL_MAX_HEIGHT = 21;

/** A portal's axis: the horizontal axis its width runs along. */
export type PortalAxis = 'x' | 'z';

/**
 * The inside of a frame: `min` is its lowest block (lowest y, and lowest x for axis x or lowest z
 * for axis z); `width` runs along `axis`, `height` upwards.
 */
export interface PortalRectangle {
  readonly min: BlockPos;
  readonly axis: PortalAxis;
  readonly width: number;
  readonly height: number;
}

/** How a frame's blocks are told apart. */
export interface FrameRule {
  /** Whether a state is a block of the frame. */
  isFrame(state: BlockState | null): boolean;
  /** Whether a state may stand inside (air, fire or the portal's own block). */
  isEmpty(state: BlockState | null): boolean;
}

/** The position `right` blocks along the axis and `up` blocks above `pos`. */
export function portalStep(pos: BlockPos, axis: PortalAxis, right: number, up = 0): BlockPos {
  return axis === 'x'
    ? { x: pos.x + right, y: pos.y + up, z: pos.z }
    : { x: pos.x, y: pos.y + up, z: pos.z + right };
}

/** The inside block `right` along the axis and `up` above the rectangle's lowest block. */
export function portalCell(rectangle: PortalRectangle, right: number, up: number): BlockPos {
  return portalStep(rectangle.min, rectangle.axis, right, up);
}

/** Every inside position, bottom row first. */
export function portalCells(rectangle: PortalRectangle): BlockPos[] {
  const out: BlockPos[] = [];
  for (let up = 0; up < rectangle.height; up += 1) {
    for (let right = 0; right < rectangle.width; right += 1) {
      out.push(portalCell(rectangle, right, up));
    }
  }
  return out;
}

/** Whether `pos` is inside the rectangle. */
export function inPortalRectangle(rectangle: PortalRectangle, pos: BlockPos): boolean {
  const max = portalCell(rectangle, rectangle.width - 1, rectangle.height - 1);
  return (
    pos.x >= rectangle.min.x &&
    pos.x <= max.x &&
    pos.y >= rectangle.min.y &&
    pos.y <= max.y &&
    pos.z >= rectangle.min.z &&
    pos.z <= max.z
  );
}

const below = (pos: BlockPos, by = 1): BlockPos => ({ x: pos.x, y: pos.y - by, z: pos.z });

/** The frame around `inside` on axis x, then on axis z; `undefined` when there is none. */
export function findPortalFrame(
  world: SimWorld,
  inside: BlockPos,
  rule: FrameRule,
): PortalRectangle | undefined {
  return findPortalFrameOn(world, inside, 'x', rule) ?? findPortalFrameOn(world, inside, 'z', rule);
}

/**
 * The frame around `inside` on `axis` when the rule holds (see the module comment); `undefined`
 * when `inside` is not empty, a side, the bottom or the top is missing, a block stands inside, or
 * a size is outside 2 to 21 by 3 to 21.
 */
export function findPortalFrameOn(
  world: SimWorld,
  inside: BlockPos,
  axis: PortalAxis,
  rule: FrameRule,
): PortalRectangle | undefined {
  const at = (pos: BlockPos): BlockState | null => world.get(pos);
  if (!rule.isEmpty(at(inside))) return undefined;

  // Down to the bottom frame.
  let down = 1;
  let state = at(below(inside, down));
  while (rule.isEmpty(state)) {
    if (down >= PORTAL_MAX_HEIGHT) return undefined;
    down += 1;
    state = at(below(inside, down));
  }
  if (!rule.isFrame(state)) return undefined;
  const bottom = below(inside, down - 1);

  // Along the bottom row to the left frame.
  let back = 0;
  state = at(portalStep(bottom, axis, -1));
  while (rule.isEmpty(state)) {
    back += 1;
    if (back >= PORTAL_MAX_WIDTH) return undefined;
    state = at(portalStep(bottom, axis, -(back + 1)));
  }
  if (!rule.isFrame(state)) return undefined;
  const min = portalStep(bottom, axis, -back);

  // From the left frame to the right frame.
  let width = 1;
  state = at(portalStep(min, axis, width));
  while (rule.isEmpty(state)) {
    width += 1;
    if (width > PORTAL_MAX_WIDTH) return undefined;
    state = at(portalStep(min, axis, width));
  }
  if (!rule.isFrame(state) || width < PORTAL_MIN_WIDTH) return undefined;

  // The bottom frame under every inside column.
  for (let i = 0; i < width; i += 1) {
    if (!rule.isFrame(at(below(portalStep(min, axis, i))))) return undefined;
  }

  // Rows upwards until one is frame all the way across (the top).
  let height = 0;
  for (;;) {
    const row = portalStep(min, axis, 0, height);
    if (height >= PORTAL_MIN_HEIGHT && rowIsFrame(world, row, axis, width, rule)) {
      return Object.freeze({ min, axis, width, height });
    }
    if (height >= PORTAL_MAX_HEIGHT) return undefined;
    if (
      !rule.isFrame(at(portalStep(row, axis, -1))) ||
      !rule.isFrame(at(portalStep(row, axis, width)))
    ) {
      return undefined;
    }
    for (let i = 0; i < width; i += 1) {
      if (!rule.isEmpty(at(portalStep(row, axis, i)))) return undefined;
    }
    height += 1;
  }
}

function rowIsFrame(
  world: SimWorld,
  row: BlockPos,
  axis: PortalAxis,
  width: number,
  rule: FrameRule,
): boolean {
  for (let i = 0; i < width; i += 1) {
    if (!rule.isFrame(world.get(portalStep(row, axis, i)))) return false;
  }
  return true;
}

/** Whether no inside block is the portal yet (a frame that can be lit). */
export function portalUnlit(
  world: SimWorld,
  rectangle: PortalRectangle,
  isPortal: (state: BlockState | null) => boolean,
): boolean {
  return portalCells(rectangle).every((pos) => !isPortal(world.get(pos)));
}

/**
 * The frame of a portal standing at `pos`: the whole lit frame it is part of, else the single
 * block (a lone portal block), as the runtime's `PortalTravel.entryRectangle`.
 */
export function entryRectangle(
  world: SimWorld,
  pos: BlockPos,
  rule: FrameRule,
  isPortal: (state: BlockState | null) => boolean,
): PortalRectangle {
  const axis: PortalAxis = world.get(pos)?.properties.axis === 'z' ? 'z' : 'x';
  const found = findPortalFrameOn(world, pos, axis, rule);
  if (found !== undefined && portalCells(found).every((cell) => isPortal(world.get(cell)))) {
    return found;
  }
  return Object.freeze({ min: pos, axis, width: 1, height: 1 });
}
