/**
 * World generation files between the current formats and 1.21.11's. Since 26.1 to 26.3 a
 * configured feature or carver holds its settings beside `type` (1.21.11: inside `config`), a
 * block state is an id or `{id, properties}` (1.21.11: `{Name, Properties}`), block state
 * providers dropped their `_provider` names, noises are `base_octave` and modifiers (1.21.11:
 * `firstOctave` and `amplitudes`), density functions take `input`, `left` and `right`
 * (1.21.11: `argument`, `argument1`, `argument2`), noise settings moved the aquifer into its own
 * object and lost the ore veins, and a biome's mob spawns became an environment attribute.
 * Shapes read from the pinned vanilla-mcdoc build at 1.21.11 and at 26.3.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { bare, isObject, type Notes, without } from './json';

// Block states and providers ---------------------------------------------------------------

/** Vanilla's soil chooser under a tree's trunk on 26.x, by id. */
const SOIL_BENEATH_TREE = 'soil_beneath_tree';
/** A block state in 1.21.11's `{Name, Properties}` form. */
export function blockStateDown(value: Json): Json {
  if (typeof value === 'string') return { Name: value };
  if (isObject(value) && typeof value.id === 'string' && value.Name === undefined) {
    return value.properties === undefined
      ? { Name: value.id }
      : { Name: value.id, Properties: value.properties };
  }
  return value;
}

/** A 1.21.11 block state in the current form: the id alone when it has no properties. */
export function blockStateUp(value: Json): Json {
  if (!isObject(value) || typeof value.Name !== 'string') return value;
  return value.Properties === undefined
    ? value.Name
    : { id: value.Name, properties: value.Properties };
}

/** Fields of a block state. */
const STATE_KEYS = new Set([
  'state',
  'default_block',
  'default_fluid',
  'result_state',
  'base_block',
  'pointed_block',
  'default_state',
  'output_state',
  'block_state',
]);
/** Fields of a list of block states. */
const STATE_LISTS = new Set(['states', 'low_states', 'high_states']);
/** Fields of a block state provider. */
const PROVIDER_KEYS = new Set([
  'trunk_provider',
  'foliage_provider',
  'below_trunk_provider',
  'dirt_provider',
  'state_provider',
  'cap_provider',
  'stem_provider',
  'block_provider',
  'provider',
  'block_state_provider',
  'ground_state',
  'to_place',
  'root_state_provider',
  'hanging_root_state_provider',
]);

/** 26.3's provider names and 1.21.11's, for the providers whose fields kept their meaning. */
const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  simple: 'simple_state_provider',
  weighted: 'weighted_state_provider',
  noise: 'noise_provider',
  dual_noise: 'dual_noise_provider',
  noise_threshold: 'noise_threshold_provider',
  rotated: 'rotated_block_provider',
  randomized_int: 'randomized_int_state_provider',
};
const PROVIDER_NAMES_UP: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(PROVIDER_NAMES).map(([to, from]) => [from, to]),
);

/** A block state provider in 1.21.11's form. */
export function providerDown(value: Json, notes: Notes): Json {
  if (typeof value === 'string') return notes.refuse('A block chooser given by its id');
  if (!isObject(value)) return value;
  if (value.type === undefined)
    return { type: 'minecraft:simple_state_provider', state: blockStateDown(value) };
  const type = bare(value.type);
  const renamed = PROVIDER_NAMES[type];
  if (renamed === undefined) {
    if (type.endsWith('_provider')) return value;
    return notes.refuse(`The block chooser "${type}"`);
  }
  const body = without(value, 'type');
  const out: JsonObject = { type: `minecraft:${renamed}` };
  for (const [key, inner] of Object.entries(body)) {
    if (key === 'noise' || key === 'slow_noise') out[key] = noiseDown(inner, notes);
    else if (key === 'source') out[key] = providerDown(inner, notes);
    else if (key === 'entries' && Array.isArray(inner)) {
      out[key] = inner.map((entry) =>
        isObject(entry) ? { ...entry, data: blockStateDown(entry.data ?? null) } : entry,
      );
    } else if (STATE_LISTS.has(key) && Array.isArray(inner)) out[key] = inner.map(blockStateDown);
    else if (key === 'direction') {
      if (inner !== 'up') notes.drop('The direction a turned block faces');
    } else if (type === 'rotated' && key === 'state') {
      out.state =
        isObject(inner) && inner.type !== undefined
          ? bare(inner.type) === 'simple'
            ? blockStateDown(inner.state ?? null)
            : notes.refuse('A turned block chosen by another chooser')
          : blockStateDown(inner);
    } else if (STATE_KEYS.has(key)) out[key] = blockStateDown(inner);
    else out[key] = inner;
  }
  return out;
}

/** A 1.21.11 block state provider in the current form. */
export function providerUp(value: Json): Json {
  if (!isObject(value) || value.type === undefined) return value;
  const renamed = PROVIDER_NAMES_UP[bare(value.type)];
  if (renamed === undefined) return value;
  const out: JsonObject = { type: `minecraft:${renamed}` };
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'type') continue;
    if (key === 'noise' || key === 'slow_noise') out[key] = noiseUp(inner);
    else if (key === 'source') out[key] = providerUp(inner);
    else if (key === 'entries' && Array.isArray(inner)) {
      out[key] = inner.map((entry) =>
        isObject(entry) ? { ...entry, data: blockStateUp(entry.data ?? null) } : entry,
      );
    } else if (STATE_LISTS.has(key) && Array.isArray(inner)) out[key] = inner.map(blockStateUp);
    else if (STATE_KEYS.has(key)) out[key] = blockStateUp(inner);
    else out[key] = inner;
  }
  return out;
}

