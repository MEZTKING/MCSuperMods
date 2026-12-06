/**
 * The stub lowering of `msm:world_design` (B922; B923 replaces it with the design's own lowering):
 * whatever the design says, it writes the files the Make a world flow **Islands** writes at its
 * default answers (middle-sized islands, about half sea, grass and woods and cherry blossom, many
 * trees), named after the design's element id and display name, so that the screen (B926) and the
 * lowering (B923) can be built side by side. Written by hand here: a built-in plugin cannot import
 * the library, where the flow lives (`packages/plugins/library/src/starters/custom-world.ts`).
 *
 * The files: the world preset (the overworld on the design's own noise settings and an inline
 * multi-noise biome list, the Nether and the End vanilla's by id), its noise settings (with
 * `default_block` only where the target's noise settings have that field), three density
 * functions, three noises, the `#minecraft:normal` world preset tag entry and the English name of
 * the World Type button.
 */
import type { Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { noiseSettingsHaveDefaultBlock } from '../kinds/per-target';
import { dataPath, splitResourceLocation } from '../lowering/paths';

type JsonObject = { [key: string]: Json };

/** The Islands flow's default answers, as the flow turns them into numbers. */
const SEA_LEVEL = 63;
const MIN_Y = -64;
const HEIGHT = 384;
/** Middle-sized islands: the land noise's lowest octave. */
const LAND_OCTAVE = -8;
/** About half sea: the land noise's value at the shore. */
const SHORE = 0.05;
/** Blocks per unit of the slope, and blocks the land rises per unit of the land noise. */
const SCALE = 24;
const RISE = 48;
/** Grass and woods, and cherry blossom, with many trees: coldest first. */
const LAND_BIOMES = ['minecraft:forest', 'minecraft:cherry_grove'] as const;
const ROCK = 'minecraft:stone';

const round = (value: number): number => Math.round(value * 10000) / 10000;
const add = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:add', left, right });
const mul = (left: Json, right: Json): JsonObject => ({ type: 'minecraft:mul', left, right });
const block = (id: string): JsonObject => ({ type: 'minecraft:block', result_state: id });
const when = (condition: Json, then: Json): JsonObject => ({
  type: 'minecraft:condition',
  if_true: condition,
  then_run: then,
});
const sequence = (rules: Json[]): JsonObject => ({ type: 'minecraft:sequence', sequence: rules });
const noiseAt = (noise: string, xzScale: number, yScale: number): JsonObject => ({
  type: 'minecraft:noise',
  noise,
  xz_scale: xzScale,
  y_scale: yScale,
});
const stoneDepth = (addSurfaceDepth: boolean, secondary: number): JsonObject => ({
  type: 'minecraft:stone_depth',
  offset: 0,
  surface_type: 'floor',
  add_surface_depth: addSurfaceDepth,
  secondary_depth_range: secondary,
});
const ABOVE_WATER: JsonObject = {
  type: 'minecraft:water',
  offset: -1,
  surface_depth_multiplier: 0,
  add_stone_depth: false,
};

/** A multi-noise biome entry over the whole climate but the given ranges. */
function biomeEntry(
  biome: string,
  ranges: { temperature?: readonly [number, number]; continentalness: readonly [number, number] },
): JsonObject {
  const range = (value: readonly [number, number] | undefined): Json =>
    [...(value ?? [-2, 2])].map(round);
  return {
    biome,
    parameters: {
      temperature: range(ranges.temperature),
      humidity: range(undefined),
      continentalness: range(ranges.continentalness),
      erosion: [-2, 2],
      weirdness: [-2, 2],
      depth: 0,
      offset: 0,
    },
  };
}

/** The land biomes in even temperature bands, coldest first, on the land's continentalness. */
function landBands(): JsonObject[] {
  const step = 2 / LAND_BIOMES.length;
  return LAND_BIOMES.map((biome, i) =>
    biomeEntry(biome, {
      temperature: [
        i === 0 ? -2 : -1 + step * i,
        i === LAND_BIOMES.length - 1 ? 2 : -1 + step * (i + 1),
      ],
      continentalness: [SHORE + 0.04, 2],
    }),
  );
}

/** The surface: bedrock at the floor, sand and sandstone on the beach, grass, dirt and stone. */
const MATERIAL_RULE: JsonObject = sequence([
  when(
    {
      type: 'minecraft:vertical_gradient',
      random_name: 'minecraft:bedrock_floor',
      true_at_and_below: { above_bottom: 0 },
      false_at_and_above: { above_bottom: 5 },
    },
    block('minecraft:bedrock'),
  ),
  when(
    { type: 'minecraft:biome', biome_is: ['minecraft:beach'] },
    sequence([
      when(stoneDepth(true, 0), block('minecraft:sand')),
      when(stoneDepth(true, 6), block('minecraft:sandstone')),
    ]),
  ),
  when(
    stoneDepth(false, 0),
    sequence([
      when(ABOVE_WATER, sequence([block('minecraft:grass_block')])),
      block('minecraft:sand'),
    ]),
  ),
  when(
    stoneDepth(true, 0),
    sequence([when(ABOVE_WATER, block('minecraft:dirt')), block('minecraft:sand')]),
  ),
  block(ROCK),
]);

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
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:end',
    biome_source: { type: 'minecraft:the_end' },
  },
};

