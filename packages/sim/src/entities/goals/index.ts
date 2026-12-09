/**
 * Mobs follow their goals, about right (B1168, ADR 0147 D5, limit TL4). `EntityWorld.step` asks
 * {@link MobGoals.step} for each mob before it moves; an intent steers the mob, `false` lets its
 * own wander run, as before.
 *
 * A mob runs the goals of its `msm:ai_goals` by priority, as a goal selector does: the first goal
 * that wants to move the mob moves it (`panic`, `flee`, `melee_attack`, `ranged_attack`, `tempt`,
 * `follow`, and `wander` while it walks), and while it stands still a look goal
 * (`look_at_player`, `look_around`) may turn it. `melee_attack` and `ranged_attack` chase or keep
 * their distance from the player (targets other than the player are said); a blow or a shot is a
 * chip over the mob and a line in What happened, never damage (TL2); `leap_at_target` leaps
 * during a chase. Walkers go by MSM's own path search (`../paths.ts`); flyers fly straight at
 * their height; swimmers stand, as before. A mob without `msm:ai_goals`, or with only a plain
 * `wander`, keeps the preview's own wander exactly. The habits of ADR 0109 (swoop, roost,
 * collecting, digging, playing dead, bartering), doors, swimming paths and group behaviour are
 * said once a mob type. Pure and deterministic: every chance comes from a seeded source per mob.
 *
 * {@link MobGoals.setFiles} gives it the lowered definitions and {@link MobGoals.connect} the
 * log and the effects; the source calls both.
 */

import type { BlockLookup } from '../../player/collide.js';
import { PLAYER_HEIGHT, PLAYER_WIDTH } from '../../player/constants.js';
import { filesLookup } from '../../tags/lookup.js';
import { createTagResolver, type TagResolver } from '../../tags/resolve.js';
import type { BlockShapes, SimEffect, SimFiles, SimLog, Vec3 } from '../../types.js';
import { plainEntityName, plainList } from '../catalogue.js';
import { MAX_WANDER_SPEED, WANDER_SPEED_PER_POINT } from '../constants.js';
import type { MobHooks } from '../life.js';
import { StandingCache } from '../paths.js';
import { groundBelow, type SimEntity, wanderStyleFor } from '../sim-entity.js';
import { mixSeed, SimRandom, Wander, type WanderIntent } from '../wander.js';
import {
  FLEE_RUN_DISTANCE,
  FLEE_SPRINT_DISTANCE,
  LEAP_CHANCE,
  LEAP_MAX_DISTANCE,
  LEAP_MIN_DISTANCE,
  LEAP_PUSH,
  LOOK_AROUND_TICKS_MAX,
  LOOK_AROUND_TICKS_MIN,
  LOOK_AT_TICKS_MAX,
  LOOK_AT_TICKS_MIN,
  LOOK_CHANCE,
  MAX_GOAL_SPEED,
  MELEE_INTERVAL_TICKS,
  MELEE_REACH,
  NODE_BUDGET_PER_TICK,
  PANIC_DISTANCE,
  PANIC_TICKS,
  RANGED_APPROACH_SHARE,
  RANGED_KEEP_SHARE,
  STRAFE_TICKS,
  TARGET_RANGE,
  TEMPT_CALM_TICKS,
  TEMPT_RANGE,
  TEMPT_SCARE_SPEED,
  TEMPT_STOP,
  TRAIL_PARTICLES,
} from './constants.js';
import {
  type GoalSpec,
  type MobGoalSet,
  onlyWanders,
  PLAYER_TYPE,
  type RangedSpec,
  readMobGoals,
} from './definitions.js';
import {
  canSee,
  distance,
  flat,
  goTo,
  insideArea,
  type SteerHost,
  type SteerMemory,
  stand,
  straight,
  yawTowards,
} from './steer.js';

export {
  type GoalSpec,
  type MobGoalSet,
  type RangedSpec,
  readGoalSet,
  readMobGoals,
} from './definitions.js';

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