// Noises ------------------------------------------------------------------------------------

/** A noise (a `worldgen/noise` file, or inline) in 1.21.11's `firstOctave` and `amplitudes`. */
export function noiseDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.base_octave === undefined) return value;
  const count = typeof value.octave_count === 'number' ? value.octave_count : 1;
  const base = typeof value.base_amplitude === 'number' ? value.base_amplitude : 1;
  const modifiers =
    Array.isArray(value.amplitude_modifiers) && value.amplitude_modifiers.length > 0
      ? value.amplitude_modifiers
      : Array.from({ length: count }, () => 1);
  if (value.normalize !== 'legacy' || base !== 1) {
    notes.drop('How a noise is scaled in newer versions (1.21.11 scales it the older way)');
  }
  return { firstOctave: value.base_octave, amplitudes: modifiers };
}

/** A 1.21.11 noise in the current form, scaled the older way (`normalize: "legacy"`). */
export function noiseUp(value: Json): Json {
  if (!isObject(value) || value.firstOctave === undefined) return value;
  const amplitudes = Array.isArray(value.amplitudes) ? value.amplitudes : [];
  return {
    base_octave: value.firstOctave,
    octave_count: Math.max(1, amplitudes.length),
    normalize: 'legacy',
    amplitude_modifiers: amplitudes,
  };
}

// Density functions -------------------------------------------------------------------------

/** Density functions of one input: 26.3 `input`, 1.21.11 `argument`. */
const ONE_INPUT = new Set([
  'abs',
  'blend_density',
  'cube',
  'half_negative',
  'quarter_negative',
  'slide',
  'square',
  'squeeze',
  'interpolated',
]);
/** Density functions of two inputs: 26.3 `left` and `right`, 1.21.11 `argument1`, `argument2`. */
const TWO_INPUTS = new Set(['add', 'mul', 'min', 'max']);
/** Density functions with the same fields in both. */
const SAME = new Set([
  'blend_alpha',
  'blend_offset',
  'beardifier',
  'old_blended_noise',
  'end_islands',
  'spline',
  'range_choice',
  'clamp',
]);

const df = (type: string, body: JsonObject): JsonObject => ({ type: `minecraft:${type}`, ...body });

/** A density function (an id, a number or an object) in 1.21.11's form. */
export function densityDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.type === undefined) return value;
  const type = bare(value.type);
  const down = (inner: Json | undefined): Json => densityDown(inner ?? 0, notes);
  if (ONE_INPUT.has(type)) {
    if (value.argument !== undefined) return value;
    return df(type, { argument: down(value.input) });
  }
  if (TWO_INPUTS.has(type)) {
    if (value.argument1 !== undefined) return value;
    return df(type, { argument1: down(value.left), argument2: down(value.right) });
  }
  switch (type) {
    case 'constant':
      return value.argument !== undefined ? value : df('constant', { argument: value.value ?? 0 });
    case 'cache':
      return df('cache_once', { argument: down(value.input) });
    case 'shift':
    case 'shift_a':
    case 'shift_b':
      return value.argument !== undefined ? value : df(type, { argument: value.noise ?? '' });
    case 'noise':
      if (value.shift_x === undefined && value.shift_y === undefined && value.shift_z === undefined)
        return value;
      return df('shifted_noise', {
        noise: value.noise ?? '',
        xz_scale: value.xz_scale ?? 1,
        y_scale: value.y_scale ?? 1,
        shift_x: down(value.shift_x),
        shift_y: down(value.shift_y),
        shift_z: down(value.shift_z),
      });
    case 'sub':
      return df('add', {
        argument1: down(value.left),
        argument2: df('mul', { argument1: -1, argument2: down(value.right) }),
      });
    case 'negate':
      return df('mul', { argument1: -1, argument2: down(value.input) });
    case 'reciprocal':
      return df('invert', { argument: down(value.input) });
    case 'gradient': {
      const tiling = value.tiling === undefined ? 'clamp_to_edge' : bare(value.tiling);
      if (
        bare(value.axis) !== 'y' ||
        tiling !== 'clamp_to_edge' ||
        typeof value.from_coordinate !== 'number' ||
        typeof value.to_coordinate !== 'number'
      ) {
        return notes.refuse('A slope along an axis other than up, or repeating');
      }
      return df('y_clamped_gradient', {
        from_y: value.from_coordinate,
        to_y: value.to_coordinate,
        from_value: value.from_value ?? 0,
        to_value: value.to_value ?? 0,
      });
    }
    case 'clamp':
      return { ...value, input: down(value.input) };
    case 'range_choice':
      return {
        ...value,
        input: down(value.input),
        when_in_range: down(value.when_in_range),
        when_out_of_range: down(value.when_out_of_range),
      };
    case 'spline':
      return { ...value, spline: splineDown(value.spline ?? 0, notes) };
    case 'find_top_surface':
      // The same fields on 1.21.11 (its own overworld's preliminary surface level); the
      // functions inside are converted.
      return { ...value, density: down(value.density), upper_bound: down(value.upper_bound) };
  }
  if (
    SAME.has(type) ||
    type.startsWith('cache_') ||
    [
      'flat_cache',
      'invert',
      'shifted_noise',
      'weird_scaled_sampler',
      'y_clamped_gradient',
    ].includes(type)
  ) {
    return value;
  }
  return notes.refuse(`The density function "${type}"`);
}

