/**
 * Loot conditions (predicates), entity predicates and number providers, between the current
 * formats and 1.21.11's. Since 26.3 a condition names its kind in `type` (1.21.11: `condition`),
 * a list of conditions is one `condition` that may be a predicate's id, `reference`,
 * `block_state_property` and `value_check` became strings, `match_block` and
 * `int_value_check`, number providers became context providers, and since 26.2 an entity
 * predicate is a map of sub-predicates (1.21.11: fixed fields). Shapes read from the pinned
 * vanilla-mcdoc build at 1.21.11 and at 26.3.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { bare, isObject, mapList, type Notes, namespaced, without } from './json';

// Number providers --------------------------------------------------------------------------

/** The number provider types both formats share (1.21.11's legacy providers). */
const SHARED_NUMBERS = new Set([
  'constant',
  'uniform',
  'binomial',
  'score',
  'storage',
  'enchantment_level',
]);

/**
 * A number (an int or float provider of 26.x) in 1.21.11's legacy provider form. A plain
 * number, `constant`, `uniform`, `binomial`, `score`, `storage` and `enchantment_level` come
 * (a `fallback` is left out); anything else cannot.
 */
export function numberDown(
  value: Json,
  notes: Notes,
  what = 'A number made of other numbers',
): Json {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' || !isObject(value)) return notes.refuse(what);
  const type = bare(value.type ?? 'uniform');
  if (!SHARED_NUMBERS.has(type)) return notes.refuse(what);
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'fallback') {
      notes.drop('The fallback number of a score or storage number');
      continue;
    }
    out[key] = ['min', 'max', 'n', 'p'].includes(key) ? numberDown(inner, notes, what) : inner;
  }
  return out;
}

/** A 1.21.11 legacy number provider in the current form (a type is always written). */
export function numberUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  if (value.type === undefined) out.type = 'minecraft:uniform';
  for (const [key, inner] of Object.entries(value)) {
    out[key] = ['min', 'max', 'n', 'p'].includes(key) ? numberUp(inner) : inner;
  }
  return out;
}

/** An int range (`{min, max}` or one number) in 1.21.11's form. */
export function intRangeDown(value: Json, notes: Notes): Json {
  if (typeof value === 'number') return value;
  if (isObject(value) && value.type === undefined) {
    const out: JsonObject = {};
    for (const [key, inner] of Object.entries(value)) out[key] = numberDown(inner, notes);
    return out;
  }
  // An exact value written as a provider: the range from it to itself.
  const exact = numberDown(value, notes);
  return { min: exact, max: exact };
}

/** A 1.21.11 int range in the current form. */
export function intRangeUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) out[key] = numberUp(inner);
  return out;
}

// Entity predicates --------------------------------------------------------------------------

/** Sub-predicates of 26.2 and later whose 1.21.11 field has the same name and shape. */
const SAME_FIELDS = new Set([
  'team',
  'nbt',
  'location',
  'distance',
  'flags',
  'equipment',
  'stepping_on',
  'effects',
  'slots',
  'movement',
  'periodic_tick',
  'movement_affected_by',
  'components',
  'predicates',
]);
/** Sub-predicates that hold another entity predicate. */
const NESTED = new Set(['vehicle', 'passenger', 'targeted_entity']);

/** An entity predicate of 26.2 and later (a map of sub-predicates) in 1.21.11's fixed fields. */
export function entityPredicateDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [rawKey, inner] of Object.entries(value)) {
    const key = bare(rawKey);
    if (SAME_FIELDS.has(key)) out[key] = inner;
    else if (NESTED.has(key)) out[key] = entityPredicateDown(inner, notes);
    else if (key === 'entity_type') out.type = typeOf(inner, out.type, notes);
    else if (key === 'entity_tags') out.type = tagOf(inner, out.type, notes);
    else if (key.startsWith('type_specific/')) {
      const body = isObject(inner) ? inner : {};
      const specific: JsonObject = {
        type: namespaced(key.slice('type_specific/'.length)),
        ...body,
      };
      if (specific.type === 'minecraft:player' && isObject(body.looking_at)) {
        specific.looking_at = entityPredicateDown(body.looking_at, notes);
      }
      if (specific.type === 'minecraft:lightning' && isObject(body.entity_struck)) {
        specific.entity_struck = entityPredicateDown(body.entity_struck, notes);
      }
      if (specific.type === 'minecraft:cube_mob') specific.type = 'minecraft:slime';
      out.type_specific = specific;
    } else {
      // A field written in 1.21.11's own form already (`type`, `type_specific`) stays.
      if (key === 'type' || key === 'type_specific') out[key] = inner;
      else notes.refuse(`The entity test "${key}"`);
    }
  }
  return out;
}