/** Where the goals write: the What happened lines and the chips and particles. */
export interface GoalOutlet {
  readonly log: SimLog;
  effect(effect: SimEffect): void;
  /** Resolves item tags for `tempt` (the project's over vanilla's); else the project's only. */
  readonly resolveTag?: TagResolver;
}

/** What one tick of the goals cost, for the measurements. */
export interface GoalTickStats {
  /** Path searches made this tick. */
  readonly searches: number;
  /** Nodes they looked at. */
  readonly nodes: number;
}

/** What one mob keeps between ticks. */
interface Mind extends SteerMemory {
  readonly random: SimRandom;
  wander?: Wander | undefined;
  wanderWalking: boolean;
  lastPos: Vec3;
  look?: { readonly until: number; readonly yaw?: number; readonly atPlayer: boolean } | undefined;
  hurtSeen?: number | undefined;
  hurtAt?: number | undefined;
  /** Retaliating at the player after a hurt. */
  angry: boolean;
  /** Attacking the player now (melee or ranged). */
  targeting: boolean;
  nextBlow: number;
  aim: number;
  nextShot: number;
  strafeSign: number;
  strafeUntil: number;
  tempted: boolean;
  temptCalmUntil: number;
  runTo?: Vec3 | undefined;
  runKind?: 'flee' | 'panic' | undefined;
}

/** The words for the habits, in the order of {@link HABITS}. */
const HABIT_WORDS: Readonly<Record<string, string>> = {
  swoop: 'swooping at its target',
  roost: 'roosting under blocks',
  collect_items: 'collecting items',
  dig_items: 'digging for items',
  play_dead: 'playing dead',
  barter: 'bartering',
};

const ARROWS = new Set(['minecraft:arrow', 'minecraft:tipped_arrow', 'minecraft:spectral_arrow']);

/** Sets or clears the goal a mob follows now, in plain words. */
function setGoal(mob: SimEntity, words: string | undefined): void {
  if (words === undefined) delete mob.goal;
  else mob.goal = words;
}

/** `3`, `2.5`. */
const amount = (n: number): string => String(Math.round(n * 100) / 100);

/** The mobs' goals. */
export class MobGoals {
  readonly host: MobGoalsHost;
  private sets = new Map<string, MobGoalSet>();
  private files: SimFiles = new Map();
  private outlet: GoalOutlet | undefined;
  private tagResolver: TagResolver | undefined;
  private readonly minds = new Map<number, Mind>();
  private readonly present = new Map<number, SimEntity>();
  private readonly seenAt = new Map<number, number>();
  private readonly said = new Set<string>();
  private tickNow = Number.NaN;
  private budget = NODE_BUDGET_PER_TICK;
  private searches = 0;
  private nodes = 0;
  private caches = new Map<string, StandingCache>();
  private playerBefore: Vec3 | undefined;
  private playerNow: Vec3 | undefined;
  private lastStats: GoalTickStats = { searches: 0, nodes: 0 };
  private readonly steering: SteerHost;

  constructor(host: MobGoalsHost) {
    this.host = host;
    this.steering = {
      lookup: host.lookup,
      shapes: () => host.shapes(),
      cacheFor: (mob) => {
        const k = `${mob.kind.width},${mob.kind.height}`;
        let cache = this.caches.get(k);
        if (cache === undefined) {
          cache = new StandingCache(
            { lookup: host.lookup, shapes: host.shapes() },
            { width: mob.kind.width, height: mob.kind.height },
          );
          this.caches.set(k, cache);
        }
        return cache;
      },
      nodesLeft: () => this.budget,
      spend: (n) => {
        this.budget -= n;
        this.searches++;
        this.nodes += n;
      },
    };
  }

  /** Takes the lowered files after a load or an edit: the mobs' goals are read again. */
  setFiles(files: SimFiles): void {
    if (files === this.files) return;
    this.files = files;
    this.sets = readMobGoals(files);
    this.tagResolver = undefined;
  }