/**
 * The Islands flow's files at its default answers, named after the design `id`.
 *
 * @param id - The design's element id, `<ns>:<path>`: the World Type's id; its other files are
 *   under `<ns>:<path>/`.
 * @param displayName - The World Type button's English name.
 * @param target - The target's facts (folder names, whether noise settings have
 *   `default_block`).
 * @returns The files, in a fixed order.
 * @throws {@link WorldgenLoweringError} If `id` is not a valid resource location.
 */
export function islandsDefaultFiles(
  id: string,
  displayName: string,
  target: TargetFacts,
): OutputFile[] {
  const { namespace, path } = splitResourceLocation(id);
  const own = (name: string): string => `${namespace}:${path}/${name}`;
  const settingsId = own('terrain');
  const continents = own('continents');
  const worldgen = (registry: string, file: string, contents: Json): OutputFile => ({
    path: dataPath(target, 'worldgen', namespace, file, registry),
    contents,
    layer: 'datapack',
    schema: `resource:worldgen/${registry}`,
  });

  const surface = SEA_LEVEL - RISE * SHORE;
  const maxY = MIN_Y + HEIGHT;
  const finalDensity = add(
    add(
      {
        type: 'minecraft:gradient',
        axis: 'y',
        from_coordinate: MIN_Y,
        from_value: round((surface - MIN_Y) / SCALE),
        to_coordinate: maxY,
        to_value: round((surface - maxY) / SCALE),
      },
      mul(round(RISE / SCALE), continents),
    ),
    mul(0.15, noiseAt(own('noise/detail'), 1, 1)),
  );
  const biomes: JsonObject[] = [
    biomeEntry('minecraft:deep_ocean', { continentalness: [-2, SHORE - 0.35] }),
    biomeEntry('minecraft:ocean', { continentalness: [SHORE - 0.35, SHORE - 0.01] }),
    biomeEntry('minecraft:beach', { continentalness: [SHORE - 0.01, SHORE + 0.04] }),
    ...landBands(),
  ];
  const settings: JsonObject = {
    sea_level: SEA_LEVEL,
    disable_mob_generation: false,
    legacy_random_source: false,
    default_fluid: 'minecraft:water',
    noise: { min_y: MIN_Y, height: HEIGHT },
    noise_router: {
      temperature: own('temperature'),
      vegetation: 0,
      continents,
      erosion: 0,
      depth: 0,
      ridges: 0,
      chunk_surface_level: 0,
      final_density: own('final_density'),
    },
    spawn_target: [{ [continents]: [round(SHORE + 0.1), 2] }],
    material_rule: structuredClone(MATERIAL_RULE),
  };
  if (noiseSettingsHaveDefaultBlock(target)) settings.default_block = ROCK;
  const noise = (octave: number, amplitudes: number[]): JsonObject => ({
    base_octave: octave,
    octave_count: amplitudes.length,
    amplitude_modifiers: amplitudes,
  });

  return [
    worldgen('world_preset', path, {
      dimensions: {
        'minecraft:overworld': {
          type: 'minecraft:overworld',
          generator: {
            type: 'minecraft:noise',
            settings: settingsId,
            biome_source: { type: 'minecraft:multi_noise', biomes },
          },
        },
        'minecraft:the_nether': structuredClone(VANILLA_NETHER),
        'minecraft:the_end': structuredClone(VANILLA_END),
      },
    }),
    worldgen('noise_settings', `${path}/terrain`, settings),
    worldgen('density_function', `${path}/continents`, noiseAt(own('noise/land'), 1, 0)),
    worldgen('density_function', `${path}/temperature`, noiseAt(own('noise/temperature'), 1, 0)),
    worldgen('density_function', `${path}/final_density`, finalDensity),
    worldgen('noise', `${path}/noise/land`, noise(LAND_OCTAVE, [1, 0.6, 0.3, 0.15])),
    worldgen('noise', `${path}/noise/temperature`, noise(LAND_OCTAVE - 1, [1, 0.5])),
    worldgen('noise', `${path}/noise/detail`, noise(-5, [1, 0.5])),
    {
      path: dataPath(target, 'tags', 'minecraft', 'normal', 'worldgen/world_preset'),
      contents: { values: [id] },
      layer: 'datapack',
      schema: 'tag:worldgen/world_preset',
      merge: 'tag',
    },
    {
      path: `assets/${namespace}/${target.folders.resource.lang}/en_us.json`,
      contents: { [`generator.${namespace}.${path.replaceAll('/', '.')}`]: displayName },
      layer: 'resourcepack',
      schema: '::java::assets::lang::Lang',
      merge: 'object',
    },
  ];
}
