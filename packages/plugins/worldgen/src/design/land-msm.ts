/**
 * **MCSuperMods land** (ADR 0139 D2, D3): MSM's own noises and density functions in one
 * parameterised recipe, the union of the spike B920's two recipes, read and rewritten here
 * (`docs/reference/spikes/b920/spike-src/flows/recipe.ts`, S7, and `make_designs.py` `msm_land`,
 * S1). Each term is written only when its control is on; a term that is off writes nothing:
 *
 * - S7 (the Make a world flows): a slope at `base` (blocks per density unit `scale`), the
 *   continents (a land noise, the shore and how far the land rises), hills, mountains with their
 *   valleys, ridges on the peaks, 3D detail; bands or one biome; a snow line.
 * - S1 (a design of its own): a coast noise on the continents, mountains, ridges and rivers only
 *   inland, rivers (a channel cut over a river noise, the river biome on its weirdness band), noise
 *   caves (caverns and two tunnel noises under a threshold), aquifers, big ore veins, deepslate
 *   from a height, a humidity noise and offsets on the climate.
 *
 * Noise ids are fixed (`<ns>:<path>/noise/<name>`) whatever the controls say, so moving a control
 * reshapes the same world (ADR 0139 D2). A design that uses only S7's terms is shaped as a flow
 * preset and lowers to exactly the files its flow writes (ADR 0139 D8): no cell cache, the bedrock
 * written in the surface rule. Any S1 term makes it a design of its own: its land and cave terms
 * are wrapped in the target's cell cache (`designer.cellCache`) and its bedrock is the target's
 * bedrock floor rule by id (`designer.bedrockFloorRule`).
 */
import type { Json, OutputFile } from '@msm/plugin-api';
import {
  firstBiome,
  type LandRegion,
  landEntries,
  listedBiomes,
  seaEntries,
  WHOLE,
  withRiver,
} from './biomes';
import {
  ABOVE_WATER,
  abs,
  add,
  block,
  clamp,
  DEFAULT_ROCK,
  DEFAULT_SEA_LEVEL,
  type DesignContext,
  gradientY,
  INLINE_BEDROCK,
  type JsonObject,
  type LandFiles,
  max,
  min,
  mul,
  noiseAt,
  noiseFile,
  noiseOverworld,
  noiseSettings,
  round,
  router,
  sequence,
  slope,
  stoneDepth,
  when,
  yAbove,
} from './context';
import { heightOf, heightType } from './height';
import { landSurfaces } from './lands';
import type { WorldDesignData, WorldDesignNoiseName } from './types';

/** The plugin's own shape of each noise when More options names none. */
const NOISE_DEFAULTS: Readonly<
  Record<WorldDesignNoiseName, { octave: number; amplitudes: readonly number[] }>
> = {
  land: { octave: -9, amplitudes: [1, 0.6, 0.3, 0.15] },
  coast: { octave: -6, amplitudes: [1, 0.5] },
  temperature: { octave: -9, amplitudes: [1, 0.5] },
  humidity: { octave: -9, amplitudes: [1, 0.5] },
  mountains: { octave: -8, amplitudes: [1, 0.5, 0.25] },
  ridges: { octave: -6, amplitudes: [1, 0.5] },
  hills: { octave: -7, amplitudes: [1, 0.5] },
  detail: { octave: -5, amplitudes: [1, 0.5] },
  river: { octave: -8, amplitudes: [1, 0.5] },
  caverns: { octave: -6, amplitudes: [1, 0.5] },
  tunnels: { octave: -5, amplitudes: [1] },
};

/** More options' defaults (`::msm::world_design::MoreOptions`). */
const DEFAULT_SCALE = 24;
const DEFAULT_RISE = 48;
const DEFAULT_CAVE_SCALE = -6;
/** Rivers' channel half-width in river noise units, per step (B920 S1). */
const RIVER_WIDTH = { few: 0.04, many: 0.09 } as const;
/** The cell grid a design's cell cache uses: 4 blocks across, 8 high (the noise cells). */
const CELL_XZ = 4;
const CELL_Y = 8;