  /** Where the goals write (the source's log and effects). */
  connect(outlet: GoalOutlet): void {
    this.outlet = outlet;
    this.tagResolver = undefined;
  }

  /** The goals Try it runs for a mob type, if it has `msm:ai_goals`. */
  goalsOf(type: string): MobGoalSet | undefined {
    return this.sets.get(type);
  }

  /** What the last whole tick cost. */
  get stats(): GoalTickStats {
    return this.lastStats;
  }

  /** The intent of a mob's goals this tick, or `false` to let its own wander run. */
  step(mob: SimEntity, context: GoalContext): GoalIntent | false {
    this.beginTick(context);
    this.present.set(mob.id, mob);
    this.seenAt.set(mob.id, context.now);
    const kind = mob.kind;
    const set = this.sets.get(kind.id);
    if (set === undefined || mob.perched) return false;
    this.sayKind(mob, set);
    if (onlyWanders(set) || wanderStyleFor(kind) === 'still') {
      setGoal(mob, undefined);
      return false;
    }
    const mind = this.mindFor(mob);
    if (mob.health !== undefined && mob.health <= 0) {
      setGoal(mob, undefined);
      return stand();
    }
    // A new hurt (B1167 sets the end of its hurt time); one already over when first seen is old.
    if (
      mob.hurtUntil !== undefined &&
      mob.hurtUntil !== mind.hurtSeen &&
      mob.hurtUntil >= context.now
    ) {
      mind.hurtSeen = mob.hurtUntil;
      mind.hurtAt = context.now;
      if (set.goals.some((g) => 'retaliate' in g && g.retaliate)) mind.angry = true;
    }
    const wanderGoal = set.goals.find((g) => g.type === 'wander');
    const wanderIntent =
      wanderGoal === undefined ? undefined : this.wanderOf(mob, mind, wanderGoal.speed);
    let intent: GoalIntent | null = null;
    let words: string | undefined;
    for (const goal of set.goals) {
      const tried = this.run(goal, mob, mind, set, context, wanderIntent);
      if (tried !== null) {
        intent = tried.intent;
        words = tried.words;
        break;
      }
    }
    mind.lastPos = mob.position;
    if (intent === null) intent = stand();
    if (intent.yaw === undefined && !intent.walking) {
      const look = this.look(mob, mind, set, context);
      if (look !== undefined) {
        intent = { ...intent, yaw: look.yaw };
        words ??= look.words;
      }
    } else {
      mind.look = undefined;
    }
    setGoal(mob, words);
    return intent;
  }

  /** Forgets every mob's goal state. */
  clear(): void {
    this.minds.clear();
    this.present.clear();
    this.seenAt.clear();
  }

  private beginTick(context: GoalContext): void {
    if (context.now === this.tickNow) return;
    const previous = this.tickNow;
    this.lastStats = { searches: this.searches, nodes: this.nodes };
    this.tickNow = context.now;
    this.budget = NODE_BUDGET_PER_TICK;
    this.searches = 0;
    this.nodes = 0;
    this.caches = new Map();
    this.playerBefore = this.playerNow;
    this.playerNow = context.player;
    // A mob not stepped in the last tick is gone (hit, removed, or the area cleared).
    for (const [id, seen] of [...this.seenAt]) {
      if (seen < previous) {
        this.seenAt.delete(id);
        this.present.delete(id);
        this.minds.delete(id);
      }
    }
  }

  private mindFor(mob: SimEntity): Mind {
    let mind = this.minds.get(mob.id);
    if (mind === undefined) {
      const at = mob.position;
      const seed = mixSeed(
        mixSeed(0x6a09e667, mob.id),
        Math.floor(at.x * 64) ^ (Math.floor(at.z * 64) << 12),
      );
      mind = {
        random: new SimRandom(seed),
        wanderWalking: false,
        lastPos: at,
        lastPlan: Number.NEGATIVE_INFINITY,
        angry: false,
        targeting: false,
        nextBlow: Number.NEGATIVE_INFINITY,
        aim: 0,
        nextShot: Number.NEGATIVE_INFINITY,
        strafeSign: 1,
        strafeUntil: Number.NEGATIVE_INFINITY,
        tempted: false,
        temptCalmUntil: Number.NEGATIVE_INFINITY,
      };
      this.minds.set(mob.id, mind);
    }
    return mind;
  }

