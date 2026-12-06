/**
 * The two special kinds of land (ADR 0139 D3, D8), each the recipe of its Make a world flow read
 * and rewritten here (B920 S7, `docs/reference/spikes/b920/spike-src/flows/recipe.ts`):
 *
 * - **Caves only**: rock from the floor up to a roof (or open above hills), caverns and two tunnel
 *   noises cut through it, lakes of water or lava (or none) below height 20, a glow block on the
 *   ceilings, in a dimension type of its own (`dimension-type.ts`); one biome.
 * - **Empty**: air everywhere and the sea level at the bottom (Empty sky); one biome.
 *
 * Neither has a cell cache: the flows write none, and their files stay the flows' bytes.
 */
import type { Json, OutputFile } from '@msm/plugin-api';
import { firstBiome } from './biomes';
import {
  abs,
  add,
  block,
  DEFAULT_ROCK,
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
  OVERWORLD_HEIGHT,
  OVERWORLD_MIN_Y,
  router,
  sequence,
  stoneDepth,
  when,
  yAbove,
} from './context';
import { cavesDimensionType } from './dimension-type';
import { dimensionTypeFile, ownTypeId } from './height';

/** The caves' lake level when the caves have lakes. */
const LAKE_LEVEL = 20;
const FLUID = { water: 'minecraft:water', lava: 'minecraft:lava', none: 'minecraft:air' } as const;

/** The files and overworld of a design on the Caves only land. */
export function cavesLand(ctx: DesignContext): LandFiles {
  const caves = ctx.design.caves ?? { roof: true, lakes: 'water' as const };
  const rock = ctx.design.surface?.rock ?? DEFAULT_ROCK;
  const minY = 0;
  const height = caves.roof ? 128 : 192;
  const top = minY + height;
  const functions: OutputFile[] = [];
  const noises: OutputFile[] = [];
  const putNoise = (name: string, octave: number, amplitudes: readonly number[]) =>
    noises.push(ctx.worldgen('noise', `noise/${name}`, noiseFile(octave, amplitudes)));

  const caverns = add(0.2, mul(-1, noiseAt(ctx.noise('caverns'), 1, 1.6)));
  const tunnels = add(
    mul(
      5,
      max(abs(noiseAt(ctx.noise('tunnels_a'), 1, 1)), abs(noiseAt(ctx.noise('tunnels_b'), 1, 1))),
    ),
    -0.35,
  );
  let open: JsonObject = min(caverns, tunnels);
  open = caves.roof
    ? max(open, gradientY(top - 24, -2, top - 8, 2))
    : min(open, add(gradientY(110, 1.5, 160, -1.5), mul(0.5, noiseAt(ctx.noise('hills'), 1, 0))));
  functions.push(
    ctx.worldgen('density_function', 'final_density', max(gradientY(minY, 2, minY + 10, -2), open)),
  );
  putNoise('caverns', -6, [1, 0.5]);
  putNoise('tunnels_a', -5, [1]);
  putNoise('tunnels_b', -5, [1]);
  if (!caves.roof) putNoise('hills', -7, [1, 0.5]);

  const rules: Json[] = [structuredClone(INLINE_BEDROCK)];
  if (typeof caves.glow === 'string') {
    putNoise('glow', -4, [1]);
    rules.push(
      when(
        stoneDepth(false, 0, 'ceiling'),
        when(
          {
            type: 'minecraft:noise_threshold',
            noise: ctx.noise('glow'),
            min_threshold: 0.35,
            max_threshold: 9,
          },
          block(caves.glow),
        ),
      ),
    );
  }
  if (!caves.roof) {
    rules.push(
      when(
        yAbove(100),
        sequence([
          when(stoneDepth(false, 0), block('minecraft:grass_block')),
          when(stoneDepth(true, 0), block('minecraft:dirt')),
        ]),
      ),
    );
  }
  rules.push(block(rock));

  const settings = noiseSettings(ctx, {
    sea_level: caves.lakes === 'none' ? minY : LAKE_LEVEL,
    disable_mob_generation: false,
    legacy_random_source: false,
    default_fluid: FLUID[caves.lakes],
    noise: { min_y: minY, height },
    noise_router: router(ctx, { final_density: ctx.own('final_density') }),
    spawn_target: [],
    material_rule: sequence(rules),
    default_block: rock,
  });
  const type = ownTypeId(ctx);
  return {
    files: [
      ctx.worldgen('noise_settings', 'terrain', settings),
      dimensionTypeFile(ctx, cavesDimensionType(ctx.target, caves.roof, minY, height)),
      ...functions,
      ...noises,
    ],
    overworld: noiseOverworld(type, ctx.own('terrain'), {
      type: 'minecraft:fixed',
      biome: firstBiome(ctx),
    }),
  };
}

/** The files and overworld of a design on the Empty land: air, the sea level at the bottom. */
export function emptyLand(ctx: DesignContext): LandFiles {
  const settings = noiseSettings(ctx, {
    sea_level: OVERWORLD_MIN_Y,
    disable_mob_generation: false,
    legacy_random_source: false,
    default_fluid: 'minecraft:air',
    noise: { min_y: OVERWORLD_MIN_Y, height: OVERWORLD_HEIGHT },
    noise_router: router(ctx, { final_density: ctx.own('final_density') }),
    spawn_target: [],
    material_rule: block(DEFAULT_ROCK),
    default_block: DEFAULT_ROCK,
  });
  return {
    files: [
      ctx.worldgen('noise_settings', 'terrain', settings),
      ctx.worldgen('density_function', 'final_density', -1),
    ],
    overworld: noiseOverworld('minecraft:overworld', ctx.own('terrain'), {
      type: 'minecraft:fixed',
      biome: firstBiome(ctx),
    }),
  };
}