/** A spline's coordinate and nested values in 1.21.11's form. */
function splineDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  if (value.coordinate !== undefined) out.coordinate = densityDown(value.coordinate, notes);
  if (Array.isArray(value.points)) {
    out.points = value.points.map((point) =>
      isObject(point) && point.value !== undefined
        ? { ...point, value: splineDown(point.value, notes) }
        : point,
    );
  }
  return out;
}

/** A 1.21.11 density function in the current form. */
export function densityUp(value: Json): Json {
  if (!isObject(value) || value.type === undefined) return value;
  const type = bare(value.type);
  const up = (inner: Json | undefined): Json => densityUp(inner ?? 0);
  if (ONE_INPUT.has(type)) {
    const body: JsonObject = { input: up(value.argument) };
    if (type === 'interpolated') Object.assign(body, { cell_size_xz: 4, cell_size_y: 8 });
    return df(type, body);
  }
  if (TWO_INPUTS.has(type))
    return df(type, { left: up(value.argument1), right: up(value.argument2) });
  switch (type) {
    case 'constant':
      return df('constant', { value: value.argument ?? 0 });
    case 'cache_once':
    case 'cache_2d':
    case 'flat_cache':
    case 'cache_all_in_cell':
      return df('cache', { input: up(value.argument) });
    case 'shift':
    case 'shift_a':
    case 'shift_b':
      return df(type, { noise: value.argument ?? '' });
    case 'shifted_noise':
      return df('noise', {
        ...without(value, 'type'),
        shift_x: up(value.shift_x),
        shift_y: up(value.shift_y),
        shift_z: up(value.shift_z),
      });
    case 'invert':
      return df('reciprocal', { input: up(value.argument) });
    case 'y_clamped_gradient':
      return df('gradient', {
        axis: 'y',
        from_coordinate: value.from_y ?? 0,
        to_coordinate: value.to_y ?? 0,
        from_value: value.from_value ?? 0,
        to_value: value.to_value ?? 0,
      });
    case 'clamp':
      return { ...value, input: up(value.input) };
    case 'range_choice':
      return {
        ...value,
        input: up(value.input),
        when_in_range: up(value.when_in_range),
        when_out_of_range: up(value.when_out_of_range),
      };
    case 'find_top_surface':
      return { ...value, density: up(value.density), upper_bound: up(value.upper_bound) };
  }
  return value;
}

// Features, placed features and carvers -----------------------------------------------------

/** Feature types of 26.x that 1.21.11 does not have. */
const NEW_FEATURES = new Set([
  'block_blob',
  'end_podium',
  'overlay',
  'projected_random_patchy_square',
  'random_neighbor_spread',
  'sequence',
  'single_block_pillar',
  'speleothem',
  'speleothem_cluster',
  'spike',
  'stepped_column_cluster',
  'template',
  'weighted_random_selector',
]);
/** Fields that hold a feature or a placed feature, written in place or by id. */
const FEATURE_KEYS = new Set([
  'feature',
  'default',
  'feature_true',
  'feature_false',
  'vegetation_feature',
]);
/** 26.x-only feature fields 1.21.11 has no counterpart for, left out with a sentence. */
const NEW_FIELDS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  huge_brown_mushroom: { can_place_on: 'Where a huge mushroom may grow' },
  huge_red_mushroom: { can_place_on: 'Where a huge mushroom may grow' },
  lake: {
    can_place_feature: 'Where a lake may be placed',
    can_replace_with_air_or_fluid: 'What a lake may replace',
    can_replace_with_barrier: 'What a lake may replace',
  },
  large_dripstone: { replaceable_blocks: 'What large dripstone may replace' },
  root_system: {
    level_test_distance: 'How level the ground under a rooted tree must be',
    max_level_deviation: 'How level the ground under a rooted tree must be',
  },
  coral_claw: { feature: 'The feature a coral grows from' },
  coral_tree: { feature: 'The feature a coral grows from' },
};

/** Throws when a height is measured from the sea level, which 1.21.11 cannot. */
function noSeaLevel(value: Json, notes: Notes): void {
  if (Array.isArray(value)) for (const item of value) noSeaLevel(item, notes);
  else if (isObject(value)) {
    if (value.relative_to_sea_level !== undefined)
      notes.refuse('A height measured from the sea level');
    for (const inner of Object.values(value)) noSeaLevel(inner, notes);
  }
}

/** A configuration's fields converted: block states, providers, nested features. */
function settingsDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => settingsDown(item, notes));
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (PROVIDER_KEYS.has(key)) out[key] = providerDown(inner, notes);
    else if (STATE_KEYS.has(key)) out[key] = blockStateDown(inner);
    else if (STATE_LISTS.has(key) && Array.isArray(inner)) out[key] = inner.map(blockStateDown);
    else if (FEATURE_KEYS.has(key)) out[key] = featureRefDown(inner, notes);
    else if (key === 'features') {
      out[key] = Array.isArray(inner)
        ? inner.map((item) =>
            isObject(item) && item.chance !== undefined
              ? { ...item, feature: featureRefDown(item.feature ?? '', notes) }
              : featureRefDown(item, notes),
          )
        : featureRefDown(inner, notes);
    } else out[key] = settingsDown(inner, notes);
  }
  return out;
}

