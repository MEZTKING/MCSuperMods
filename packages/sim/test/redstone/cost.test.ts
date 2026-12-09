/**
 * What the redstone engine costs (plan brief B902's bars): a showroom contraption (the spike's
 * showroom builds, group R21) at most 0.2 ms a tick at the median; a stress build of 48 by 48
 * dust switched every 10 ticks at most 2 ms a tick at the median, and its switching ticks at
 * most 1 ms at the median; a sticky piston pushing and pulling back a structure of 12 blocks
 * through slime (ADR 0138 D18, plan brief B1079) at most 0.5 ms for the tick of each move at the
 * median; the B1076 spike's flying machine (`contraption_flying_machine_a`, plan brief B1082) at
 * most 0.2 ms a tick at the median; and a 48 by 48 floor flooding from one water source (plan
 * brief B1082) at most 2 ms a tick at the median while it floods; and vibrations (ADR 0138 D25,
 * plan brief B1089): 16 sculk sensors hearing 24 walking mobs and the walking player, their steps
 * counted and sent, at most 0.1 ms a tick at the median, timed as each tick's quickest of three
 * runs. The figures are printed for the report. Each is measured after a
 * warm-up run, and the bars read the best median of three runs, so a shared runner's load does
 * not count as the engine's cost.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/events/actions.js';
import { createRedstoneEngine } from '../../src/redstone/index.js';
import { MobSteps } from '../../src/sounds/mobs.js';
import { StepSounds } from '../../src/sounds/steps.js';
import type { BlockPos, BlockState, EntitySnapshot, Vec3 } from '../../src/types.js';
import { SimWorld } from '../../src/world/sim-world.js';
import { builtInTargets } from '../lower-fixture.js';
import { loadB1076Cases, playB1076Case } from './b1076.js';
import { loadSpikeCases, playCase } from './harness.js';

/**
 * A fixed piece of plain JavaScript work (map writes and a sort), timed as the best of seven: how
 * fast this machine runs the kind of code the engine is, right now. The bars below were set on
 * the cloud machine where this took about {@link CALIBRATION_REFERENCE_MS}; a slower or busier
 * runner (GitHub's measured 1.7 times slower, 2026-12-06) scales the bars by its own reading, so
 * the test checks the engine's cost and not the runner's speed. The bars never go below their
 * written values on a faster machine.
 */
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

