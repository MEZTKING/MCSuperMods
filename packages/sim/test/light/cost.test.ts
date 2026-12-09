/**
 * What the light engine costs (plan brief B1162's bars): a whole Try it area (48 by 32 by 48, the
 * Hills Quick world with tunnels and torches) lit in at most 30 ms, and a single block change
 * applied in at most 2 ms at the median, with the worst printed for the report. Each is measured
 * after a warm-up, and a bar reads the best median of three runs, scaled by how fast the machine
 * runs plain JavaScript right now (as `test/redstone/cost.test.ts` does), so a shared runner's
 * load does not count as the engine's cost.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type BlockPos,
  type BlockState,
  factsLightRules,
  groundState,
  type SimWorld,
  VanillaLight,
  type VanillaStateFacts,
} from '../../src/index.js';
import { hillsWithCaves, measuredFacts, randomCell, seeded } from './scenes.js';

/** A fixed piece of plain JavaScript work, best of seven (the redstone cost test's calibration). */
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

/** {@link calibrate}'s reading where the redstone bars were set (cloud machine, idle). */
const CALIBRATION_REFERENCE_MS = 20;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

let facts: VanillaStateFacts;
let scale = 1;
beforeAll(async () => {
  // The newest target's facts (the cost does not depend on the version).
  const found = [...(await measuredFacts()).values()][0];
  if (found === undefined) throw new Error('No target has preview facts');
  facts = found;
  scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
});

function engineOn(world: SimWorld): VanillaLight {
  const light = new VanillaLight({ cells: () => world, rules: factsLightRules(() => facts) });
  world.onChange((change) => light.changed(change.pos));
  return light;
}

/** One run of the whole-area flood: seven floods, their median in ms. */
function floodRun(world: SimWorld): number {
  const light = engineOn(world);
  light.endOfTick();
  const times: number[] = [];
  for (let n = 0; n < 7; n += 1) {
    light.reset();
    const started = performance.now();
    light.endOfTick();
    times.push(performance.now() - started);
  }
  return median(times);
}

const TORCH = groundState('minecraft:torch');
const STONE = groundState('minecraft:stone');
const GLOWSTONE = groundState('minecraft:glowstone');

/** The highest air cell of a column standing on a block (the surface), or -1. */
function surfaceAt(world: SimWorld, x: number, z: number): number {
  for (let y = world.sizeY - 1; y > 0; y -= 1) {
    if (world.get({ x, y, z }) === null && world.get({ x, y: y - 1, z }) !== null) return y;
  }
  return -1;
}

/** A random air cell low in the land (a tunnel), or the surface when none is found. */
function tunnelAir(world: SimWorld, random: () => number): BlockPos {
  for (let n = 0; n < 200; n += 1) {
    const pos = randomCell(world, random);
    if (pos.y < 12 && world.get(pos) === null && world.get({ ...pos, y: pos.y + 1 }) !== null) {
      return pos;
    }
  }
  const x = Math.floor(random() * world.sizeX);
  const z = Math.floor(random() * world.sizeZ);
  return { x, y: surfaceAt(world, x, z), z };
}

/**
 * One run of single changes as a player makes them, each in its own tick: a torch put on the
 * surface and taken away, a block put in the open air above it and taken away, the surface dug,
 * glowstone put in a tunnel and taken away. 240 ticks; their median and worst in ms.
 */
function changeRun(world: SimWorld, seed: number): { median: number; worst: number } {
  const light = engineOn(world);
  light.endOfTick();
  const random = seeded(seed);
  const times: number[] = [];
  const timed = (pos: BlockPos, state: BlockState | null): void => {
    world.set(pos, state);
    const started = performance.now();
    light.endOfTick();
    times.push(performance.now() - started);
  };
  while (times.length < 240) {
    const x = Math.floor(random() * world.sizeX);
    const z = Math.floor(random() * world.sizeZ);
    const top = surfaceAt(world, x, z);
    if (top < 1 || top > world.sizeY - 5) continue;
    timed({ x, y: top, z }, TORCH);
    timed({ x, y: top, z }, null);
    timed({ x, y: top + 3, z }, STONE);
    timed({ x, y: top + 3, z }, null);
    timed({ x, y: top - 1, z }, null);
    const tunnel = tunnelAir(world, random);
    timed(tunnel, GLOWSTONE);
    timed(tunnel, null);
  }
  return { median: median(times), worst: Math.max(...times) };
}

describe('the light engine costs', () => {
  it('lights a whole area in at most 30 ms and applies a change in at most 2 ms (medians)', () => {
    const world = hillsWithCaves();
    floodRun(world);
    changeRun(hillsWithCaves(), 1);
    const floods = [floodRun(world), floodRun(world), floodRun(world)];
    const changes = [1, 2, 3].map((seed) => changeRun(hillsWithCaves(), seed));
    const flood = Math.min(...floods);
    const change = Math.min(...changes.map((c) => c.median));
    const worst = Math.max(...changes.map((c) => c.worst));
    console.info(
      `B1162 light cost: ${world.count} blocks; whole area ${floods.map((t) => t.toFixed(2)).join(', ')} ms (best ${flood.toFixed(2)}); ` +
        `one change median ${changes.map((c) => c.median.toFixed(3)).join(', ')} ms (best ${change.toFixed(3)}), worst ${worst.toFixed(2)} ms; ` +
        `machine scale ${scale.toFixed(2)}`,
    );
    expect(flood).toBeLessThanOrEqual(30 * scale);
    expect(change).toBeLessThanOrEqual(2 * scale);
  });
});
