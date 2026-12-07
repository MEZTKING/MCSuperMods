/**
 * The End of a design (ADR 0139 D17 as amended by the spike B1030, S18 to S20): the
 * `minecraft:the_end` stem of its World Type.
 *
 * - **Minecraft's End** (`end` absent or `kind: 'minecraft'`): the stem by id, exactly the bytes
 *   every design wrote before part 2 ({@link VANILLA_END}); no file.
 * - **An End of my own** (`own`): the spike's own End (`docs/reference/spikes/b1030/spike-src/
 *   make_designs.py`, `end_settings`, `own_end`), read and rewritten here: noise settings of the
 *   design's own, `<ns>:<path>/end/terrain`, with vanilla's End shape (height 128, `default_fluid`
 *   air, the material rule `designer.end.materialRule` by id) whose final density wraps vanilla's
 *   sloped cheese (`designer.end.slopedCheese`) in the End's fades and the target's cell cache
 *   type, as vanilla's End is (D17 as amended: D2's "no cell cache" is the overworld land's rule).
 *   The router's `continents` is a distance mask, below 0 inside `designer.end.middleRadius`, so
 *   a multi-noise source keeps `designer.end.middleBiome` (`the_end`) over the middle island
 *   exactly where vanilla has it: the dragon, its pillars and crystals, the exit portal and the
 *   gateways stay Minecraft's (S18, S20). Its `erosion` is vanilla's island density
 *   (`designer.end.islands`), which lays the outer biomes.
 *
 *   **How much outer island land** (`outer_islands`) adds a term to the sloped cheese, masked to 0
 *   inside `designer.end.outerFrom` and full from `designer.end.outerFull`, so the middle island
 *   and the ring around it never change (S19). **The outer biomes** (`outer_biomes`) do not
 *   change the land: absent, the four where vanilla's End lays them, by `erosion` at the recipe's
 *   thresholds ({@link OUTER_BANDS}); one biome (`fixed`, or a list of one) everywhere outside the
 *   middle; a mix of several by MSM's allocator over two climate noises of the End's own
 *   (`<ns>:<path>/end/noise/temperature`, `humidity`), which honours the shares as the overworld's
 *   mix does.
 *
 * Vanilla's `end` noise settings are never written with a data biome source: they give a
 * multi-noise source nothing that marks the middle, and without `the_end` there the pillars and
 * crystals are never built (S18). A target without `designer.end` lowers an End of my own as
 * Minecraft's End (the validator reports it).
 */
import type { EndDesignerFacts, Json, OutputFile } from '@msm/plugin-api';
import { allocate, type LandRegion } from './biomes';
import {
  add,
  clamp,
  type DesignContext,
  gradientY,
  type JsonObject,
  mul,
  noiseAt,
  noiseFile,
  noiseSettings,
  type Range,
  round,
  router,
  VANILLA_END,
} from './context';
import type { WorldDesignDimensionBiomes } from './types';

/**
 * Where vanilla's End lays its outer biomes on the island density (the router's `erosion`), as
 * the spike found them (S18: 98.8 % of the biome grid as vanilla's End on the older target,
 * 80.4 % on the newer, L17): constants of the recipe read from the island density's observed
 * range, not facts.
 */
export const OUTER_BANDS: readonly (readonly [string, Range])[] = [
  ['minecraft:end_highlands', [0.25, 2]],
  ['minecraft:end_midlands', [-0.0625, 0.25]],
  ['minecraft:end_barrens', [-0.21875, -0.0625]],
  ['minecraft:small_end_islands', [-2, -0.21875]],
];

/** Vanilla's End shape (S18): its height, the fades at the bottom and top, its 0.64 scale. */
const END_HEIGHT = 128;
const END_SCALE = 0.64;
/** The End's noise cell, the cell cache's size: 8 blocks across, 4 high. */
const CELL_XZ = 8;
const CELL_Y = 4;
/** The outer mix's own climate noises (MSM's two-octave shape; MSM's climate table holds). */
const OUTER_CLIMATE_OCTAVE = -8;
const OUTER_CLIMATE_AMPLITUDES = [1, 0.5] as const;

/** What the End of a design lowers to: its own files and the world preset's stem. */
export interface EndFiles {
  readonly files: OutputFile[];
  readonly stem: JsonObject;
}

/** A multi-noise entry, its numbers exact (the bands' thresholds are not rounded). */
function entry(biome: string, ranges: { continentalness?: Range; erosion?: Range }): JsonObject {
  const range = (value: Range | undefined): Json => [...(value ?? [-2, 2])];
  return {
    biome,
    parameters: {
      temperature: [-2, 2],
      humidity: [-2, 2],
      continentalness: range(ranges.continentalness),
      erosion: range(ranges.erosion),
      weirdness: [-2, 2],
      depth: 0,
      offset: 0,
    },
  };
}

/**
 * `input` in the target's cell cache (`designer.cellCache`) of 8 by 4 by 8 blocks, as vanilla's
 * End is: `interpolated` with its cell sizes, or `upscale` interpolating linearly on each axis;
 * a target with no cache (or one this recipe does not know) leaves the density uncached.
 */
function cellCached(ctx: DesignContext, input: Json): Json {
  const type = ctx.designer.cellCache?.type;
  if (type === 'minecraft:interpolated') {
    return { type, input, cell_size_xz: CELL_XZ, cell_size_y: CELL_Y };
  }
  if (type === 'minecraft:upscale') {
    const axis = (size: number): JsonObject => ({ cell_size: size, mode: 'interpolate_linear' });
    return { type, input, x: axis(CELL_XZ), y: axis(CELL_Y), z: axis(CELL_XZ) };
  }
  return input;
}

