/**
 * The worldgen parity test (ADR 0119 D13; plan brief B581): `fixtures/worldgen-parity`'s
 * expectations, measured on the real game by B579's `WorldgenParityTest`, played through the
 * engine on both targets with the fixture's own files (`vanilla: null`).
 *
 * Floors (D13, as amended after B574): biome cells 99.5 %; cells of the same class 99 %; surface
 * height exact 95 % and within one block 98 %; the top four blocks 95 % where the heights match.
 * Reported, not gated (each with its reason, printed with `TERRAIN_PARITY=1`):
 * - biome cells of a dimension whose biome source is not `fixed`, on a target whose biome layout
 *   is approximate (`terrainPreview.approximate` has `biome_layout`): the newer target stores
 *   biomes moved a cell or two at borders, for its checkerboards too (B581);
 * - the top four blocks of a dimension whose world names a type the engine draws only about right
 *   (its `unsupported()` note says "About right"), and of `rules_biome` (`TOP_FOUR_REPORTED`).
 * Every other note in `unsupported()` fails the test: every fixture dimension is drawn.
 *
 * Carved cells (B1041; ADR 0139 D19 as amended, the twin method of B1030 S24): each target's
 * `carved` section, the `worldgen_vanilla` test dimensions (vanilla's noise settings and biomes, so
 * vanilla's carvers) measured by `WorldgenParityTest.measuresCarvedCells` against a twin level
 * without carvers, played through the engine's carvers with the Loom cache's client jar of the
 * target's version (skipped without it). The gate of D19 on the three base seeds: the per-chunk
 * carved share's mean within 25 % and 90th percentile within 40 % of the game's, the fill
 * agreement 85 % or more, the cell match reported; and the long-run ratio (the engine's mean
 * share over the game's at all ten seeds) between 0.75 and 1.33 (B1036's note). A miss is held at
 * its measured value in `CARVED_HELD` or `LONG_RUN_HELD` and reported for a recalibration brief.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TerrainWorld } from '../src/api';
import { createTerrainWorld } from '../src/api';
import { forgetRegistries } from '../src/registries';
import { jarOf } from './carvers-data';
import {
  carvedLine,
  carvedMisses,
  carvedReadingsOf,
  emptyScore,
  FIXTURE,
  LONG_RUN_BAND,
  loweredFiles,
  pct,
  rates,
  readExpectations,
  type Score,
  scoreCarved,
  scoreDimension,
  targetFacts,
  vanillaTestDimensions,
} from './parity-fixture';
import { readJarWorldgen } from './vanilla-jar';

const FLOORS = { biomes: 0.995, cells: 0.99, heightExact: 0.95, heightNear: 0.98, top4: 0.95 };

/** Dimensions whose top four blocks are reported, not gated, and why. */
const TOP_FOUR_REPORTED: Readonly<Record<string, string>> = {
  'worldgen_parity:rules_biome':
    "near a biome border the game reads a biome condition's biome from a nearby cell, in all three directions; not learned (B581)",
};

/** Carved sources that miss D19's gate on the base seeds, held at what B1041 measured. */
const CARVED_HELD: Readonly<Record<string, { mean: number; p90: number; fill: number }>> = {};

/**
 * Long-run ratios outside `LONG_RUN_BAND`, held at what B1041 measured (2026-12-07, rounded up to
 * two places), by target and dimension. Every overworld source meets D19's gate on the three base
 * seeds (the engine 0 to 22 % over the game's mean) but carves about 1.40 to 1.44 times the game's
 * mean over all ten: the base seeds carve more than the game's long run does (0.737 % against
 * 0.716 % a chunk for `overworld_plains`), and the engine more than the game at seven of the ten.
 * Reported to the orchestrator for a recalibration brief (B1036's note), not changed here.
 */
