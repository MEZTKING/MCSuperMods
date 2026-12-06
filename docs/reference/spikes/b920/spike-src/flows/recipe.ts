/**
 * B920 spike (S7): a prototype of ONE parameterised recipe for a World design, written from the data format,
 * not from the flows' code. A design holds plain values; `lowerDesign` returns the elements the design lowers
 * to (id, kind, data). The flows' answers map onto these values in `presets.ts`; `flows.spike.ts` checks that
 * every answer of every flow lowers to the same elements as the flow writes today.
 *
 * Throwaway: B923 rewrites this in `@msm/plugin-worldgen` `src/design/`.
 */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

export interface NoiseSpec {
  octave: number;
  amplitudes: number[];
}

/** MCSuperMods land: a slope at `base` plus terms, each present only when its weight is not 0. */
export interface MsmLand {
  kind: 'msm';
  /** World height (the overworld's unless a dimension type of its own is needed). */
  minY: number;
  height: number;
  seaLevel: number;
  /** Height of the land where every term is 0, before the shore shift (More options: exact number). */
  base: number;
  /** Blocks per density unit of the slope (More options). */
  scale: number;
  /** How much land and how big are the continents. */
  continents: null | { noise: NoiseSpec; shore: number; rise: number };
  /** How flat are the lowlands: a 2D hill noise and its weight. */
  hills: null | { noise: NoiseSpec; weight: number };
  /** How tall are the mountains: peaks up to about `top`, valleys `valleyDepth` below base. */
  mountains: null | { noise: NoiseSpec; top: number; valleyDepth: number };
  /** How jagged: ridges on the peaks. */
  ridges: null | { noise: NoiseSpec; weight: number };
  /** Coastline and cliffs: 3D detail. */
  detail: null | { noise: NoiseSpec; weight: number };
}

export interface CavesLand {
  kind: 'caves';
  roof: boolean;
  rock: string;
  lakes: 'water' | 'lava' | 'none';
  glow: string | null;
}

export interface EmptyLand {
  kind: 'empty';
}

/** Minecraft's land: the overworld's noise settings by id (reshaping is B923's; S2). */
export interface MinecraftLand {
  kind: 'minecraft';
}

export interface Biomes {
  /** `fixed`: one biome; `bands`: even temperature bands (what the flows write); `shares` the allocator (S3). */
  layout: 'fixed' | 'bands';
  list: string[];
  /** Deep ocean, ocean and beach by continentalness (only with continents). */
  seaBiomes: boolean;
  /** The temperature noise (How big are the biomes). */
  climate: NoiseSpec | null;
}

export interface Design {
  name: { display: string; id: string };
  land: MsmLand | CavesLand | EmptyLand | MinecraftLand;
  biomes: Biomes;
  /** Surface: snow above this height. */
  snowLine: number | null;
}

export interface Element {
  id: string;
  kind: string;
  data: Json;
}

const round = (v: number): number => Math.round(v * 10000) / 10000;
const add = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:add', left, right });
const mul = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:mul', left, right });
const min = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:min', left, right });
const max = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:max', left, right });
const abs = (input: Json): JsonObject => ({ type: 'minecraft:abs', input });
const noiseAt = (noise: string, xz: number, y: number): JsonObject => ({
  type: 'minecraft:noise',
  noise,
  xz_scale: xz,
  y_scale: y,
});
const gradientY = (y0: number, v0: number, y1: number, v1: number): JsonObject => ({
  type: 'minecraft:gradient',
  axis: 'y',
  from_coordinate: y0,
  from_value: round(v0),
  to_coordinate: y1,
  to_value: round(v1),
});
const slope = (surface: number, scale: number, minY: number, maxY: number): JsonObject =>
  gradientY(minY, (surface - minY) / scale, maxY, (surface - maxY) / scale);

const block = (id: string): JsonObject => ({ type: 'minecraft:block', result_state: id });
const when = (c: Json, then: Json): JsonObject => ({
  type: 'minecraft:condition',
  if_true: c,
  then_run: then,
});
const depth = (add_surface_depth: boolean, secondary: number, surface_type = 'floor'): JsonObject => ({
  type: 'minecraft:stone_depth',
  offset: 0,
  surface_type,
  add_surface_depth,
  secondary_depth_range: secondary,
});
const ABOVE_WATER: JsonObject = {
  type: 'minecraft:water',
  offset: -1,
  surface_depth_multiplier: 0,
  add_stone_depth: false,
};
const yAbove = (y: number): JsonObject => ({
  type: 'minecraft:y_above',
  anchor: { absolute: y },
  surface_depth_multiplier: 0,
  add_stone_depth: false,
});
const BEDROCK: JsonObject = when(
  {
    type: 'minecraft:vertical_gradient',
    random_name: 'minecraft:bedrock_floor',
    true_at_and_below: { above_bottom: 0 },
    false_at_and_above: { above_bottom: 5 },
  },
  block('minecraft:bedrock'),
);