/** The `type` field of an old entity predicate from 26.x's `entity_type` sub-predicate. */
function typeOf(value: Json, already: Json | undefined, notes: Notes): Json {
  if (already !== undefined) return notes.refuse('An entity test on both kinds and tags');
  if (Array.isArray(value)) {
    if (value.length === 1) return value[0] as Json;
    return notes.refuse('An entity test on a list of kinds');
  }
  return value;
}

/** The `type` field of an old entity predicate from 26.x's `entity_tags` sub-predicate. */
function tagOf(value: Json, already: Json | undefined, notes: Notes): Json {
  const anyOf = isObject(value) ? value.any_of : undefined;
  const allOf = isObject(value) ? value.all_of : undefined;
  const only =
    Array.isArray(anyOf) &&
    anyOf.length === 1 &&
    (allOf === undefined || (Array.isArray(allOf) && allOf.length === 0))
      ? anyOf[0]
      : Array.isArray(allOf) && allOf.length === 1 && anyOf === undefined
        ? allOf[0]
        : undefined;
  if (
    typeof only !== 'string' ||
    already !== undefined ||
    (isObject(value) && value.none_of !== undefined)
  ) {
    return notes.refuse('An entity test on several tags');
  }
  return only.startsWith('#') ? only : `#${only}`;
}

/** A 1.21.11 entity predicate in the map form of 26.2 and later. */
export function entityPredicateUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'type') {
      const tag = typeof inner === 'string' && inner.startsWith('#') ? inner.slice(1) : undefined;
      if (tag === undefined) out['minecraft:entity_type'] = inner;
      else out['minecraft:entity_tags'] = { any_of: [tag] };
    } else if (key === 'type_specific' && isObject(inner)) {
      let kind = bare(inner.type);
      if (kind === 'slime') kind = 'cube_mob';
      const body = without(inner, 'type');
      if (isObject(body.looking_at)) body.looking_at = entityPredicateUp(body.looking_at);
      if (isObject(body.entity_struck)) body.entity_struck = entityPredicateUp(body.entity_struck);
      out[`minecraft:type_specific/${kind}`] = body;
    } else if (NESTED.has(key)) out[`minecraft:${key}`] = entityPredicateUp(inner);
    else out[`minecraft:${key}`] = inner;
  }
  return out;
}

/** A damage source predicate's entity predicates and tags in 1.21.11's form. */
export function damageSourceDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  for (const key of ['source_entity', 'direct_entity']) {
    if (out[key] !== undefined) out[key] = entityPredicateDown(out[key] as Json, notes);
  }
  if (Array.isArray(out.tags)) {
    out.tags = out.tags.map((tag) => {
      if (!isObject(tag)) return tag;
      const id = Array.isArray(tag.id) && tag.id.length === 1 ? tag.id[0] : tag.id;
      if (typeof id !== 'string' || !id.startsWith('#')) {
        return notes.refuse('A damage test on damage kinds rather than one tag');
      }
      return { ...tag, id: id.slice(1) };
    });
  }
  return out;
}

/** A 1.21.11 damage source predicate in the current form. */
export function damageSourceUp(value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  for (const key of ['source_entity', 'direct_entity']) {
    if (out[key] !== undefined) out[key] = entityPredicateUp(out[key] as Json);
  }
  if (Array.isArray(out.tags)) {
    out.tags = out.tags.map((tag) =>
      isObject(tag) && typeof tag.id === 'string' ? { ...tag, id: `#${tag.id}` } : tag,
    );
  }
  return out;
}