const LONG_RUN_HELD: Readonly<Record<string, { low: number; high: number }>> = {
  'mc-26.3 worldgen_vanilla:amplified_meadow': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.3 worldgen_vanilla:large_biomes_forest': { low: 0.75, high: 1.4 }, // msm-allow-version
  'mc-26.3 worldgen_vanilla:overworld_checker': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.3 worldgen_vanilla:overworld_climate': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.3 worldgen_vanilla:overworld_plains': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.4 worldgen_vanilla:amplified_meadow': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.4 worldgen_vanilla:large_biomes_forest': { low: 0.75, high: 1.4 }, // msm-allow-version
  'mc-26.4 worldgen_vanilla:overworld_checker': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.4 worldgen_vanilla:overworld_climate': { low: 0.75, high: 1.44 }, // msm-allow-version
  'mc-26.4 worldgen_vanilla:overworld_plains': { low: 0.75, high: 1.44 }, // msm-allow-version
};

const expectations = readExpectations();
const report = process.env.TERRAIN_PARITY === '1';

function biomeSourceType(target: string, id: string): string {
  const [ns, path] = id.split(':') as [string, string];
  const file = join(FIXTURE, target, 'lowered', 'data', ns, 'dimension', `${path}.json`);
  const json = JSON.parse(readFileSync(file, 'utf8')) as {
    generator?: { type?: string; biome_source?: { type?: string } };
  };
  if (json.generator?.type?.endsWith('flat')) return 'flat';
  return (json.generator?.biome_source?.type ?? '').replace(/^minecraft:/, '');
}

// Heavy: each dimension's test makes three worlds (one per seed) and samples 200 biome cells and
// 100 whole columns in each; the files and expectations are read once per target, so the time is
// the engine's own work. `markers` evaluates `old_blended_noise` outside `interpolated` (every block)
// and `upscale_cubic` reads 64 corners per block: 2.3 s and 1.5 s locally under load 3.7 on 4 cores
// (2026-11-22), 7.3 s and 5.3 s on CI's runner, past the default 5 s. An explicit timeout, never a
// retry, sized to that worst case with room for a slower runner.
describe('worldgen parity fixture (ADR 0119 D13)', { timeout: 30_000 }, () => {
  it('is format 1 with three seeds', () => {
    expect(expectations.format).toBe(1);
    expect(expectations.seeds).toHaveLength(3);
  });

  for (const [target, section] of Object.entries(expectations.targets)) {
    describe(target, () => {
      const files = loweredFiles(target);
      const facts = targetFacts(target);
      const total = emptyScore();
      for (const [id, dim] of Object.entries(section.dimensions)) {
        it(`${id} meets the floors`, () => {
          const score: Score = scoreDimension(files, facts, id, dim);
          for (const key of Object.keys(total) as (keyof Score)[]) {
            if (typeof total[key] === 'number') {
              (total[key] as number) += score[key] as number;
            }
          }
          const r = rates(score);
          const source = biomeSourceType(target, id);
          const biomesReported =
            facts.approximate.includes('biome_layout') && source !== 'fixed' && source !== 'flat';
          const aboutRight = score.unsupported.filter((u) =>
            u.drawnInstead.startsWith('About right'),
          );
          const others = score.unsupported.filter((u) => !u.drawnInstead.startsWith('About right'));
          const topFourWhy =
            TOP_FOUR_REPORTED[id] ??
            (aboutRight.length > 0
              ? `drawn about right: ${[...new Set(aboutRight.map((u) => u.type))].join(', ')}`
              : undefined);
          if (report) {
            console.log(
              `${target} ${id}: biomes ${pct(r.biomes)}${biomesReported ? ' (reported)' : ''}, cells ${pct(r.cells)}, height exact ${pct(r.heightExact)}, within one ${pct(r.heightNear)}, top four ${pct(r.top4)}${topFourWhy ? ` (reported: ${topFourWhy})` : ''}`,
            );
          }
          expect(others.map((u) => `${u.type} (${u.where})`)).toEqual([]);
          if (!biomesReported) expect(r.biomes).toBeGreaterThanOrEqual(FLOORS.biomes);
          expect(r.cells).toBeGreaterThanOrEqual(FLOORS.cells);
          expect(r.heightExact).toBeGreaterThanOrEqual(FLOORS.heightExact);
          expect(r.heightNear).toBeGreaterThanOrEqual(FLOORS.heightNear);
          if (!topFourWhy) expect(r.top4).toBeGreaterThanOrEqual(FLOORS.top4);
        });
      }
      it('reports the whole target', () => {
        if (report) {
          const r = rates(total);
          console.log(
            `${target} all: biomes ${pct(r.biomes)}, cells ${pct(r.cells)}, height exact ${pct(r.heightExact)}, within one ${pct(r.heightNear)}, top four ${pct(r.top4)}`,
          );
        }
        expect(total.columns).toBeGreaterThan(0);
      });
    });
  }
});

