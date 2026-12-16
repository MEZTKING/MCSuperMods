/**
 * The 1.21 line's names (B1378, `src/legacy.ts`): each rewrite on hand-written fixtures, and, when
 * the Loom cache holds both a 1.21 jar and a 26.x release jar (read at test time, never kept;
 * skipped otherwise), the same seed drawn from each jar's files agreeing in density and in blocks.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { buildColumns, createTerrainWorld } from '../src';
import {
  isLegacyNoiseSettings,
  LEGACY_FOLDERS,
  legacyCarver,
  legacyCellSize,
  legacyDensityNode,
  legacyNoise,
  legacyNoiseSettings,
} from '../src/legacy';
import { emptyPrepassLog, prepassDensityFunction, prepassNoiseSettings } from '../src/prepass';
import { forgetRegistries, WorldFiles } from '../src/registries';
import type { EngineWorld } from '../src/world';
import { FACTS } from './fixture';
import { loomJars, readJarWorldgen } from './vanilla-jar';

afterEach(() => forgetRegistries());

describe('1.21 density function types', () => {
  it('reads the four cache markers as cache', () => {
    for (const type of ['flat_cache', 'cache_2d', 'cache_once', 'cache_all_in_cell']) {
      expect(legacyDensityNode({ type: `minecraft:${type}`, argument: 'msm:a' })).toEqual({
        type: 'minecraft:cache',
        input: 'msm:a',
      });
    }
  });

  it('reads y_clamped_gradient, invert, shifted_noise and end_islands by their 26.x names', () => {
    expect(
      legacyDensityNode({
        type: 'minecraft:y_clamped_gradient',
        from_y: -64,
        to_y: 320,
        from_value: 1.5,
        to_value: -1.5,
      }),
    ).toEqual({
      type: 'minecraft:gradient',
      axis: 'y',
      from_coordinate: -64,
      to_coordinate: 320,
      from_value: 1.5,
      to_value: -1.5,
    });
    expect(legacyDensityNode({ type: 'invert', argument: 2 })).toEqual({
      type: 'minecraft:reciprocal',
      input: 2,
    });
    expect(
      legacyDensityNode({
        type: 'minecraft:shifted_noise',
        noise: 'msm:n',
        xz_scale: 0.25,
        y_scale: 0,
        shift_x: 'msm:sx',
        shift_y: 0,
        shift_z: 'msm:sz',
      }),
    ).toEqual({
      type: 'minecraft:noise',
      noise: 'msm:n',
      xz_scale: 0.25,
      y_scale: 0,
      shift_x: 'msm:sx',
      shift_y: 0,
      shift_z: 'msm:sz',
    });
    expect(legacyDensityNode({ type: 'minecraft:end_islands' })).toEqual({
      type: 'minecraft:end_outer_islands',
    });
  });

  it('expands weird_scaled_sampler into the abs of an interval_select over its rarity', () => {
    const out = legacyDensityNode({
      type: 'minecraft:weird_scaled_sampler',
      input: 'msm:rarity',
      noise: 'msm:n',
      rarity_value_mapper: 'type_2',
    }) as { type: string; input: { thresholds: number[]; functions: { right: number }[] } };
    expect(out.type).toBe('minecraft:abs');
    expect(out.input.thresholds).toEqual([-0.75, -0.5, 0.5, 0.75]);
    expect(out.input.functions.map((f) => f.right)).toEqual([0.5, 0.75, 1, 2, 3]);
  });

  it('leaves a 26.x node as it is, and the pre-pass maps a whole tree and counts it', () => {
    const modern = { type: 'minecraft:cache', input: 'msm:a' };
    expect(legacyDensityNode(modern)).toBe(modern);
    const log = emptyPrepassLog();
    expect(
      prepassDensityFunction(
        { type: 'minecraft:flat_cache', argument: { type: 'minecraft:invert', argument: 3 } },
        log,
      ),
    ).toEqual({ type: 'minecraft:cache', input: { type: 'minecraft:reciprocal', input: 3 } });
    expect(log.legacyRenamed).toBe(2);
  });

  it("gives a 1.21 interpolated its noise settings' cell size", () => {
    const settings = {
      noise: { min_y: 0, height: 128, size_horizontal: 2, size_vertical: 1 },
      noise_router: { final_density: { type: 'minecraft:interpolated', argument: 0 } },
    };
    expect(legacyCellSize(settings)).toEqual({ xz: 8, y: 4 });
    const out = prepassNoiseSettings(settings) as { noise_router: { final_density: unknown } };
    expect(out.noise_router.final_density).toEqual({
      type: 'minecraft:interpolated',
      argument: 0,
      cell_size_xz: 8,
      cell_size_y: 4,
    });
  });
});

describe('1.21 noises', () => {
  it('reads firstOctave and amplitudes with the legacy normalisation', () => {
    expect(legacyNoise({ firstOctave: -7, amplitudes: [1, 0, 2] })).toEqual({
      base_amplitude: 1,
      base_octave: -7,
      octave_count: 3,
      normalize: 'legacy',
      amplitude_modifiers: [1, 0, 2],
    });
    const modern = { base_octave: -7, octave_count: 1 };
    expect(legacyNoise(modern)).toBe(modern);
  });

  it('reads them so in the world files too', () => {
    const files = new WorldFiles({
      vanilla: { 'worldgen/noise': { 'msm:n': { firstOctave: -3, amplitudes: [1] } } },
      project: {},
    });
    expect(files.get('worldgen/noise', 'msm:n')).toMatchObject({
      base_octave: -3,
      normalize: 'legacy',
    });
  });
});

describe('1.21 folders', () => {
  it('reads configured features and carvers under the 26.x keys, a 26.x folder first', () => {
    expect(LEGACY_FOLDERS['worldgen/configured_carver']).toBe('worldgen/carver');
    const files = new WorldFiles({
      vanilla: {
        'worldgen/configured_carver': { 'msm:old': { type: 'minecraft:cave' } },
        'worldgen/configured_feature': { 'msm:old': { type: 'minecraft:no_op' } },
        'worldgen/feature': { 'msm:new': { type: 'minecraft:no_op' } },
      },
      project: {},
    });
    expect(files.get('worldgen/carver', 'msm:old')).toEqual({ type: 'minecraft:cave' });
    expect(files.ids('worldgen/feature')).toEqual(['msm:new']);
  });
});

describe('1.21 noise settings', () => {
  const settings = {
    aquifers_enabled: true,
    ore_veins_enabled: true,
    default_block: { Name: 'minecraft:stone' },
    noise: { min_y: -64, height: 384, size_horizontal: 1, size_vertical: 2 },
    surface_rule: { type: 'minecraft:block', result_state: { Name: 'minecraft:dirt' } },
    noise_router: {
      barrier: 1,
      fluid_level_floodedness: 2,
      fluid_level_spread: 3,
      lava: 4,
      erosion: 'msm:erosion',
      depth: 'msm:depth',
      preliminary_surface_level: 'msm:surface',
      final_density: 0,
      vein_toggle: 'msm:toggle',
      vein_ridged: 'msm:ridged',
      vein_gap: 'msm:gap',
    },
  };

  it('knows them, and reads a 26.x file as it is', () => {
    expect(isLegacyNoiseSettings(settings)).toBe(true);
    const modern = { material_rule: 'msm:rule', noise_router: { final_density: 0 } };
    expect(isLegacyNoiseSettings(modern)).toBe(false);
    expect(legacyNoiseSettings(modern)).toBe(modern);
  });

  it('makes the aquifers from the router and the ore veins ahead of the surface rule', () => {
    const out = legacyNoiseSettings(settings) as Record<string, unknown> & {
      aquifers: Record<string, unknown>;
      material_rule: { sequence: { type: string; ore_block?: string }[] };
      noise_router: Record<string, unknown>;
    };
    for (const key of ['surface_rule', 'aquifers_enabled', 'ore_veins_enabled'])
      expect(out).not.toHaveProperty(key);
    expect(Object.keys(out.noise_router).sort()).toEqual([
      'chunk_surface_level',
      'depth',
      'erosion',
      'final_density',
    ]);
    // 1.21's preliminary surface (B1383b): floored at 16-block corners and lerped on x and z.
    expect(out.noise_router.chunk_surface_level).toEqual({
      type: 'minecraft:upscale',
      input: { type: 'minecraft:floor', input: 'msm:surface' },
      x: { cell_size: 16, mode: 'interpolate_linear' },
      y: { cell_size: 1, mode: 'nearest_neighbor' },
      z: { cell_size: 16, mode: 'interpolate_linear' },
    });
    expect(out.aquifers).toMatchObject({
      barrier: 1,
      fluid_level_floodedness: 2,
      fluid_level_spread: 3,
      lava: 4,
      surface_level: 'msm:surface',
    });
    expect(out.aquifers.exclusion).toBeDefined();
    expect(out.material_rule.sequence.map((r) => r.ore_block ?? r.type)).toEqual([
      'minecraft:copper_ore',
      'minecraft:deepslate_iron_ore',
      'minecraft:block',
    ]);
  });

  it('keeps the surface rule alone and no aquifers without the switches', () => {
    const out = legacyNoiseSettings({
      ...settings,
      aquifers_enabled: false,
      ore_veins_enabled: false,
    }) as Record<string, unknown>;
    expect(out.aquifers).toBeUndefined();
    expect(out.material_rule).toEqual(settings.surface_rule);
  });
});

describe('1.21 carvers (B1383b)', () => {
  const uniform = (min: number, max: number) => ({
    type: 'minecraft:uniform',
    min_inclusive: min,
    max_exclusive: max,
  });

  it("flattens a cave's config, names its yScale and writes out what its code keeps", () => {
    expect(
      legacyCarver({
        type: 'minecraft:cave',
        config: {
          probability: 0.15,
          y: 64,
          yScale: uniform(0.1, 0.9),
          floor_level: -0.7,
          horizontal_radius_multiplier: 1,
          vertical_radius_multiplier: 1,
          lava_level: { above_bottom: 8 },
          replaceable: '#minecraft:overworld_carver_replaceables',
          debug_settings: {},
        },
      }),
    ).toEqual({
      type: 'minecraft:cave',
      count: { type: 'minecraft:very_biased_to_bottom', min_inclusive: 0, max_inclusive: 14 },
      thickness: { type: 'minecraft:trapezoid', min: 0, max: 3, plateau: 1 },
      weird_thickness_bias: true,
      probability: 0.15,
      y: 64,
      room_vertical_radius_multiplier: uniform(0.1, 0.9),
      floor_level: -0.7,
      horizontal_radius_multiplier: 1,
      vertical_radius_multiplier: 1,
    });
  });

  it('reads a nether cave as a cave with its own counts and a canyon with its y scale', () => {
    expect(
      legacyCarver({ type: 'minecraft:nether_cave', config: { probability: 0.2, yScale: 0.5 } }),
    ).toEqual({
      type: 'minecraft:cave',
      count: { type: 'minecraft:very_biased_to_bottom', min_inclusive: 0, max_inclusive: 9 },
      thickness: { type: 'minecraft:trapezoid', min: 0, max: 6, plateau: 2 },
      start_vertical_radius_multiplier: 5,
      probability: 0.2,
      room_vertical_radius_multiplier: 0.5,
    });
    expect(
      legacyCarver({
        type: 'minecraft:canyon',
        config: { probability: 0.01, yScale: 3, shape: { width_smoothness: 3 } },
      }),
    ).toEqual({
      type: 'minecraft:canyon',
      probability: 0.01,
      shape: { width_smoothness: 3, y_scale: 3 },
    });
  });

  it('reads a 26.x carver as it is', () => {
    const modern = { type: 'minecraft:cave', probability: 0.1 };
    expect(legacyCarver(modern)).toBe(modern);
  });
});

/** A jar is of the 1.21 line when its overworld's noise settings use 1.21's names. */
function overworldSettings(path: string): unknown {
  return readJarWorldgen(path)['worldgen/noise_settings']?.['minecraft:overworld'];
}