const positive = (value: number | undefined): value is number =>
  typeof value === 'number' && value > 0;
const nonZero = (value: number | undefined): value is number =>
  typeof value === 'number' && value !== 0;

/**
 * The S1 terms a design uses, by plain name: empty for a design shaped as a Make a world flow
 * preset (ADR 0139 D2, D8). Only MCSuperMods land has them.
 */
export function ownDesignTerms(design: WorldDesignData): string[] {
  if (design.land !== 'msm') return [];
  const terms: string[] = [];
  if (positive(design.land_and_sea?.coastline)) terms.push('coastline');
  const rivers = design.hills_and_mountains?.rivers;
  if (rivers !== undefined && rivers !== 'none') terms.push('rivers');
  if (positive(design.underground?.caves)) terms.push('caves');
  const aquifers = design.underground?.aquifers;
  if (aquifers !== undefined && aquifers !== 'none') terms.push('aquifers');
  if (design.underground?.ore_veins === true) terms.push('ore veins');
  if (typeof design.underground?.deepslate === 'number') terms.push('deepslate');
  if (nonZero(design.biomes?.warmer)) terms.push('warmer or colder');
  if (nonZero(design.biomes?.wetter)) terms.push('wetter or drier');
  if (design.biomes?.layout === 'mix') terms.push('biome mix');
  if ((design.lands ?? []).length > 0) terms.push('land kinds of my own');
  const height = design.height;
  if (height !== undefined && (height.min_y !== -64 || height.height !== 384)) {
    terms.push('world height');
  }
  return terms;
}

/** Whether a design lowers as a Make a world flow preset: no cell cache, the flows' bytes. */
export function isFlowPreset(design: WorldDesignData): boolean {
  return design.land !== 'msm' || ownDesignTerms(design).length === 0;
}

/**
 * `input` in the target's cell cache (`designer.cellCache`): `interpolated` with its cell sizes,
 * or `upscale` linear on every axis (which the preview reads as `interpolated`, ADR 0119 F4).
 * No cache when the target has none, or names a type this plugin cannot write.
 */
export function cellCache(ctx: DesignContext, input: Json): Json {
  const type = ctx.designer.cellCache?.type;
  if (type === 'minecraft:interpolated') {
    return { type, input, cell_size_xz: CELL_XZ, cell_size_y: CELL_Y };
  }
  if (type === 'minecraft:upscale') {
    const axis = (size: number): JsonObject => ({ mode: 'interpolate_linear', cell_size: size });
    return { type, input, x: axis(CELL_XZ), y: axis(CELL_Y), z: axis(CELL_XZ) };
  }
  return input;
}

/** Ground by biome: the surface rule reads the listed biomes and the snow line only (S7). */
const CLASSES = {
  sandy: ['minecraft:desert', 'minecraft:beach', 'minecraft:snowy_beach'],
  redSandy: ['minecraft:badlands'],
  mycelium: ['minecraft:mushroom_fields'],
  stony: ['minecraft:stony_peaks'],
};

interface SurfaceOptions {
  readonly ownDesign: boolean;
  readonly snowLine: number | null;
  readonly oreVeins: boolean;
  readonly deepslate: number | null;
  readonly rock: string;
}

