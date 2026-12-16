/**
 * The 1.21 line's names (ADR 0158 D11, A9; B1378): the world generation files of a 1.21 client jar
 * (the older target's) name some fields, folders and types as the game did before the
 * 26.x formats, and deepslate 0.27.3 and the engine read only the 26.x names (a 1.21 type parses
 * as 0, a 1.21 field is ignored). These pure rewrites turn each 1.21 name into the 26.x shape that
 * computes the same values, before any parser or the walker sees the file. A file already in the
 * 26.x shape comes back unchanged, so the rewrites run on every file whatever the target.
 *
 * Learned from the two formats side by side (the older and the newest target's client jars' files
 * of the same vanilla worlds), never from a method body:
 *
 * - **Density functions:** `flat_cache`, `cache_2d`, `cache_once` and `cache_all_in_cell` are
 *   `cache` (the 26.x files keep one cache marker; the 2D and quart caches change no value at a
 *   cell corner, where the preview asks); `y_clamped_gradient` is `gradient` on the y axis;
 *   `invert` is `reciprocal`; `shifted_noise` is `noise` with its shifts; `weird_scaled_sampler`
 *   is the `abs` of an `interval_select` over the rarity's thresholds (the 26.x files' own
 *   expansion of `type_1` and `type_2`); `end_islands` is `end_outer_islands`. An `interpolated`
 *   without cell sizes takes the noise settings' (`size_horizontal` and `size_vertical` times 4;
 *   `parser.ts` `makeDensityParser`'s `cell`).
 * - **Noises:** `firstOctave` and `amplitudes` are `base_octave`, `octave_count` and
 *   `amplitude_modifiers` with `base_amplitude` 1 and the `legacy` normalisation, which gives the
 *   1.21 value factor (one sixth over the expected deviation of the octave span) exactly.
 * - **Noise settings:** `surface_rule` is `material_rule`; with `aquifers_enabled` the router's
 *   `barrier`, `fluid_level_floodedness`, `fluid_level_spread` and `lava` are the `aquifers`, with
 *   the 26.x files' `exclusion` (from the router's erosion and depth) and `surface_level` (the
 *   router's `preliminary_surface_level`); with `ore_veins_enabled` the router's `vein_toggle`,
 *   `vein_ridged` and `vein_gap` become the two `ore_vein` rules ahead of the surface rule, as
 *   the 26.x overworld writes them (copper from y 0 to 50 in granite, iron from y -60 to -8 in
 *   tuff); the switches and the vein fields are then dropped.
 * - **The preliminary surface** (B1383b): 1.21's `above_preliminary_surface` compares with the
 *   router's `preliminary_surface_level` floored at the corners of 16-block cells and lerped
 *   between them, which the 26.x shape writes as an `upscale` of its `floor` (linear over 16 on x
 *   and z) in `chunk_surface_level`; the aquifers keep the function itself.
 * - **Carvers** (B1383b): a 1.21 carver's `config` beside its `type`, `yScale` in the 26.x field
 *   and what 1.21's cave code keeps written out (`legacyCarver`).
 * - **Folders:** `worldgen/configured_feature` and `worldgen/configured_carver` (and their tag
 *   folders) are read as `worldgen/feature` and `worldgen/carver` (the target's
 *   `folders.dataRenamed`, read back).
 * - **Features** (drawn about right, ADR 0119 D6): the block state providers' `*_state_provider`
 *   and `*_provider` names are the 26.x short names, a provider with `fallback` and `rules` and no
 *   type is `rule_based`; a tree's `dirt_provider` is its `below_trunk_provider`; the placement
 *   `random_offset` is `offset` on each axis; `random_patch`, `flower` and `no_bonemeal_flower`
 *   (a placed feature tried `tries` times within `xz_spread` and `y_spread`) are what the 26.x
 *   files write instead, a `count` and an `offset` of `trapezoid` spreads ahead of the placed
 *   feature, inside a one-entry `simple_random_selector`.
 */

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function short(value: unknown): string | undefined {
  return typeof value === 'string' ? value.replace(/^minecraft:/, '') : undefined;
}

