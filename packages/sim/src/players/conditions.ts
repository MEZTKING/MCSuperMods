/**
 * The advancement conditions practice players' hits, shots and uses are tested against (B745,
 * ADR 0132 D10; the spike's K22 and K24): who was hit or used (its type, team, tags and data), and
 * how (a projectile or not, who the source was). Batch 2's data forms are the cases that matter:
 * `player_hurt_by_team` (`damage.source_entity` with `minecraft:team`), `player_killed_by_projectile`
 * (`killing_blow` with the tag `#minecraft:is_projectile`, `expected` true or false) and
 * `player_interacted_with_tagged` (`entity` with `minecraft:nbt` on the thing's `Tags`). Any other
 * test is said once ("only in Minecraft") and passes, never silently.
 *
 * Pure.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { nbtMatches } from '../commands/games-commands.js';
import { parseSnbt } from '../commands/vanilla.js';
import type { SimLog } from '../types.js';

/** Someone or something a condition looks at. */
export interface ConditionSubject {
  /** Its entity type (`minecraft:player`, `minecraft:interaction`). */
  readonly type: string;
  /** Its team's name, if on one. */
  readonly team?: string;
  /** Its entity data as `nbt=` reads it (a player's `Tags` included). */
  readonly data?: JsonObject;
}

/** How a hit was dealt. */
export interface Blow {
  /** Who dealt it (the shooter for an arrow). */
  readonly source: ConditionSubject;
  /** Whether it was a projectile (an arrow), so `#minecraft:is_projectile` holds. */
  readonly projectile: boolean;
}

/** The damage tag a projectile's damage carries. */
export const PROJECTILE_DAMAGE_TAG = '#minecraft:is_projectile';

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const bare = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** Whether a type value (an id, a `#` tag or a list) names `type`; a tag passes. */
function typeNames(value: Json, type: string): boolean {
  if (typeof value === 'string') return value.startsWith('#') || bare(value) === type;
  if (Array.isArray(value)) return value.some((one) => typeNames(one, type));
  return true;
}

/**
 * Whether an entity condition (a list of conditions, one `entity_properties` condition, or a bare
 * entity predicate in the 26.x map form) passes for `subject`.
 */
export function subjectMatches(
  condition: Json | undefined,
  subject: ConditionSubject,
  log: SimLog,
): boolean {
  if (condition === undefined) return true;
  if (Array.isArray(condition)) return condition.every((one) => subjectMatches(one, subject, log));
  if (!isRecord(condition)) return true;
  const kind = condition.condition ?? condition.type;
  const predicate =
    kind === 'minecraft:entity_properties' || kind === 'entity_properties'
      ? condition.predicate
      : condition;
  if (!isRecord(predicate)) return true;
  for (const [key, value] of Object.entries(predicate)) {
    const name = key.startsWith('minecraft:') ? key.slice('minecraft:'.length) : key;
    if (name === 'type' || name === 'entity_type') {
      if (!typeNames(value, subject.type)) return false;
    } else if (name === 'team') {
      if (typeof value === 'string' && value !== subject.team) return false;
    } else if (name === 'nbt') {
      const pattern = typeof value === 'string' ? parseSnbt(value) : value;
      if (!nbtMatches(subject.data ?? {}, pattern as Json)) return false;
    } else {
      log.onlyInMinecraft(`the entity test ${key} of an advancement (Try it passes it)`);
    }
  }
  return true;
}

/** Whether a damage type's tag tests pass: `#minecraft:is_projectile` is known, others pass. */
function tagsMatch(tags: Json | undefined, blow: Blow, log: SimLog): boolean {
  if (!Array.isArray(tags)) return true;
  for (const one of tags) {
    if (!isRecord(one)) continue;
    const expected = one.expected !== false && one.expected !== 'false';
    if (one.id === PROJECTILE_DAMAGE_TAG || one.id === 'minecraft:is_projectile') {
      if (blow.projectile !== expected) return false;
    } else {
      log.onlyInMinecraft(`the damage tag ${String(one.id)} of an advancement (Try it passes it)`);
    }
  }
  return true;
}

/** Whether a damage source predicate (`killing_blow`) passes for a blow. */
export function damageSourceMatches(source: Json | undefined, blow: Blow, log: SimLog): boolean {
  if (!isRecord(source)) return true;
  for (const [key, value] of Object.entries(source)) {
    if (key === 'tags') {
      if (!tagsMatch(value, blow, log)) return false;
    } else if (key === 'source_entity') {
      if (!subjectMatches(value, blow.source, log)) return false;
    } else if (key === 'direct_entity') {
      const direct = blow.projectile ? { type: 'minecraft:arrow' } : blow.source;
      if (!subjectMatches(value, direct, log)) return false;
    } else if (key === 'is_direct') {
      if (value === blow.projectile) return false;
    } else {
      log.onlyInMinecraft(`the damage test ${key} of an advancement (Try it passes it)`);
    }
  }
  return true;
}

/** Whether a damage predicate (`entity_hurt_player`'s and `player_hurt_entity`'s) passes. */
export function damageMatches(damage: Json | undefined, blow: Blow, log: SimLog): boolean {
  if (!isRecord(damage)) return true;
  for (const [key, value] of Object.entries(damage)) {
    if (key === 'type') {
      if (!damageSourceMatches(value, blow, log)) return false;
    } else if (key === 'source_entity' || key === 'direct_entity' || key === 'is_direct') {
      if (!damageSourceMatches({ [key]: value }, blow, log)) return false;
    } else if (key === 'blocked') {
      if (value === true) return false;
    } else {
      log.onlyInMinecraft(`the damage test ${key} of an advancement (Try it passes it)`);
    }
  }
  return true;
}