// Vanilla predicates 26.x added -------------------------------------------------------------

/**
 * The predicate files of 26.x's own data pack (`data/minecraft/predicate/`) that 1.21.11's data
 * pack has not got (it has no `predicate` folder at all), each as the condition 1.21.11's own
 * tables write inline in their place (its leaves, vine and glow lichen tables test shears and
 * Silk Touch with `match_tool`). Read from the two versions' data files on 2026-12-16 (B1383b).
 * A reference to one of them comes down as that condition and goes back up as the reference.
 */
const VANILLA_PREDICATES: Readonly<Record<string, JsonObject>> = {
  'minecraft:tool/can_shear': {
    condition: 'minecraft:match_tool',
    predicate: { items: 'minecraft:shears' },
  },
  'minecraft:tool/can_silk_touch': {
    condition: 'minecraft:match_tool',
    predicate: {
      predicates: {
        'minecraft:enchantments': [{ enchantments: 'minecraft:silk_touch', levels: { min: 1 } }],
      },
    },
  },
  'minecraft:block/fast_cooking': {
    condition: 'minecraft:any_of',
    terms: [
      { condition: 'minecraft:block_state_property', block: 'minecraft:smoker' },
      { condition: 'minecraft:block_state_property', block: 'minecraft:blast_furnace' },
    ],
  },
};

/** A JSON value with its object keys sorted, for comparing shapes whatever their key order. */
function canonical(value: Json): string {
  const sort = (inner: Json): Json => {
    if (Array.isArray(inner)) return inner.map(sort);
    if (!isObject(inner)) return inner;
    const out: JsonObject = {};
    for (const key of Object.keys(inner).sort()) out[key] = sort(inner[key] as Json);
    return out;
  };
  return JSON.stringify(sort(value));
}

const VANILLA_PREDICATE_BY_SHAPE: ReadonlyMap<string, string> = new Map(
  Object.entries(VANILLA_PREDICATES).map(([id, condition]) => [canonical(condition), id]),
);

/** A predicate's id: the inline condition 1.21.11 writes for a vanilla one it lacks, else `reference`. */
function referenceDown(id: string): Json {
  const inline = VANILLA_PREDICATES[namespaced(id)];
  return inline === undefined
    ? { condition: 'minecraft:reference', name: id }
    : (structuredClone(inline) as Json);
}

// Loot conditions ---------------------------------------------------------------------------

/**
 * One loot condition of 26.3 (an object with `type`, or a predicate's id) as one 1.21.11
 * condition (an object with `condition`). A condition already in 1.21.11's form is unchanged.
 */
export function conditionDown(value: Json, notes: Notes): Json {
  if (typeof value === 'string') return referenceDown(value);
  if (Array.isArray(value))
    return {
      condition: 'minecraft:all_of',
      terms: value.map((term) => conditionDown(term, notes)),
    };
  if (!isObject(value) || value.type === undefined) return value;
  const type = bare(value.type);
  const body = without(value, 'type');
  switch (type) {
    case 'all_of':
    case 'any_of':
      body.terms = mapList(body.terms ?? [], (term) => conditionDown(term, notes));
      break;
    case 'inverted':
      if (body.term !== undefined) body.term = conditionDown(body.term, notes);
      break;
    case 'entity_properties':
      if (body.predicate !== undefined) body.predicate = entityPredicateDown(body.predicate, notes);
      break;
    case 'damage_source_properties':
      if (body.predicate !== undefined) body.predicate = damageSourceDown(body.predicate, notes);
      break;
    case 'random_chance':
      if (body.chance !== undefined) body.chance = numberDown(body.chance, notes);
      break;
    case 'entity_scores':
      if (isObject(body.scores)) {
        const scores: JsonObject = {};
        for (const [name, range] of Object.entries(body.scores))
          scores[name] = intRangeDown(range, notes);
        body.scores = scores;
      }
      break;
    case 'time_check': {
      const clock = body.clock;
      delete body.clock;
      if (clock !== undefined && bare(clock) !== 'overworld')
        notes.drop('The clock a time test reads');
      if (body.value !== undefined) body.value = intRangeDown(body.value, notes);
      break;
    }
    case 'match_block':
      return matchBlockDown(body, notes);
    case 'int_value_check':
      return {
        condition: 'minecraft:value_check',
        value: numberDown(body.value ?? 0, notes),
        range: intRangeDown(body.test ?? 0, notes),
      };
    case 'float_value_check':
      return notes.refuse('A test of a fractional number');
    case 'environment_attribute_check':
      return notes.refuse('A test of the surroundings (an environment attribute)');
  }
  return { condition: value.type, ...body };
}

