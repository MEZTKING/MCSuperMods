/**
 * The meter's counts (ADR 0154 D4, B1290): MSM's own made-up functions run for a few ticks, and
 * each count equal to the number worked out by hand from the lines: commands, entities looked at
 * and selected, NBT reads, blocks changed and counted outside the area, macro calls with new and
 * recent arguments, calls, depth, schedules, and lines only the game runs.
 */
import { describe, expect, it } from 'vitest';
import {
  measureRun,
  type PerfFunctionMeter,
  type PerfRun,
  type PerfScenario,
} from '../../src/index.js';
import { loads, ticks } from './made-up.js';
import { modFiles, runTarget } from './meter-helpers.js';

const TICKS = 10;

function run(
  entries: Readonly<Record<string, string | object>>,
  scenario: PerfScenario = { kind: 'empty' },
): PerfRun {
  return measureRun(modFiles(entries), runTarget(), scenario, { ticks: TICKS });
}

function fn(result: PerfRun, id: string): PerfFunctionMeter {
  const found = result.meter.functions.find((one) => one.id === id);
  if (found === undefined) throw new Error(`no counts for ${id}`);
  return found;
}

/** An area of the ground's size with 5 markers and 3 pigs in it (8 things, and the player). */
const THINGS: PerfScenario = {
  kind: 'area',
  ground: { size: { x: 1, y: 1, z: 1 }, palette: ['minecraft:air'], blocks: new Uint16Array(1) },
  mobs: [
    ...[1, 2, 3, 4, 5].map((x) => ({ type: 'minecraft:marker', position: { x, y: 0, z: 1 } })),
    ...[1, 2, 3].map((x) => ({ type: 'minecraft:pig', position: { x, y: 0, z: 3 } })),
  ],
};

