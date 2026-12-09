/**
 * Paths for the Try it mobs (B1168, ADR 0147 D5, limit TL4): MSM's own A* search over the area's
 * collision grid, written from the game's observable behaviour, never from its code. A node is a
 * column of the area and the height a mob's feet stand at in it, read from the real collision
 * shapes (B1161: slabs, carpets, fences 1.5 tall, scaffolding by who stands on it). A mob of its
 * own width and height fits where its box touches no collision box; it steps up one block at
 * most (jumping when that is above its step height) and falls three at most. Water and lava are
 * never on a path (no swimming paths, TL4), and doors are not opened.
 *
 * Pure and deterministic: the same blocks, mob and ends give the same path. A search that runs
 * out of its node budget, or finds no way, gives the way to the node nearest the goal, so a mob
 * still comes as close as it can.
 */

import { movementOf } from '../blocks/shapes.js';
import { type BlockLookup, cellCollision, type Mover } from '../player/collide.js';
import { CEILING_MARGIN } from '../player/constants.js';
import {
  AREA_SIZE_X,
  AREA_SIZE_Y,
  AREA_SIZE_Z,
  type BlockShapes,
  type BlockState,
  type Vec3,
} from '../types.js';

/** The highest ledge a path climbs, in blocks (the game's mobs jump one block). */
export const PATH_STEP_UP = 1;
/** The deepest drop a path takes, in blocks (the game's mobs fall three by choice). */
export const PATH_MAX_FALL = 3;
/** The most nodes one search looks at, unless its budget is smaller (a Try it choice). */
export const PATH_SEARCH_NODES = 512;
/** Extra cost of a step up, so a flat way round is taken when it is not much longer (a Try it choice). */
const CLIMB_COST = 0.5;
/** Extra cost per block of a drop (a Try it choice). */
const DROP_COST = 0.2;
/** Below this a gap is treated as touching. */
const EPSILON = 1e-6;
const DIAGONAL = Math.SQRT2;

/** The size of the mob a path is for. */
export interface PathMob {
  readonly width: number;
  readonly height: number;
}

/** What a path is searched over. */
export interface PathGrid {
  readonly lookup: BlockLookup;
  readonly shapes: BlockShapes;
}

/** A found path: the feet positions to walk through, at the centre of each column. */
export interface MobPath {
  /** From the first step after the start to the end; empty when the mob is already there. */
  readonly nodes: readonly Vec3[];
  /** True when the path reaches the goal; false when it only comes as near as it can. */
  readonly reached: boolean;
  /** How many nodes the search looked at. */
  readonly visited: number;
}

/** Whether a cell holds water or lava (a waterlogged block counts as water). */
export function fluidIn(shapes: BlockShapes, state: BlockState): 'water' | 'lava' | undefined {
  const fluid = movementOf(shapes.collision(state))?.fluid;
  if (fluid !== undefined) return fluid;
  if (state.properties.waterlogged === 'true' || state.name === 'minecraft:water') return 'water';
  return state.name === 'minecraft:lava' ? 'lava' : undefined;
}

const key = (x: number, y: number, z: number): number => x + AREA_SIZE_X * (z + AREA_SIZE_Z * y);

/**
 * Where mobs of one size can stand, worked out once a cell and kept: one per tick and size is
 * shared by every mob of that size (the blocks do not change while the mobs step).
 */
export class StandingCache {
  private readonly grid: PathGrid;
  private readonly mob: PathMob;
  private readonly heights = new Map<number, number>();

  constructor(grid: PathGrid, mob: PathMob) {
    this.grid = grid;
    this.mob = mob;
  }

  /** The height of the mob it is for, in blocks. */
  get mobHeight(): number {
    return this.mob.height;
  }

  /**
   * The height the feet stand at in cell (x, y, z), from y (included) to y + 1 (excluded), or
   * `NaN` when a mob of this size cannot stand there: nothing holds it up, its box would touch a
   * collision box, it would stand in water or lava, or it would be outside the area.
   */
  standAt(x: number, y: number, z: number): number {
    if (x < 0 || z < 0 || x >= AREA_SIZE_X || z >= AREA_SIZE_Z || y < 0 || y >= AREA_SIZE_Y) {
      return Number.NaN;
    }
    const k = key(x, y, z);
    const known = this.heights.get(k);
    if (known !== undefined) return known;
    const found = this.work(x, y, z);
    this.heights.set(k, found);
    return found;
  }

