/**
 * The goals of the project's mobs as Try it runs them (B1168, ADR 0147 D5), read from the
 * lowered `msm/<ns>/entity/<path>.json` definitions (ADR 0028 D2, ADR 0070 D5, ADR 0109 D3 and
 * D4): `msm:ai_goals` with each goal's fields and the format's defaults, `msm:attack` and
 * `msm:ranged_attack`. Goals are sorted by priority (absent: the goal's place in the list, from
 * 1), keeping the list's order for equal priorities. `melee_attack` without `msm:attack` and
 * `ranged_attack` without `msm:ranged_attack` add nothing, as in the runtime. The habits of ADR
 * 0109 are kept by name for the one line that says them.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../../blocks/catalogue.js';
import type { SimFiles } from '../../types.js';
import {
  ARROW_DAMAGE,
  ARROW_SPEED,
  RANGED_CHARGE_TICKS,
  RANGED_INTERVAL_TICKS,
  RANGED_RANGE,
} from './constants.js';

/** The player's entity type in a goal's lists. */
export const PLAYER_TYPE = 'minecraft:player';

/** One goal Try it runs. */
export type GoalSpec =
  | { readonly type: 'wander'; readonly priority: number; readonly speed: number }
  | { readonly type: 'look_at_player'; readonly priority: number; readonly distance: number }
  | { readonly type: 'look_around'; readonly priority: number }
  | {
      readonly type: 'melee_attack';
      readonly priority: number;
      readonly speed: number;
      readonly targets: readonly string[];
      readonly mustSee: boolean;
      readonly retaliate: boolean;
    }
  | {
      readonly type: 'flee';
      readonly priority: number;
      readonly from: readonly string[];
      readonly distance: number;
      readonly speed: number;
      readonly sprintSpeed: number;
    }
  | {
      readonly type: 'follow';
      readonly priority: number;
      readonly entities: readonly string[];
      readonly speed: number;
      readonly stopDistance: number;
      readonly range: number;
    }
  | {
      readonly type: 'ranged_attack';
      readonly priority: number;
      readonly speed: number;
      readonly strafe: boolean;
      readonly targets: readonly string[];
      readonly mustSee: boolean;
      readonly retaliate: boolean;
    }
  | {
      readonly type: 'tempt';
      readonly priority: number;
      readonly items: readonly string[];
      readonly speed: number;
      readonly scared: boolean;
    }
  | { readonly type: 'panic'; readonly priority: number; readonly speed: number }
  | { readonly type: 'leap_at_target'; readonly priority: number; readonly height: number };

/** The kinds of goal Try it runs. */
export type GoalType = GoalSpec['type'];

/** `msm:ranged_attack` with the format's defaults. */
export interface RangedSpec {
  readonly projectile: string;
  readonly damage: number;
  readonly speed: number;
  readonly intervalTicks: number;
  readonly chargeTicks: number;
  readonly range: number;
  readonly onShoot?: string;
}

/** Everything about one mob's goals. */
export interface MobGoalSet {
  /** The goals Try it runs, by priority. */
  readonly goals: readonly GoalSpec[];
  /** `msm:attack`'s damage, when it has one. */
  readonly attack?: { readonly damage: number; readonly onAttack?: string };
  readonly ranged?: RangedSpec;
  /** The habits of ADR 0109 it has (`swoop`, `roost`, ...), said once. */
  readonly habits: readonly string[];
  /** Goal types the format does not know (the runtime drops them with an error). */
  readonly unknown: readonly string[];
}

const DEFINITION_PATH = /^msm\/([a-z0-9_.-]+)\/entity\/([a-z0-9_./-]+)\.json$/;

/** The goals of ADR 0109 that only the game runs. */
export const HABITS: readonly string[] = [
  'swoop',
  'roost',
  'collect_items',
  'dig_items',
  'play_dead',
  'barter',
];

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const num = (value: Json | undefined, fallback: number, min = 0): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;