/** A field that names a feature or a placed feature, by id or written in place. */
function featureRefDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  if (value.placement !== undefined) return placedFeatureDown(value, notes);
  if (value.type !== undefined) return featureDown(value, notes);
  return value;
}

/** One list of replaceable blocks as 1.21.11's one block or tag. */
function oneBlock(value: Json, notes: Notes): Json {
  if (!Array.isArray(value)) return value;
  if (value.length === 1) return value[0] as Json;
  return notes.refuse('A list of blocks where 1.21.11 takes one block or tag');
}

/** A configured feature (`worldgen/feature`) in 1.21.11's form, its settings inside `config`. */
export function featureDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.type === undefined) return value;
  if (
    value.config !== undefined &&
    Object.keys(value).every((key) => key === 'type' || key === 'config')
  )
    return value;
  noSeaLevel(value, notes);
  const type = bare(value.type);
  if (NEW_FEATURES.has(type)) return notes.refuse(`The feature "${type}"`);
  if (type === 'sculk_patch') return notes.refuse('A sculk patch in the newer settings');
  let body = without(value, 'type');
  for (const [key, sentence] of Object.entries(NEW_FIELDS[type] ?? {})) {
    if (body[key] !== undefined) {
      notes.drop(sentence);
      body = without(body, key);
    }
  }
  if (type === 'lake') {
    for (const key of ['fluid', 'barrier'])
      if (body[key] !== undefined) body[key] = providerDown(body[key] as Json, notes);
  }
  if (['root_system', 'vegetation_patch', 'waterlogged_vegetation_patch'].includes(type)) {
    for (const key of ['root_replaceable', 'replaceable'])
      if (body[key] !== undefined) body[key] = oneBlock(body[key] as Json, notes);
  }
  if ((type === 'disk' || type === 'ice_patch') && body.state_provider !== undefined) {
    body.state_provider = ruleBasedDown(body.state_provider, notes);
  }
  // Vanilla's soil chooser by id (26.x's `block_state_provider` registry) is what 1.21.11's
  // trees do with dirt and `force_dirt` off: dirt under the trunk unless the block is soil.
  const soil = type === 'tree' && bare(body.below_trunk_provider) === SOIL_BENEATH_TREE;
  if (soil) delete body.below_trunk_provider;
  const config = settingsDown(body, notes) as JsonObject;
  if (soil) {
    config.dirt_provider = {
      type: 'minecraft:simple_state_provider',
      state: { Name: 'minecraft:dirt' },
    };
    config.force_dirt = false;
  } else if (type === 'tree' && config.below_trunk_provider !== undefined) {
    config.dirt_provider = config.below_trunk_provider;
    delete config.below_trunk_provider;
  }
  return { type: value.type, config };
}

/** Disk and ice patch take a rule-based chooser: a plain one becomes its fallback. */
function ruleBasedDown(value: Json, notes: Notes): Json {
  if (isObject(value) && bare(value.type) === 'rule_based') {
    const rules = Array.isArray(value.rules) ? value.rules : [];
    return {
      ...(value.fallback === undefined ? {} : { fallback: providerDown(value.fallback, notes) }),
      rules: rules.map((rule) =>
        isObject(rule)
          ? // biome-ignore lint/suspicious/noThenProperty: the game's own key
            { ...rule, then: providerDown(rule.then ?? null, notes) }
          : rule,
      ),
    };
  }
  if (isObject(value) && value.rules !== undefined && value.type === undefined) return value;
  return { fallback: value, rules: [] };
}

/** A placement modifier in 1.21.11's form. */
/** Int providers 1.21.11 has (it has no `trapezoid` int provider). */
function intProviderDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.type);
  if (type === 'trapezoid') return notes.refuse('A spread of the newer kind "trapezoid"');
  if (type === 'clamped' && value.source !== undefined) {
    return { ...value, source: intProviderDown(value.source, notes) };
  }
  if (type === 'weighted_list' && Array.isArray(value.distribution)) {
    return {
      ...value,
      distribution: value.distribution.map((entry) =>
        isObject(entry) ? { ...entry, data: intProviderDown(entry.data ?? 0, notes) } : entry,
      ),
    };
  }
  return value;
}

function placementDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.type);
  switch (type) {
    case 'count':
      return { ...value, count: intProviderDown(value.count ?? 1, notes) };
    case 'offset':
      if (JSON.stringify(value.x) !== JSON.stringify(value.z)) {
        return notes.refuse('A placement moved by different amounts east and south');
      }
      return {
        type: 'minecraft:random_offset',
        xz_spread: intProviderDown(value.x ?? 0, notes),
        y_spread: intProviderDown(value.y ?? 0, notes),
      };
    case 'random_chance': {
      const chance = typeof value.chance === 'number' ? value.chance : 0;
      const every = chance > 0 ? 1 / chance : 0;
      if (!Number.isInteger(every) || every < 1)
        return notes.refuse('A placement chance that is not one in a whole number');
      return { type: 'minecraft:rarity_filter', chance: every };
    }
    case 'cuboid':
    case 'randomly_selected':
      return notes.refuse(`The placement "${type}"`);
  }
  return settingsDown(value, notes);
}

