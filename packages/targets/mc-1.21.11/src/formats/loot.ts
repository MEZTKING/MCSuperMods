/**
 * Loot tables, pools, entries and item modifiers (loot functions), between the current formats
 * and 1.21.11's. Since 26.3 a function names its kind in `type` (1.21.11: `function`), the
 * `functions` lists are one `modifier` (a function, an item modifier's id or a list of either)
 * and the `conditions` lists one `condition`; `reference` became an id, `tag` entries take
 * `items`, `set_loot_table` takes `loot_table_id`, and amounts are context providers. Shapes
 * read from the pinned vanilla-mcdoc build at 1.21.11 and at 26.3.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { bare, isObject, type Notes } from './json';
import {
  conditionsDown,
  conditionsUp,
  intRangeDown,
  intRangeUp,
  numberDown,
  numberUp,
} from './predicates';

/** Function fields that hold a number provider. */
const NUMBER_FIELDS = new Set(['count', 'damage', 'levels', 'amplifier']);

/** One loot function of 26.3 (an object with `type`, or an item modifier's id) in 1.21.11's form. */
export function functionDown(value: Json, notes: Notes): Json {
  if (typeof value === 'string') return { function: 'minecraft:reference', name: value };
  if (!isObject(value) || value.type === undefined) return value;
  const type = bare(value.type);
  const body: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'type') continue;
    if (key === 'condition') body.conditions = conditionsDown(inner, notes);
    else if (NUMBER_FIELDS.has(key)) body[key] = numberDown(inner, notes);
    else body[key] = inner;
  }
  switch (type) {
    case 'sequence':
      body.functions = modifierDown(body.functions ?? [], notes);
      if (body.conditions !== undefined) {
        notes.refuse('A condition on a whole sequence of item changes');
      }
      break;
    case 'filtered':
      for (const key of ['on_pass', 'on_fail']) {
        if (body[key] !== undefined) body[key] = modifierDown(body[key] as Json, notes);
      }
      break;
    case 'modify_contents':
      if (body.modifier !== undefined) body.modifier = modifierDown(body.modifier, notes);
      break;
    case 'set_contents':
      if (Array.isArray(body.entries))
        body.entries = body.entries.map((entry) => entryDown(entry, notes));
      break;
    case 'limit_count':
      if (body.limit !== undefined) body.limit = intRangeDown(body.limit, notes);
      break;
    case 'enchant_randomly':
    case 'enchant_with_levels':
      if (body.include_additional_cost_component !== undefined) {
        if (body.include_additional_cost_component === true) {
          notes.drop('The extra trade cost of an enchanted book');
        }
        delete body.include_additional_cost_component;
      }
      break;
    case 'set_instrument':
      if (Array.isArray(body.options)) {
        if (body.options.length !== 1) notes.refuse('A horn chosen from a list of sounds');
        body.options = body.options[0] as Json;
      }
      break;
    case 'exploration_map': {
      const destination =
        Array.isArray(body.destination) && body.destination.length === 1
          ? body.destination[0]
          : body.destination;
      if (destination !== undefined) {
        if (typeof destination !== 'string' || !destination.startsWith('#')) {
          notes.refuse('An explorer map to a structure rather than a tag of structures');
        }
        body.destination = (destination as string).slice(1);
      }
      break;
    }
    case 'set_loot_table':
      return notes.refuse('A container given a loot table by an item change');
    case 'set_random_dyes':
    case 'set_random_potion':
      return notes.refuse('Random dyes or potions on an item');
  }
  return { function: value.type, ...body };
}

/** One 1.21.11 loot function in the current form. */
export function functionUp(value: Json): Json {
  if (!isObject(value) || value.function === undefined) return value;
  const type = bare(value.function);
  if (type === 'reference') return value.name ?? '';
  const body: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'function') continue;
    if (key === 'conditions') body.condition = conditionsUp(inner);
    else if (NUMBER_FIELDS.has(key)) body[key] = numberUp(inner);
    else body[key] = inner;
  }
  switch (type) {
    case 'sequence':
      body.functions = modifierUp(body.functions ?? []);
      break;
    case 'filtered':
      for (const key of ['on_pass', 'on_fail']) {
        if (body[key] !== undefined) body[key] = modifierUp(body[key] as Json);
      }
      break;
    case 'modify_contents':
      if (body.modifier !== undefined) body.modifier = modifierUp(body.modifier);
      break;
    case 'set_contents':
      if (Array.isArray(body.entries)) body.entries = body.entries.map(entryUp);
      break;
    case 'limit_count':
      if (body.limit !== undefined) {
        const limit = intRangeUp(body.limit);
        body.limit = typeof limit === 'number' ? { min: limit, max: limit } : limit;
      }
      break;
    case 'exploration_map':
      if (typeof body.destination === 'string') body.destination = `#${body.destination}`;
      break;
  }
  return { type: value.function, ...body };
}