  private work(x: number, y: number, z: number): number {
    const { lookup, shapes } = this.grid;
    const here = lookup(x, y, z);
    if (here !== null && fluidIn(shapes, here) !== undefined) return Number.NaN;
    let ground = y === 0 ? 0 : Number.NaN;
    const mover: Mover = { feetY: y, sneaking: false };
    for (const cellY of [y - 1, y]) {
      if (cellY < 0) continue;
      const state = cellY === y ? here : lookup(x, cellY, z);
      if (state === null) continue;
      for (const b of cellCollision(shapes, state, x, cellY, z, mover)) {
        const top = cellY + b[4];
        if (top >= y - EPSILON && top < y + 1 - EPSILON && !(top <= ground)) ground = top;
      }
    }
    if (Number.isNaN(ground)) return Number.NaN;
    return this.clear(x, z, ground, this.mob.height) ? ground : Number.NaN;
  }

  /**
   * Whether the mob's box with its feet at `feet` in column (x, z), `tall` blocks high, touches
   * no collision box and stays inside the area.
   */
  clear(x: number, z: number, feet: number, tall: number): boolean {
    const half = this.mob.width / 2;
    const box = [
      x + 0.5 - half + EPSILON,
      feet + EPSILON,
      z + 0.5 - half + EPSILON,
      x + 0.5 + half - EPSILON,
      feet + tall - EPSILON,
      z + 0.5 + half - EPSILON,
    ] as const;
    if (box[0] < 0 || box[2] < 0 || box[3] > AREA_SIZE_X || box[5] > AREA_SIZE_Z) return false;
    if (box[4] > AREA_SIZE_Y + CEILING_MARGIN) return false;
    const { lookup, shapes } = this.grid;
    const mover: Mover = { feetY: feet, sneaking: false };
    const y0 = Math.max(0, Math.floor(box[1]) - 1);
    const y1 = Math.min(AREA_SIZE_Y - 1, Math.floor(box[4]));
    const x0 = Math.floor(box[0]);
    const x1 = Math.floor(box[3]);
    const z0 = Math.floor(box[2]);
    const z1 = Math.floor(box[5]);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
          const state = lookup(cx, cy, cz);
          if (state === null) continue;
          for (const b of cellCollision(shapes, state, cx, cy, cz, mover)) {
            if (
              box[0] < cx + b[3] &&
              box[3] > cx + b[0] &&
              box[1] < cy + b[4] &&
              box[4] > cy + b[1] &&
              box[2] < cz + b[5] &&
              box[5] > cz + b[2]
            ) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }
}

/** One node of the search. */
interface Node {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Where the feet stand. */
  readonly feet: number;
  cost: number;
  estimate: number;
  parent: Node | null;
  open: boolean;
}

/** A small binary heap of nodes by `cost + estimate`, ties by insertion (deterministic). */
class OpenSet {
  private readonly items: { node: Node; f: number; n: number }[] = [];
  private serial = 0;

  get size(): number {
    return this.items.length;
  }

  push(node: Node): void {
    const item = { node, f: node.cost + node.estimate, n: this.serial++ };
    const items = this.items;
    items.push(item);
    let i = items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(item, items[p] as (typeof items)[number])) break;
      items[i] = items[p] as (typeof items)[number];
      i = p;
    }
    items[i] = item;
  }

  pop(): Node | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) return undefined;
    if (items.length > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= items.length) break;
        const r = l + 1;
        const c =
          r < items.length &&
          this.before(items[r] as (typeof items)[number], items[l] as (typeof items)[number])
            ? r
            : l;
        if (!this.before(items[c] as (typeof items)[number], last)) break;
        items[i] = items[c] as (typeof items)[number];
        i = c;
      }
      items[i] = last;
    }
    return top.node;
  }

  private before(a: { f: number; n: number }, b: { f: number; n: number }): boolean {
    return a.f < b.f || (a.f === b.f && a.n < b.n);
  }
}

/** The eight sides, the four straight ones first. */
const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** The cell whose feet height holds a position, or the nearest one below within a fall. */
export function standingCell(
  cache: StandingCache,
  at: Vec3,
): { x: number; y: number; z: number; feet: number } {
  const x = Math.min(AREA_SIZE_X - 1, Math.max(0, Math.floor(at.x)));
  const z = Math.min(AREA_SIZE_Z - 1, Math.max(0, Math.floor(at.z)));
  const y0 = Math.min(AREA_SIZE_Y - 1, Math.max(0, Math.floor(at.y + EPSILON)));
  for (let y = y0; y >= Math.max(0, y0 - PATH_MAX_FALL - 1); y--) {
    const feet = cache.standAt(x, y, z);
    if (!Number.isNaN(feet)) return { x, y, z, feet };
  }
  return { x, y: y0, z, feet: at.y };
}

/**
 * Searches a path for a mob from its feet at `from` to `to`, looking at most `budget` nodes (and
 * never more than {@link PATH_SEARCH_NODES}). The goal counts as reached at any node in its
 * column within a block of its height.
 */