/**
 * The placements that may follow a patch's spread: filters on each try's spot, none of them the
 * biome check (1.21.11 places a patch's inner placed feature without the top feature that
 * `biome` needs, README "Patches").
 */
const PATCH_FILTERS = new Set([
  'block_predicate_filter',
  'surface_relative_threshold_filter',
  'surface_water_depth_filter',
]);

/**
 * How far a 26.x patch spreads along one axis: `n` for a `trapezoid` from -n to n with no
 * plateau, which draws `nextInt(n + 1) - nextInt(n + 1)` as 1.21.11's `random_patch` does
 * (both read from the game's own classes, README "Patches", B1377d); otherwise nothing.
 */
function triangleSpread(value: Json | undefined): number | undefined {
  if (!isObject(value) || bare(value.type) !== 'trapezoid') return undefined;
  const { min, max, plateau } = value;
  if (typeof max !== 'number' || !Number.isInteger(max) || max < 0) return undefined;
  return min === -max && plateau === 0 ? max : undefined;
}

/** A count of whole tries, at least one, written as a number or a constant int provider. */
function constantCount(value: Json | undefined): number | undefined {
  const count = isObject(value) && bare(value.type) === 'constant' ? value.value : value;
  return typeof count === 'number' && Number.isInteger(count) && count >= 1 ? count : undefined;
}

/**
 * A 26.x patch as 1.21.11 writes it (B1377d): a constant `count`, then an `offset` whose x, y
 * and z are triangles (x and z the same), then only {@link PATCH_FILTERS}. 26.x moved 1.21.11's
 * `random_patch` feature into those placements; both try the count's times, each try drawing x,
 * y and z in that order and then placing the feature through the filters, so the placements
 * before the count stay outside and the filters go inside the patch's own placed feature. Any
 * other shape is not a patch (its `trapezoid` is refused in words by {@link intProviderDown}).
 */
function patchDown(value: JsonObject, notes: Notes): Json | undefined {
  const placement = Array.isArray(value.placement) ? value.placement : [];
  let end = placement.length;
  for (; end > 0; end--) {
    const item = placement[end - 1];
    if (!isObject(item) || !PATCH_FILTERS.has(bare(item.type))) break;
  }
  const offset = placement[end - 1];
  const count = placement[end - 2];
  if (!isObject(offset) || bare(offset.type) !== 'offset') return undefined;
  if (!isObject(count) || bare(count.type) !== 'count') return undefined;
  const tries = constantCount(count.count);
  const xz = triangleSpread(offset.x);
  const y = triangleSpread(offset.y);
  if (tries === undefined || xz === undefined || y === undefined) return undefined;
  if (triangleSpread(offset.z) !== xz) return undefined;
  return {
    ...value,
    feature: {
      type: 'minecraft:random_patch',
      config: {
        tries,
        xz_spread: xz,
        y_spread: y,
        feature: {
          feature: featureRefDown(value.feature ?? '', notes),
          placement: placement.slice(end).map((item) => placementDown(item, notes)),
        },
      },
    },
    placement: placement.slice(0, end - 2).map((item) => placementDown(item, notes)),
  };
}

/** A placed feature in 1.21.11's form. */
export function placedFeatureDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  noSeaLevel(value, notes);
  const patch = patchDown(value, notes);
  if (patch !== undefined) return patch;
  return {
    ...value,
    feature: featureRefDown(value.feature ?? '', notes),
    placement: Array.isArray(value.placement)
      ? value.placement.map((item) => placementDown(item, notes))
      : [],
  };
}

/** A configured feature of 1.21.11 in the current form, its settings beside `type`. */
export function featureUp(value: Json): Json {
  if (!isObject(value) || !isObject(value.config)) return value;
  const config = settingsUp(value.config) as JsonObject;
  if (bare(value.type) === 'tree' && config.dirt_provider !== undefined) {
    const soil =
      config.force_dirt !== true &&
      JSON.stringify(config.dirt_provider) ===
        JSON.stringify({ type: 'minecraft:simple_state_provider', state: 'minecraft:dirt' });
    config.below_trunk_provider = soil ? `minecraft:${SOIL_BENEATH_TREE}` : config.dirt_provider;
    delete config.dirt_provider;
    delete config.force_dirt;
  }
  return { type: value.type ?? '', ...config };
}

/** A 1.21.11 placement modifier in the current form. */
function placementUp(item: Json): Json {
  if (!isObject(item)) return item;
  if (bare(item.type) === 'random_offset')
    return {
      type: 'minecraft:offset',
      x: item.xz_spread ?? 0,
      y: item.y_spread ?? 0,
      z: item.xz_spread ?? 0,
    };
  return settingsUp(item);
}

/** A spread of `n` either way as 26.x's triangle (`trapezoid` with no plateau). */
const triangle = (spread: number): JsonObject => ({
  type: 'minecraft:trapezoid',
  min: -spread,
  max: spread,
  plateau: 0,
});

/**
 * A 1.21.11 patch (an inline `random_patch` whose placed feature is inline too) in 26.x's
 * placements: the inverse of {@link patchDown}, the game's defaults for a missing number.
 */
