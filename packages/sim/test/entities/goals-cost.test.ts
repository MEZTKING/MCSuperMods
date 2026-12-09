/**
 * What the goals cost (plan brief B1168's bar, from B1157's TQ15): 24 mobs chasing the player
 * round walls at 20 ticks a second at most 1 ms a tick at the median and 10 ms at the worst,
 * for the goals alone (the path searches included). The figures are printed for the report.
 * Measured after a warm-up run; the bars read the best of three runs and are scaled by the
 * machine's speed as `test/redstone/cost.test.ts` does, so a shared runner's load does not
 * count as the goals' cost.
 */
import { describe, expect, it } from 'vitest';
import type { EntityWorld } from '../../src/index.js';
import { goalArea, spawnAt } from './goals-helpers.js';

/** A fixed piece of plain JavaScript work, timed as the best of seven (as the redstone cost test). */
function calibrate(): number {
  const times: number[] = [];
  for (let round = 0; round < 7; round++) {
    const started = performance.now();
    const map = new Map<string, number>();
    for (let i = 0; i < 200_000; i++) {
      const key = `${i % 4096},${(i * 7) % 64}`;
      map.set(key, (map.get(key) ?? 0) + i);
    }
    const values = Array.from({ length: 50_000 }, (_, i) => (i * 2654435761) % 1000003);
    values.sort((a, b) => a - b);
    if (map.size === 0 || values.length === 0) throw new Error('unreachable');
    times.push(performance.now() - started);
  }
  return Math.min(...times);
}

/** {@link calibrate}'s reading on the machine where the redstone bars were set. */
const CALIBRATION_REFERENCE_MS = 20;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
};

/** 24 mobs of three kinds chasing a player who walks to and fro behind a wall with gaps. */
function busy(): EntityWorld {
  const { entities, wall } = goalArea(11);
  wall({ x: 12, y: 0, z: 16 }, { x: 36, y: 2, z: 16 });
  wall({ x: 22, y: 0, z: 17 }, { x: 22, y: 1, z: 22 });
  const kinds = ['zombie', 'spider', 'skeleton'];
  for (let i = 0; i < 24; i++) {
    spawnAt(entities, kinds[i % 3] as string, 12 + ((i * 7) % 24), 8 + ((i * 5) % 7));
  }
  return entities;
}

let chasing = 0;

function measure(ticks: number): { perTick: number[]; searches: number; nodes: number } {
  const entities = busy();
  const goals = entities.goals;
  const step = goals.step.bind(goals);
  let spent = 0;
  goals.step = (mob, context) => {
    const started = performance.now();
    const out = step(mob, context);
    spent += performance.now() - started;
    return out;
  };
  const perTick: number[] = [];
  let searches = 0;
  let nodes = 0;
  for (let now = 0; now < ticks; now++) {
    spent = 0;
    const player = { x: 24.5 + Math.sin(now / 40) * 8, y: 0, z: 21.5 };
    entities.step({ now, player, held: undefined });
    perTick.push(spent);
    searches += goals.stats.searches;
    nodes += goals.stats.nodes;
  }
  chasing = entities
    .entities()
    .filter((mob) => mob.goal === 'chases you' || mob.goal === 'shoots at you').length;
  return { perTick, searches, nodes };
}

describe('the cost of the goals', () => {
  it('runs 24 chasing mobs within 1 ms a tick at the median and 10 ms at the worst', () => {
    measure(400);
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    const runs = [measure(400), measure(400), measure(400)];
    const medians = runs.map((r) => median(r.perTick));
    const worsts = runs.map((r) => Math.max(...r.perTick));
    const best = Math.min(...medians);
    // The worst tick of a run is often a pause of the machine's (garbage collection, another
    // process), not the goals' work: the runs play the same ticks, so each tick's cost is read as
    // its quickest of the three, and the worst of those is the goals' own worst tick.
    const perTickBest = (runs[0]?.perTick ?? []).map((_, i) =>
      Math.min(...runs.map((r) => r.perTick[i] ?? Number.POSITIVE_INFINITY)),
    );
    const bestWorst = Math.max(...perTickBest);
    console.log(
      `B1168 goals: 24 mobs, median ${medians.map((m) => m.toFixed(3)).join(' / ')} ms a tick, ` +
        `worst ${worsts.map((w) => w.toFixed(2)).join(' / ')} ms, ` +
        `${runs[0]?.searches} searches and ${runs[0]?.nodes} nodes in 400 ticks, ` +
        `${chasing} mobs attacking at the end, scale ${scale.toFixed(2)}`,
    );
    // The 16 zombies and spiders do not need to see the player; the skeletons do, and the wall
    // hides it from some of them.
    expect(chasing).toBeGreaterThanOrEqual(14);
    expect(runs[0]?.searches).toBeGreaterThan(100);
    expect(best).toBeLessThanOrEqual(1 * scale);
    expect(bestWorst).toBeLessThanOrEqual(10 * scale);
  });
});