export function findPath(cache: StandingCache, from: Vec3, to: Vec3, budget: number): MobPath {
  const limit = Math.max(1, Math.min(budget, PATH_SEARCH_NODES));
  const start = standingCell(cache, from);
  const goal = standingCell(cache, to);
  const estimate = (x: number, y: number, z: number): number => {
    const dx = Math.abs(x - goal.x);
    const dz = Math.abs(z - goal.z);
    return Math.max(dx, dz) + (DIAGONAL - 1) * Math.min(dx, dz) + Math.abs(y - goal.y);
  };
  const atGoal = (node: Node): boolean =>
    node.x === goal.x && node.z === goal.z && Math.abs(node.feet - goal.feet) <= 1 + EPSILON;
  const nodes = new Map<number, Node>();
  const first: Node = {
    ...start,
    cost: 0,
    estimate: estimate(start.x, start.y, start.z),
    parent: null,
    open: true,
  };
  nodes.set(key(start.x, start.y, start.z), first);
  const open = new OpenSet();
  open.push(first);
  let nearest = first;
  let visited = 0;
  let reached: Node | null = null;

  while (open.size > 0 && visited < limit) {
    const node = open.pop() as Node;
    if (!node.open) continue;
    node.open = false;
    visited++;
    if (atGoal(node)) {
      reached = node;
      break;
    }
    if (
      node.estimate < nearest.estimate ||
      (node.estimate === nearest.estimate && node.cost < nearest.cost)
    ) {
      nearest = node;
    }
    const straight: (Step | null)[] = [];
    for (let i = 0; i < SIDES.length; i++) {
      const [sx, sz] = SIDES[i] as readonly [number, number];
      let step: Step | null;
      if (i < 4) {
        step = stepTo(cache, node, node.x + sx, node.z + sz);
        straight.push(step);
      } else {
        // A diagonal only on level ground with both straight sides open, so it cuts no corner.
        const a = straight[sx > 0 ? 0 : 1];
        const b = straight[sz > 0 ? 2 : 3];
        step =
          a?.y === node.y && b?.y === node.y && a.feet === node.feet && b.feet === node.feet
            ? stepTo(cache, node, node.x + sx, node.z + sz)
            : null;
        if (step !== null && step.y !== node.y) step = null;
      }
      if (step === null) continue;
      const climb = step.feet - node.feet;
      const cost =
        node.cost +
        (i < 4 ? 1 : DIAGONAL) +
        (climb > EPSILON ? CLIMB_COST : 0) +
        (climb < -EPSILON ? -climb * DROP_COST : 0);
      const k = key(step.x, step.y, step.z);
      const seen = nodes.get(k);
      if (seen !== undefined) {
        if (!seen.open || cost >= seen.cost - EPSILON) continue;
        seen.cost = cost;
        seen.parent = node;
        open.push(seen);
        continue;
      }
      const next: Node = {
        ...step,
        cost,
        estimate: estimate(step.x, step.y, step.z),
        parent: node,
        open: true,
      };
      nodes.set(k, next);
      open.push(next);
    }
  }

  const end = reached ?? nearest;
  const out: Vec3[] = [];
  for (let n: Node | null = end; n !== null && n !== first; n = n.parent) {
    out.push({ x: n.x + 0.5, y: n.feet, z: n.z + 0.5 });
  }
  out.reverse();
  return { nodes: out, reached: reached !== null, visited };
}

interface Step {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly feet: number;
}

/**
 * The node a mob reaches going from `node` into column (x, z): level first, then a step up of
 * at most {@link PATH_STEP_UP} (with room to jump), then a drop of at most {@link PATH_MAX_FALL}
 * (with room to fall past the edge).
 */
function stepTo(cache: StandingCache, node: Node, x: number, z: number): Step | null {
  const level = cache.standAt(x, node.y, z);
  if (!Number.isNaN(level) && Math.abs(level - node.feet) <= PATH_STEP_UP + EPSILON) {
    const rise = level - node.feet;
    if (rise <= EPSILON || cache.clear(node.x, node.z, node.feet, rise + cache.mobHeight)) {
      return { x, y: node.y, z, feet: level };
    }
  }
  const up = cache.standAt(x, node.y + 1, z);
  if (!Number.isNaN(up) && up - node.feet <= PATH_STEP_UP + EPSILON) {
    if (cache.clear(node.x, node.z, node.feet, up - node.feet + cache.mobHeight)) {
      return { x, y: node.y + 1, z, feet: up };
    }
  }
  for (let y = node.y - 1; y >= Math.max(0, node.y - PATH_MAX_FALL); y--) {
    const down = cache.standAt(x, y, z);
    if (Number.isNaN(down)) continue;
    if (node.feet - down > PATH_MAX_FALL + EPSILON) return null;
    return cache.clear(x, z, down, node.feet - down + cache.mobHeight)
      ? { x, y, z, feet: down }
      : null;
  }
  return null;
}