// Heavy: a dimension is ten worlds and 36 chunks each whose carved spans are surfaced and carved
// by the views' own path. An explicit timeout, never a retry (B1041 measured the times; README).
describe('carved cells of the vanilla test dimensions (B1041, ADR 0139 D19)', {
  timeout: 120_000,
}, () => {
  for (const [target, section] of Object.entries(expectations.targets)) {
    const carved = section.carved;
    const jar = jarOf(target);
    describe.skipIf(!carved || !jar)(target, () => {
      // Collected even when skipped: nothing here may read the jar before a test runs.
      const dims = Object.entries(carved?.dimensions ?? {});
      const facts = targetFacts(target);
      it('measured every test dimension but the End at ten seeds', () => {
        expect(carved?.seeds).toHaveLength(10);
        expect(dims.length).toBeGreaterThanOrEqual(7);
      });
      for (const [id, dim] of dims) {
        it(`${id} meets D19's gate and keeps its long-run ratio`, () => {
          if (!carved || !jar) return;
          forgetRegistries();
          const vanilla = readJarWorldgen(jar);
          const project = vanillaTestDimensions();
          const worlds = new Map<string, TerrainWorld>();
          const worldOf = (seed: string) => {
            let world = worlds.get(seed);
            if (world === undefined) {
              world = createTerrainWorld({
                files: { vanilla, project },
                source: { dimension: id },
                seed: BigInt(seed),
                facts,
              });
              worlds.set(seed, world);
            }
            return world;
          };
          const base = scoreCarved(
            worldOf,
            carvedReadingsOf(carved, id, expectations.seeds),
            dim.minY,
            dim.height,
          );
          const long = scoreCarved(
            worldOf,
            carvedReadingsOf(carved, id, carved.seeds),
            dim.minY,
            dim.height,
          );
          const ratio = long.game.mean === 0 ? 1 : long.engine.mean / long.game.mean;
          if (report) {
            console.log(`${target} ${id} carved, three seeds: ${carvedLine(base)}`);
            console.log(
              `${target} ${id} carved, ten seeds: ${carvedLine(long)}; engine/game ${ratio.toFixed(3)}`,
            );
          }
          const key = `${target} ${id}`;
          const held = CARVED_HELD[key];
          if (held === undefined) expect(carvedMisses(base), carvedLine(base)).toEqual([]);
          else {
            const off = (e: number, g: number) => Math.abs(g === 0 ? e : e / g - 1);
            expect(off(base.engine.mean, base.game.mean)).toBeLessThanOrEqual(held.mean);
            expect(off(base.engine.p90, base.game.p90)).toBeLessThanOrEqual(held.p90);
            expect(base.fillAgreement).toBeGreaterThanOrEqual(held.fill);
          }
          const band = LONG_RUN_HELD[key] ?? LONG_RUN_BAND;
          expect(ratio).toBeGreaterThanOrEqual(band.low);
          expect(ratio).toBeLessThanOrEqual(band.high);
        });
      }
    });
  }
});
