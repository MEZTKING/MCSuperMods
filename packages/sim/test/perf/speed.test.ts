/**
 * The reading's time (ADR 0154 D13, B1289): 500 made-up functions of 20 lines each, of every
 * shape the reading looks at, read within 300 ms. The best of three runs after one warm-up is
 * compared, so a busy machine's one slow run does not fail it; the time is printed for the report.
 */
import { expect, it } from 'vitest';
import { readPerformance } from '../../src/index.js';
import { files, loads, tag, ticks, WITH_DEFAULTS } from './made-up.js';

const FUNCTIONS = 500;
const BUDGET_MS = 300;

function madeUpMod(): Record<string, string | object> {
  const entries: Record<string, string | object> = {};
  const lines = (i: number): string[] => [
    `# function ${i}`,
    'scoreboard players add @a ticks 1',
    `execute as @e[type=minecraft:zombie] at @s if entity @e[distance=..3] run tag @s add near_${i}`,
    'execute as @a[scores={ticks=20..}] run scoreboard players set @s ticks 0',
    `execute if score #global ticks matches ${i}.. run function ns:f${(i + 1) % FUNCTIONS}`,
    `function ns:f${(i * 7 + 3) % FUNCTIONS}`,
    'kill @e[type=item,nbt={Age:5000s}]',
    `fill ~-${i % 20} ~ ~-${i % 20} ~${i % 20} ~${i % 5} ~${i % 20} minecraft:air replace minecraft:stone`,
    'setblock ~ ~-1 ~ minecraft:grass_block',
    `schedule function ns:f${(i + 11) % FUNCTIONS} ${(i % 4) + 1}t`,
    'data modify storage ns:state last set value {done: 1b}',
    'execute store result score @s health run data get entity @s Health',
    'tellraw @a {"text": "Hello there", "color": "gold"}',
    'effect give @a[distance=..10] minecraft:speed 1 0 true',
    'execute as @e[type=minecraft:item,limit=10,sort=nearest] run tp @s ~ ~1 ~',
    `execute unless entity @a[tag=busy_${i}] run return 0`,
    `function ns:m with storage ns:args f${i}`,
    'particle minecraft:flame ~ ~1 ~ 0.2 0.2 0.2 0 4',
    `forceload add ${i * 16} 0`,
    'say done',
  ];
  for (let i = 0; i < FUNCTIONS; i += 1) entries[`ns:f${i}`] = lines(i).join('\n');
  entries['ns:m'] = '$say $(value)\n$function ns:$(next)';
  Object.assign(entries, ticks('#ns:every_tick'), loads('ns:f0'));
  entries[tag('ns:every_tick')] = {
    values: Array.from({ length: 50 }, (_, i) => `ns:f${i * 10}`),
  };
  return entries;
}

it(`reads ${FUNCTIONS} functions within ${BUDGET_MS} ms`, () => {
  const mod = files(madeUpMod());
  const first = readPerformance(mod, WITH_DEFAULTS);
  expect(first.functions.size).toBe(FUNCTIONS + 1);
  expect(first.findings.length).toBeGreaterThan(0);
  const times: number[] = [];
  for (let run = 0; run < 3; run += 1) {
    const start = performance.now();
    readPerformance(mod, WITH_DEFAULTS);
    times.push(performance.now() - start);
  }
  const best = Math.min(...times);
  process.stderr.write(
    `[b1289] ${FUNCTIONS} functions read in ${times.map((t) => t.toFixed(1)).join(', ')} ms (best ${best.toFixed(1)} ms); ${first.findings.length} findings\n`,
  );
  expect(best).toBeLessThan(BUDGET_MS);
});