/** 26.3's `match_block` as 1.21.11's `block_state_property`: one block and its state only. */
function matchBlockDown(body: JsonObject, notes: Notes): Json {
  const blocks =
    Array.isArray(body.blocks) && body.blocks.length === 1 ? body.blocks[0] : body.blocks;
  const extra = Object.keys(body).filter((key) => key !== 'blocks' && key !== 'state');
  if (typeof blocks !== 'string' || blocks.startsWith('#') || extra.length > 0) {
    return notes.refuse('A block test on several blocks, a tag or block data');
  }
  return {
    condition: 'minecraft:block_state_property',
    block: blocks,
    ...(body.state === undefined ? {} : { properties: body.state }),
  };
}

/** One 1.21.11 condition in the current form. */
export function conditionUp(value: Json): Json {
  if (!isObject(value) || value.condition === undefined) return value;
  const vanilla = VANILLA_PREDICATE_BY_SHAPE.get(canonical(value));
  if (vanilla !== undefined) return vanilla;
  const type = bare(value.condition);
  const body = without(value, 'condition');
  switch (type) {
    case 'reference':
      return body.name ?? '';
    case 'all_of':
    case 'any_of':
      body.terms = mapList(body.terms ?? [], conditionUp);
      break;
    case 'inverted':
      if (body.term !== undefined) {
        body.term = Array.isArray(body.term)
          ? { type: 'minecraft:all_of', terms: body.term.map(conditionUp) }
          : conditionUp(body.term);
      }
      break;
    case 'entity_properties':
      if (body.predicate !== undefined) body.predicate = entityPredicateUp(body.predicate);
      break;
    case 'damage_source_properties':
      if (body.predicate !== undefined) body.predicate = damageSourceUp(body.predicate);
      break;
    case 'random_chance':
      if (body.chance !== undefined) body.chance = numberUp(body.chance);
      break;
    case 'entity_scores':
      if (isObject(body.scores)) {
        const scores: JsonObject = {};
        for (const [name, range] of Object.entries(body.scores)) scores[name] = intRangeUp(range);
        body.scores = scores;
      }
      break;
    case 'time_check':
      if (body.value !== undefined) body.value = intRangeUp(body.value);
      return { type: 'minecraft:time_check', clock: 'minecraft:overworld', ...body };
    case 'block_state_property':
      return {
        type: 'minecraft:match_block',
        blocks: body.block ?? '',
        ...(body.properties === undefined ? {} : { state: body.properties }),
      };
    case 'value_check':
      return {
        type: 'minecraft:int_value_check',
        value: numberUp(body.value ?? 0),
        test: intRangeUp(body.range ?? 0),
      };
  }
  return { type: value.condition, ...body };
}

/** 26.3's one `condition` field (a condition or a predicate's id) as 1.21.11's `conditions` list. */
export function conditionsDown(value: Json, notes: Notes): Json[] {
  return [conditionDown(value, notes)];
}

/** 1.21.11's `conditions` list as 26.3's one `condition`: the only one, or all of them. */
export function conditionsUp(value: Json): Json {
  const list = Array.isArray(value) ? value.map(conditionUp) : [conditionUp(value)];
  return list.length === 1 ? (list[0] as Json) : { type: 'minecraft:all_of', terms: list };
}

/** A predicate file (`predicate/`) in 1.21.11's form. */
export function predicateFileDown(value: Json, notes: Notes): Json {
  return conditionDown(value, notes);
}

/** A 1.21.11 predicate file (one condition or a list of them) in the current form. */
export function predicateFileUp(value: Json): Json {
  return Array.isArray(value) ? conditionsUp(value) : conditionUp(value);
}
