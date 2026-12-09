/**
 * How a goal moves a mob (B1168): walkers follow a path from `paths.ts`, re-planned at most once
 * a second and inside the tick's node budget, jumping up a block where the path climbs above the
 * mob's step height; flyers fly straight at their height (no path in the air); and the line of
 * sight a goal's `must_see` asks for. About right (limit TL4).
 */

import type { BlockLookup } from '../../player/collide.js';
import { cellCollision } from '../../player/collide.js';
import { JUMP_VELOCITY } from '../../player/constants.js';
import { AREA_SIZE_X, AREA_SIZE_Y, AREA_SIZE_Z, type BlockShapes, type Vec3 } from '../../types.js';
import { findPath, type StandingCache } from '../paths.js';
import { type SimEntity, wanderStyleFor } from '../sim-entity.js';
import {
  AIR_CONTROL,
  FLY_ABOVE_TARGET,
  JUMP_REACH,
  NODE_REACHED,
  REPLAN_DISTANCE,
  REPLAN_TICKS,
  STUCK_TICKS,
} from './constants.js';
import type { GoalIntent } from './index.js';

/** A path one mob follows. */
export interface PathState {
  readonly nodes: readonly Vec3[];
  /** The node walked to now. */
  next: number;
  /** Where the path was searched to. */
  readonly goal: Vec3;
  /** The nearest the mob came to the node it walks to, along the ground. */
  best: number;
  /** Ticks without coming nearer to it. */
  stuck: number;
}

/** What steering needs from the goals. */
export interface SteerHost {
  readonly lookup: BlockLookup;
  shapes(): BlockShapes;
  /** The standing cache of a mob's size this tick. */
  cacheFor(mob: SimEntity): StandingCache;
  /** Nodes left in this tick's budget. */
  nodesLeft(): number;
  /** Takes nodes from the budget (and counts the search). */
  spend(nodes: number): void;
}

/** What a mob's mind keeps for steering. */
export interface SteerMemory {
  path?: PathState | undefined;
  lastPlan: number;
}

/** The yaw that faces from one point to another (0 faces south, 90 west). */
export function yawTowards(from: Vec3, to: Vec3): number {
  return (Math.atan2(-(to.x - from.x), to.z - from.z) * 180) / Math.PI;
}

/** The distance along the ground. */
export function flat(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** The distance in all three directions. */
export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** A point kept inside the area, a block from its edges. */
export function insideArea(at: Vec3): Vec3 {
  return {
    x: Math.min(AREA_SIZE_X - 1, Math.max(1, at.x)),
    y: Math.min(AREA_SIZE_Y - 1, Math.max(0, at.y)),
    z: Math.min(AREA_SIZE_Z - 1, Math.max(1, at.z)),
  };
}

/** Standing still, facing `yaw` when given. */
export function stand(yaw?: number): GoalIntent {
  return { dirX: 0, dirZ: 0, walking: false, ...(yaw === undefined ? {} : { yaw }) };
}

/**
 * Whether nothing that collides lies between two points: the segment is sampled every quarter
 * block and each sample is tested against its cell's collision boxes.
 */
export function canSee(lookup: BlockLookup, shapes: BlockShapes, from: Vec3, to: Vec3): boolean {
  const length = distance(from, to);
  const steps = Math.max(1, Math.ceil(length * 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const z = from.z + (to.z - from.z) * t;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const cz = Math.floor(z);
    const state = lookup(cx, cy, cz);
    if (state === null) continue;
    for (const b of cellCollision(shapes, state, cx, cy, cz)) {
      if (
        x > cx + b[0] &&
        x < cx + b[3] &&
        y > cy + b[1] &&
        y < cy + b[4] &&
        z > cz + b[2] &&
        z < cz + b[5]
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Moves a mob towards `target` at `speed` (blocks per tick) and stops within `stopWithin` along
 * the ground, facing it. Walkers go by a path; flyers straight.
 */
export function goTo(
  host: SteerHost,
  mob: SimEntity,
  memory: SteerMemory,
  target: Vec3,
  speed: number,
  stopWithin: number,
  now: number,
): GoalIntent {
  const at = mob.position;
  const facing = yawTowards(at, target);
  if (wanderStyleFor(mob.kind) === 'fly') {
    const away = flat(at, target);
    const height = target.y + FLY_ABOVE_TARGET;
    if (away <= stopWithin) return { dirX: 0, dirZ: 0, walking: true, height, yaw: facing };
    return {
      dirX: (target.x - at.x) / away,
      dirZ: (target.z - at.z) / away,
      walking: true,
      height,
      speed,
    };
  }
  if (flat(at, target) <= stopWithin && Math.abs(target.y - at.y) < 1.5) {
    memory.path = undefined;
    return stand(facing);
  }
  let path = memory.path;
  const needsNew =
    path === undefined ||
    path.next >= path.nodes.length ||
    distance(path.goal, target) > REPLAN_DISTANCE ||
    path.stuck >= STUCK_TICKS;
  if (needsNew) {
    if (now - memory.lastPlan >= REPLAN_TICKS && host.nodesLeft() > 0) {
      const found = findPath(host.cacheFor(mob), at, target, host.nodesLeft());
      host.spend(found.visited);
      memory.lastPlan = now;
      path = {
        nodes: found.nodes,
        next: 0,
        goal: target,
        best: Number.POSITIVE_INFINITY,
        stuck: 0,
      };
    } else {
      // No search this tick (once a second a mob, inside the tick's budget): straight at it.
      path = undefined;
    }
    memory.path = path;
  }
  if (path === undefined) return straight(mob, target, speed);
  const reached = Math.max(NODE_REACHED, mob.kind.width / 2);
  while (path.next < path.nodes.length) {
    const node = path.nodes[path.next] as Vec3;
    if (flat(at, node) < reached && Math.abs(node.y - at.y) < 1) {
      path.next++;
      path.best = Number.POSITIVE_INFINITY;
      path.stuck = 0;
    } else {
      break;
    }
  }
  const node = path.nodes[path.next];
  if (node === undefined) {
    // The path ended short of the target (it was as near as the search came): close the last
    // block straight when it is that near, else wait for the next search.
    return flat(at, target) < 1.5 ? straight(mob, target, speed) : stand(facing);
  }
  const along = flat(at, node);
  if (along < path.best - 0.05) {
    path.best = along;
    path.stuck = 0;
  } else {
    path.stuck++;
  }
  const dirX = along > 1e-6 ? (node.x - at.x) / along : 0;
  const dirZ = along > 1e-6 ? (node.z - at.z) / along : 0;
  if (mob.onGround) {
    if (node.y - at.y > mob.kind.stepHeight + 0.01 && along < JUMP_REACH) {
      mob.launch({ x: mob.velocity.x, y: JUMP_VELOCITY, z: mob.velocity.z });
    }
  } else {
    // In the air a walker keeps a little control, as a jumping mob does in the game.
    mob.launch({ x: dirX * AIR_CONTROL, y: 0, z: dirZ * AIR_CONTROL }, true);
  }
  return { dirX, dirZ, walking: true, speed };
}

/** Straight at a point along the ground (no path). */
export function straight(mob: SimEntity, target: Vec3, speed: number): GoalIntent {
  const away = flat(mob.position, target);
  if (away < 1e-6) return stand();
  return {
    dirX: (target.x - mob.position.x) / away,
    dirZ: (target.z - mob.position.z) / away,
    walking: true,
    speed,
  };
}