/** Ground by biome class: the surface rule is a function of the biome list and the snow line only. */
const CLASSES = {
  sandy: ['minecraft:desert', 'minecraft:beach', 'minecraft:snowy_beach'],
  redSandy: ['minecraft:badlands'],
  mycelium: ['minecraft:mushroom_fields'],
  stony: ['minecraft:stony_peaks'],
};

function surfaceRule(biomes: string[], snowLine: number | null): JsonObject {
  const of = (list: string[]) => list.filter((b) => biomes.includes(b));
  const seq: Json[] = [BEDROCK];
  if (snowLine !== null) seq.push(when(yAbove(snowLine), when(depth(true, 0), block('minecraft:snow_block'))));
  const sandy = of(CLASSES.sandy);
  if (sandy.length > 0)
    seq.push(
      when({ type: 'minecraft:biome', biome_is: sandy }, {
        type: 'minecraft:sequence',
        sequence: [when(depth(true, 0), block('minecraft:sand')), when(depth(true, 6), block('minecraft:sandstone'))],
      }),
    );
  const red = of(CLASSES.redSandy);
  if (red.length > 0)
    seq.push(
      when({ type: 'minecraft:biome', biome_is: red }, {
        type: 'minecraft:sequence',
        sequence: [
          when(depth(false, 0), block('minecraft:red_sand')),
          when(depth(true, 6), block('minecraft:terracotta')),
        ],
      }),
    );
  const stony = of(CLASSES.stony);
  if (stony.length > 0) seq.push(when({ type: 'minecraft:biome', biome_is: stony }, block('minecraft:stone')));
  const mycelium = of(CLASSES.mycelium);
  seq.push(
    when(depth(false, 0), {
      type: 'minecraft:sequence',
      sequence: [
        when(ABOVE_WATER, {
          type: 'minecraft:sequence',
          sequence: [
            ...(mycelium.length > 0
              ? [when({ type: 'minecraft:biome', biome_is: mycelium }, block('minecraft:mycelium'))]
              : []),
            block('minecraft:grass_block'),
          ],
        }),
        block('minecraft:sand'),
      ],
    }),
    when(depth(true, 0), {
      type: 'minecraft:sequence',
      sequence: [when(ABOVE_WATER, block('minecraft:dirt')), block('minecraft:sand')],
    }),
    block('minecraft:stone'),
  );
  return { type: 'minecraft:sequence', sequence: seq };
}

type Range = [number, number];
function entry(biome: string, r: { t?: Range; c?: Range }): JsonObject {
  const range = (v?: Range): Json => [...(v ?? [-2, 2])].map(round);
  return {
    biome,
    parameters: {
      temperature: range(r.t),
      humidity: range(),
      continentalness: range(r.c),
      erosion: [-2, 2],
      weirdness: [-2, 2],
      depth: 0,
      offset: 0,
    },
  };
}

/** Even temperature bands, coldest first (the flows' layout). */
function bands(list: string[], c?: Range): JsonObject[] {
  const step = 2 / list.length;
  return list.map((b, i) =>
    entry(b, {
      t: [i === 0 ? -2 : -1 + step * i, i === list.length - 1 ? 2 : -1 + step * (i + 1)],
      ...(c === undefined ? {} : { c }),
    }),
  );
}

export interface LowerTarget {
  /** `TargetFacts.worldgen.noiseSettingsDefaultBlock`. */
  defaultBlock: boolean;
  /** The caves land kind's dimension type (B923 needs presets of its own; the spike borrows the library's). */
  cavesType(roof: boolean, minY: number, height: number): JsonObject;
}

const VANILLA_NETHER: JsonObject = {
  type: 'minecraft:the_nether',
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:nether',
    biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:nether' },
  },
};
const VANILLA_END: JsonObject = {
  type: 'minecraft:the_end',
  generator: { type: 'minecraft:noise', settings: 'minecraft:end', biome_source: { type: 'minecraft:the_end' } },
};

