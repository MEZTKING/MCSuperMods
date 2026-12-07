/**
 * The Nether of a design (ADR 0139 D16 as amended by the spike B1030, S13 to S17, S22): the
 * `minecraft:the_nether` stem of its World Type, in one of three choices.
 *
 * - **Minecraft's Nether** (`nether` absent or `kind: 'minecraft'`): the stem by id, exactly the
 *   bytes every design wrote before part 2 ({@link VANILLA_NETHER}); no file.
 * - **Minecraft's Nether, my own biomes** (`minecraft_biomes`): vanilla's Nether noise settings by
 *   id (`designer.nether.noiseSettings`) with a biome source of the design's own: one biome
 *   everywhere (`fixed`), or the mix laid by MSM's allocator over the distribution of vanilla's
 *   Nether climate (the target's `designer.nether.climate`, S16 b). No file.
 * - **MCSuperMods Nether** (`msm`): the spike's `msm_nether` recipe
 *   (`docs/reference/spikes/b1030/spike-src/make_designs.py`), read and rewritten here, under
 *   fixed ids `<ns>:<path>/nether/...`: caverns where a three-octave noise lies under How open,
 *   solid near the floor and in the last 24 blocks under The roof (the noise settings' height),
 *   the lava sea at its level (`sea_level`, `default_fluid` lava, no aquifers), bedrock floor and
 *   roof rules of its own, The rock as the material rule's last block, and two climate noises of
 *   MSM's shape at How big are the biomes, the mix laid over MSM's own Nether climate
 *   ({@link MSM_NETHER_CLIMATE}, S16 a). It names no Minecraft data id, only blocks, biomes and
 *   the dimension type (S22), so its preview needs no Minecraft folder. Up to a roof of 256 the
 *   stem keeps the type `minecraft:the_nether` by id; above it the design writes a Nether type of
 *   its own (`<ns>:<path>/nether/type`, {@link netherDimensionType}, S14).
 *
 * Whatever the choice, the stem keeps the key `minecraft:the_nether`, so portals link at vanilla's
 * coordinate scale. A target without `designer.nether` lowers every choice as Minecraft's Nether
 * (the validator reports it).
 */
import type { NetherDesignerFacts, OutputFile } from '@msm/plugin-api';
import { dataPath } from '../lowering/paths';
import { allocate, type ClimateTable, type ClimateTables, WHOLE_REGION } from './biomes';
import {
  add,
  block,
  type DesignContext,
  gradientY,
  type JsonObject,
  max,
  noiseAt,
  noiseFile,
  noiseSettings,
  round,
  router,
  sequence,
  VANILLA_NETHER,
  when,
} from './context';
import { netherDimensionType } from './dimension-type';
import {
  WORLD_DESIGN_MSM_NETHER_ABSENT,
  WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE,
  type WorldDesignDimensionBiomes,
  type WorldDesignNether,
} from './types';

/**
 * A climate table from its shares in ten-thousandths, one for each value from -1 to 1 by 0.05
 * (both divisions exact to the decimals written, so the table equals the measured one).
 */
const climateTable = (shares: readonly number[]): ClimateTable =>
  shares.map((share, step) => [(step * 5 - 100) / 100, share / 10_000] as const);

/**
 * MSM's own Nether climate (the MCSuperMods Nether's two climate noises, two octaves with
 * amplitudes 1 and 0.5 at any base octave): the share of samples below each value from -1 to 1 by
 * 0.05 ({@link climateTable}), measured once on the game by the spike B1030
 * (`results/<target>/s16-nether-climate.json`, `b1030_n_msm`, 49,152 samples, the same on both
 * targets). A constant of the recipe, not a fact.
 */