const bool = (value: Json | undefined, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const strings = (value: Json | undefined): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [];

const text = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

function readGoal(raw: JsonObject, priority: number): GoalSpec | undefined {
  switch (raw.type) {
    case 'wander':
      return { type: 'wander', priority, speed: num(raw.speed, 1) };
    case 'look_at_player':
      return { type: 'look_at_player', priority, distance: num(raw.distance, 8) };
    case 'look_around':
      return { type: 'look_around', priority };
    case 'melee_attack':
      return {
        type: 'melee_attack',
        priority,
        speed: num(raw.speed, 1),
        targets: strings(raw.targets),
        mustSee: bool(raw.must_see, true),
        retaliate: bool(raw.retaliate, false),
      };
    case 'flee':
      return {
        type: 'flee',
        priority,
        from: strings(raw.from),
        distance: num(raw.distance, 6),
        speed: num(raw.speed, 1),
        sprintSpeed: num(raw.sprint_speed, 1.2),
      };
    case 'follow':
      return {
        type: 'follow',
        priority,
        entities: strings(raw.entities),
        speed: num(raw.speed, 1),
        stopDistance: num(raw.stop_distance, 2),
        range: num(raw.range, 16),
      };
    case 'ranged_attack':
      return {
        type: 'ranged_attack',
        priority,
        speed: num(raw.speed, 1),
        strafe: bool(raw.strafe, false),
        targets: strings(raw.targets),
        mustSee: bool(raw.must_see, true),
        retaliate: bool(raw.retaliate, false),
      };
    case 'tempt':
      return {
        type: 'tempt',
        priority,
        items: strings(raw.items),
        speed: num(raw.speed, 1),
        scared: bool(raw.scared, false),
      };
    case 'panic':
      return { type: 'panic', priority, speed: num(raw.speed, 1.25) };
    case 'leap_at_target':
      return { type: 'leap_at_target', priority, height: num(raw.height, 0.4) };
    default:
      return undefined;
  }
}

/** Reads one definition's goals. */
export function readGoalSet(definition: Json | undefined): MobGoalSet | undefined {
  if (!isRecord(definition) || !isRecord(definition.components)) return undefined;
  const components = definition.components;
  const list = isRecord(components['msm:ai_goals']) ? components['msm:ai_goals'].goals : undefined;
  if (!Array.isArray(list)) return undefined;
  const attackRaw = components['msm:attack'];
  const attack = isRecord(attackRaw)
    ? {
        damage: num(attackRaw.damage, 0),
        ...(text(attackRaw.on_attack) === undefined
          ? {}
          : { onAttack: text(attackRaw.on_attack) as string }),
      }
    : undefined;
  const rangedRaw = components['msm:ranged_attack'];
  const projectile = isRecord(rangedRaw) ? text(rangedRaw.projectile) : undefined;
  const ranged: RangedSpec | undefined =
    isRecord(rangedRaw) && projectile !== undefined
      ? {
          projectile,
          damage: num(rangedRaw.damage, ARROW_DAMAGE),
          speed: num(rangedRaw.speed, ARROW_SPEED),
          intervalTicks: num(rangedRaw.interval_ticks, RANGED_INTERVAL_TICKS, 1),
          chargeTicks: num(rangedRaw.charge_ticks, RANGED_CHARGE_TICKS),
          range: num(rangedRaw.range, RANGED_RANGE, 1),
          ...(text(rangedRaw.on_shoot) === undefined
            ? {}
            : { onShoot: text(rangedRaw.on_shoot) as string }),
        }
      : undefined;
  const goals: GoalSpec[] = [];
  const habits: string[] = [];
  const unknown: string[] = [];
  list.forEach((entry: Json, index: number) => {
    if (!isRecord(entry)) return;
    const type = text(entry.type);
    if (type === undefined) return;
    const fallback = type === 'play_dead' ? 0 : index + 1;
    const priority = Math.floor(num(entry.priority, fallback));
    if (HABITS.includes(type)) {
      if (!habits.includes(type)) habits.push(type);
      return;
    }
    const goal = readGoal(entry, priority);
    if (goal === undefined) {
      if (!unknown.includes(type)) unknown.push(type);
      return;
    }
    if (goal.type === 'melee_attack' && attack === undefined) return;
    if (goal.type === 'ranged_attack' && ranged === undefined) return;
    goals.push(goal);
  });
  // A stable sort keeps the list's order between equal priorities.
  goals.sort((a, b) => a.priority - b.priority);
  return {
    goals,
    ...(attack === undefined ? {} : { attack }),
    ...(ranged === undefined ? {} : { ranged }),
    habits,
    unknown,
  };
}

/** The goals of every mob in the lowered files, by entity type id; mobs without goals left out. */
export function readMobGoals(files: SimFiles): Map<string, MobGoalSet> {
  const out = new Map<string, MobGoalSet>();
  for (const path of [...files.keys()].sort()) {
    const match = DEFINITION_PATH.exec(path);
    if (match === null) continue;
    const set = readGoalSet(readJsonFile(files, path));
    if (set !== undefined) out.set(`${match[1]}:${match[2]}`, set);
  }
  return out;
}

/** Whether a set only wanders as Try it always did (its own wander then runs, unchanged). */
export function onlyWanders(set: MobGoalSet): boolean {
  return set.goals.every((goal) => goal.type === 'wander' && goal.speed === 1);
}