export function lowerDesign(ns: string, design: Design, target: LowerTarget): Element[] {
  const id = design.name.id;
  const file = (p: string) => `${ns}:${id}/${p}`;
  const noiseId = (n: string) => `${ns}:${id}/noise/${n}`;
  const settingsId = `${ns}:${id}/terrain`;
  const out: Element[] = [];
  const noises: Element[] = [];
  const fns: Element[] = [];
  const putNoise = (name: string, spec: NoiseSpec) =>
    noises.push({
      id: noiseId(name),
      kind: 'minecraft:worldgen/noise',
      data: { base_octave: spec.octave, octave_count: spec.amplitudes.length, amplitude_modifiers: [...spec.amplitudes] },
    });
  const putFn = (name: string, data: Json) =>
    fns.push({ id: file(name), kind: 'minecraft:worldgen/density_function', data });
  const router = (fields: JsonObject): JsonObject => ({
    temperature: 0,
    vegetation: 0,
    continents: 0,
    erosion: 0,
    depth: 0,
    ridges: 0,
    chunk_surface_level: 0,
    ...fields,
  });
  const withDefault = (s: JsonObject, rock: string): JsonObject =>
    target.defaultBlock ? { ...s, default_block: rock } : s;

  let overworld: JsonObject;
  const b = design.biomes;
  const land = design.land;
  if (land.kind === 'msm') {
    const maxY = land.minY + land.height;
    const shore = land.continents?.shore ?? 0;
    const surface = land.base - (land.continents?.rise ?? 0) * shore;
    let final: JsonObject = slope(surface, land.scale, land.minY, maxY);
    const fields: JsonObject = {};
    const spawn: Json[] = [];
    if (land.continents) {
      putNoise('land', land.continents.noise);
      putFn('continents', noiseAt(noiseId('land'), 1, 0));
      final = add(final, mul(round(land.continents.rise / land.scale), file('continents')));
      fields.continents = file('continents');
      spawn.push({ [file('continents')]: [round(shore + 0.1), 2] });
    }
    if (land.mountains) putNoise('mountains', land.mountains.noise);
    if (b.climate) {
      putNoise('temperature', b.climate);
      putFn('temperature', noiseAt(noiseId('temperature'), 1, 0));
      fields.temperature = file('temperature');
    }
    if (land.hills) {
      putNoise('hills', land.hills.noise);
      final = add(final, mul(land.hills.weight, noiseAt(noiseId('hills'), 1, 0)));
    }
    if (land.mountains) {
      putFn('mountains', noiseAt(noiseId('mountains'), 1, 0));
      const peaks = max(file('mountains'), 0);
      final = add(final, mul(round((land.mountains.top - land.base) / 0.6 / land.scale), peaks));
      final = add(final, mul(round(land.mountains.valleyDepth / land.scale), min(file('mountains'), 0)));
      if (land.ridges) {
        putNoise('ridges', land.ridges.noise);
        final = add(final, mul(land.ridges.weight, mul(abs(noiseAt(noiseId('ridges'), 1, 0)), peaks)));
      }
    }
    if (land.detail) {
      putNoise('detail', land.detail.noise);
      final = add(final, mul(land.detail.weight, noiseAt(noiseId('detail'), 1, 1)));
    }
    putFn('final_density', final);
    fields.final_density = file('final_density');
    let source: JsonObject;
    let listed: string[];
    if (b.layout === 'fixed') {
      source = { type: 'minecraft:fixed', biome: b.list[0] as string };
      listed = [b.list[0] as string];
    } else if (b.seaBiomes && land.continents) {
      const entries = [
        entry('minecraft:deep_ocean', { c: [-2, shore - 0.35] }),
        entry('minecraft:ocean', { c: [shore - 0.35, shore - 0.01] }),
        entry('minecraft:beach', { c: [shore - 0.01, shore + 0.04] }),
        ...bands(b.list, [shore + 0.04, 2]),
      ];
      source = { type: 'minecraft:multi_noise', biomes: entries };
      listed = entries.map((e) => String(e.biome));
    } else {
      source = { type: 'minecraft:multi_noise', biomes: bands(b.list) };
      listed = [...b.list];
    }
    out.push({
      id: settingsId,
      kind: 'minecraft:worldgen/noise_settings',
      data: withDefault(
        {
          sea_level: land.seaLevel,
          disable_mob_generation: false,
          legacy_random_source: false,
          default_fluid: 'minecraft:water',
          noise: { min_y: land.minY, height: land.height },
          noise_router: router(fields),
          spawn_target: spawn,
          material_rule: surfaceRule(listed, design.snowLine),
        },
        'minecraft:stone',
      ),
    });
    overworld = { type: 'minecraft:overworld', generator: { type: 'minecraft:noise', settings: settingsId, biome_source: source } };
  } else if (land.kind === 'empty') {
    putFn('final_density', -1);
    out.push({
      id: settingsId,
      kind: 'minecraft:worldgen/noise_settings',
      data: withDefault(
        {
          sea_level: -64,
          disable_mob_generation: false,
          legacy_random_source: false,
          default_fluid: 'minecraft:air',
          noise: { min_y: -64, height: 384 },
          noise_router: router({ final_density: file('final_density') }),
          spawn_target: [],
          material_rule: block('minecraft:stone'),
        },
        'minecraft:stone',
      ),
    });
    overworld = {
      type: 'minecraft:overworld',
      generator: { type: 'minecraft:noise', settings: settingsId, biome_source: { type: 'minecraft:fixed', biome: b.list[0] as string } },
    };
  } else if (land.kind === 'minecraft') {
    overworld = {
      type: 'minecraft:overworld',
      generator: {
        type: 'minecraft:noise',
        settings: 'minecraft:overworld',
        biome_source:
          b.layout === 'fixed'
            ? { type: 'minecraft:fixed', biome: b.list[0] as string }
            : { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
      },
    };
  } else {
    const minY = 0;
    const height = land.roof ? 128 : 192;
    const top = minY + height;
    const caverns = add(0.2, mul(-1, noiseAt(noiseId('caverns'), 1, 1.6)));
    const tunnels = add(
      mul(5, max(abs(noiseAt(noiseId('tunnels_a'), 1, 1)), abs(noiseAt(noiseId('tunnels_b'), 1, 1)))),
      -0.35,
    );
    let open: JsonObject = min(caverns, tunnels);
    open = land.roof
      ? max(open, gradientY(top - 24, -2, top - 8, 2))
      : min(open, add(gradientY(110, 1.5, 160, -1.5), mul(0.5, noiseAt(noiseId('hills'), 1, 0))));
    putFn('final_density', max(gradientY(minY, 2, minY + 10, -2), open));
    putNoise('caverns', { octave: -6, amplitudes: [1, 0.5] });
    putNoise('tunnels_a', { octave: -5, amplitudes: [1] });
    putNoise('tunnels_b', { octave: -5, amplitudes: [1] });
    if (!land.roof) putNoise('hills', { octave: -7, amplitudes: [1, 0.5] });
    const seq: Json[] = [BEDROCK];
    if (land.glow !== null) {
      putNoise('glow', { octave: -4, amplitudes: [1] });
      seq.push(
        when(
          depth(false, 0, 'ceiling'),
          when({ type: 'minecraft:noise_threshold', noise: noiseId('glow'), min_threshold: 0.35, max_threshold: 9 }, block(land.glow)),
        ),
      );
    }
    if (!land.roof)
      seq.push(
        when(yAbove(100), {
          type: 'minecraft:sequence',
          sequence: [when(depth(false, 0), block('minecraft:grass_block')), when(depth(true, 0), block('minecraft:dirt'))],
        }),
      );
    seq.push(block(land.rock));
    const fluid = { water: 'minecraft:water', lava: 'minecraft:lava', none: 'minecraft:air' }[land.lakes];
    out.push({
      id: settingsId,
      kind: 'minecraft:worldgen/noise_settings',
      data: withDefault(
        {
          sea_level: land.lakes === 'none' ? minY : 20,
          disable_mob_generation: false,
          legacy_random_source: false,
          default_fluid: fluid,
          noise: { min_y: minY, height },
          noise_router: router({ final_density: file('final_density') }),
          spawn_target: [],
          material_rule: { type: 'minecraft:sequence', sequence: seq },
        },
        land.rock,
      ),
    });
    const typeId = `${ns}:${id}_type`;
    out.push({ id: typeId, kind: 'minecraft:dimension_type', data: target.cavesType(land.roof, minY, height) });
    overworld = {
      type: typeId,
      generator: { type: 'minecraft:noise', settings: settingsId, biome_source: { type: 'minecraft:fixed', biome: b.list[0] as string } },
    };
  }
  out.push(...fns, ...noises);
  out.push({
    id: `${ns}:${id}`,
    kind: 'minecraft:worldgen/world_preset',
    data: {
      dimensions: {
        'minecraft:overworld': overworld,
        'minecraft:the_nether': structuredClone(VANILLA_NETHER),
        'minecraft:the_end': structuredClone(VANILLA_END),
      },
    },
  });
  out.push({ id: 'minecraft:normal', kind: 'minecraft:tag/worldgen/world_preset', data: { values: [`${ns}:${id}`] } });
  out.push({ id: `${ns}:en_us`, kind: 'minecraft:lang', data: { [`generator.${ns}.${id}`]: design.name.display } });
  return out;
}
