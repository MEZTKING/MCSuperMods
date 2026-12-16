/**
 * Advancements between the current formats and 1.21.11's. Since 26.3 a trigger's entity and
 * location tests are one condition (1.21.11: a list of conditions, or an old entity
 * predicate), its block, recipe and loot table fields take lists (`blocks`, `recipes`,
 * `loot_tables`; 1.21.11: one id each), and a reward's loot tables may be one id. Shapes read
 * from the pinned vanilla-mcdoc build at 1.21.11 and at 26.3 (every trigger's fields).
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { bare, isObject, type Notes } from './json';
import {
  conditionDown,
  conditionUp,
  damageSourceDown,
  damageSourceUp,
  entityPredicateDown,
  entityPredicateUp,
} from './predicates';

/** Trigger fields that hold an entity test (26.3's `AdvancementEntityPredicate`). */
const ENTITY_FIELDS = new Set([
  'player',
  'parent',
  'partner',
  'child',
  'zombie',
  'villager',
  'source',
  'entity',
  'cause',
  'lightning',
  'bystander',
  'projectile',
]);

/** The one-id field 1.21.11 has in place of 26.3's `recipes`, by trigger. */
const RECIPE_FIELD: Readonly<Record<string, string>> = {
  recipe_unlocked: 'recipe',
  recipe_crafted: 'recipe_id',
  crafter_recipe_crafted: 'recipe_id',
};

/** One id from a field that may be a list of one. */
function single(value: Json, notes: Notes, what: string): string {
  const one = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (typeof one !== 'string' || one.startsWith('#')) return notes.refuse(what);
  return one;
}

/** An entity or location test of 26.3 (one condition) as 1.21.11's list of conditions. */
function testDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => conditionDown(item, notes));
  if (isObject(value) && value.type === undefined) return value;
  return [conditionDown(value, notes)];
}

/** A 1.21.11 entity or location test (a list of conditions) as one condition. */
function testUp(value: Json): Json {
  if (!Array.isArray(value)) return value;
  const list = value.map(conditionUp);
  return list.length === 1 ? (list[0] as Json) : { type: 'minecraft:all_of', terms: list };
}

/** Fields of a trigger's damage test that hold an entity predicate (B1398's spike). */
const DAMAGE_ENTITIES = ['source_entity', 'direct_entity'] as const;

/**
 * A trigger's damage test (`entity_hurt_player`, `player_hurt_entity`) in 1.21.11's form: its
 * damage kind test and its entity predicates (`source_entity`, the hurt's attacker, with a
 * team test there) in 1.21.11's fixed fields, which the game reads (B1398, B1377c).
 */
function damageDown(value: JsonObject, notes: Notes): JsonObject {
  const out: JsonObject = { ...value };
  if (out.type !== undefined) out.type = damageSourceDown(out.type, notes);
  for (const key of DAMAGE_ENTITIES) {
    if (out[key] !== undefined) out[key] = entityPredicateDown(out[key] as Json, notes);
  }
  return out;
}

/** A 1.21.11 trigger's damage test in the current form. */
function damageUp(value: JsonObject): JsonObject {
  const out: JsonObject = { ...value };
  if (out.type !== undefined) out.type = damageSourceUp(out.type);
  for (const key of DAMAGE_ENTITIES) {
    if (out[key] !== undefined) out[key] = entityPredicateUp(out[key] as Json);
  }
  return out;
}

/** One trigger's `conditions` in 1.21.11's form. */
function triggerConditionsDown(trigger: string, value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (ENTITY_FIELDS.has(key) || key === 'location') out[key] = testDown(inner, notes);
    else if (key === 'victims' && Array.isArray(inner))
      out[key] = inner.map((item) => testDown(item, notes));
    else if (key === 'killing_blow') out[key] = damageSourceDown(inner, notes);
    else if (key === 'damage' && isObject(inner)) out[key] = damageDown(inner, notes);
    else if (key === 'blocks')
      out.block = single(inner, notes, 'A block test on several blocks or a tag');
    else if (key === 'recipes' && RECIPE_FIELD[trigger] !== undefined) {
      out[RECIPE_FIELD[trigger] as string] = single(
        inner,
        notes,
        'A recipe test on several recipes',
      );
    } else if (key === 'loot_tables')
      out.loot_table = single(inner, notes, 'A test on several loot tables');
    else if (key === 'potion' && trigger === 'brewed_potion') {
      const potions = isObject(inner) ? inner.potions : inner;
      if (isObject(inner) && inner.effects !== undefined)
        notes.refuse('A brewed potion test on its effects');
      out.potion = single(potions ?? '', notes, 'A brewed potion test on several potions');
    } else out[key] = inner;
  }
  return out;
}

/** One 1.21.11 trigger's `conditions` in the current form. */
function triggerConditionsUp(trigger: string, value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  const recipeField = RECIPE_FIELD[trigger];
  for (const [key, inner] of Object.entries(value)) {
    if (ENTITY_FIELDS.has(key) || key === 'location') out[key] = testUp(inner);
    else if (key === 'victims' && Array.isArray(inner)) out[key] = inner.map(testUp);
    else if (key === 'killing_blow') out[key] = damageSourceUp(inner);
    else if (key === 'damage' && isObject(inner)) out[key] = damageUp(inner);
    else if (key === 'block') out.blocks = inner;
    else if (key === recipeField) out.recipes = inner;
    else if (key === 'loot_table') out.loot_tables = inner;
    else if (key === 'potion' && trigger === 'brewed_potion') out.potion = { potions: inner };
    else out[key] = inner;
  }
  return out;
}

/** An advancement file in 1.21.11's form. */
export function advancementDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  if (isObject(value.criteria)) {
    const criteria: JsonObject = {};
    for (const [name, criterion] of Object.entries(value.criteria)) {
      criteria[name] =
        isObject(criterion) && criterion.conditions !== undefined
          ? {
              ...criterion,
              conditions: triggerConditionsDown(
                bare(criterion.trigger),
                criterion.conditions,
                notes,
              ),
            }
          : criterion;
    }
    out.criteria = criteria;
  }
  if (isObject(value.rewards) && value.rewards.loot !== undefined) {
    const loot = value.rewards.loot;
    const list = Array.isArray(loot) ? loot : [loot];
    if (list.some((item) => typeof item !== 'string'))
      notes.refuse('A reward of a loot table written in place');
    out.rewards = { ...value.rewards, loot: list };
  }
  return out;
}

/** A 1.21.11 advancement file in the current form. */
export function advancementUp(value: Json): Json {
  if (!isObject(value) || !isObject(value.criteria)) return value;
  const criteria: JsonObject = {};
  for (const [name, criterion] of Object.entries(value.criteria)) {
    criteria[name] =
      isObject(criterion) && criterion.conditions !== undefined
        ? {
            ...criterion,
            conditions: triggerConditionsUp(bare(criterion.trigger), criterion.conditions),
          }
        : criterion;
  }
  return { ...value, criteria };
}