export const MSM_NETHER_CLIMATE: ClimateTables = {
  temperature: climateTable([
    0, 0, 0, 2, 10, 23, 56, 101, 172, 278, 425, 630, 883, 1220, 1625, 2108, 2637, 3216, 3835, 4474,
    5152, 5818, 6474, 7115, 7695, 8216, 8665, 9028, 9311, 9530, 9702, 9828, 9911, 9954, 9981, 9993,
    9999, 10000, 10000, 10000, 10000,
  ]),
  humidity: climateTable([
    2, 4, 6, 11, 19, 33, 55, 85, 142, 237, 362, 532, 755, 1044, 1407, 1836, 2346, 2931, 3565, 4211,
    4880, 5529, 6193, 6814, 7393, 7940, 8413, 8842, 9190, 9460, 9658, 9790, 9882, 9940, 9973, 9989,
    9997, 9999, 9999, 10000, 10000,
  ]),
};

/** The recipe's noises (S15): caverns of three octaves, climate of MSM's two-octave shape. */
const CAVERNS = { octave: -6, amplitudes: [1, 0.5, 0.25] } as const;
const CLIMATE_AMPLITUDES = [1, 0.5] as const;
/** Solid from the floor up to this height, and in this many blocks under the roof (S15). */
const FLOOR_BAND = 20;
const ROOF_BAND = 24;
/** The bedrock floor and roof: a gradient over this many layers (S15's own rules). */
const BEDROCK_LAYERS = 5;

/** What the Nether of a design lowers to: its own files and the world preset's stem. */
export interface NetherFiles {
  readonly files: OutputFile[];
  readonly stem: JsonObject;
}

/** The design's Nether, or undefined when it is Minecraft's. */
function ownNether(ctx: DesignContext): WorldDesignNether | undefined {
  const nether = ctx.design.nether;
  if (nether === undefined || nether === null || typeof nether !== 'object') return undefined;
  return nether.kind === 'minecraft_biomes' || nether.kind === 'msm' ? nether : undefined;
}

/**
 * The listed Nether biomes the target knows, with their shares (0 for a share that is not a
 * number), in the list's order; the target's five in equal shares when none is usable (the
 * validator says so).
 */
export function netherBiomeList(
  biomes: WorldDesignDimensionBiomes | undefined,
  known: readonly string[],
): { biome: string; share: number }[] {
  const seen = new Set<string>();
  const out: { biome: string; share: number }[] = [];
  for (const entry of Array.isArray(biomes?.list) ? biomes.list : []) {
    if (typeof entry?.biome !== 'string' || !known.includes(entry.biome) || seen.has(entry.biome))
      continue;
    seen.add(entry.biome);
    out.push({
      biome: entry.biome,
      share: typeof entry.share === 'number' && entry.share > 0 ? entry.share : 0,
    });
  }
  return out.length > 0 ? out : known.map((biome) => ({ biome, share: 1 }));
}

/** The biome source of a Nether of the design's own over `tables`. */
function netherSource(
  biomes: WorldDesignDimensionBiomes | undefined,
  facts: NetherDesignerFacts,
  tables: ClimateTables,
): JsonObject {
  const list = netherBiomeList(
    biomes,
    facts.biomes.map((biome) => biome.id),
  );
  if (biomes?.layout === 'fixed') {
    return { type: 'minecraft:fixed', biome: (list[0] as { biome: string }).biome };
  }
  return { type: 'minecraft:multi_noise', biomes: allocate(list, WHOLE_REGION, tables) };
}

/** A Nether stem: `type`, a noise generator on `settings` with `source`. */
const stem = (type: string, settings: string, source: JsonObject): JsonObject => ({
  type,
  generator: { type: 'minecraft:noise', settings, biome_source: source },
});

/** A number written without a negative zero. */
const plain = (value: number): number => (value === 0 ? 0 : value);