/** 1.21's folder keys and the 26.x keys the engine reads them under. */
export const LEGACY_FOLDERS: Readonly<Record<string, string>> = Object.freeze({
  'worldgen/configured_feature': 'worldgen/feature',
  'worldgen/configured_carver': 'worldgen/carver',
  'tags/worldgen/configured_feature': 'tags/worldgen/feature',
  'tags/worldgen/configured_carver': 'tags/worldgen/carver',
});

/** The 1.21 cache markers, each `cache` in the 26.x files. */
const CACHES = new Set(['flat_cache', 'cache_2d', 'cache_once', 'cache_all_in_cell']);

/** The rarity of `weird_scaled_sampler`: thresholds and the scale of each interval. */
const RARITY: Readonly<Record<string, { thresholds: number[]; scales: number[] }>> = {
  type_1: { thresholds: [-0.5, 0, 0.5], scales: [0.75, 1, 1.5, 2] },
  type_2: { thresholds: [-0.75, -0.5, 0.5, 0.75], scales: [0.5, 0.75, 1, 2, 3] },
};

/**
 * One density function node in its 26.x shape, or the node itself. Children are not visited;
 * `prepass.ts` maps the whole tree.
 */
export function legacyDensityNode(node: Json): Json {
  const type = short(node.type);
  if (type === undefined) return node;
  if (CACHES.has(type)) return { type: 'minecraft:cache', input: node.argument ?? node.input };
  if (type === 'y_clamped_gradient') {
    return {
      type: 'minecraft:gradient',
      axis: 'y',
      from_coordinate: node.from_y,
      to_coordinate: node.to_y,
      from_value: node.from_value,
      to_value: node.to_value,
    };
  }
  if (type === 'invert')
    return { type: 'minecraft:reciprocal', input: node.argument ?? node.input };
  if (type === 'shifted_noise') {
    const { type: _type, ...rest } = node;
    return { ...rest, type: 'minecraft:noise' };
  }
  if (type === 'end_islands') return { type: 'minecraft:end_outer_islands' };
  if (type === 'weird_scaled_sampler') {
    const rarity = RARITY[short(node.rarity_value_mapper) ?? ''] ?? RARITY.type_1;
    if (rarity === undefined) return node;
    return {
      type: 'minecraft:abs',
      input: {
        type: 'minecraft:interval_select',
        input: node.input,
        thresholds: rarity.thresholds,
        functions: rarity.scales.map((scale) => ({
          type: 'minecraft:mul',
          left: {
            type: 'minecraft:noise',
            noise: node.noise,
            xz_scale: 1 / scale,
            y_scale: 1 / scale,
          },
          right: scale,
        })),
      },
    };
  }
  return node;
}

/** Whether a node is one of 1.21's types {@link legacyDensityNode} rewrites. */
export function isLegacyDensityType(type: string): boolean {
  return (
    CACHES.has(type) ||
    type === 'y_clamped_gradient' ||
    type === 'invert' ||
    type === 'shifted_noise' ||
    type === 'end_islands' ||
    type === 'weird_scaled_sampler'
  );
}

/** A noise file in its 26.x shape (see the module comment), or the file itself. */
export function legacyNoise(json: unknown): unknown {
  if (!isObject(json)) return json;
  if (!('firstOctave' in json) && !('amplitudes' in json)) return json;
  if ('base_octave' in json || 'amplitude_modifiers' in json) return json;
  const { firstOctave, amplitudes, ...rest } = json;
  const list = Array.isArray(amplitudes) ? amplitudes : [];
  return {
    ...rest,
    base_amplitude: 1,
    base_octave: typeof firstOctave === 'number' ? firstOctave : 0,
    octave_count: list.length,
    normalize: 'legacy',
    amplitude_modifiers: list,
  };
}

/** The noise settings' cell size in blocks (`size_horizontal` and `size_vertical` times 4). */
export function legacyCellSize(json: unknown): { xz: number; y: number } | undefined {
  if (!isObject(json) || !isObject(json.noise)) return undefined;
  const { size_horizontal: h, size_vertical: v } = json.noise;
  if (typeof h !== 'number' || typeof v !== 'number') return undefined;
  return { xz: Math.floor(h) * 4, y: Math.floor(v) * 4 };
}

