/**
 * A part's outline as cells (ADR 0145 D6): which columns of a grid it covers, which of them are
 * the wall, the cells of each side in order, and the rectangles an L, a T and a U are made of (so
 * each wing gets its own ridge).
 */
import type { PlanFootprint, PlanSide } from './types';

/** A rectangle of cells: `x0` and `z0` inside, `x1` and `z1` outside. */
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** A grid of columns: `width` by `depth` cells, one byte each, row after row from the back. */
export interface CellGrid {
  width: number;
  depth: number;
  cells: Uint8Array;
}

/** An outline worked out. */
export interface Outline extends CellGrid {
  /** The rectangles of a rectangle, an L, a T or a U; none for a circle and a polygon. */
  rects: Rect[];
  /** True for a circle: its sides are quarters and it has no corners. */
  round: boolean;
  /** The number of cells. */
  count: number;
}

/** The four ways from a cell, in the order every rule here goes through them. */
export const DIRECTIONS = ['north', 'south', 'west', 'east'] as const;
/** A horizontal direction as the game names it. */
export type Direction = (typeof DIRECTIONS)[number];

/** The step of a direction: x, z. North is towards the back. */
export const STEP: Readonly<Record<Direction, readonly [number, number]>> = {
  north: [0, -1],
  south: [0, 1],
  west: [-1, 0],
  east: [1, 0],
};

/** The direction behind each direction. */
export const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  north: 'south',
  south: 'north',
  west: 'east',
  east: 'west',
};

/** The direction a quarter turn to the left of each (counter-clockwise from above). */
export const LEFT_OF: Readonly<Record<Direction, Direction>> = {
  north: 'west',
  west: 'south',
  south: 'east',
  east: 'north',
};

/** The direction a side looks out to: the front faces south. */
export const OUTWARD: Readonly<Record<PlanSide, Direction>> = {
  front: 'south',
  back: 'north',
  left: 'west',
  right: 'east',
};

/** True when the grid has the cell. */
export function hasCell(grid: CellGrid, x: number, z: number): boolean {
  return (
    x >= 0 && z >= 0 && x < grid.width && z < grid.depth && grid.cells[z * grid.width + x] === 1
  );
}

/** How many of a cell's four neighbours are not in the grid's shape. */
export function openSides(grid: CellGrid, x: number, z: number): number {
  let open = 0;
  for (const direction of DIRECTIONS) {
    const [dx, dz] = STEP[direction];
    if (!hasCell(grid, x + dx, z + dz)) open += 1;
  }
  return open;
}

/** True for a cell where the outline turns: open to the left or right and to the front or back. */
export function isCornerCell(grid: CellGrid, x: number, z: number): boolean {
  const acrossX = !hasCell(grid, x - 1, z) || !hasCell(grid, x + 1, z);
  const acrossZ = !hasCell(grid, x, z - 1) || !hasCell(grid, x, z + 1);
  return acrossX && acrossZ;
}

/** A filled circle of a diameter: the cells whose middle lies in it. */
export function circleCells(diameter: number): CellGrid {
  const cells = new Uint8Array(diameter * diameter);
  const r = diameter / 2;
  for (let z = 0; z < diameter; z += 1) {
    for (let x = 0; x < diameter; x += 1) {
      if ((x + 0.5 - r) ** 2 + (z + 0.5 - r) ** 2 <= r * r + 0.25) cells[z * diameter + x] = 1;
    }
  }
  return { width: diameter, depth: diameter, cells };
}

/**
 * The cells of an outline.
 *
 * @param footprint - The outline as the plan gives it. Sizes a checked plan cannot have are
 *   brought into range, so this never fails.
 */