function patchUp(value: JsonObject): Json | undefined {
  const patch = value.feature;
  if (!isObject(patch) || bare(patch.type) !== 'random_patch') return undefined;
  const config = patch.config;
  if (!isObject(config) || !isObject(config.feature)) return undefined;
  const inner = config.feature;
  if (!Array.isArray(inner.placement)) return undefined;
  const tries = config.tries ?? 128;
  const xz = config.xz_spread ?? 7;
  const y = config.y_spread ?? 3;
  if (typeof tries !== 'number' || typeof xz !== 'number' || typeof y !== 'number')
    return undefined;
  const outer = Array.isArray(value.placement) ? value.placement : [];
  return {
    ...value,
    feature: featureRefUp(inner.feature ?? ''),
    placement: [
      ...outer.map(placementUp),
      { type: 'minecraft:count', count: tries },
      { type: 'minecraft:offset', x: triangle(xz), y: triangle(y), z: triangle(xz) },
      ...inner.placement.map(placementUp),
    ],
  };
}

/** A 1.21.11 placed feature in the current form. */
export function placedFeatureUp(value: Json): Json {
  if (!isObject(value)) return value;
  const patch = patchUp(value);
  if (patch !== undefined) return patch;
  const placement = Array.isArray(value.placement) ? value.placement.map(placementUp) : [];
  return { ...value, feature: featureRefUp(value.feature ?? ''), placement };
}

function featureRefUp(value: Json): Json {
  if (!isObject(value)) return value;
  if (value.placement !== undefined) return placedFeatureUp(value);
  if (value.config !== undefined) return featureUp(value);
  return value;
}

function settingsUp(value: Json): Json {
  if (Array.isArray(value)) return value.map(settingsUp);
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (PROVIDER_KEYS.has(key)) out[key] = providerUp(inner);
    else if (STATE_KEYS.has(key)) out[key] = blockStateUp(inner);
    else if (STATE_LISTS.has(key) && Array.isArray(inner)) out[key] = inner.map(blockStateUp);
    else if (FEATURE_KEYS.has(key)) out[key] = featureRefUp(inner);
    else if (key === 'features' && Array.isArray(inner)) {
      out[key] = inner.map((item) =>
        isObject(item) && item.chance !== undefined
          ? { ...item, feature: featureRefUp(item.feature ?? '') }
          : featureRefUp(item),
      );
    } else out[key] = settingsUp(inner);
  }
  return out;
}

/** A configured carver: 26.3's carvers are shaped differently, so they cannot come. */
export function carverDown(value: Json, notes: Notes): Json {
  if (isObject(value) && value.config !== undefined) return value;
  return notes.refuse('A cave carver in the newer settings (its size, count and thickness)');
}

// Noise settings, biomes, dimensions --------------------------------------------------------

/** Fields of a surface rule that hold another rule, or a condition, which may be given by id. */
const RULE_FIELDS = new Set(['material_rule', 'then_run', 'if_true']);

/** 1.21.11's surface rules: block results as `{Name}`, a biome list, no ore veins. */
function materialRuleDown(value: Json, notes: Notes): Json {
  if (typeof value === 'string') return notes.refuse('A surface rule given by its id');
  if (Array.isArray(value)) return value.map((item) => materialRuleDown(item, notes));
  if (!isObject(value)) return value;
  const type = bare(value.type);
  if (type === 'ore_vein') return notes.refuse('Ore veins made by a surface rule');
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'result_state') out[key] = blockStateDown(inner);
    else if (key === 'biome_is') out[key] = typeof inner === 'string' ? [inner] : inner;
    else if (key === 'is_3d') {
      if (inner === true) notes.drop('A surface rule noise read in three dimensions');
    } else if (RULE_FIELDS.has(key) || key === 'sequence' || isObject(inner)) {
      out[key] = materialRuleDown(inner, notes);
    } else out[key] = inner;
  }
  return out;
}

/** The first `interpolated` cell size in a density function, if any. */
function cellSize(value: Json): { xz: number; y: number } | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = cellSize(item);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isObject(value)) return undefined;
  if (
    bare(value.type) === 'interpolated' &&
    typeof value.cell_size_xz === 'number' &&
    typeof value.cell_size_y === 'number'
  ) {
    return { xz: value.cell_size_xz, y: value.cell_size_y };
  }
  for (const inner of Object.values(value)) {
    const found = cellSize(inner);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** A climate point with every parameter 1.21.11 needs (a missing one spans every value). */
function climateDown(value: Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  for (const key of [
    'temperature',
    'humidity',
    'continentalness',
    'erosion',
    'weirdness',
    'depth',
  ]) {
    if (out[key] === undefined) out[key] = [-2, 2];
  }
  if (out.offset === undefined) out.offset = 0;
  return out;
}

/** Noise settings in 1.21.11's form. */
export function noiseSettingsDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.surface_rule !== undefined) return value;
  const router: JsonObject = {};
  const given = isObject(value.noise_router) ? value.noise_router : {};
  for (const [key, inner] of Object.entries(given)) router[key] = densityDown(inner, notes);
  const aquifers = isObject(value.aquifers) ? value.aquifers : undefined;
  for (const key of ['barrier', 'fluid_level_floodedness', 'fluid_level_spread', 'lava']) {
    router[key] = aquifers?.[key] === undefined ? 0 : densityDown(aquifers[key] as Json, notes);
  }
  if (
    aquifers !== undefined &&
    (aquifers.exclusion !== undefined || aquifers.surface_level !== undefined)
  ) {
    notes.drop('Parts of how underground water is shaped');
  }
  for (const key of ['vein_toggle', 'vein_ridged', 'vein_gap']) router[key] = 0;
  router.preliminary_surface_level = router.chunk_surface_level ?? 0;
  delete router.chunk_surface_level;
  const cell = cellSize(given) ?? { xz: 4, y: 8 };
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'aquifers' || key === 'material_rule' || key === 'noise_router') continue;
    if (key === 'debug_functions') notes.drop('The debug functions of noise settings');
    else if (key === 'spawn_target' && Array.isArray(inner)) out[key] = inner.map(climateDown);
    else if (key === 'noise' && isObject(inner)) {
      out[key] = {
        ...inner,
        size_horizontal: Math.max(1, Math.round(cell.xz / 4)),
        size_vertical: Math.max(1, Math.round(cell.y / 4)),
      };
    } else if (key === 'default_block' || key === 'default_fluid') out[key] = blockStateDown(inner);
    else out[key] = inner;
  }
  // 26.4 dropped `default_block` (the surface rules choose the stone); 1.21.11 needs one, and
  // stone is what the surface rules start from in Minecraft's own settings.
  if (out.default_block === undefined) out.default_block = { Name: 'minecraft:stone' };
  out.aquifers_enabled = aquifers !== undefined;
  out.ore_veins_enabled = false;
  out.noise_router = router;
  out.surface_rule = materialRuleDown(
    value.material_rule ?? { type: 'minecraft:sequence', sequence: [] },
    notes,
  );
  return out;
}