const jars = loomJars();
const older = jars.find((jar) => isLegacyNoiseSettings(overworldSettings(jar.path)));
// The newest 26.x release jar (a version folder without a snapshot suffix).
const newer = jars
  .filter(
    (jar) => !jar.version.includes('-') && !isLegacyNoiseSettings(overworldSettings(jar.path)),
  )
  .at(-1);

// Heavy: each world reads and parses a whole client jar's worldgen files. An explicit timeout.
describe.skipIf(older === undefined || newer === undefined)(
  'a 1.21 jar against a 26.x jar',
  { timeout: 60_000 },
  () => {
    const dimensions = ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'];

    function world(path: string, dimension: string): EngineWorld {
      forgetRegistries();
      return createTerrainWorld({
        files: { vanilla: readJarWorldgen(path), project: {} },
        source: { preset: 'minecraft:normal', dimension },
        seed: 12345n,
        facts: FACTS,
      }) as EngineWorld;
    }

    for (const dimension of dimensions) {
      it(`draws ${dimension} with the same density and blocks from either jar`, () => {
        const a = world(older?.path ?? '', dimension);
        const densityA: number[] = [];
        for (let i = 0; i < 30; i += 1) {
          for (let y = a.minY; y < a.minY + a.height; y += 16) {
            densityA.push(
              a.noise?.router.finalDensity.compute({ x: i * 37 - 500, y, z: i * 53 - 300 }) ?? 0,
            );
          }
        }
        const box = { x0: 0, z0: 0, y0: a.minY, sizeX: 16, sizeY: 128, sizeZ: 16 };
        const ground = buildColumns(a, box, 'surface');
        const blocksA = Array.from(ground.blocks, (v) => ground.palette[v]?.split('[')[0]);

        const b = world(newer?.path ?? '', dimension);
        let k = 0;
        for (let i = 0; i < 30; i += 1) {
          for (let y = b.minY; y < b.minY + b.height; y += 16) {
            const value =
              b.noise?.router.finalDensity.compute({ x: i * 37 - 500, y, z: i * 53 - 300 }) ?? 0;
            // The two formats' noise amplitudes round differently in the last digits (5.6e-7 at
            // most, measured 2026-12-16); the land is the same.
            expect(Math.abs(value - (densityA[k] as number))).toBeLessThan(1e-5);
            k += 1;
          }
        }
        const groundB = buildColumns(b, box, 'surface');
        const blocksB = Array.from(groundB.blocks, (v) => groundB.palette[v]?.split('[')[0]);
        expect(blocksA).toEqual(blocksB);
        expect(blocksA.some((name) => name !== 'minecraft:air')).toBe(true);
      });
    }
  },
);
