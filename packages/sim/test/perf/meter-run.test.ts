/**
 * The measuring run (ADR 0154 D4, B1290): the game's `max_command_sequence_length` for each run
 * in place of the preview's 10,000 a tick, in the run only; a run reaching it stops alone and the
 * next tick function goes on (B1288's S9); a target without the rule keeps the preview's cap; the
 * scenarios; the time limit; and ten seconds of a busy world within 5 s.
 */
import { describe, expect, it } from 'vitest';
import {
  LocalWorldSource,
  measureRun,
  PERF_BUSY_MOBS,
  PERF_RUN_TICKS,
  TICK_COMMAND_CAP,
} from '../../src/index.js';
import { loads, tag, ticks } from './made-up.js';
import { modFiles, runTarget } from './meter-helpers.js';

/** A tick function that runs 30,000 commands: 15,000 levels of two lines (over 10,000, under 65,536). */
const LONG = {
  'ns:load': 'scoreboard objectives add x dummy',
  'ns:long': 'scoreboard players set #n x 0\nfunction ns:count',
  'ns:count': [
    'scoreboard players add #n x 1',
    'execute if score #n x matches ..14999 run function ns:count',
  ].join('\n'),
  ...loads('ns:load'),
  ...ticks('ns:long'),
};

describe('the measuring run', () => {
  it("raises the preview's cap to the game's rule for the run only", () => {
    const files = modFiles(LONG);
    const target = runTarget();
    const result = measureRun(files, target, { kind: 'empty' }, { ticks: 2 });
    expect(result.limit).toEqual({ commands: 65_536, from: 'game' });
    // 2 lines of ns:long and 2 of each of the 15,000 levels, every tick, none stopped.
    expect(result.meter.ticks.map((one) => one.commands)).toEqual([30_002, 30_002]);
    expect(result.meter.mod.ticksAtLimit).toBe(0);
    expect(result.meter.mod.deepest).toBe(15_001);
    // Try it, on the same files, keeps its own cap of a tick.
    const tryIt = new LocalWorldSource({ files, target, seed: 1 });
    tryIt.tick();
    expect(tryIt.functions.commandsThisTick).toBe(TICK_COMMAND_CAP);
    expect(tryIt.lines.some((line) => line.text.includes('after 10,000 commands'))).toBe(true);
    tryIt.dispose();
  });

  it('stops a run at the limit alone, as the game does, and the next tick function runs', () => {
    const result = measureRun(
      modFiles({
        'ns:load': 'scoreboard objectives add x dummy',
        'ns:forever': 'function ns:forever\nscoreboard players add #never x 1',
        'ns:after': 'scoreboard players add #after x 1',
        ...loads('ns:load'),
        [tag('minecraft:tick')]: { values: ['ns:forever', 'ns:after'] },
      }),
      runTarget({ max_command_sequence_length: 1_000 }),
      { kind: 'empty' },
      { ticks: 3 },
    );
    expect(result.limit).toEqual({ commands: 1_000, from: 'game' });
    const forever = result.meter.functions.find((one) => one.id === 'ns:forever');
    expect(forever?.counts.commands).toBe(3 * 1_000);
    expect(forever?.limitTicks).toBe(3);
    expect(forever?.deepest).toBe(1_000);
    expect(forever?.level).toBe('heavy');
    expect(result.meter.functions.find((one) => one.id === 'ns:after')?.counts.commands).toBe(3);
    expect(result.meter.ticks.every((one) => one.reachedLimit && one.commands === 1_001)).toBe(
      true,
    );
    expect(result.meter.mod.level).toBe('heavy');
  });

  it("keeps the preview's cap when the target gives no rule, and says so", () => {
    const result = measureRun(
      modFiles(LONG),
      runTarget(null),
      { kind: 'empty' },
      {
        ticks: 2,
      },
    );
    expect(result.limit).toEqual({ commands: TICK_COMMAND_CAP, from: 'preview' });
    expect(result.meter.ticks.map((one) => one.commands)).toEqual([10_000, 10_000]);
    expect(result.meter.mod.ticksAtLimit).toBe(2);
  });

  it('builds a busy world of 40 mobs, the project’s walking and Minecraft’s kept as things', () => {
    const result = measureRun(
      modFiles({ 'ns:count': 'execute as @e run tag @s add counted', ...ticks('ns:count') }),
      runTarget(),
      { kind: 'busy' },
      { ticks: 1 },
    );
    expect(result.mobs.project + result.mobs.minecraft).toBe(PERF_BUSY_MOBS);
    expect(result.mobs.project).toBeGreaterThan(0);
    expect(result.mobs.project).toBeLessThanOrEqual(PERF_BUSY_MOBS / 2);
    // Every mob and the player, selected once.
    expect(result.meter.functions[0]?.counts.selected).toBe(PERF_BUSY_MOBS + 1);
    const empty = measureRun(
      modFiles({ 'ns:count': 'execute as @e run tag @s add counted', ...ticks('ns:count') }),
      runTarget(),
      { kind: 'empty' },
      { ticks: 1 },
    );
    expect(empty.mobs).toEqual({ project: 0, minecraft: 0 });
    expect(empty.meter.functions[0]?.counts.selected).toBe(1);
  });

  it('lays the area as given, with its blocks and mobs', () => {
    const ground = {
      size: { x: 2, y: 1, z: 1 },
      palette: ['minecraft:air', 'test:cube'],
      blocks: new Uint16Array([1, 1]),
    };
    const result = measureRun(
      modFiles({
        'ns:check': [
          'execute if block 0 0 0 test:cube run scoreboard players add #cube x 1',
          'execute if block 0 0 0 test:cube run tag @e[type=minecraft:villager] add here',
        ].join('\n'),
        ...ticks('ns:check'),
      }),
      runTarget(),
      {
        kind: 'area',
        ground,
        mobs: [{ type: 'minecraft:villager', position: { x: 5.5, y: 0, z: 5.5 } }],
      },
      { ticks: 1 },
    );
    expect(result.mobs).toEqual({ project: 0, minecraft: 1 });
    // The villager is looked at only because the block was there.
    expect(result.meter.functions[0]?.counts.looks).toBe(1);
  });

  it('stops at the time limit and says how many ticks it ran', () => {
    let clock = 0;
    const result = measureRun(
      modFiles({ 'ns:t': 'say tick', ...ticks('ns:t') }),
      runTarget(),
      { kind: 'empty' },
      {
        timeLimitMs: 50,
        now: () => {
          clock += 1;
          return clock;
        },
      },
    );
    expect(result.ticksAsked).toBe(PERF_RUN_TICKS);
    expect(result.ticksRun).toBeLessThan(PERF_RUN_TICKS);
    expect(result.meter.stoppedByTime).toBe(true);
    expect(result.meter.ticks).toHaveLength(result.ticksRun);
  });

  it('gives the same counts for the same files, scenario and seed', () => {
    const files = modFiles({
      'ns:t': 'execute as @e[distance=..6] at @s if entity @e[distance=..2] run say near',
      ...ticks('ns:t'),
    });
    const one = measureRun(files, runTarget(), { kind: 'busy' }, { ticks: 40 });
    const two = measureRun(files, runTarget(), { kind: 'busy' }, { ticks: 40 });
    expect(two.meter).toEqual(one.meter);
  });
});