/** 26.3's `modifier` (a function, an id or a list of either) as 1.21.11's `functions` list. */
export function modifierDown(value: Json, notes: Notes): Json[] {
  return (Array.isArray(value) ? value : [value]).map((item) => functionDown(item, notes));
}

/** 1.21.11's `functions` list as 26.3's `modifier`: the only one, or the list. */
export function modifierUp(value: Json): Json {
  const list = (Array.isArray(value) ? value : [value]).map(functionUp);
  return list.length === 1 ? (list[0] as Json) : list;
}

/** The `condition` and `modifier` fields shared by pools, entries and tables, in 1.21.11's names. */
function sharedDown(value: JsonObject, notes: Notes): JsonObject {
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'condition') out.conditions = conditionsDown(inner, notes);
    else if (key === 'modifier') out.functions = modifierDown(inner, notes);
    else out[key] = inner;
  }
  return out;
}

/** The `conditions` and `functions` fields of 1.21.11 in the current names. */
function sharedUp(value: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'conditions') out.condition = conditionsUp(inner);
    else if (key === 'functions') out.modifier = modifierUp(inner);
    else out[key] = inner;
  }
  return out;
}

/** One pool entry in 1.21.11's form. */
export function entryDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out = sharedDown(value, notes);
  const type = bare(out.type);
  if (Array.isArray(out.children))
    out.children = out.children.map((child) => entryDown(child, notes));
  if (type === 'tag' && out.items !== undefined) {
    const items = Array.isArray(out.items) && out.items.length === 1 ? out.items[0] : out.items;
    if (typeof items !== 'string' || !items.startsWith('#')) {
      return notes.refuse('A loot entry of a list of items rather than one tag');
    }
    const { items: _items, ...rest } = out;
    return { ...rest, name: items.slice(1), expand: out.expand ?? false };
  }
  if (type === 'loot_table') {
    if (out.expand !== undefined) {
      if (out.expand === true) notes.refuse('A loot table entry that rolls each table on its own');
      delete out.expand;
    }
    if (Array.isArray(out.value)) {
      if (out.value.length !== 1) notes.refuse('A loot entry of several loot tables');
      out.value = out.value[0] as Json;
    }
    if (isObject(out.value)) out.value = lootTableDown(out.value, notes);
  }
  if (
    type === 'slots' &&
    Array.isArray(out.slot_source) &&
    out.slot_source.some((item) => typeof item === 'string')
  ) {
    notes.refuse('A slot source given by its id');
  }
  return out;
}

/** One 1.21.11 pool entry in the current form. */
export function entryUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out = sharedUp(value);
  const type = bare(out.type);
  if (Array.isArray(out.children)) out.children = out.children.map(entryUp);
  if (type === 'tag' && typeof out.name === 'string') {
    const { name, ...rest } = out;
    return { ...rest, items: `#${name}` };
  }
  if (type === 'loot_table' && isObject(out.value)) out.value = lootTableUp(out.value);
  return out;
}

/** One pool in 1.21.11's form. */
export function poolDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out = sharedDown(value, notes);
  if (out.rolls !== undefined) out.rolls = numberDown(out.rolls, notes);
  if (out.bonus_rolls !== undefined) out.bonus_rolls = numberDown(out.bonus_rolls, notes);
  if (Array.isArray(out.entries)) out.entries = out.entries.map((entry) => entryDown(entry, notes));
  return out;
}

/** One 1.21.11 pool in the current form. */
export function poolUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out = sharedUp(value);
  if (out.rolls !== undefined) out.rolls = numberUp(out.rolls);
  if (out.bonus_rolls !== undefined) out.bonus_rolls = numberUp(out.bonus_rolls);
  if (Array.isArray(out.entries)) out.entries = out.entries.map(entryUp);
  return out;
}

/** A loot table in 1.21.11's form. */
export function lootTableDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out = sharedDown(value, notes);
  if (Array.isArray(out.pools)) out.pools = out.pools.map((pool) => poolDown(pool, notes));
  return out;
}

/** A 1.21.11 loot table in the current form. */
export function lootTableUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out = sharedUp(value);
  if (Array.isArray(out.pools)) out.pools = out.pools.map(poolUp);
  return out;
}

/** An item modifier file in 1.21.11's form: one function or a list of them. */
export function itemModifierDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => functionDown(item, notes));
  return functionDown(value, notes);
}

/** A 1.21.11 item modifier file in the current form. */
export function itemModifierUp(value: Json): Json {
  return Array.isArray(value) ? value.map(functionUp) : functionUp(value);
}