  /** Blocks per tick for a goal's speed multiplier. */
  private speed(mob: SimEntity, multiplier: number): number {
    const kind = mob.kind;
    const attribute = wanderStyleFor(kind) === 'fly' ? kind.flyingSpeed : kind.speed;
    return Math.min(MAX_GOAL_SPEED, attribute * WANDER_SPEED_PER_POINT * multiplier);
  }

  private moveTo(
    mob: SimEntity,
    mind: Mind,
    target: Vec3,
    multiplier: number,
    stop: number,
    now: number,
  ) {
    return goTo(this.steering, mob, mind, target, this.speed(mob, multiplier), stop, now);
  }

  /** The mob's own wander for a mob with goals, run every tick so its timers go on. */
  private wanderOf(mob: SimEntity, mind: Mind, multiplier: number): GoalIntent {
    mind.wander ??= new Wander(mind.random, wanderStyleFor(mob.kind));
    const moved = flat(mind.lastPos, mob.position);
    const blocked = mind.wanderWalking && moved < 0.01;
    const intent = mind.wander.next(
      blocked,
      groundBelow(this.host.lookup, this.host.shapes(), mob.position),
    );
    mind.wanderWalking = intent.walking;
    const speed = Math.min(MAX_WANDER_SPEED, this.speed(mob, 1)) * multiplier;
    return { ...intent, speed: Math.min(MAX_GOAL_SPEED, speed) };
  }

  /** One goal's intent this tick, or `null` when it does not want to move the mob. */
  private run(
    goal: GoalSpec,
    mob: SimEntity,
    mind: Mind,
    set: MobGoalSet,
    context: GoalContext,
    wanderIntent: GoalIntent | undefined,
  ): { intent: GoalIntent; words: string } | null {
    switch (goal.type) {
      case 'wander':
        return wanderIntent?.walking === true ? { intent: wanderIntent, words: 'wanders' } : null;
      case 'panic':
        return this.panic(goal, mob, mind, context);
      case 'flee':
        return this.flee(goal, mob, mind, context);
      case 'melee_attack':
        return this.melee(goal, mob, mind, set, context);
      case 'ranged_attack':
        return this.ranged(goal, mob, mind, set, context);
      case 'tempt':
        return this.tempt(goal, mob, mind, context);
      case 'follow':
        return this.follow(goal, mob, mind, context);
      default:
        // Look goals turn a standing mob after the move (look); a leap is part of a chase.
        return null;
    }
  }

  private panic(
    goal: Extract<GoalSpec, { type: 'panic' }>,
    mob: SimEntity,
    mind: Mind,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    if (mind.hurtAt === undefined || context.now - mind.hurtAt > PANIC_TICKS) {
      if (mind.runKind === 'panic') mind.runTo = undefined;
      return null;
    }
    if (
      mind.runKind !== 'panic' ||
      mind.runTo === undefined ||
      flat(mob.position, mind.runTo) < 1
    ) {
      // A spot a few blocks off, turned away from the player as often as not.
      const away = Math.atan2(mob.position.z - context.player.z, mob.position.x - context.player.x);
      const angle = away + (mind.random.next() - 0.5) * Math.PI;
      mind.runTo = insideArea({
        x: mob.position.x + Math.cos(angle) * PANIC_DISTANCE,
        y: mob.position.y,
        z: mob.position.z + Math.sin(angle) * PANIC_DISTANCE,
      });
      mind.runKind = 'panic';
      mind.path = undefined;
    }
    return {
      intent: this.moveTo(mob, mind, mind.runTo, goal.speed, 0.8, context.now),
      words: 'panics',
    };
  }