/** Environment attributes of 26.x that 1.21.11 does not have. */
const NEW_ATTRIBUTES = new Set([
  'gameplay/creature_world_gen_spawn_probability',
  'gameplay/natural_mob_spawns',
  'gameplay/straw_bed_rule',
  'visual/ambient_light_color',
  'visual/block_light_tint',
  'visual/has_sky_occluder',
  'visual/night_vision_color',
]);

/** An attribute map without the attributes 1.21.11 lacks (each left out with a sentence). */
export function attributesDown(
  value: Json,
  notes: Notes,
  keep: ReadonlySet<string> = new Set(),
): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    const name = bare(key);
    if (name === 'gameplay/bed_rule' && isObject(inner) && inner.destroy_on_use !== undefined) {
      notes.drop('Whether a bed breaks when it is used');
      out[key] = without(inner, 'destroy_on_use');
    } else if (!NEW_ATTRIBUTES.has(name)) out[key] = inner;
    else if (!keep.has(name)) notes.drop(`The setting "${name}"`);
  }
  return out;
}

/** A spawn entry's group size: 26.3's `count` as 1.21.11's `minCount` and `maxCount`. */
function spawnerDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.count === undefined) return value;
  const count = value.count;
  const body = without(value, 'count');
  if (typeof count === 'number') return { ...body, minCount: count, maxCount: count };
  if (isObject(count) && bare(count.type) === 'uniform') {
    return { ...body, minCount: count.min_inclusive ?? 1, maxCount: count.max_inclusive ?? 1 };
  }
  return notes.refuse('A group size of spawning mobs that is not a range');
}

/** A biome in 1.21.11's form: its mob spawns back as `spawners` and `spawn_costs`. */
export function biomeDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.spawners !== undefined) return value;
  const attributes = isObject(value.attributes) ? value.attributes : {};
  const find = (name: string): Json | undefined =>
    attributes[`minecraft:${name}`] ?? attributes[name];
  const spawns = find('gameplay/natural_mob_spawns');
  const probability = find('gameplay/creature_world_gen_spawn_probability');
  const plain = isObject(spawns) && isObject(spawns.value) ? spawns.value : spawns;
  const byCategory =
    isObject(plain) && isObject(plain.spawns_by_category) ? plain.spawns_by_category : {};
  const spawners: JsonObject = {};
  for (const [category, list] of Object.entries(byCategory)) {
    spawners[category] = Array.isArray(list) ? list.map((item) => spawnerDown(item, notes)) : list;
  }
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'attributes') {
      const kept = attributesDown(
        inner,
        notes,
        new Set(['gameplay/natural_mob_spawns', 'gameplay/creature_world_gen_spawn_probability']),
      );
      if (isObject(kept) && Object.keys(kept).length > 0) out.attributes = kept;
    } else out[key] = inner;
  }
  if (typeof probability === 'number') out.creature_spawn_probability = probability;
  out.spawners = spawners;
  out.spawn_costs = isObject(plain) && isObject(plain.spawn_costs) ? plain.spawn_costs : {};
  return out;
}

/** A dimension type in 1.21.11's form. */
export function dimensionTypeDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'has_ender_dragon_fight') {
      if (inner === true) notes.drop('The dragon fight of a dimension');
    } else if (key === 'default_clock') {
      if (bare(inner) !== 'overworld') notes.drop('The clock a dimension keeps its time by');
    } else if (key === 'infiniburn')
      out[key] = Array.isArray(inner) ? oneBlock(inner, notes) : inner;
    else if (key === 'attributes') out[key] = attributesDown(inner, notes);
    else out[key] = inner;
  }
  return out;
}

/** A biome source's climate points in 1.21.11's form (every parameter written). */
function biomeSourceDown(value: Json): Json {
  if (!isObject(value) || !Array.isArray(value.biomes)) return value;
  return {
    ...value,
    biomes: value.biomes.map((entry) =>
      isObject(entry) && isObject(entry.parameters)
        ? { ...entry, parameters: climateDown(entry.parameters) }
        : entry,
    ),
  };
}