/** MCSuperMods Nether's files and stem (S15, S14, S22). */
function msmNether(
  ctx: DesignContext,
  nether: WorldDesignNether,
  facts: NetherDesignerFacts,
): NetherFiles {
  const absent = WORLD_DESIGN_MSM_NETHER_ABSENT;
  const open = typeof nether.open === 'number' ? nether.open : absent.open;
  const lavaSea = typeof nether.lava_sea === 'number' ? nether.lava_sea : absent.lava_sea;
  const roof = typeof nether.roof === 'number' ? nether.roof : absent.roof;
  const rock = typeof nether.rock === 'string' ? nether.rock : absent.rock;
  const size = typeof nether.biome_size === 'number' ? nether.biome_size : absent.biome_size;
  const name = (part: string): string => `nether/${part}`;
  const noise = (part: string): string => ctx.own(name(`noise/${part}`));

  const noises: OutputFile[] = [
    ctx.worldgen('noise', name('noise/caverns'), noiseFile(CAVERNS.octave, CAVERNS.amplitudes)),
    ctx.worldgen('noise', name('noise/temperature'), noiseFile(size, CLIMATE_AMPLITUDES)),
    ctx.worldgen('noise', name('noise/humidity'), noiseFile(size, CLIMATE_AMPLITUDES)),
  ];
  // Caverns under How open; solid near the floor and under the roof, whatever the caverns say.
  const solid = add(plain(round(-open)), noiseAt(noise('caverns'), 1, 0.5));
  const floor = gradientY(0, 1.5, FLOOR_BAND, -1.5);
  const top = gradientY(roof - ROOF_BAND, -1.5, roof, 1.5);
  const finalDensity = ctx.worldgen(
    'density_function',
    name('final_density'),
    max(max(floor, top), solid),
  );

  const bedrock = block('minecraft:bedrock');
  const materialRule = sequence([
    when(
      {
        type: 'minecraft:vertical_gradient',
        random_name: ctx.own(name('bedrock_floor')),
        true_at_and_below: { above_bottom: 0 },
        false_at_and_above: { above_bottom: BEDROCK_LAYERS },
      },
      bedrock,
    ),
    when(
      {
        type: 'minecraft:not',
        invert: {
          type: 'minecraft:vertical_gradient',
          random_name: ctx.own(name('bedrock_roof')),
          true_at_and_below: { below_top: BEDROCK_LAYERS },
          false_at_and_above: { below_top: 0 },
        },
      },
      bedrock,
    ),
    block(rock),
  ]);
  const settings = noiseSettings(ctx, {
    sea_level: lavaSea,
    disable_mob_generation: false,
    legacy_random_source: false,
    default_fluid: 'minecraft:lava',
    noise: { min_y: 0, height: roof },
    noise_router: router(ctx, {
      temperature: noiseAt(noise('temperature'), 1, 0),
      vegetation: noiseAt(noise('humidity'), 1, 0),
      final_density: ctx.own(name('final_density')),
    }),
    spawn_target: [],
    material_rule: materialRule,
    default_block: rock,
  });
  const files: OutputFile[] = [
    ctx.worldgen('noise_settings', name('terrain'), settings),
    finalDensity,
    ...noises,
  ];
  let type = facts.dimensionType;
  if (roof > WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE) {
    type = ctx.own(name('type'));
    files.push({
      path: dataPath(ctx.target, 'dimension_type', ctx.namespace, `${ctx.path}/${name('type')}`),
      contents: netherDimensionType(ctx.target),
      layer: 'datapack',
      schema: 'resource:dimension_type',
    });
  }
  return {
    files,
    stem: stem(
      type,
      ctx.own(name('terrain')),
      netherSource(nether.biomes, facts, MSM_NETHER_CLIMATE),
    ),
  };
}

/**
 * The design's Nether: its files (none unless MCSuperMods Nether) and the world preset's
 * `minecraft:the_nether` stem. Minecraft's Nether, absent `nether` or a target without
 * `designer.nether` give {@link VANILLA_NETHER}, today's bytes.
 */
export function netherOf(ctx: DesignContext): NetherFiles {
  const nether = ownNether(ctx);
  const facts = ctx.designer.nether;
  if (nether === undefined || facts === undefined) {
    return { files: [], stem: structuredClone(VANILLA_NETHER) };
  }
  if (nether.kind === 'msm') return msmNether(ctx, nether, facts);
  return {
    files: [],
    stem: stem(
      facts.dimensionType,
      facts.noiseSettings,
      netherSource(nether.biomes, facts, {
        temperature: facts.climate.temperature,
        humidity: facts.climate.vegetation,
      }),
    ),
  };
}