/** The surface rule of MCSuperMods land over the biomes `listed`. */
function surfaceRule(
  ctx: DesignContext,
  listed: readonly string[],
  options: SurfaceOptions,
): JsonObject {
  const of = (list: readonly string[]): string[] => list.filter((biome) => listed.includes(biome));
  const rules: Json[] = [
    options.ownDesign ? ctx.designer.bedrockFloorRule : structuredClone(INLINE_BEDROCK),
  ];
  if (options.oreVeins) rules.push(...ctx.designer.oreVeinRules);
  if (options.snowLine !== null) {
    rules.push(
      when(yAbove(options.snowLine), when(stoneDepth(true, 0), block('minecraft:snow_block'))),
    );
  }
  const sandy = of(CLASSES.sandy);
  if (sandy.length > 0) {
    rules.push(
      when(
        { type: 'minecraft:biome', biome_is: sandy },
        sequence([
          when(stoneDepth(true, 0), block('minecraft:sand')),
          when(stoneDepth(true, 6), block('minecraft:sandstone')),
        ]),
      ),
    );
  }
  const red = of(CLASSES.redSandy);
  if (red.length > 0) {
    rules.push(
      when(
        { type: 'minecraft:biome', biome_is: red },
        sequence([
          when(stoneDepth(false, 0), block('minecraft:red_sand')),
          when(stoneDepth(true, 6), block('minecraft:terracotta')),
        ]),
      ),
    );
  }
  const stony = of(CLASSES.stony);
  if (stony.length > 0) {
    rules.push(when({ type: 'minecraft:biome', biome_is: stony }, block('minecraft:stone')));
  }
  for (const land of landSurfaces(ctx)) {
    if (!listed.includes(land.biome)) continue;
    rules.push(
      when(
        { type: 'minecraft:biome', biome_is: [land.biome] },
        sequence([
          when(stoneDepth(false, 0), block(land.top)),
          when(stoneDepth(true, 0), block(land.under)),
        ]),
      ),
    );
  }
  const mycelium = of(CLASSES.mycelium);
  rules.push(
    when(
      stoneDepth(false, 0),
      sequence([
        when(
          ABOVE_WATER,
          sequence([
            ...(mycelium.length > 0
              ? [when({ type: 'minecraft:biome', biome_is: mycelium }, block('minecraft:mycelium'))]
              : []),
            block('minecraft:grass_block'),
          ]),
        ),
        block('minecraft:sand'),
      ]),
    ),
    when(
      stoneDepth(true, 0),
      sequence([when(ABOVE_WATER, block('minecraft:dirt')), block('minecraft:sand')]),
    ),
  );
  if (options.deepslate !== null) {
    rules.push(
      when(
        {
          type: 'minecraft:vertical_gradient',
          random_name: ctx.own('deepslate'),
          true_at_and_below: { absolute: options.deepslate },
          false_at_and_above: { absolute: options.deepslate + 8 },
        },
        block('minecraft:deepslate'),
      ),
    );
  }
  rules.push(block(options.rock));
  return sequence(rules);
}