  private flee(
    goal: Extract<GoalSpec, { type: 'flee' }>,
    mob: SimEntity,
    mind: Mind,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    const threat = this.nearest(goal.from, mob, context, goal.distance);
    const running = mind.runKind === 'flee' && mind.runTo !== undefined;
    if (threat === undefined && !running) return null;
    if (threat !== undefined && (!running || flat(mob.position, mind.runTo as Vec3) < 1)) {
      const dx = mob.position.x - threat.at.x;
      const dz = mob.position.z - threat.at.z;
      const away = Math.hypot(dx, dz);
      const ux = away < 1e-6 ? 1 : dx / away;
      const uz = away < 1e-6 ? 0 : dz / away;
      mind.runTo = insideArea({
        x: mob.position.x + ux * FLEE_RUN_DISTANCE,
        y: mob.position.y,
        z: mob.position.z + uz * FLEE_RUN_DISTANCE,
      });
      mind.runKind = 'flee';
      mind.path = undefined;
    }
    const runTo = mind.runTo as Vec3;
    if (flat(mob.position, runTo) < 1) {
      mind.runTo = undefined;
      mind.runKind = undefined;
      if (threat === undefined) return null;
    }
    const near = threat !== undefined && flat(mob.position, threat.at) < FLEE_SPRINT_DISTANCE;
    const intent = this.moveTo(
      mob,
      mind,
      runTo,
      near ? goal.sprintSpeed : goal.speed,
      0.5,
      context.now,
    );
    return {
      intent,
      words: threat?.player === false ? `runs from ${threat.name}` : 'runs from you',
    };
  }

  private follow(
    goal: Extract<GoalSpec, { type: 'follow' }>,
    mob: SimEntity,
    mind: Mind,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    const leader = this.nearest(goal.entities, mob, context, goal.range);
    if (leader === undefined) return null;
    const intent = this.moveTo(mob, mind, leader.at, goal.speed, goal.stopDistance, context.now);
    return { intent, words: leader.player ? 'follows you' : `follows ${leader.name}` };
  }

  private tempt(
    goal: Extract<GoalSpec, { type: 'tempt' }>,
    mob: SimEntity,
    mind: Mind,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    if (context.now < mind.temptCalmUntil) return null;
    const held = context.held;
    const near = flat(mob.position, context.player) <= TEMPT_RANGE;
    const holding = held !== undefined && this.tempts(goal.items, held, mob);
    const scaredOff =
      goal.scared &&
      mind.tempted &&
      this.playerBefore !== undefined &&
      distance(this.playerBefore, context.player) > TEMPT_SCARE_SPEED;
    if (!holding || !near || scaredOff) {
      if (mind.tempted) {
        mind.tempted = false;
        mind.temptCalmUntil = context.now + TEMPT_CALM_TICKS;
        mind.path = undefined;
      }
      return null;
    }
    mind.tempted = true;
    const intent = this.moveTo(mob, mind, context.player, goal.speed, TEMPT_STOP, context.now);
    const name = plainEntityName(held);
    return {
      intent: { ...intent, yaw: yawTowards(mob.position, context.player) },
      words: `follows your ${name}`,
    };
  }

  /** Whether the player's item is one of the listed items or in one of the listed tags. */
  private tempts(items: readonly string[], held: string, mob: SimEntity): boolean {
    for (const entry of items) {
      if (!entry.startsWith('#')) {
        if (entry === held) return true;
        continue;
      }
      this.tagResolver ??= this.outlet?.resolveTag ?? createTagResolver(filesLookup(this.files));
      const tag = this.tagResolver('item', entry.slice(1));
      if (tag.members.some((m) => m.id === held)) return true;
      if (tag.dropped && this.outlet?.resolveTag === undefined) {
        this.sayOnce(
          `tempt-tag:${mob.kind.id}:${entry}`,
          `${mob.kind.displayName} being tempted by items of Minecraft's tag ${entry}`,
          mob,
        );
      }
    }
    return false;
  }

