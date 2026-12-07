/**
 * The carvers' cost (B1036; ADR 0139 D27 and D20 as amended, B1030 S27's measures): on Blank (the
 * spike's design, `fixtures/carvers/<target>.json`) with a fresh world of another seed per
 * measure, the Side cut at the view's default zoom (1,088 blocks at step 4, rows every 2nd
 * block) and Try it's ground (3 by 3 chunks, 32 high: the surface, then the features), each
 * without and with carving. Budgets: the Side cut within 1.5 times, the ground within 1.3 times
 * (S27 measured 1.11 and 1.02 for the prototype). Opt-in (`TERRAIN_SPEED=1`) and skipped without
 * the target's jar; prints the medians and asserts the ratios.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildColumns, createTerrainWorld, sampleSlice, type TerrainWorld } from '../src/api';
import { forgetKeptStates } from '../src/world';
import { datasetTargets, jarOf } from './carvers-data';
import { readJarWorldgen } from './vanilla-jar';

const RUNS = Number(process.env.TERRAIN_SPEED_RUNS ?? 7);
const CUT = { axis: 'x' as const, at: 8, from: -544, to: 544, step: 4, yStep: 2 };
const GROUND = { x0: -16, z0: -16, y0: 40, sizeX: 48, sizeY: 32, sizeZ: 48 };

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)] as number;
}

describe.skipIf(!process.env.TERRAIN_SPEED)('carvers speed (B1030 S27 budgets)', () => {
  for (const target of datasetTargets()) {
    const jar = jarOf(target);
    it.skipIf(!jar)(target, { timeout: 600_000 }, () => {
      const vanilla = readJarWorldgen(jar as string);
      const project = (
        JSON.parse(
          readFileSync(join(import.meta.dirname, 'fixtures', 'carvers', `${target}.json`), 'utf8'),
        ) as { files: Record<string, Record<string, unknown>> }
      ).files;
      let seed = 100n;
      const fresh = (): TerrainWorld => {
        forgetKeptStates();
        seed += 1n;
        return createTerrainWorld({
          files: { vanilla, project },
          source: { preset: 'b1030ow:c_blank', dimension: 'minecraft:overworld' },
          seed,
          facts: { dataFolders: [], approximate: [] },
        });
      };
      const time = (f: (w: TerrainWorld) => void): number => {
        const t: number[] = [];
        for (let i = 0; i < RUNS; i += 1) {
          const w = fresh();
          const a = performance.now();
          f(w);
          t.push(performance.now() - a);
        }
        return median(t);
      };
      sampleSlice(fresh(), CUT); // warm the code
      const cut = time((w) => sampleSlice(w, CUT));
      const cutCarved = time((w) => sampleSlice(w, CUT, { carve: true }));
      const ground = time((w) => {
        buildColumns(w, GROUND, 'surface');
        buildColumns(w, GROUND, 'features');
      });
      const groundCarved = time((w) => {
        buildColumns(w, GROUND, 'carvers');
        buildColumns(w, GROUND, 'features', { carve: true });
      });
      const r = (x: number) => Math.round(x);
      console.log(
        `${target}: Side cut ${r(cut)} ms, carved ${r(cutCarved)} ms (${(cutCarved / cut).toFixed(2)} times); ground ${r(ground)} ms, carved ${r(groundCarved)} ms (${(groundCarved / ground).toFixed(2)} times)`,
      );
      expect(cutCarved / cut).toBeLessThanOrEqual(1.5);
      expect(groundCarved / ground).toBeLessThanOrEqual(1.3);
    });
  }
});
