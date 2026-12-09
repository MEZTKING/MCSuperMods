/**
 * Mobs follow their goals, about right (ADR 0147 D5). B1160's scaffold: `EntityWorld.step` asks
 * {@link MobGoals.step} for each mob before it moves; an intent steers the mob, `false` lets its
 * wander run, as today. B1168 fills it (goals by priority, paths on the area's grid).
 */

import type { BlockLookup } from '../../player/collide.js';
import type { BlockShapes, Vec3 } from '../../types.js';
import type { MobHooks } from '../life.js';
import type { SimEntity } from '../sim-entity.js';
import type { WanderIntent } from '../wander.js';

/** What a goal wants for one tick: a wander intent, with its own speed and facing when it has one. */
export interface GoalIntent extends WanderIntent {
  /** Blocks per tick, in place of the stroll's speed. */
  readonly speed?: number;
  /** The way to face, in degrees, in place of the walk's direction. */
  readonly yaw?: number;
}

/** What the goals see in one tick. */
export interface GoalContext {
  readonly now: number;
  /** Where the player's feet are. */
  readonly player: Vec3;
  /** The item in the player's main hand, if any. */
  readonly held: string | undefined;
}

/** What {@link MobGoals} works on. */
export interface MobGoalsHost {
  readonly lookup: BlockLookup;
  shapes(): BlockShapes;
  readonly hooks?: MobHooks;
}

/** The mobs' goals. */
export class MobGoals {
  readonly host: MobGoalsHost;

  constructor(host: MobGoalsHost) {
    this.host = host;
  }

  /** The intent of a mob's goals this tick, or `false` to let it wander (always in the stub). */
  step(_mob: SimEntity, _context: GoalContext): GoalIntent | false {
    return false;
  }

  /** Forgets every mob's goal state. */
  clear(): void {}
}