describe('the meter counts what the functions did', () => {
  it('counts commands, calls and the load apart from the ticks', () => {
    const result = run({
      'ns:load': 'scoreboard objectives add x dummy',
      'ns:tick': [
        'scoreboard players add #c x 1',
        'scoreboard players add #c x 1',
        'function ns:helper',
      ].join('\n'),
      'ns:helper': 'scoreboard players add #h x 1',
      ...loads('ns:load'),
      ...ticks('ns:tick'),
    });
    expect(result.ticksRun).toBe(TICKS);
    const load = fn(result, 'ns:load');
    expect(load.load.commands).toBe(1);
    expect(load.counts.commands).toBe(0);
    const tick = fn(result, 'ns:tick');
    // Three lines a tick, the `function` line among them.
    expect(tick.counts.commands).toBe(3 * TICKS);
    expect(tick.counts.calls).toBe(TICKS);
    expect(tick.ticksRan).toBe(TICKS);
    expect(tick.worstUnits).toBe(3);
    expect(tick.deepest).toBe(1);
    const helper = fn(result, 'ns:helper');
    expect(helper.counts.commands).toBe(TICKS);
    expect(helper.deepest).toBe(2);
    expect(result.meter.mod.counts.commands).toBe(4 * TICKS);
    expect(result.meter.mod.worstUnits).toBe(4);
    expect(result.meter.ticks).toHaveLength(TICKS);
    expect(result.meter.ticks.every((one) => one.commands === 4)).toBe(true);
    expect(result.meter.load.counts.commands).toBe(1);
    expect(result.meter.mod.deepest).toBe(2);
  });

  it('counts the entities each selector looks at and each execute selects', () => {
    const result = run(
      {
        'ns:tick': [
          // Every living entity: 8 things and the player, looked at and selected.
          'execute as @e run tag @s add seen',
          // Only the pigs are looked at under type= (the game looks only at that kind).
          'execute as @e[type=minecraft:pig] run tag @s add pig',
          // A selector that finds none still looks at every one.
          'execute if entity @e[tag=nothing_has_this]',
          // Within 2.5 blocks of (1.5, 0, 1.5) (`positioned` centres whole x and z, as the game
          // does): the markers at x 1 to 3 and the three pigs.
          'execute positioned 1 0 1 if entity @e[distance=..2.5]',
        ].join('\n'),
        ...ticks('ns:tick'),
      },
      THINGS,
    );
    expect(result.mobs).toEqual({ project: 0, minecraft: 8 });
    const tick = fn(result, 'ns:tick');
    expect(tick.counts.commands).toBe(4 * TICKS);
    expect(tick.counts.looks).toBe((9 + 3 + 9 + 6) * TICKS);
    // `as @e` 9 and `as @e[type=pig]` 3; `positioned` at a place selects nobody.
    expect(tick.counts.selected).toBe((9 + 3) * TICKS);
    // 4 commands, 27 looks at 0.05, 12 selected at 0.5.
    expect(tick.worstUnits).toBeCloseTo(4 + 27 * 0.05 + 12 * 0.5, 9);
  });

  it('counts NBT reads, a player as a player', () => {
    const result = run(
      {
        'ns:tick': [
          'execute as @e[type=minecraft:pig,limit=1] run data get entity @s',
          'execute as @a run data get entity @s Health',
          // nbt= reads each entity it checks: 8 things and the player.
          'execute if entity @e[nbt={Tags:["x"]}]',
        ].join('\n'),
        ...ticks('ns:tick'),
      },
      THINGS,
    );
    const tick = fn(result, 'ns:tick');
    expect(tick.counts.nbtReads).toBe((1 + 8) * TICKS);
    expect(tick.counts.playerNbtReads).toBe((1 + 1) * TICKS);
  });

  it('counts blocks changed, and blocks outside the area as counted', () => {
    const result = run({
      'ns:load': 'fill -2 0 0 -1 0 0 test:cube',
      'ns:tick': ['fill 0 0 0 1 0 1 test:cube', 'fill 0 0 0 1 0 1 air'].join('\n'),
      ...loads('ns:load'),
      ...ticks('ns:tick'),
    });
    const load = fn(result, 'ns:load');
    expect(load.load.blocksCounted).toBe(2);
    expect(load.load.blocks).toBe(0);
    const tick = fn(result, 'ns:tick');
    expect(tick.counts.blocks).toBe(8 * TICKS);
    expect(tick.worstUnits).toBe(2 + 8 * 10);
  });

  it('counts macro calls with new and with recent arguments', () => {
    const result = run({
      'ns:load': 'scoreboard objectives add x dummy',
      'ns:tick': [
        'scoreboard players add #c x 1',
        'function ns:macro {v: -1}',
        'execute store result storage ns:args v.v int 1 run scoreboard players get #c x',
        'function ns:macro with storage ns:args v',
      ].join('\n'),
      'ns:macro': '$scoreboard players set #m x $(v)',
      ...loads('ns:load'),
      ...ticks('ns:tick'),
    });
    const macro = fn(result, 'ns:macro');
    // `{v: -1}` is new once and then recent; `#c`'s value (1 to 10) is new every tick.
    expect(macro.counts.macroNew).toBe(1 + TICKS);
    expect(macro.counts.macroRepeat).toBe(TICKS - 1);
    expect(macro.counts.calls).toBe(2 * TICKS);
  });

  it('counts schedules and a line only the game runs, from its line', () => {
    const result = run({
      'ns:tick': [
        'schedule function ns:later 5t append',
        'clone from minecraft:the_nether 0 0 0 1 1 1 to minecraft:overworld 5 0 5',
      ].join('\n'),
      'ns:later': 'say later',
      ...ticks('ns:tick'),
    });
    const tick = fn(result, 'ns:tick');
    expect(tick.counts.schedules).toBe(TICKS);
    expect(tick.counts.commands).toBe(TICKS);
    expect(tick.counts.notRun).toBe(TICKS);
    expect(tick.notRunCommands).toEqual(['clone']);
    // The clone's box is fixed: 8 blocks, counted, not run.
    expect(tick.counts.blocksCounted).toBe(8 * TICKS);
    // One a tick, each due 5 ticks later: those of ticks 1 to 5 run at ticks 6 to 10.
    expect(fn(result, 'ns:later').counts.calls).toBe(TICKS - 5);
  });
});