const LEGACY_SETTINGS = ['surface_rule', 'aquifers_enabled', 'ore_veins_enabled'];
const AQUIFER_ROUTER = ['barrier', 'fluid_level_floodedness', 'fluid_level_spread', 'lava'];
const VEIN_ROUTER = ['vein_toggle', 'vein_ridged', 'vein_gap'];

/** One `ore_vein` rule from 1.21's vein fields, as the 26.x overworld writes it. */
function oreVeinRule(
  toggle: unknown,
  ridged: unknown,
  gap: unknown,
  vein: {
    minY: number;
    maxY: number;
    sign: 1 | -1;
    ore: string;
    rawOre: string;
    filler: string;
  },
): Json {
  const signed = vein.sign === 1 ? toggle : { type: 'minecraft:negate', input: toggle };
  const edge = {
    type: 'minecraft:add',
    left: {
      type: 'minecraft:mul',
      left: {
        type: 'minecraft:clamp',
        input: {
          type: 'minecraft:min',
          left: { type: 'minecraft:sub', left: vein.maxY, right: 'minecraft:y' },
          right: { type: 'minecraft:sub', left: 'minecraft:y', right: vein.minY },
        },
        min: 0,
        max: 20,
      },
      right: 0.01,
    },
    right: -0.2,
  };
  // The mask: no vein where the toggle is weak, else the ridges' negative (1.21: no vein where
  // the ridged value is 0 or more).
  const mask = {
    type: 'minecraft:range_choice',
    input: toggle,
    min_inclusive: -0.4,
    max_exclusive: 0.4,
    when_in_range: -1,
    when_out_of_range: { type: 'minecraft:negate', input: ridged },
  };
  const density = {
    type: 'minecraft:range_choice',
    input: 'minecraft:y',
    min_inclusive: vein.minY,
    max_exclusive: vein.maxY,
    when_in_range: {
      type: 'minecraft:range_choice',
      input: mask,
      min_inclusive: 0,
      max_exclusive: 1000000,
      when_in_range: {
        type: 'minecraft:range_choice',
        input: {
          type: 'minecraft:add',
          left: { type: 'minecraft:sub', left: signed, right: 0.4 },
          right: edge,
        },
        min_inclusive: 0,
        max_exclusive: 1000000,
        when_in_range: 0.7,
        when_out_of_range: -1,
      },
      when_out_of_range: -1,
    },
    when_out_of_range: -1,
  };
  return {
    type: 'minecraft:ore_vein',
    density,
    richness: {
      type: 'minecraft:add',
      left: {
        type: 'minecraft:clamp',
        input: { type: 'minecraft:abs', input: toggle },
        min: 0.4,
        max: 0.6,
      },
      right: -0.3,
    },
    filler_gap: { type: 'minecraft:sub', left: -0.3, right: gap },
    ore_block: vein.ore,
    raw_ore_block: vein.rawOre,
    raw_ore_chance: 0.02,
    filler_block: vein.filler,
  };
}

/** Whether a noise settings file uses any of 1.21's names. */
export function isLegacyNoiseSettings(json: unknown): boolean {
  if (!isObject(json)) return false;
  if (LEGACY_SETTINGS.some((key) => key in json)) return true;
  const router = json.noise_router;
  return isObject(router) && [...AQUIFER_ROUTER, ...VEIN_ROUTER].some((key) => key in router);
}

