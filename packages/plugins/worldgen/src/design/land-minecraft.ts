/**
 * **Minecraft's land, reshaped** (ADR 0139 D3; B920 S2, `make_designs.py` `mc_land`): the
 * overworld's own density functions named by id (`designer.minecraftLand.families`), wrapped
 * where a control asks, never copied. Only these controls apply (ADR 0139 L9); the validator says
 * "Minecraft's land does not honour <control>" for any other set by hand:
 *
 * - the family (normal, large biomes, amplified): the router inputs of that family;
 * - the sea level;
 * - fewer caves: `max(final density, k (surface - 8 - y))`, solid from about 8 blocks under the
 *   overworld's preliminary surface down;
 * - the biome size: an own climate noise at the overworld's climate noises by id, at a scale of
 *   its own, shifted as the overworld's are;
 * - warmer or colder, wetter or drier: added to the temperature and the vegetation;
 * - the biomes: vanilla's own layout by id (Like Minecraft), one biome, or the list in bands or
 *   by the allocator over the land's continentalness with the sea biomes around it.
 *
 * A design that changes none of the land's own settings names the target's overworld noise
 * settings by id (`minecraftLand.noiseSettings`) and writes no settings of its own; its biome
 * layout alone is the World Type's.
 */
import type { Json, OutputFile } from '@msm/plugin-api';
import { biomeEntry, firstBiome, type LandRegion, landEntries } from './biomes';
import {
  add,
  DEFAULT_ROCK,
  DEFAULT_SEA_LEVEL,
  type DesignContext,
  gradientY,
  type JsonObject,
  type LandFiles,
  max,
  mul,
  noiseAt,
  noiseOverworld,
  noiseSettings,
  OVERWORLD_HEIGHT,
  OVERWORLD_MIN_Y,
  round,
  router,
} from './context';

/**
 * Where Minecraft's own land turns from deep ocean to ocean, ocean to beach and beach to land on
 * its continentalness (B920 S2's stand-in biomes, measured on the game there). A property of the
 * overworld's continents; a candidate fact for `designer.minecraftLand` (B923's report).
 */
const SEA = { deepOcean: -0.455, ocean: -0.19, beach: -0.11 } as const;

const nonZero = (value: number | undefined): value is number =>
  typeof value === 'number' && value !== 0;

/** Whether a Minecraft's land design changes the land's own settings (not only the biomes). */
export function reshapesMinecraftLand(ctx: DesignContext): boolean {
  const design = ctx.design;
  const minecraft = design.minecraft;
  return (
    (minecraft?.family ?? 'normal') !== 'normal' ||
    (design.land_and_sea?.sea_level ?? DEFAULT_SEA_LEVEL) !== DEFAULT_SEA_LEVEL ||
    nonZero(minecraft?.fewer_caves) ||
    minecraft?.biome_scale !== undefined ||
    nonZero(design.biomes?.warmer) ||
    nonZero(design.biomes?.wetter) ||
    design.more?.legacy_random_source === true
  );
}

/** The biome source of a design on Minecraft's land. */
function biomeSource(ctx: DesignContext): JsonObject {
  const design = ctx.design;
  if (design.minecraft?.like_minecraft === true) {
    return {
      type: 'minecraft:multi_noise',
      preset: ctx.designer.minecraftLand.biomeParameterList,
    };
  }
  if (design.biomes?.layout === 'fixed') return { type: 'minecraft:fixed', biome: firstBiome(ctx) };
  // Minecraft's land always has its oceans: the sea biomes are always around the land.
  const region: LandRegion = { continentalness: [SEA.beach, 2], weirdness: [-2, 2] };
  return {
    type: 'minecraft:multi_noise',
    biomes: [
      biomeEntry('minecraft:deep_ocean', { continentalness: [-2, SEA.deepOcean] }),
      biomeEntry('minecraft:ocean', { continentalness: [SEA.deepOcean, SEA.ocean] }),
      biomeEntry('minecraft:beach', { continentalness: [SEA.ocean, SEA.beach] }),
      ...landEntries(ctx, region),
    ],
  };
}