export function outlineOf(footprint: PlanFootprint): Outline {
  const whole = (value: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, Math.trunc(Number.isFinite(value) ? value : low)));
  if (footprint.shape === 'circle') {
    const grid = circleCells(whole(footprint.diameter, 1, 128));
    return { ...grid, rects: [], round: true, count: grid.cells.reduce((sum, v) => sum + v, 0) };
  }
  if (footprint.shape === 'polygon') {
    const corners = footprint.corners.map(
      ([x, z]) => [whole(x, 0, 128), whole(z, 0, 128)] as const,
    );
    let width = 0;
    let depth = 0;
    for (const [x, z] of corners) {
      width = Math.max(width, x);
      depth = Math.max(depth, z);
    }
    const cells = new Uint8Array(width * depth);
    let count = 0;
    for (let z = 0; z < depth; z += 1) {
      for (let x = 0; x < width; x += 1) {
        const px = x + 0.5;
        const pz = z + 0.5;
        let inside = false;
        for (let i = 0, j = corners.length - 1; i < corners.length; j = i, i += 1) {
          const [xi, zi] = corners[i] as readonly [number, number];
          const [xj, zj] = corners[j] as readonly [number, number];
          if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
            inside = !inside;
          }
        }
        if (inside) {
          cells[z * width + x] = 1;
          count += 1;
        }
      }
    }
    return { width, depth, cells, rects: [], round: false, count };
  }
  const width = whole(footprint.width, 1, 128);
  const depth = whole(footprint.depth, 1, 128);
  const rects: Rect[] = [];
  switch (footprint.shape) {
    case 'rectangle':
      rects.push({ x0: 0, z0: 0, x1: width, z1: depth });
      break;
    case 'l': {
      const cutWidth = whole(footprint.cutWidth, 1, width - 1);
      const cutDepth = whole(footprint.cutDepth, 1, depth - 1);
      const front = footprint.cutCorner.startsWith('front');
      const left = footprint.cutCorner.endsWith('left');
      rects.push(
        front
          ? { x0: 0, x1: width, z0: 0, z1: depth - cutDepth }
          : { x0: 0, x1: width, z0: cutDepth, z1: depth },
      );
      rects.push(
        left
          ? { x0: cutWidth, x1: width, z0: 0, z1: depth }
          : { x0: 0, x1: width - cutWidth, z0: 0, z1: depth },
      );
      break;
    }
    case 't': {
      const barDepth = whole(footprint.barDepth, 1, depth);
      const stemWidth = whole(footprint.stemWidth, 1, width);
      const stemX = Math.floor((width - stemWidth) / 2);
      rects.push({ x0: 0, z0: 0, x1: width, z1: barDepth });
      rects.push({ x0: stemX, z0: 0, x1: stemX + stemWidth, z1: depth });
      break;
    }
    case 'u': {
      const courtWidth = whole(footprint.courtWidth, 1, Math.max(1, width - 2));
      const courtDepth = whole(footprint.courtDepth, 1, depth - 1);
      const courtX = Math.floor((width - courtWidth) / 2);
      rects.push({ x0: 0, z0: 0, x1: width, z1: depth - courtDepth });
      rects.push({ x0: 0, z0: 0, x1: courtX, z1: depth });
      rects.push({ x0: courtX + courtWidth, z0: 0, x1: width, z1: depth });
      break;
    }
  }
  const cells = new Uint8Array(width * depth);
  for (const rect of rects) {
    for (let z = rect.z0; z < rect.z1; z += 1)
      cells.fill(1, z * width + rect.x0, z * width + rect.x1);
  }
  return {
    width,
    depth,
    cells,
    rects,
    round: false,
    count: cells.reduce((sum, v) => sum + v, 0),
  };
}

/**
 * The wall cells of one side, in order along it: from the left for the front and the back, from
 * the back for the left and the right. A circle's side is its quarter, in order round it; any
 * other outline's is the cells open to that side alone, so corners belong to no side.
 */
export function sideCells(outline: Outline, side: PlanSide): [number, number][] {
  const out: [number, number][] = [];
  const outward = OUTWARD[side];
  const cx = outline.width / 2;
  const cz = outline.depth / 2;
  for (let z = 0; z < outline.depth; z += 1) {
    for (let x = 0; x < outline.width; x += 1) {
      if (!hasCell(outline, x, z)) continue;
      const open = DIRECTIONS.filter((direction) => {
        const [dx, dz] = STEP[direction];
        return !hasCell(outline, x + dx, z + dz);
      });
      if (open.length === 0) continue;
      if (outline.round) {
        const dx = x + 0.5 - cx;
        const dz = z + 0.5 - cz;
        const quarter: PlanSide =
          Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'front' : 'back') : dx > 0 ? 'right' : 'left';
        if (quarter === side) out.push([x, z]);
      } else if (open.length === 1 && open[0] === outward) {
        out.push([x, z]);
      }
    }
  }
  const alongX = side === 'front' || side === 'back';
  out.sort((a, b) => (alongX ? a[0] - b[0] || a[1] - b[1] : a[1] - b[1] || a[0] - b[0]));
  return out;
}

/** Which places of a run of `length` cells `count` things of a `width` take, spread evenly. */
export function spreadAlong(length: number, count: number, width: number): number[] {
  const taken = new Set<number>();
  if (count <= 0 || length <= 0) return [];
  for (let i = 0; i < count; i += 1) {
    const centre = ((i + 0.5) * length) / count;
    const start = Math.max(0, Math.min(length - width, Math.round(centre - width / 2)));
    for (let w = 0; w < width; w += 1) {
      if (start + w < length) taken.add(start + w);
    }
  }
  return [...taken].sort((a, b) => a - b);
}

/** A grid grown by `by` cells on every side: a circle stays a circle, anything else grows square. */
export function grow(outline: Outline, by: number): CellGrid {
  const width = outline.width + 2 * by;
  const depth = outline.depth + 2 * by;
  if (by === 0) return { width, depth, cells: outline.cells.slice() };
  if (outline.round) return circleCells(width);
  const cells = new Uint8Array(width * depth);
  for (let z = 0; z < outline.depth; z += 1) {
    for (let x = 0; x < outline.width; x += 1) {
      if (outline.cells[z * outline.width + x] !== 1) continue;
      for (let dz = 0; dz <= 2 * by; dz += 1)
        cells.fill(1, (z + dz) * width + x, (z + dz) * width + x + 2 * by + 1);
    }
  }
  return { width, depth, cells };
}