  /** Whether a mob attacks the player now, by its targets, retaliation and sight. */
  private attacksPlayer(
    goal: {
      readonly targets: readonly string[];
      readonly mustSee: boolean;
      readonly retaliate: boolean;
    },
    mob: SimEntity,
    mind: Mind,
    context: GoalContext,
  ): boolean {
    const far = distance(mob.position, context.player) > TARGET_RANGE;
    if (far) {
      mind.targeting = false;
      mind.angry = false;
      return false;
    }
    if (mind.targeting || (goal.retaliate && mind.angry)) return true;
    if (!goal.targets.includes(PLAYER_TYPE)) return false;
    if (goal.mustSee && !this.sees(mob, context.player)) return false;
    mind.targeting = true;
    return true;
  }

  private sees(mob: SimEntity, player: Vec3): boolean {
    const eye = {
      x: mob.position.x,
      y: mob.position.y + mob.kind.height * 0.85,
      z: mob.position.z,
    };
    return canSee(this.host.lookup, this.host.shapes(), eye, {
      x: player.x,
      y: player.y + PLAYER_HEIGHT * 0.9,
      z: player.z,
    });
  }

  private melee(
    goal: Extract<GoalSpec, { type: 'melee_attack' }>,
    mob: SimEntity,
    mind: Mind,
    set: MobGoalSet,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    if (set.attack === undefined || !this.attacksPlayer(goal, mob, mind, context)) return null;
    const player = context.player;
    const reach = (mob.kind.width + PLAYER_WIDTH) / 2 + MELEE_REACH;
    const touching =
      flat(mob.position, player) <= reach &&
      mob.position.y < player.y + PLAYER_HEIGHT &&
      player.y < mob.position.y + mob.kind.height + 0.5;
    let intent = this.moveTo(mob, mind, player, goal.speed, reach * 0.75, context.now);
    intent = { ...intent, yaw: yawTowards(mob.position, player) };
    if (touching && context.now >= mind.nextBlow) {
      mind.nextBlow = context.now + MELEE_INTERVAL_TICKS;
      this.blow(mob, `Would hit you for ${amount(set.attack.damage)}`);
      if (set.attack.onAttack !== undefined) {
        this.sayOnce(
          `on_attack:${mob.kind.id}`,
          `${mob.kind.displayName}'s event ${set.attack.onAttack} after a hit`,
          mob,
        );
      }
    }
    this.leap(mob, mind, set, player);
    return { intent, words: 'chases you' };
  }

  private ranged(
    goal: Extract<GoalSpec, { type: 'ranged_attack' }>,
    mob: SimEntity,
    mind: Mind,
    set: MobGoalSet,
    context: GoalContext,
  ): { intent: GoalIntent; words: string } | null {
    const spec = set.ranged;
    if (spec === undefined || !this.attacksPlayer(goal, mob, mind, context)) return null;
    const player = context.player;
    const away = flat(mob.position, player);
    const seen = this.sees(mob, player);
    const facing = yawTowards(mob.position, player);
    let intent: GoalIntent;
    if (!seen || away > spec.range * RANGED_APPROACH_SHARE) {
      intent = this.moveTo(mob, mind, player, goal.speed, 1, context.now);
    } else if (away < spec.range * RANGED_KEEP_SHARE) {
      const back = {
        x: mob.position.x * 2 - player.x,
        y: mob.position.y,
        z: mob.position.z * 2 - player.z,
      };
      intent = straight(mob, insideArea(back), this.speed(mob, goal.speed));
      mind.path = undefined;
    } else if (goal.strafe) {
      if (context.now >= mind.strafeUntil) {
        mind.strafeSign = mind.random.next() < 0.5 ? -1 : 1;
        mind.strafeUntil = context.now + STRAFE_TICKS;
      }
      const ux = (player.x - mob.position.x) / Math.max(away, 1e-6);
      const uz = (player.z - mob.position.z) / Math.max(away, 1e-6);
      intent = {
        dirX: -uz * mind.strafeSign,
        dirZ: ux * mind.strafeSign,
        walking: true,
        speed: this.speed(mob, goal.speed * 0.5),
      };
      mind.path = undefined;
    } else {
      intent = stand();
      mind.path = undefined;
    }
    intent = { ...intent, yaw: facing };
    mind.aim = seen && distance(mob.position, player) <= spec.range ? mind.aim + 1 : 0;
    if (mind.aim >= spec.chargeTicks && context.now >= mind.nextShot) {
      mind.aim = 0;
      mind.nextShot = context.now + spec.intervalTicks;
      this.shoot(mob, spec, player);
    }
    this.leap(mob, mind, set, player);
    return { intent, words: 'shoots at you' };
  }

