/**
 * What the redstone engine costs (plan brief B902's bars): a showroom contraption (the spike's
 * showroom builds, group R21) at most 0.2 ms a tick at the median; a stress build of 48 by 48
 * dust switched every 10 ticks at most 2 ms a tick at the median, and its switching ticks at
 * most 1 ms at the median. The figures are printed for the report. Each is measured after a
 * warm-up run, and the bars hold with room on a shared runner.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import { createRedstoneEngine } from '../../src/redstone/index.js';
import type { BlockState } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets } from '../lower-fixture.js';
import { loadSpikeCases, playCase } from './harness.js';

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

describe('redstone engine cost', () => {
  let facts: RedstoneFacts;
  let key: string;
  beforeAll(async () => {
    const target = (await builtInTargets())[0] as Target;
    facts = target.redstone as RedstoneFacts;
    key = target.id.slice(3);
  });

  it('runs a showroom contraption within 0.2 ms a tick at the median', () => {
    const showroom = loadSpikeCases().filter((one) => one.group === 'R21');
    expect(showroom.length).toBeGreaterThan(20);
    const medians: string[] = [];
    let worst = 0;
    for (const one of showroom) {
      playCase(one, key, facts, { timed: true });
      const run = playCase(one, key, facts, { timed: true });
      const m = median(run.tickTimes);
      worst = Math.max(worst, m);
      medians.push(`${one.name} ${m.toFixed(4)}`);
    }
    console.log(`showroom medians (ms a tick): worst ${worst.toFixed(4)}\n${medians.join('\n')}`);
    expect(worst).toBeLessThanOrEqual(0.2);
  });

  it('runs 48 by 48 dust switched every 10 ticks within the bars', () => {
    const size = 48;
    const run = () => {
      const world = new SimWorld(size + 2, 4, size);
      const dust: BlockState = {
        name: 'minecraft:redstone_wire',
        properties: { east: 'side', north: 'side', power: '0', south: 'side', west: 'side' },
      };
      const engine = createRedstoneEngine({ facts, world });
      for (let x = 1; x <= size; x++) {
        for (let z = 0; z < size; z++) {
          world.set({ x, y: 0, z }, dust);
          engine.onBlockChanged({ x, y: 0, z }, undefined, dust);
        }
      }
      const lever: BlockState = {
        name: 'minecraft:lever',
        properties: { face: 'floor', facing: 'north', powered: 'false' },
      };
      world.set({ x: 0, y: 0, z: 0 }, lever);
      engine.onBlockChanged({ x: 0, y: 0, z: 0 }, undefined, lever);
      const all: number[] = [];
      const switching: number[] = [];
      for (let tick = 0; tick < 200; tick++) {
        const started = performance.now();
        for (const phase of facts.phases) {
          engine.tick(phase);
          if (phase === 'player_actions' && tick % 10 === 0)
            engine.use({ x: 0, y: 0, z: 0 }, PLAYER);
        }
        const took = performance.now() - started;
        all.push(took);
        if (tick % 10 === 0) switching.push(took);
      }
      return { all, switching, engine, world };
    };
    run();
    const { all, switching, world } = run();
    expect(world.get({ x: 1, y: 0, z: 0 })?.properties.power).toBe('0');
    const allMedian = median(all);
    const switchMedian = median(switching);
    console.log(
      `stress 48x48 dust: median ${allMedian.toFixed(4)} ms a tick, switching ticks ${switchMedian.toFixed(4)} ms`,
    );
    expect(allMedian).toBeLessThanOrEqual(2);
    expect(switchMedian).toBeLessThanOrEqual(1);
  });
});
