/**
 * The meter off (ADR 0154 D4, plan section 3, B1290): Try it, the Showcase and every live view run
 * with no meter; the function engine's hook calls nothing when none is given (a meter taken away
 * hears nothing more), and a meter given changes nothing the functions do.
 */
import { describe, expect, it } from 'vitest';
import { type CommandMeter, LocalWorldSource, type SimFiles } from '../../src/index.js';
import { loads, ticks } from './made-up.js';
import { modFiles, runTarget } from './meter-helpers.js';

/** Functions that reach every counting point of the hook, and the preview's cap. */
const EVERY_POINT = {
  'ns:load': [
    'scoreboard objectives add x dummy',
    'summon minecraft:marker 3 0 3 {Tags:["m"]}',
    'summon minecraft:pig 5 0 5',
  ].join('\n'),
  'ns:tick': [
    'scoreboard players add #t x 1',
    'execute as @e at @s if entity @e[distance=..4] run scoreboard players add @s x 1',
    'execute as @e[type=minecraft:pig] run data get entity @s',
    'execute if entity @e[nbt={Tags:["m"]}] run tag @a add saw',
    'fill 0 0 0 1 0 1 test:cube',
    'fill 0 0 0 1 0 1 air',
    'fill -2 0 0 -1 0 0 test:cube',
    'execute store result storage ns:a v.t int 1 run scoreboard players get #t x',
    'function ns:macro with storage ns:a v',
    'schedule function ns:later 2t append',
    'clone from minecraft:the_nether 0 0 0 1 1 1 to minecraft:overworld 5 0 5',
    'execute if score #t x matches 20 run function ns:deep',
  ].join('\n'),
  'ns:macro': '$scoreboard players set #m x $(t)',
  'ns:later': 'scoreboard players add #later x 1',
  // Past the preview's cap of a tick, once.
  'ns:deep': 'scoreboard players add #d x 1\nfunction ns:deep',
  ...loads('ns:load'),
  ...ticks('ns:tick'),
};

/** A meter that counts every call made to it. */
function countingMeter(): { meter: CommandMeter; calls: () => number } {
  let calls = 0;
  const meter = new Proxy({} as CommandMeter, {
    get: (_target, key) => {
      if (key === 'stopped') return false;
      return () => {
        calls += 1;
      };
    },
  });
  return { meter, calls: () => calls };
}

/** What the functions did, to compare: scores, tags, storage, the area's corner of blocks, the log. */
function outcome(source: LocalWorldSource): string {
  const state = source.functions.state;
  const scores = [...state.objectives.values()].map((one) => [one.name, [...one.scores]]);
  const tags = [...state.tags].map(([holder, set]) => [holder, [...set].sort()]);
  const blocks: string[] = [];
  for (let x = 0; x < 8; x += 1) {
    for (let z = 0; z < 8; z += 1) blocks.push(source.world.get({ x, y: 0, z })?.name ?? '-');
  }
  return JSON.stringify({
    scores,
    tags,
    storage: [...state.storage],
    scheduled: state.scheduled,
    blocks,
    things: [...state.games.things.values()].map((one) => [one.type, one.pos]),
    lines: source.lines.map((line) => line.text),
  });
}

function area(files: SimFiles): LocalWorldSource {
  return new LocalWorldSource({ files, target: runTarget(), seed: 7, logLimit: 100_000 });
}

describe('the meter off', () => {
  it('calls no hook when no meter is given, or after one is taken away', () => {
    const files = modFiles(EVERY_POINT);
    const given = countingMeter();
    const on = area(files);
    on.functions.measureWith(given.meter);
    for (let i = 0; i < 5; i += 1) on.tick();
    // The counting meter hears the run while it is given...
    expect(given.calls()).toBeGreaterThan(0);
    const heard = given.calls();
    on.functions.measureWith(undefined);
    for (let i = 0; i < 25; i += 1) on.tick();
    // ...and nothing once it is taken away, through every counting point and the cap.
    expect(given.calls()).toBe(heard);
    expect(on.lines.some((line) => line.text.includes('after 10,000 commands'))).toBe(true);
    on.dispose();
  });

  it('changes nothing the functions do when a meter is given', () => {
    const files = modFiles(EVERY_POINT);
    const plain = area(files);
    const metered = area(files);
    metered.functions.measureWith(countingMeter().meter);
    for (let i = 0; i < 30; i += 1) {
      plain.tick();
      metered.tick();
    }
    expect(outcome(metered)).toBe(outcome(plain));
    expect(metered.functions.commandsThisTick).toBe(plain.functions.commandsThisTick);
    plain.dispose();
    metered.dispose();
  });
});