/** A noise settings file in its 26.x shape (see the module comment), or the file itself. */
export function legacyNoiseSettings(json: unknown): unknown {
  if (!isLegacyNoiseSettings(json) || !isObject(json)) return json;
  const {
    surface_rule: surfaceRule,
    aquifers_enabled: aquifersEnabled,
    ore_veins_enabled: oreVeinsEnabled,
    ...rest
  } = json;
  const out: Json = { ...rest };
  const router: Json = isObject(json.noise_router) ? { ...json.noise_router } : {};
  if (aquifersEnabled === true && !('aquifers' in out)) {
    const aquifers: Json = {};
    for (const key of AQUIFER_ROUTER) if (key in router) aquifers[key] = router[key];
    aquifers.exclusion = {
      type: 'minecraft:min',
      left: { type: 'minecraft:sub', left: -0.225, right: router.erosion ?? 0 },
      right: {
        type: 'minecraft:max',
        left: { type: 'minecraft:sub', left: router.depth ?? 0, right: 0.9 },
        right: 0,
      },
    };
    const surface = router.preliminary_surface_level ?? router.chunk_surface_level;
    if (surface !== undefined) aquifers.surface_level = surface;
    out.aquifers = aquifers;
  }
  let rule: unknown = 'material_rule' in out ? out.material_rule : surfaceRule;
  if (oreVeinsEnabled === true && rule !== undefined) {
    const [toggle, ridged, gap] = VEIN_ROUTER.map((key) => router[key] ?? 0);
    rule = {
      type: 'minecraft:sequence',
      sequence: [
        oreVeinRule(toggle, ridged, gap, {
          minY: 0,
          maxY: 50,
          sign: 1,
          ore: 'minecraft:copper_ore',
          rawOre: 'minecraft:raw_copper_block',
          filler: 'minecraft:granite',
        }),
        oreVeinRule(toggle, ridged, gap, {
          minY: -60,
          maxY: -8,
          sign: -1,
          ore: 'minecraft:deepslate_iron_ore',
          rawOre: 'minecraft:raw_iron_block',
          filler: 'minecraft:tuff',
        }),
        rule,
      ],
    };
  }
  if (rule !== undefined) out.material_rule = rule;
  const preliminary = router.preliminary_surface_level;
  if (preliminary !== undefined && !('chunk_surface_level' in router)) {
    // What `above_preliminary_surface` compares with (B1383b): 1.21 floors the function at the
    // corners of 16-block cells (y 0) and lerps between them, x then z; the 26.x files' field is
    // read at the block itself. The aquifers above keep the function as it is.
    const cell = { cell_size: 16, mode: 'interpolate_linear' };
    router.chunk_surface_level = {
      type: 'minecraft:upscale',
      input: { type: 'minecraft:floor', input: preliminary },
      x: cell,
      y: { cell_size: 1, mode: 'nearest_neighbor' },
      z: cell,
    };
    delete router.preliminary_surface_level;
  }
  for (const key of [...AQUIFER_ROUTER, ...VEIN_ROUTER]) delete router[key];
  if (isObject(json.noise_router)) out.noise_router = router;
  return out;
}

/**
 * What 1.21's cave carvers keep in their code and the 26.x files write in theirs, by 1.21 type:
 * how many tunnels a start makes, how thick they are and (the overworld's) the thickness bias,
 * and the Nether's taller start. Read from the two versions' vanilla carver files side by side
 * (B1383b): the 26.x `cave`, `cave_extra_underground` and `nether_cave` give these for 1.21's
 * `cave` and `nether_cave`, which carve the same cells at the same seeds on both games.
 */
const CAVE_CODE: Readonly<Record<string, Json>> = {
  cave: {
    count: { type: 'minecraft:very_biased_to_bottom', min_inclusive: 0, max_inclusive: 14 },
    thickness: { type: 'minecraft:trapezoid', min: 0, max: 3, plateau: 1 },
    weird_thickness_bias: true,
  },
  nether_cave: {
    count: { type: 'minecraft:very_biased_to_bottom', min_inclusive: 0, max_inclusive: 9 },
    thickness: { type: 'minecraft:trapezoid', min: 0, max: 6, plateau: 2 },
    start_vertical_radius_multiplier: 5,
  },
};

/**
 * A carver file in its 26.x shape, or the file itself (B1383b): 1.21's `config` is flattened
 * beside `type`; `yScale` is a cave's `room_vertical_radius_multiplier` and a canyon's
 * `shape.y_scale`; a 1.21 `cave` or `nether_cave` gains what its code keeps ({@link CAVE_CODE}),
 * a `nether_cave` as a `cave`; the fields 26.x has not got (`lava_level`, `replaceable`,
 * `debug_settings`) are left out.
 */
export function legacyCarver(json: unknown): unknown {
  if (!isObject(json) || !isObject(json.config)) return json;
  const type = short(json.type) ?? '';
  const {
    yScale,
    lava_level: _lava,
    replaceable: _replaceable,
    debug_settings: _debug,
    ...config
  } = json.config;
  if (type === 'canyon') {
    const shape = isObject(config.shape) ? config.shape : {};
    return {
      type: 'minecraft:canyon',
      ...config,
      shape: yScale === undefined ? shape : { ...shape, y_scale: yScale },
    };
  }
  const code = CAVE_CODE[type];
  if (code === undefined) return json;
  return {
    type: 'minecraft:cave',
    ...code,
    ...config,
    ...(yScale === undefined ? {} : { room_vertical_radius_multiplier: yScale }),
  };
}

