/**
 * A function's inline data in 1.21.11's form (ADR 0158 A5, B1377b): the predicates, item
 * modifiers and block display states MSM writes inside commands, converted by the JSON converters
 * of their formats through `convertLowered`. Made-up lines in the shapes MSM's Rules and games
 * write; no Mojang file is read.
 */
import type { OutputFile } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { readSnbt, writeSnbt } from '../src/formats/functions';
import { convertLowered, FORMAT_PROBLEM_CODES } from '../src/formats/index';

const fn = (lines: readonly string[]): OutputFile => ({
  path: 'data/demo/function/rules/run.mcfunction',
  layer: 'datapack',
  language: 'mcfunction',
  contents: new TextEncoder().encode(`${lines.join('\n')}\n`),
});

const textOf = (file: OutputFile | undefined): string[] =>
  new TextDecoder()
    .decode(file?.contents as Uint8Array)
    .replace(/\n$/, '')
    .split('\n');

/** Each line as MSM writes it on a current target, and as 1.21.11 reads it. */
const LINES: readonly (readonly [string, string, string])[] = [
  [
    'a sneaking test',
    'execute as @a if predicate {type:"minecraft:entity_properties",entity:"this",predicate:{flags:{is_sneaking:true}}} run say hi',
    'execute as @a if predicate {condition:"minecraft:entity_properties",entity:"this",predicate:{flags:{is_sneaking:true}}} run say hi',
  ],
  [
    'a chance',
    'execute if predicate {type:"minecraft:random_chance",chance:0.25} run function demo:luck',
    'execute if predicate {condition:"minecraft:random_chance",chance:0.25} run function demo:luck',
  ],
  [
    'a night test with the world clock',
    'execute unless predicate {type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:13000,max:22999},period:24000} run say day',
    'execute unless predicate {condition:"minecraft:time_check",value:{min:13000,max:22999},period:24000} run say day',
  ],
  [
    'a weather test',
    'execute if predicate {type:"minecraft:weather_check",raining:true} run say rain',
    'execute if predicate {condition:"minecraft:weather_check",raining:true} run say rain',
  ],
  [
    'a riding test',
    'execute if predicate {type:"minecraft:entity_properties",entity:"this",predicate:{vehicle:{entity_type:"minecraft:horse"}}} run say ride',
    'execute if predicate {condition:"minecraft:entity_properties",entity:"this",predicate:{vehicle:{type:"minecraft:horse"}}} run say ride',
  ],
  [
    'two tests in one line',
    'execute if predicate {type:"minecraft:random_chance",chance:0.5} if predicate {type:"minecraft:weather_check",thundering:true} run say both',
    'execute if predicate {condition:"minecraft:random_chance",chance:0.5} if predicate {condition:"minecraft:weather_check",thundering:true} run say both',
  ],
  [
    "a compass's inline item modifier",
    'item modify entity @s weapon.mainhand {type:"minecraft:set_components",components:{"minecraft:lodestone_tracker":{target:{dimension:"minecraft:overworld",pos:[I;1,64,2]},tracked:false}}}',
    'item modify entity @s weapon.mainhand {function:"minecraft:set_components",components:{"minecraft:lodestone_tracker":{target:{dimension:"minecraft:overworld",pos:[I;1,64,2]},tracked:false}}}',
  ],
  [
    'an item modifier on a block, as a list',
    'item modify block 1 2 3 container.0 [{type:"minecraft:set_count",count:2}]',
    'item modify block 1 2 3 container.0 [{function:"minecraft:set_count",count:2}]',
  ],
  [
    'a block display',
    'summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["msm.look"],block_state:{id:"minecraft:oak_stairs",properties:{facing:"east"}},teleport_duration:1}',
    'summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["msm.look"],block_state:{Name:"minecraft:oak_stairs",Properties:{facing:"east"}},teleport_duration:1}',
  ],
];

describe('a function on 1.21.11 (B1377b)', () => {
  it.each(LINES)('converts %s', (_name, current, older) => {
    const { files, problems } = convertLowered([fn([current])]);
    expect(problems).toEqual([]);
    expect(textOf(files[0])).toEqual([older]);
  });

  it.each(LINES)('leaves %s alone once in 1.21.11 shape', (_name, _current, older) => {
    const file = fn([older]);
    const { files, problems } = convertLowered([file]);
    expect(problems).toEqual([]);
    expect(files[0]).toBe(file);
  });

  it('leaves comments, macro lines and plain commands as they are', () => {
    const file = fn([
      '# execute if predicate {type:"minecraft:random_chance",chance:0.5}',
      '$execute if predicate {type:"minecraft:random_chance",chance:$(chance)} run say maybe',
      'execute if predicate demo:lucky run say named',
      'setblock ~ ~ ~ minecraft:stone',
      '',
    ]);
    const { files, problems } = convertLowered([file]);
    expect(problems).toEqual([]);
    expect(files[0]).toBe(file);
  });

  it('drops a clock other than the Overworld with a sentence and keeps the rest', () => {
    const { files, problems } = convertLowered([
      fn([
        'execute if predicate {type:"minecraft:time_check",clock:"demo:moon",value:1,period:24000} run say moon',
      ]),
    ]);
    expect(textOf(files[0])).toEqual([
      'execute if predicate {condition:"minecraft:time_check",value:1,period:24000} run say moon',
    ]);
    expect(problems).toEqual([
      {
        severity: 'warning',
        code: FORMAT_PROBLEM_CODES.dropped,
        file: 'data/demo/function/rules/run.mcfunction',
        message:
          'The clock a time test reads is not on this older version of Minecraft (1.21.11), so it is left out.',
      },
    ]);
  });

  it('refuses a function whose inline test 1.21.11 cannot hold, with a sentence', () => {
    const { files, problems } = convertLowered([
      fn([
        'say before',
        'execute if predicate {type:"minecraft:environment_attribute_check",attribute:"minecraft:visual/sky_color",value:1} run say sky',
      ]),
    ]);
    expect(files).toEqual([]);
    expect(problems).toEqual([
      {
        severity: 'error',
        code: FORMAT_PROBLEM_CODES.refused,
        file: 'data/demo/function/rules/run.mcfunction',
        message:
          'A test of the surroundings (an environment attribute) is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
      },
    ]);
  });
});

describe('the SNBT reader and writer of a function (B1377b)', () => {
  it('reads and writes what MSM writes, typed numbers and arrays as they were', () => {
    const text =
      '{a:1,"b c":"x",d:[1b,2.5f,-3L],e:[I;1,2,3],f:true,g:{},h:[],i:\'q"s\',j:minecraft_stone,k:-0.5}';
    const read = readSnbt(text);
    expect(writeSnbt(read)).toBe(
      '{a:1,"b c":"x",d:[1b,2.5f,-3L],e:[I;1,2,3],f:true,g:{},h:[],i:"q\\"s",j:"minecraft_stone",k:-0.5}',
    );
  });

  it('does not read a macro or broken text', () => {
    expect(() => readSnbt('{chance:$(chance)}')).toThrow();
    expect(() => readSnbt('{a:1')).toThrow();
    expect(() => readSnbt('{a:1} b')).toThrow();
  });
});