/** A dimension (`dimension/` or a world preset's) in 1.21.11's form. */
export function dimensionDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || !isObject(value.generator)) return value;
  const generator: JsonObject = { ...value.generator };
  if (generator.biome_source !== undefined)
    generator.biome_source = biomeSourceDown(generator.biome_source);
  // A noise generator's settings may be inline; a flat generator's are flat settings, the same.
  if (bare(generator.type) === 'noise' && isObject(generator.settings)) {
    generator.settings = noiseSettingsDown(generator.settings, notes);
  }
  return { ...value, generator };
}

/** A world preset in 1.21.11's form. */
export function worldPresetDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || !isObject(value.dimensions)) return value;
  const dimensions: JsonObject = {};
  for (const [key, inner] of Object.entries(value.dimensions))
    dimensions[key] = dimensionDown(inner, notes);
  return { ...value, dimensions };
}

/** A multi-noise parameter list needs nothing; kept as a named step for the table. */
export function parameterListDown(value: Json): Json {
  return value;
}

export { climateDown };

// Structure processors ---------------------------------------------------------------------------

/**
 * The rule tests 26.x added (`all_of`, `any_of`, `not`, `height_match`): 1.21.11's
 * `rule_test` registry has only `always_true`, `block_match`, `blockstate_match`,
 * `random_block_match`, `random_blockstate_match` and `tag_match` (the vendored registries), and
 * none of those tests what they test, so a list using one cannot come.
 */
const NEWER_RULE_TESTS = new Set(['all_of', 'any_of', 'not', 'height_match']);

/** The rule tests that hold a block state (`block_state`). */
const STATE_RULE_TESTS = new Set(['blockstate_match', 'random_blockstate_match']);

/**
 * A rule test with its block states converted by `state`: a `blockstate_match`'s or
 * `random_blockstate_match`'s state; on the way down (`notes` given), a rule test 1.21.11 lacks
 * refused.
 */
function ruleTestWith(value: Json, state: (value: Json) => Json, notes?: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.predicate_type);
  if (notes !== undefined && NEWER_RULE_TESTS.has(type)) {
    return notes.refuse(`The block test "${type}" of a structure processor`);
  }
  if (!STATE_RULE_TESTS.has(type) || value.block_state === undefined) return value;
  return { ...value, block_state: state(value.block_state) };
}

/** One structure processor with its block states converted by `state`. */
function processorWith(value: Json, state: (value: Json) => Json, notes?: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.processor_type);
  if (type === 'block_ignore' && Array.isArray(value.blocks)) {
    return { ...value, blocks: value.blocks.map(state) };
  }
  if (type === 'capped' && value.delegate !== undefined) {
    return { ...value, delegate: processorWith(value.delegate, state, notes) };
  }
  if (type === 'rule' && Array.isArray(value.rules)) {
    return {
      ...value,
      rules: value.rules.map((rule) => {
        if (!isObject(rule)) return rule;
        const out: JsonObject = { ...rule };
        if (rule.output_state !== undefined) out.output_state = state(rule.output_state);
        if (rule.input_predicate !== undefined)
          out.input_predicate = ruleTestWith(rule.input_predicate, state, notes);
        if (rule.location_predicate !== undefined) {
          out.location_predicate = ruleTestWith(rule.location_predicate, state, notes);
        }
        return out;
      }),
    };
  }
  return value;
}

/**
 * A processor list (a file, or inline in a pool element: an object with `processors`, or the
 * list itself) with its block states converted.
 */
function processorsWith(value: Json, state: (value: Json) => Json, notes?: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => processorWith(item, state, notes));
  if (!isObject(value) || !Array.isArray(value.processors)) return value;
  return {
    ...value,
    processors: value.processors.map((item) => processorWith(item, state, notes)),
  };
}

/**
 * A processor list in 1.21.11's form: block states as `Name` and `Properties`; a rule test
 * 1.21.11 lacks refused.
 */
export function processorListDown(value: Json, notes: Notes): Json {
  return processorsWith(value, blockStateDown, notes);
}

/** A 1.21.11 processor list in the current form. */
export function processorListUp(value: Json): Json {
  return processorsWith(value, blockStateUp);
}

/** A pool element with its inline processors converted by `list`. */
function poolElementWith(value: Json, list: (value: Json) => Json): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = { ...value };
  if (isObject(value.processors) || Array.isArray(value.processors)) {
    out.processors = list(value.processors);
  }
  if (Array.isArray(value.elements))
    out.elements = value.elements.map((item) => poolElementWith(item, list));
  return out;
}

/** A template pool with its elements' inline processors in `list`'s form. */
function templatePoolWith(value: Json, list: (value: Json) => Json): Json {
  if (!isObject(value) || !Array.isArray(value.elements)) return value;
  return {
    ...value,
    elements: value.elements.map((entry) =>
      isObject(entry) && entry.element !== undefined
        ? { ...entry, element: poolElementWith(entry.element, list) }
        : entry,
    ),
  };
}

/** A template pool in 1.21.11's form (its inline processors' block states and rule tests). */
export function templatePoolDown(value: Json, notes: Notes): Json {
  return templatePoolWith(value, (list) => processorListDown(list, notes));
}

/** A 1.21.11 template pool in the current form. */
export function templatePoolUp(value: Json): Json {
  return templatePoolWith(value, processorListUp);
}