/** 1.21's block state provider types and their 26.x names. */
const PROVIDERS: Readonly<Record<string, string>> = {
  simple_state_provider: 'minecraft:simple',
  weighted_state_provider: 'minecraft:weighted',
  randomized_int_state_provider: 'minecraft:randomized_int',
  rotated_block_provider: 'minecraft:rotated',
  noise_provider: 'minecraft:noise',
  noise_threshold_provider: 'minecraft:noise_threshold',
  dual_noise_provider: 'minecraft:dual_noise',
  rule_based_state_provider: 'minecraft:rule_based',
};

/** 1.21's patch features: a placed feature tried in a spread around the position. */
const PATCHES = new Set(['random_patch', 'flower', 'no_bonemeal_flower']);

/** A spread `[-n, n]` as the 26.x files write it: a trapezoid with no plateau. */
function spread(n: unknown): unknown {
  if (typeof n !== 'number') return n;
  return { type: 'minecraft:trapezoid', min: -n, max: n, plateau: 0 };
}

/** One feature node (configured, placed, provider or modifier) in its 26.x shape, or itself. */
export function legacyFeatureNode(node: Json): Json {
  const type = short(node.type);
  if (type === undefined) {
    if ('fallback' in node && 'rules' in node) return { type: 'minecraft:rule_based', ...node };
    return node;
  }
  const provider = PROVIDERS[type];
  if (provider !== undefined) return { ...node, type: provider };
  if (type === 'random_offset') {
    return {
      type: 'minecraft:offset',
      x: node.xz_spread ?? 0,
      y: node.y_spread ?? 0,
      z: node.xz_spread ?? 0,
    };
  }
  const config = isObject(node.config) ? node.config : undefined;
  if (
    type === 'tree' &&
    config &&
    'dirt_provider' in config &&
    !('below_trunk_provider' in config)
  ) {
    const { dirt_provider: dirt, force_dirt: _force, ...rest } = config;
    return { ...node, config: { ...rest, below_trunk_provider: dirt } };
  }
  if (PATCHES.has(type) && config) {
    return {
      type: 'minecraft:simple_random_selector',
      features: [
        {
          feature: { type: 'minecraft:simple_random_selector', features: [config.feature] },
          placement: [
            { type: 'minecraft:count', count: config.tries ?? 128 },
            {
              type: 'minecraft:offset',
              x: spread(config.xz_spread ?? 7),
              y: spread(config.y_spread ?? 3),
              z: spread(config.xz_spread ?? 7),
            },
          ],
        },
      ],
    };
  }
  return node;
}

/** A tree mapped bottom up, the same objects where nothing changed. */
function mapChanged(value: unknown, node: (o: Json) => Json): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v) => {
      const m = mapChanged(v, node);
      if (m !== v) changed = true;
      return m;
    });
    return changed ? out : value;
  }
  if (!isObject(value)) return value;
  let changed = false;
  const out: Json = {};
  for (const [k, v] of Object.entries(value)) {
    const m = mapChanged(v, node);
    if (m !== v) changed = true;
    out[k] = m;
  }
  const base = changed ? out : value;
  return node(base);
}

/** A configured or placed feature file in its 26.x shape, or the file itself (B1378). */
export function legacyFeature(json: unknown): unknown {
  return mapChanged(json, legacyFeatureNode);
}

/** 1.21's placement modifier types and the 26.x type each is read as. */
export const LEGACY_PLACEMENT_MODIFIERS: Readonly<Record<string, string>> = Object.freeze({
  random_offset: 'offset',
});

/** 1.21's feature types read as a 26.x type ({@link legacyFeatureNode}). */
export const LEGACY_FEATURE_TYPES: Readonly<Record<string, string>> = Object.freeze({
  random_patch: 'simple_random_selector',
  flower: 'simple_random_selector',
  no_bonemeal_flower: 'simple_random_selector',
});