  /** `leap_at_target`: a leap at the player while the mob attacks, now and then. */
  private leap(mob: SimEntity, mind: Mind, set: MobGoalSet, player: Vec3): void {
    const goal = set.goals.find((g) => g.type === 'leap_at_target');
    if (goal === undefined || goal.type !== 'leap_at_target' || !mob.onGround) return;
    const away = flat(mob.position, player);
    if (away < LEAP_MIN_DISTANCE || away > LEAP_MAX_DISTANCE) return;
    if (mind.random.next() >= LEAP_CHANCE) return;
    mob.launch({
      x: ((player.x - mob.position.x) / away) * LEAP_PUSH + mob.velocity.x * 0.2,
      y: goal.height,
      z: ((player.z - mob.position.z) / away) * LEAP_PUSH + mob.velocity.z * 0.2,
    });
  }

  /** A blow: a chip over the mob and a line, no damage (TL2). */
  private blow(mob: SimEntity, chip: string): void {
    const kind = mob.kind;
    this.outlet?.effect({
      kind: 'chip',
      id: chip,
      target: mob.id,
      position: mob.position,
      origin: kind.origin,
    });
    this.outlet?.log.info(
      `${kind.displayName}: ${chip.charAt(0).toLowerCase()}${chip.slice(1)} (you take no damage in the preview).`,
      kind.origin,
    );
  }