/** {@link calibrate}'s reading on the machine where the bars were set (cloud machine, idle). */
const CALIBRATION_REFERENCE_MS = 20;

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
  let targetId: string;
  beforeAll(async () => {
    const target = (await builtInTargets())[0] as Target;
    facts = target.redstone as RedstoneFacts;
    key = target.id.slice(3);
    targetId = target.id;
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

  it('pushes and pulls back a 12-block slime structure within 0.5 ms a move at the median', () => {
    const limit = facts.pistons.pushLimit;
    const run = () => {
      const world = new SimWorld(32, 8, 8);
      const engine = createRedstoneEngine({ facts, world });
      const put = (pos: BlockPos, state: BlockState | null): void => {
        const before = world.get(pos);
        world.set(pos, state);
        engine.onBlockChanged(pos, before ?? undefined, state ?? undefined);
      };
      const block = (name: string): BlockState => ({ name: `minecraft:${name}`, properties: {} });
      put(
        { x: 2, y: 2, z: 3 },
        { name: 'minecraft:sticky_piston', properties: { extended: 'false', facing: 'east' } },
      );
      // A slime block carrying a stone on each side and above, and a line in front: 12 in all.
      put({ x: 3, y: 2, z: 3 }, block('slime_block'));
      put({ x: 3, y: 3, z: 3 }, block('stone'));
      put({ x: 3, y: 2, z: 2 }, block('stone'));
      put({ x: 3, y: 2, z: 4 }, block('stone'));
      for (let x = 4; x < 4 + limit - 4; x++) put({ x, y: 2, z: 3 }, block('stone'));
      const moves: number[] = [];
      let pushed = 0;
      const power = { x: 1, y: 2, z: 3 };
      for (let cycle = 0; cycle < 40; cycle++) {
        for (let tick = 0; tick < 8; tick++) {
          const started = performance.now();
          for (const phase of facts.phases) {
            engine.tick(phase);
            if (phase !== 'player_actions') continue;
            if (tick === 0) put(power, block('redstone_block'));
            if (tick === 4) put(power, null);
          }
          if (tick === 0 || tick === 4) moves.push(performance.now() - started);
          if (
            tick === 3 &&
            world.get({ x: 4 + limit - 4, y: 2, z: 3 })?.name === 'minecraft:stone'
          ) {
            pushed += 1;
          }
        }
      }
      return { moves, world, pushed };
    };
    run();
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    const runs = [run(), run(), run()];
    for (const { world, pushed } of runs) {
      // Every push moved the whole structure (its last stone one block on), and the pull brought
      // it back: after the last cycle it stands where it started.
      expect(pushed).toBe(40);
      expect(world.get({ x: 3, y: 2, z: 3 })?.name).toBe('minecraft:slime_block');
      expect(world.get({ x: 3 + limit - 4, y: 2, z: 3 })?.name).toBe('minecraft:stone');
    }
    const moveMedian = Math.min(...runs.map((one) => median(one.moves)));
    console.log(
      `12-block structure: median ${moveMedian.toFixed(4)} ms a move; bar scaled by ${scale.toFixed(2)} for this machine`,
    );
    expect(moveMedian).toBeLessThanOrEqual(0.5 * scale);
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
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    // The engine's cost, not the runner's: a shared CI runner's load and the garbage collector
    // only ever add time, so the bars read the best median of three measured runs (one run once
    // read 1.08 ms for the switching ticks on a loaded runner, 2026-12-06).
    const runs = [run(), run(), run()];
    for (const { world } of runs) {
      expect(world.get({ x: 1, y: 0, z: 0 })?.properties.power).toBe('0');
    }
    const allMedian = Math.min(...runs.map((one) => median(one.all)));
    const switchMedian = Math.min(...runs.map((one) => median(one.switching)));
    console.log(
      `stress 48x48 dust: median ${allMedian.toFixed(4)} ms a tick, switching ticks ${switchMedian.toFixed(4)} ms; bars scaled by ${scale.toFixed(2)} for this machine`,
    );
    expect(allMedian).toBeLessThanOrEqual(2 * scale);
    expect(switchMedian).toBeLessThanOrEqual(1 * scale);
  });

  it("runs the B1076 spike's flying machine within 0.2 ms a tick at the median", () => {
    const machine = loadB1076Cases(targetId, 'contraptions').find(
      (one) => one.name === 'contraption_flying_machine_a',
    );
    expect(machine).toBeDefined();
    if (machine === undefined) return;
    playB1076Case(machine, targetId, facts, { timed: true });
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    const runs = [0, 1, 2].map(() => playB1076Case(machine, targetId, facts, { timed: true }));
    const tickMedian = Math.min(...runs.map((one) => median(one.tickTimes)));
    console.log(
      `flying machine: median ${tickMedian.toFixed(4)} ms a tick; bar scaled by ${scale.toFixed(2)} for this machine`,
    );
    expect(tickMedian).toBeLessThanOrEqual(0.2 * scale);
  });

  it('floods a 48 by 48 floor from one water source within 2 ms a tick at the median', () => {
    const size = 48;
    const flow = facts.fluidFlow;
    expect(flow).toBeDefined();
    if (flow === undefined) return;
    const run = () => {
      // A stone floor with a rim one block high, so the water spreads over all of it and stays.
      const world = new SimWorld(size + 2, 4, size + 2);
      const engine = createRedstoneEngine({ facts, world });
      const stone: BlockState = { name: 'minecraft:stone', properties: {} };
      for (let x = 0; x < size + 2; x++) {
        for (let z = 0; z < size + 2; z++) {
          world.set({ x, y: 0, z }, stone);
          if (x === 0 || z === 0 || x === size + 1 || z === size + 1)
            world.set({ x, y: 1, z }, stone);
        }
      }
      engine.reset?.();
      const source: BlockPos = { x: 1 + size / 2, y: 1, z: 1 + size / 2 };
      const water: BlockState = { name: 'minecraft:water', properties: { level: '0' } };
      world.set(source, water);
      engine.onBlockChanged(source, undefined, water, 'player');
      const ticks: number[] = [];
      const fluidTicks: number[] = [];
      // The flood: reach blocks out, a fluid tick each `delay`, and a little over.
      const flooding = (flow.water.reach + 2) * flow.water.delay;
      for (let tick = 0; tick < flooding; tick++) {
        const started = performance.now();
        for (const phase of facts.phases) engine.tick(phase);
        const took = performance.now() - started;
        ticks.push(took);
        if (tick % flow.water.delay === flow.water.delay - 1) fluidTicks.push(took);
      }
      return { ticks, fluidTicks, world };
    };
    run();
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    const runs = [run(), run(), run()];
    for (const { world } of runs) {
      // The water reached its full reach east of the source, and no further.
      const reach = flow.water.reach;
      const z = 1 + size / 2;
      expect(world.get({ x: 1 + size / 2 + reach, y: 1, z })?.properties.level).toBe(
        String(reach * flow.water.levelStep),
      );
      expect(world.get({ x: 1 + size / 2 + reach + 1, y: 1, z })).toBeNull();
    }
    const tickMedian = Math.min(...runs.map((one) => median(one.ticks)));
    // The ticks the water moves on (every `delay`th) are the flood's own cost; they read the bar too.
    const fluidMedian = Math.min(...runs.map((one) => median(one.fluidTicks)));
    console.log(
      `48x48 flood: median ${tickMedian.toFixed(4)} ms a tick, ticks the water moves ${fluidMedian.toFixed(4)} ms; bar scaled by ${scale.toFixed(2)} for this machine`,
    );
    expect(tickMedian).toBeLessThanOrEqual(2 * scale);
    expect(fluidMedian).toBeLessThanOrEqual(2 * scale);
  });

  it('hears 24 walking mobs and the walking player with 16 sensors within 0.1 ms a tick', () => {
    const cadence = facts.vibrations?.stepCadence;
    expect(cadence).toBeDefined();
    if (cadence === undefined) return;
    const size = 48;
    const ticks = 200;
    const stone: BlockState = { name: 'minecraft:stone', properties: {} };
    const sensor: BlockState = {
      name: 'minecraft:sculk_sensor',
      properties: { power: '0', sculk_sensor_phase: 'inactive', waterlogged: 'false' },
    };
    const run = (): { ticks: number[]; heard: number } => {
      const world = new SimWorld(size, 4, size);
      for (let x = 0; x < size; x++)
        for (let z = 0; z < size; z++) world.set({ x, y: 0, z }, stone);
      let heard = 0;
      const engine = createRedstoneEngine({
        facts,
        world,
        log: {
          info: (text) => {
            if (text.includes('hears')) heard += 1;
          },
          onlyInMinecraft: () => {},
        },
      });
      // A 4 by 4 grid of sensors, 12 blocks apart.
      for (let i = 0; i < 16; i++) {
        const pos: BlockPos = { x: 6 + 12 * (i % 4), y: 1, z: 6 + 12 * Math.floor(i / 4) };
        world.set(pos, sensor);
        engine.onBlockChanged(pos, undefined, sensor, 'set_without_event');
      }
      const steps = new StepSounds();
      steps.setEvents(
        (name, at, under) =>
          engine.gameEvent?.(name, at, { kind: 'player', sneaking: false }, under),
        { walk: cadence.walk, swim: cadence.swim },
      );
      const mobSteps = new MobSteps(cadence.mob);
      // Mobs walk round circles at a pig's pace; the player walks round the middle.
      const mobAt = (i: number, t: number): Vec3 => {
        const angle = (t * 0.135) / 5 + i;
        return {
          x: 4 + 5.5 * (i % 6) + 5 * Math.cos(angle) + 3,
          y: 1,
          z: 4 + 9 * Math.floor(i / 6) + 5 * Math.sin(angle) + 3,
        };
      };
      const out: number[] = [];
      for (let t = 1; t <= ticks; t++) {
        const mobs: EntitySnapshot[] = Array.from({ length: 24 }, (_, i) => ({
          id: i + 1,
          type: 'minecraft:pig',
          position: mobAt(i, t),
          previousPosition: mobAt(i, t - 1),
          yaw: 0,
          pitch: 0,
          walking: true,
        }));
        const angle = (t * 0.216) / 12;
        const player = { x: 24 + 12 * Math.cos(angle), y: 1, z: 24 + 12 * Math.sin(angle) };
        const started = performance.now();
        steps.tick({ position: player, onGround: true, under: stone });
        mobSteps.tick(mobs, (mob) =>
          engine.gameEvent?.('step', mob.position, { kind: 'mob', type: mob.type }, stone),
        );
        for (const phase of facts.phases) engine.tick(phase);
        out.push(performance.now() - started);
      }
      return { ticks: out, heard };
    };
    run();
    const scale = Math.max(1, calibrate() / CALIBRATION_REFERENCE_MS);
    const runs = [run(), run(), run()];
    for (const one of runs) expect(one.heard).toBeGreaterThan(16);
    // Each tick's quickest of the three runs, then the median of those.
    const quickest = Array.from({ length: ticks }, (_, i) =>
      Math.min(...runs.map((one) => one.ticks[i] as number)),
    );
    const tickMedian = median(quickest);
    console.log(
      `vibrations, 16 sensors, 24 walking mobs and the player: median ${tickMedian.toFixed(4)} ms a tick (${runs[0]?.heard} heard); bar scaled by ${scale.toFixed(2)} for this machine`,
    );
    expect(tickMedian).toBeLessThanOrEqual(0.1 * scale);
  });
});