/** The horizontal distance from the middle of the End, in blocks. */
const DISTANCE: JsonObject = {
  type: 'minecraft:slice',
  axis: 'y',
  coordinate: 0,
  input: { type: 'minecraft:distance_to_point', metric: 'euclidean', point: [0, 0, 0] },
};

/** A density from 0 at `from` blocks out, in steps of 1 every `span` blocks, clamped. */
const ramp = (from: number, span: number, low: number, high: number): JsonObject =>
  clamp(mul(add(structuredClone(DISTANCE), -from), 1 / span), low, high);

/** The End's final density around `sloped` (S18's `end_final`). */
function finalDensity(ctx: DesignContext, sloped: Json): JsonObject {
  const shaped: JsonObject = {
    type: 'minecraft:lerp',
    alpha: gradientY(4, 0, 32, 1),
    first: -0.234375,
    second: {
      type: 'minecraft:lerp',
      alpha: gradientY(56, 1, 312, 0),
      first: -23.4375,
      second: sloped,
    },
  };
  return add(
    {
      type: 'minecraft:squeeze',
      input: cellCached(ctx, mul({ type: 'minecraft:blend_density', input: shaped }, END_SCALE)),
    },
    { type: 'minecraft:beardifier' },
  );
}

/** The outer biomes the target knows, in the list's order, each once, with their shares. */
export function outerBiomeList(
  biomes: WorldDesignDimensionBiomes | undefined,
  facts: EndDesignerFacts,
): { biome: string; share: number }[] {
  const known = new Set(facts.outerBiomes.map((biome) => biome.id));
  const seen = new Set<string>();
  const out: { biome: string; share: number }[] = [];
  for (const item of Array.isArray(biomes?.list) ? biomes.list : []) {
    if (typeof item?.biome !== 'string' || !known.has(item.biome) || seen.has(item.biome)) continue;
    seen.add(item.biome);
    out.push({
      biome: item.biome,
      share: typeof item.share === 'number' && item.share > 0 ? item.share : 0,
    });
  }
  return out;
}

/** The outer biomes' entries and, for a mix, the router's climate and its noise files. */
function outerBiomes(
  ctx: DesignContext,
  facts: EndDesignerFacts,
): { entries: JsonObject[]; climate: JsonObject; noises: OutputFile[] } {
  const outside: Range = [0, 2];
  const biomes = ctx.design.end?.outer_biomes;
  const list = outerBiomeList(biomes, facts);
  if (list.length === 0) {
    const known = new Set(facts.outerBiomes.map((biome) => biome.id));
    return {
      entries: OUTER_BANDS.filter(([biome]) => known.has(biome)).map(([biome, erosion]) =>
        entry(biome, { continentalness: outside, erosion }),
      ),
      climate: {},
      noises: [],
    };
  }
  if (biomes?.layout === 'fixed' || list.length === 1) {
    const first = list[0] as { biome: string };
    return { entries: [entry(first.biome, { continentalness: outside })], climate: {}, noises: [] };
  }
  const noise = (part: string): string => ctx.own(`end/noise/${part}`);
  const noises = ['temperature', 'humidity'].map((part) =>
    ctx.worldgen(
      'noise',
      `end/noise/${part}`,
      noiseFile(OUTER_CLIMATE_OCTAVE, OUTER_CLIMATE_AMPLITUDES),
    ),
  );
  const region: LandRegion = { continentalness: outside, weirdness: [-2, 2] };
  return {
    entries: allocate(list, region),
    climate: {
      temperature: noiseAt(noise('temperature'), 1, 0),
      vegetation: noiseAt(noise('humidity'), 1, 0),
    },
    noises,
  };
}

/**
 * The design's End: its files (none for Minecraft's End) and the world preset's
 * `minecraft:the_end` stem. Minecraft's End, absent `end` or a target without `designer.end`
 * give {@link VANILLA_END}, today's bytes.
 */
export function endOf(ctx: DesignContext): EndFiles {
  const end = ctx.design.end;
  const facts = ctx.designer.end;
  if (end === undefined || end === null || end.kind !== 'own' || facts === undefined) {
    return { files: [], stem: structuredClone(VANILLA_END) };
  }
  const term = typeof end.outer_islands === 'number' ? round(end.outer_islands) : 0;
  const sloped: Json =
    term === 0
      ? facts.slopedCheese
      : add(
          facts.slopedCheese,
          mul(ramp(facts.outerFrom, facts.outerFull - facts.outerFrom, 0, 1), term),
        );
  const outer = outerBiomes(ctx, facts);
  const settings = noiseSettings(ctx, {
    sea_level: 0,
    disable_mob_generation: true,
    legacy_random_source: true,
    default_fluid: 'minecraft:air',
    noise: { min_y: 0, height: END_HEIGHT },
    noise_router: router(ctx, {
      ...outer.climate,
      continents: ramp(facts.middleRadius, facts.middleRadius, -1, 1),
      erosion: facts.islands,
      final_density: finalDensity(ctx, sloped),
    }),
    spawn_target: [],
    material_rule: facts.materialRule,
    default_block: 'minecraft:end_stone',
  });
  return {
    files: [ctx.worldgen('noise_settings', 'end/terrain', settings), ...outer.noises],
    stem: {
      type: facts.dimensionType,
      generator: {
        type: 'minecraft:noise',
        settings: ctx.own('end/terrain'),
        biome_source: {
          type: 'minecraft:multi_noise',
          biomes: [entry(facts.middleBiome, { continentalness: [-2, 0] }), ...outer.entries],
        },
      },
    },
  };
}