describe('ten seconds of a busy world (ADR 0154 D13)', () => {
  it('runs within 5 s', () => {
    // A heavy made-up mod: every tick, each entity against every other, NBT reads, a macro with
    // new arguments, blocks changed, and a long counting loop.
    const files = modFiles({
      'ns:load': 'scoreboard objectives add x dummy\nscoreboard objectives add n dummy',
      'ns:tick': [
        'scoreboard players add #t x 1',
        'execute as @e at @s if entity @e[distance=..3] run scoreboard players add @s n 1',
        'execute as @e if entity @s[nbt={OnGround:1b}] run tag @s add ground',
        'execute store result storage ns:a v.t int 1 run scoreboard players get #t x',
        'function ns:macro with storage ns:a v',
        'fill 0 1 0 7 1 7 test:cube',
        'fill 0 1 0 7 1 7 air',
        'scoreboard players set #i x 0',
        'function ns:loop',
      ].join('\n'),
      'ns:macro': '$scoreboard players set #m x $(t)',
      'ns:loop': [
        'scoreboard players add #i x 1',
        'execute if score #i x matches ..999 run function ns:loop',
      ].join('\n'),
      ...loads('ns:load'),
      ...ticks('ns:tick'),
    });
    const started = performance.now();
    const result = measureRun(files, runTarget(), { kind: 'busy' });
    const took = performance.now() - started;
    console.log(
      `B1290: ten seconds of a busy world (${result.mobs.project} project mobs, ${result.mobs.minecraft} Minecraft's): ${took.toFixed(0)} ms, ${result.meter.mod.counts.commands} commands, worst tick ${result.meter.mod.worstUnits.toFixed(0)} units (${result.meter.mod.level})`,
    );
    expect(result.ticksRun).toBe(PERF_RUN_TICKS);
    expect(result.meter.stoppedByTime).toBe(false);
    expect(took).toBeLessThan(5_000);
  });
});