  /** A shot: the projectile's look as a trail of particles to the player, and a chip. */
  private shoot(mob: SimEntity, spec: RangedSpec, player: Vec3): void {
    const from = {
      x: mob.position.x,
      y: mob.position.y + mob.kind.height * 0.85,
      z: mob.position.z,
    };
    const to = { x: player.x, y: player.y + PLAYER_HEIGHT * 0.6, z: player.z };
    const length = distance(from, to);
    const count = Math.max(2, Math.min(TRAIL_PARTICLES, Math.ceil(length)));
    const arrow = ARROWS.has(spec.projectile);
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      this.outlet?.effect({
        kind: 'particle',
        id: arrow ? 'minecraft:crit' : 'minecraft:item',
        ...(arrow ? {} : { options: { type: 'minecraft:item', item: { id: spec.projectile } } }),
        position: {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          z: from.z + (to.z - from.z) * t,
        },
        origin: mob.kind.origin,
      });
    }
    this.blow(
      mob,
      arrow
        ? `Would shoot you for ${amount(Math.ceil(spec.damage * spec.speed))}`
        : `Would hit you with ${plainEntityName(spec.projectile)}`,
    );
    if (spec.onShoot !== undefined) {
      this.sayOnce(
        `on_shoot:${mob.kind.id}`,
        `${mob.kind.displayName}'s event ${spec.onShoot} after a shot`,
        mob,
      );
    }
  }

  /**
   * The nearest of `types` within `range`: the player for `minecraft:player`, else a mob of the
   * project in the area (Minecraft's own mobs are not in the preview).
   */
  private nearest(
    types: readonly string[],
    mob: SimEntity,
    context: GoalContext,
    range: number,
  ): { at: Vec3; player: boolean; name: string } | undefined {
    let best: { at: Vec3; player: boolean; name: string } | undefined;
    let bestDistance = range;
    if (types.includes(PLAYER_TYPE)) {
      const d = distance(mob.position, context.player);
      if (d <= bestDistance) {
        best = { at: context.player, player: true, name: 'you' };
        bestDistance = d;
      }
    }
    for (const other of this.present.values()) {
      if (other.id === mob.id || !types.includes(other.kind.id)) continue;
      const d = distance(mob.position, other.position);
      if (d < bestDistance) {
        best = { at: other.position, player: false, name: other.kind.displayName };
        bestDistance = d;
      }
    }
    return best;
  }

  /** A look goal's yaw for a standing mob, started by chance and kept for a while. */
  private look(
    mob: SimEntity,
    mind: Mind,
    set: MobGoalSet,
    context: GoalContext,
  ): { yaw: number; words: string } | undefined {
    const current = mind.look;
    if (current !== undefined && context.now < current.until) {
      if (current.atPlayer) {
        const goal = set.goals.find((g) => g.type === 'look_at_player');
        if (
          goal?.type === 'look_at_player' &&
          distance(mob.position, context.player) <= goal.distance
        ) {
          return { yaw: yawTowards(mob.position, context.player), words: 'looks at you' };
        }
      } else if (current.yaw !== undefined) {
        return { yaw: current.yaw, words: 'looks around' };
      }
    }
    mind.look = undefined;
    for (const goal of set.goals) {
      if (goal.type === 'look_at_player') {
        if (distance(mob.position, context.player) > goal.distance) continue;
        if (mind.random.next() >= LOOK_CHANCE) continue;
        mind.look = {
          until: context.now + mind.random.int(LOOK_AT_TICKS_MIN, LOOK_AT_TICKS_MAX),
          atPlayer: true,
        };
        return { yaw: yawTowards(mob.position, context.player), words: 'looks at you' };
      }
      if (goal.type === 'look_around') {
        if (mind.random.next() >= LOOK_CHANCE) continue;
        const yaw = mob.yaw + (mind.random.next() * 2 - 1) * 180;
        mind.look = {
          until: context.now + mind.random.int(LOOK_AROUND_TICKS_MIN, LOOK_AROUND_TICKS_MAX),
          yaw,
          atPlayer: false,
        };
        return { yaw, words: 'looks around' };
      }
    }
    return undefined;
  }

  /**
   * The lines said once a mob type: its habits and what goals do not do here. A goal type the
   * format does not know is left out quietly: the validator and the runtime report it.
   */
  private sayKind(mob: SimEntity, set: MobGoalSet): void {
    const kind = mob.kind;
    if (set.habits.length > 0) {
      this.sayOnce(
        `habits:${kind.id}`,
        `${kind.displayName}'s ${plainList(set.habits.map((h) => HABIT_WORDS[h] ?? h))}`,
        mob,
      );
    }
    const others = new Set<string>();
    for (const goal of set.goals) {
      const list =
        goal.type === 'melee_attack' || goal.type === 'ranged_attack'
          ? goal.targets
          : goal.type === 'flee'
            ? goal.from
            : goal.type === 'follow'
              ? goal.entities
              : [];
      for (const type of list) {
        const attacks = goal.type === 'melee_attack' || goal.type === 'ranged_attack';
        if (type !== PLAYER_TYPE && (attacks || type.startsWith('minecraft:'))) others.add(type);
      }
    }
    if (others.size > 0) {
      this.sayOnce(
        `others:${kind.id}`,
        `${kind.displayName}'s goals towards ${plainList([...others].sort().map(plainEntityName))} (the preview runs goals towards you and the project's mobs)`,
        mob,
      );
    }
    if (set.goals.some((g) => g.type !== 'wander')) {
      this.sayOnce(
        `paths:${kind.id}`,
        `${kind.displayName} opening doors on its way, paths through water and acting as a group (its goals and paths are about right in the preview)`,
        mob,
      );
    }
  }

  private sayOnce(key: string, what: string, mob: SimEntity): void {
    if (this.said.has(key) || this.outlet === undefined) return;
    this.said.add(key);
    this.outlet.log.onlyInMinecraft(what, mob.kind.origin);
  }
}