/** The files and overworld of a design on MCSuperMods land. */
export function msmLand(ctx: DesignContext): LandFiles {
  const design = ctx.design;
  const more = design.more ?? {};
  const shapes = more.noises ?? {};
  const own = !isFlowPreset(design);
  const { minY, height } = heightOf(ctx);
  const maxY = minY + height;
  const seaLevel = design.land_and_sea?.sea_level ?? DEFAULT_SEA_LEVEL;
  const base = more.base ?? seaLevel;
  const scale = more.scale ?? DEFAULT_SCALE;
  const rise = more.continents_rise ?? DEFAULT_RISE;
  const shape = (name: WorldDesignNoiseName, octave?: number) => {
    const fallback = NOISE_DEFAULTS[name];
    return {
      octave: octave ?? shapes[name]?.octave ?? fallback.octave,
      amplitudes: shapes[name]?.amplitudes ?? fallback.amplitudes,
    };
  };

  const functions: OutputFile[] = [];
  const noises: OutputFile[] = [];
  const putNoise = (name: string, spec: { octave: number; amplitudes: readonly number[] }) =>
    noises.push(ctx.worldgen('noise', `noise/${name}`, noiseFile(spec.octave, spec.amplitudes)));
  const putFunction = (name: string, data: Json) =>
    functions.push(ctx.worldgen('density_function', name, data));
  const fields: JsonObject = {};

  const continents = design.land_and_sea?.continents;
  const shore = continents === undefined ? 0 : -continents.how_much_land;
  const coastline = design.land_and_sea?.coastline;
  const mountains = design.hills_and_mountains?.mountain_top;
  const jagged = design.hills_and_mountains?.jagged;
  const lowland = design.hills_and_mountains?.lowland_hills;
  const riverStep = design.hills_and_mountains?.rivers;
  const riverWidth =
    riverStep === 'few' || riverStep === 'many' ? (more.river_width ?? RIVER_WIDTH[riverStep]) : 0;
  const size = design.biomes?.size;
  const warmer = design.biomes?.warmer ?? 0;
  const wetter = design.biomes?.wetter ?? 0;
  const layout = design.biomes?.layout ?? 'mix';
  const caves = design.underground?.caves;

  let land: JsonObject = slope(
    base - (continents === undefined ? 0 : rise) * shore,
    scale,
    minY,
    maxY,
  );
  const spawn: Json[] = [];
  let inland: JsonObject | null = null;
  if (continents !== undefined) {
    const landNoise = shape('land', continents.size);
    putNoise('land', landNoise);
    let field: JsonObject = noiseAt(ctx.noise('land'), 1, 0);
    if (positive(coastline)) {
      putNoise('coast', shape('coast'));
      field = add(field, mul(coastline, noiseAt(ctx.noise('coast'), 1, 0)));
    }
    putFunction('continents', field);
    land = add(land, mul(round(rise / scale), ctx.own('continents')));
    fields.continents = ctx.own('continents');
    spawn.push({ [ctx.own('continents')]: [round(shore + 0.1), 2] });
    // A design of its own keeps mountains and rivers inland: 0 at the shore to 1 a little inland
    // (S1). The flows have no such mask.
    if (own) inland = clamp(mul(4, add(ctx.own('continents'), round(-(shore + 0.05)))), 0, 1);
  }
  const masked = (term: Json): Json => (inland === null ? term : mul(term, inland));
  if (mountains !== undefined) putNoise('mountains', shape('mountains'));
  if (size !== undefined) {
    putNoise('temperature', shape('temperature', size));
    const temperature = noiseAt(ctx.noise('temperature'), 1, 0);
    putFunction('temperature', nonZero(warmer) ? add(warmer, temperature) : temperature);
    fields.temperature = ctx.own('temperature');
    if (layout === 'mix' || nonZero(wetter)) {
      putNoise('humidity', shape('humidity', size));
      const humidity = noiseAt(ctx.noise('humidity'), 1, 0);
      putFunction('vegetation', nonZero(wetter) ? add(wetter, humidity) : humidity);
      fields.vegetation = ctx.own('vegetation');
    }
  }
  if (positive(lowland)) {
    putNoise('hills', shape('hills'));
    land = add(land, mul(round(lowland / scale), noiseAt(ctx.noise('hills'), 1, 0)));
  }
  if (mountains !== undefined) {
    putFunction('mountains', noiseAt(ctx.noise('mountains'), 1, 0));
    const peaks = max(ctx.own('mountains'), 0);
    land = add(land, mul(round((mountains - base) / 0.6 / scale), masked(peaks)));
    const valleys = more.valley_depth;
    if (positive(valleys)) {
      land = add(land, mul(round(valleys / scale), masked(min(ctx.own('mountains'), 0))));
    }
    if (positive(jagged)) {
      putNoise('ridges', shape('ridges'));
      land = add(land, mul(jagged, mul(abs(noiseAt(ctx.noise('ridges'), 1, 0)), masked(peaks))));
    }
  }
  if (positive(more.detail)) {
    putNoise('detail', shape('detail'));
    land = add(land, mul(more.detail, noiseAt(ctx.noise('detail'), 1, 1)));
  }
  if (riverWidth > 0) {
    putNoise('river', shape('river'));
    putFunction('river', noiseAt(ctx.noise('river'), 1, 0));
    fields.ridges = ctx.own('river');
    const channel = mul(
      round(1 / riverWidth),
      max(add(riverWidth, mul(-1, abs(ctx.own('river')))), 0),
    );
    land = add(land, mul(-1.4, masked(channel)));
  }

  if (own) {
    putFunction('land', land);
    let final: Json = ctx.own('land');
    if (positive(caves)) {
      const caveScale = more.cave_scale ?? DEFAULT_CAVE_SCALE;
      putNoise('caverns', shape('caverns', caveScale));
      putNoise('tunnels_a', shape('tunnels', caveScale + 1));
      putNoise('tunnels_b', shape('tunnels', caveScale + 1));
      const caverns = add(
        round(0.75 - 0.55 * caves),
        mul(-1, noiseAt(ctx.noise('caverns'), 1, 1.6)),
      );
      const tunnels = add(
        mul(
          5,
          max(
            abs(noiseAt(ctx.noise('tunnels_a'), 1, 1)),
            abs(noiseAt(ctx.noise('tunnels_b'), 1, 1)),
          ),
        ),
        round(-0.12 - 0.3 * caves),
      );
      // Caves only where the land is at least about 6 blocks deep, never through the floor.
      const open = max(min(caverns, tunnels), add(0.25, mul(-1, ctx.own('land'))));
      final = min(ctx.own('land'), open);
    }
    // A solid floor under everything, whatever the land and caves say (S1).
    final = max(gradientY(minY, 2, minY + 6, -2), final);
    putFunction('final_density', cellCache(ctx, final));
  } else {
    putFunction('final_density', land);
  }
  fields.final_density = ctx.own('final_density');

  let source: JsonObject;
  let listed: string[];
  if (layout === 'fixed') {
    const biome = firstBiome(ctx);
    source = { type: 'minecraft:fixed', biome };
    listed = [biome];
  } else {
    const sea = design.biomes?.sea_biomes === true && continents !== undefined;
    const region: LandRegion = {
      continentalness: sea ? [shore + 0.04, 2] : WHOLE,
      weirdness: WHOLE,
    };
    const entries = [
      ...(sea ? seaEntries(shore) : []),
      ...(riverWidth > 0 ? withRiver(ctx, region, riverWidth) : landEntries(ctx, region)),
    ];
    source = { type: 'minecraft:multi_noise', biomes: entries };
    listed = listedBiomes(entries);
  }

  const rock = design.surface?.rock ?? DEFAULT_ROCK;
  const settings: JsonObject = {
    sea_level: seaLevel,
    disable_mob_generation: false,
    legacy_random_source: more.legacy_random_source === true,
    default_fluid: 'minecraft:water',
    noise: { min_y: minY, height },
    noise_router: router(ctx, fields),
    spawn_target: spawn,
    material_rule: surfaceRule(ctx, listed, {
      ownDesign: own,
      snowLine: more.snow_line ?? null,
      oreVeins: design.underground?.ore_veins === true,
      deepslate: design.underground?.deepslate ?? null,
      rock,
    }),
    default_block: rock,
  };
  const aquifers = design.underground?.aquifers ?? 'none';
  if (aquifers !== 'none') {
    const noises = ctx.designer.aquiferNoises;
    const floodedness = noiseAt(noises.floodedness, 1, 0.67);
    settings.aquifers = {
      barrier: noiseAt(noises.barrier, 1, 0.5),
      fluid_level_floodedness: aquifers === 'wet' ? add(0.5, floodedness) : floodedness,
      fluid_level_spread: noiseAt(noises.spread, 1, 0.7),
      lava: noiseAt(noises.lava, 1, 1),
      exclusion: -0.2,
      surface_level: {
        type: 'minecraft:find_top_surface',
        density: ctx.own('land'),
        upper_bound: maxY - 8,
        lower_bound: minY,
        cell_height: 8,
      },
    };
  }
  const type = heightType(ctx);
  const files: OutputFile[] = [
    ctx.worldgen('noise_settings', 'terrain', noiseSettings(ctx, settings)),
    ...functions,
    ...noises,
    ...(type.file === null ? [] : [type.file]),
  ];
  return { files, overworld: noiseOverworld(type.type, ctx.own('terrain'), source) };
}