/** The files and overworld of a design on Minecraft's land. */
export function minecraftLand(ctx: DesignContext): LandFiles {
  const facts = ctx.designer.minecraftLand;
  const source = biomeSource(ctx);
  if (!reshapesMinecraftLand(ctx)) {
    return {
      files: [],
      overworld: noiseOverworld('minecraft:overworld', facts.noiseSettings, source),
    };
  }
  const design = ctx.design;
  const minecraft = design.minecraft;
  const family = facts.families[minecraft?.family ?? 'normal'];
  const functions: OutputFile[] = [];
  const putFunction = (name: string, data: Json): string => {
    functions.push(ctx.worldgen('density_function', name, data));
    return ctx.own(name);
  };
  const minY = OVERWORLD_MIN_Y;
  const maxY = OVERWORLD_MIN_Y + OVERWORLD_HEIGHT;

  let finalDensity: string = family.finalDensity;
  const fewer = minecraft?.fewer_caves;
  if (nonZero(fewer)) {
    // k (surface - 8 - y): the y term as a gradient of the design's own over the world's height.
    const below = add(family.preliminarySurfaceLevel, gradientY(minY, -8 - minY, maxY, -8 - maxY));
    finalDensity = putFunction('final_density', max(family.finalDensity, mul(round(fewer), below)));
  }

  let temperature: Json = family.temperature;
  let vegetation: Json = family.vegetation;
  const biomeScale = minecraft?.biome_scale;
  if (biomeScale !== undefined) {
    const shifted = (noise: string): JsonObject => ({
      ...noiseAt(noise, round(biomeScale), 0),
      shift_x: facts.shift.x,
      shift_y: 0,
      shift_z: facts.shift.z,
    });
    temperature = shifted(facts.climateNoises.temperature);
    vegetation = shifted(facts.climateNoises.vegetation);
  }
  const warmer = design.biomes?.warmer;
  if (nonZero(warmer)) temperature = add(round(warmer), temperature);
  const wetter = design.biomes?.wetter;
  if (nonZero(wetter)) vegetation = add(round(wetter), vegetation);
  const temperatureId =
    typeof temperature === 'string' ? temperature : putFunction('temperature', temperature);
  const vegetationId =
    typeof vegetation === 'string' ? vegetation : putFunction('vegetation', vegetation);

  const noises = ctx.designer.aquiferNoises;
  const settings = noiseSettings(ctx, {
    sea_level: design.land_and_sea?.sea_level ?? DEFAULT_SEA_LEVEL,
    disable_mob_generation: false,
    legacy_random_source: design.more?.legacy_random_source === true,
    default_fluid: 'minecraft:water',
    noise: { min_y: minY, height: OVERWORLD_HEIGHT },
    noise_router: router(ctx, {
      temperature: temperatureId,
      vegetation: vegetationId,
      continents: family.continents,
      erosion: family.erosion,
      depth: family.depth,
      ridges: family.ridges,
      chunk_surface_level: family.chunkSurfaceLevel,
      final_density: finalDensity,
    }),
    spawn_target: [],
    material_rule: facts.materialRule,
    aquifers: {
      barrier: noiseAt(noises.barrier, 1, 0.5),
      fluid_level_floodedness: noiseAt(noises.floodedness, 1, 0.67),
      fluid_level_spread: noiseAt(noises.spread, 1, 0.7),
      lava: noiseAt(noises.lava, 1, 1),
      exclusion: -0.2,
      surface_level: family.preliminarySurfaceLevel,
    },
    default_block: DEFAULT_ROCK,
  });
  return {
    files: [ctx.worldgen('noise_settings', 'terrain', settings), ...functions],
    overworld: noiseOverworld('minecraft:overworld', ctx.own('terrain'), source),
  };
}
