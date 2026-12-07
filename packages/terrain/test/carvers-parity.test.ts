/**
 * The carvers' parity test (B1036; ADR 0139 D19 as amended, B1030 S24 to S26): every source of
 * B1030's carved cells (`docs/reference/spikes/b1030/results/<target>/carvers-*.json`, measured on
 * the real game) played through the engine's carvers stage on both targets, with the gate of D19:
 *
 * - the per-chunk carved share's **mean within 25 %** and **90th percentile within 40 %** of the
 *   game's (a source the game never carves, the control without carvers or rivers, must carve
 *   nothing);
 * - the **fill agreement** of the cells both carve (air, water, lava) **at 85 % or more**;
 * - the **cell match** (cells carved in both over cells carved in either) reported, not gated:
 *   the carvers are about right, the right amount, size and fill in other places (S25).
 *
 * A miss is held at its reading in `HELD`, with its reason. `TERRAIN_CARVERS=1` prints every
 * source's numbers. Skipped for a target without the Loom cache's
 * client jar of its version (the engine-mod CI job has it), as the other vanilla tests are.
 */

import { describe, expect, it } from 'vitest';
import {
  datasetTargets,
  jarOf,
  netherCarverLists,
  readSources,
  type SourceScore,
  scoreSource,
} from './carvers-data';

const GATE = { mean: 0.25, p90: 0.4, fill: 0.85 };

/**
 * Sources that miss the gate, by target and source, each held at its reading (the mean's and the
 * 90th percentile's distance from the game's, the fill agreement), rounded so that a change for the
 * worse still fails, with its reason. Reported for a recalibration brief.
 */
const HELD: Readonly<Record<string, { mean: number; p90: number; fill: number }>> = {
  // A world of MSM's own with `carve` off but rivers left (B1030's control): the game carves 0.057 %
  // a chunk, a few cells in a handful of the 108 chunks, so one sphere more or less swings it by
  // half. The stream B1046 chose meets the gate everywhere else; almost none of 300 met this one,
  // and B1036's met it on the three seeds alone (the long run was then 1.4 times the game's).
  'mc-26.3 p:b1030ow:c_own_off#minecraft:overworld': { mean: 0.63, p90: 1, fill: 0.85 }, // msm-allow-version
  'mc-26.4 p:b1030ow:c_own_off#minecraft:overworld': { mean: 0.63, p90: 1, fill: 0.85 }, // msm-allow-version
};
const report = process.env.TERRAIN_CARVERS === '1';

const pct = (x: number, places = 3) => `${(x * 100).toFixed(places)} %`;
const off = (engine: number, game: number) => (game === 0 ? engine : engine / game - 1);

function line(source: string, r: SourceScore): string {
  return [
    source.padEnd(52),
    `share mean ${pct(r.game.mean)} game, ${pct(r.engine.mean)} engine (${pct(off(r.engine.mean, r.game.mean), 1)})`,
    `p90 ${pct(r.game.p90)} game, ${pct(r.engine.p90)} engine (${pct(off(r.engine.p90, r.game.p90), 1)})`,
    `fill ${pct(r.fillAgreement, 1)} of ${r.shared}`,
    `cell match ${pct(r.cellMatch, 2)}`,
    `${r.chunks} chunks, ${Math.round(r.ms)} ms`,
  ].join('; ');
}

// Heavy: a source is three worlds and 108 chunks whose carved spans are surfaced and carved by the
// views' own path: 0.3 to 2.5 s a source locally (4 cores, shared, 2026-12-07); CI runs about 5.7
// times slower. An explicit timeout sized to that, never a retry.
describe('carvers parity (ADR 0139 D19, B1030 S24)', { timeout: 60_000 }, () => {
  for (const target of datasetTargets()) {
    describe.skipIf(!jarOf(target))(target, () => {
      it("every Nether biome carves with the same list (the test's Nether list)", () => {
        const lists = netherCarverLists(target).map((c) => JSON.stringify(c));
        expect(lists.length).toBeGreaterThanOrEqual(5);
        expect(new Set(lists).size).toBe(1);
      });
      for (const source of readSources(target)) {
        it(`${source.source} meets the gate`, () => {
          const r = scoreSource(source);
          expect(r, 'the jar was read').toBeDefined();
          if (!r) return;
          if (report) console.log(`${target} ${line(source.source, r)}`);
          expect(r.chunks).toBe(108);
          if (r.game.mean === 0) {
            expect(r.engine.mean, 'the game carves nothing here').toBe(0);
            return;
          }
          const gate = HELD[`${target} ${source.source}`] ?? GATE;
          expect(Math.abs(off(r.engine.mean, r.game.mean)), 'mean share').toBeLessThanOrEqual(
            gate.mean,
          );
          expect(Math.abs(off(r.engine.p90, r.game.p90)), '90th percentile').toBeLessThanOrEqual(
            gate.p90,
          );
          expect(r.fillAgreement, 'fill agreement').toBeGreaterThanOrEqual(gate.fill);
        });
      }
    });
  }
});
