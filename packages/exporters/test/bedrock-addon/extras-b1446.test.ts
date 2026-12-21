/**
 * Bedrock extras for recipes, loot tables, spawn rules and functions (ADR 0160, B1446): a
 * recipe's body merged into its own Bedrock type in every file it goes as, its stations, priority
 * and unlock checked, a cooking station left out by FX15 never added back and a left-out recipe
 * said in words; a loot table's and spawn rules' lists merged item by item with their names
 * checked; a function's lines added at its end as written. The card's plan and the files agree.
 */

import type { BedrockLowering, Json } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import { appendLines, mergeExtras } from '../../src/bedrock-addon/extras';
import {
  element,
  inputOf,
  loadAddons,
  recipeLowering,
  type TargetAddon,
  targetAddon,
} from './helpers';

beforeAll(...loadAddons);

const EXTRAS = 'msm:bedrock_extras';

/** An extras element's lowering, as `@msm/plugin-bedrock` gives it. */
function extras(forId: string, file: string, merge: Json, append?: Json): BedrockLowering {
  const json: { [key: string]: Json } = { file, for: forId, merge };
  if (append !== undefined) json.append = append;
  return {
    files: [{ pack: 'behaviour', path: 'extras.json', contents: { json } }],
    entries: [],
    leftOut: [],
  };
}

const decoder = new TextDecoder();

/** A built file's text (the `folders` output). */
function textOf(
  files: readonly { path: string; bytes: Uint8Array }[],
  path: string,
): string | undefined {
  const found = files.find((file) => file.path === `Ruby Mod behaviour/${path}`);
  return found === undefined ? undefined : decoder.decode(found.bytes);
}

function linesOf(result: ReturnType<typeof plan>, id: string) {
  return result.leftOut
    .filter((line) => line.element.kind === EXTRAS && line.element.id === id)
    .map((line) => [line.part, line.reason, line.at]);
}

function statusOf(result: ReturnType<typeof plan>, kind: string, id: string) {
  return result.elements.find((one) => one.kind === kind && one.id === id)?.status;
}

describe('a recipe', () => {
  it('takes stations, priority and unlock into its own type, in every file it goes as', async () => {
    const addon: TargetAddon = await targetAddon('plain');
    const facts = addon.facts;
    const first = recipeLowering(facts, 'ruby_mod:apple', {
      tags: ['crafting_table'],
      ingredients: [{ item: 'minecraft:apple' }],
      result: { item: 'minecraft:apple' },
    });
    const one = first.files[0] as (typeof first.files)[number];
    // A recipe of two choices goes as two files; the extras go into both.
    const recipe: BedrockLowering = {
      ...first,
      files: [
        one,
        { ...structuredClone(one), path: one.path.replace('apple.json', 'apple_2.json') },
      ],
    };
    const input = inputOf(
      addon,
      [
        element('minecraft:recipe', 'ruby_mod:apple', recipe),
        element(
          EXTRAS,
          'ruby_mod:apple_bedrock',
          extras('ruby_mod:apple', 'recipe', {
            // Any recipe key goes into the recipe's own type.
            'minecraft:recipe_shaped': {
              description: { identifier: 'other:apple' },
              priority: 2,
              tags: ['crafting_table', 'stonecutter', 'ruby_mod_bench'],
              unlock: { context: 'NoSuchContext' },
            },
          }),
        ),
      ],
      { output: 'folders' },
    );
    const planned = plan(input);
    const result = build(input);
    expect(result.plan.leftOut).toEqual(planned.leftOut);
    expect(statusOf(planned, EXTRAS, 'ruby_mod:apple_bedrock')).toBe('changes');
    expect(linesOf(planned, 'ruby_mod:apple_bedrock')).toEqual([
      [
        'its change to minecraft:recipe_shapeless.description.identifier',
        'identifier-clash',
        '/merge/minecraft:recipe_shapeless/description/identifier',
      ],
      ['the station ruby_mod_bench', 'not-checked', '/merge/minecraft:recipe_shaped/tags/2'],
      [
        'the unlock context NoSuchContext',
        'not-checked',
        '/merge/minecraft:recipe_shaped/unlock/context',
      ],
    ]);
    for (const path of ['apple.json', 'apple_2.json']) {
      const written = JSON.parse(
        textOf(result.files, `${facts.paths.behaviour.recipes}/ruby_mod/${path}`) ?? 'null',
      ) as { [key: string]: { [key: string]: Json } };
      expect(Object.keys(written).sort()).toEqual(['format_version', 'minecraft:recipe_shapeless']);
      const body = written['minecraft:recipe_shapeless'] as { [key: string]: Json };
      expect(body.description).toEqual({ identifier: 'ruby_mod:apple' });
      expect(body.tags).toEqual(['crafting_table', 'stonecutter', 'ruby_mod_bench']);
      expect(body.priority).toBe(2);
    }
  });

  it('drops a priority that is not a whole number and a list of stations that is not one', async () => {
    const addon = await targetAddon('plain');
    const merged = mergeExtras(
      {
        format_version: '1.20.10',
        'minecraft:recipe_shaped': { description: { identifier: 'a:b' }, tags: ['crafting_table'] },
      },
      { 'minecraft:recipe': { priority: 1.5, tags: 'stonecutter' } },
      addon.facts,
      { file: 'recipe' },
    );
    expect(merged.json).toEqual({
      format_version: '1.20.10',
      'minecraft:recipe_shaped': { description: { identifier: 'a:b' }, tags: ['crafting_table'] },
    });
    expect(merged.lines.map((line) => line.part)).toEqual(['where it is made', 'its priority']);
  });

  it('never adds back a cooking station Minecraft already cooks the input at (FX15)', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const furnace: BedrockLowering = {
      files: [
        {
          pack: 'behaviour',
          path: `${facts.paths.behaviour.recipes}/ruby_mod/ruby.json`,
          contents: {
            json: {
              format_version: facts.formatVersions.recipe,
              'minecraft:recipe_furnace': {
                description: { identifier: 'ruby_mod:ruby' },
                input: 'minecraft:apple',
                output: 'minecraft:apple',
                tags: ['blast_furnace'],
              },
            },
          },
        },
      ],
      entries: [],
      leftOut: [
        {
          element: { id: 'ruby_mod:ruby', kind: 'minecraft:recipe' },
          part: 'where it cooks',
          reason: 'minecraft-content',
          words: 'Minecraft cooks this in a furnace.',
        },
      ],
    };
    const input = inputOf(
      addon,
      [
        element('minecraft:recipe', 'ruby_mod:ruby', furnace),
        element(
          EXTRAS,
          'ruby_mod:ruby_bedrock',
          extras('ruby_mod:ruby', 'recipe', {
            'minecraft:recipe_furnace': { tags: ['furnace', 'blast_furnace', 'my_oven'] },
          }),
        ),
      ],
      { output: 'folders' },
    );
    const result = build(input);
    const written = JSON.parse(
      textOf(result.files, `${facts.paths.behaviour.recipes}/ruby_mod/ruby.json`) ?? 'null',
    ) as { 'minecraft:recipe_furnace': { tags: Json } };
    expect(written['minecraft:recipe_furnace'].tags).toEqual(['blast_furnace', 'my_oven']);
    expect(linesOf(result.plan, 'ruby_mod:ruby_bedrock')).toEqual([
      ['the station furnace', 'minecraft-content', '/merge/minecraft:recipe_furnace/tags'],
      ['the station my_oven', 'not-checked', '/merge/minecraft:recipe_furnace/tags/2'],
    ]);
  });

  it('says in words that a recipe left out on Bedrock takes nothing', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        element('minecraft:recipe', 'ruby_mod:ruby', {
          files: [],
          entries: [],
          leftOut: [
            {
              element: { id: 'ruby_mod:ruby', kind: 'minecraft:recipe' },
              reason: 'minecraft-content',
              words: "Minecraft's own recipes already cook this in a furnace.",
            },
          ],
        }),
        element(
          EXTRAS,
          'ruby_mod:ruby_bedrock',
          extras('ruby_mod:ruby', 'recipe', { 'minecraft:recipe_furnace': { tags: ['smoker'] } }),
        ),
      ]),
    );
    expect(statusOf(result, EXTRAS, 'ruby_mod:ruby_bedrock')).toBe('left-out');
    expect(
      result.leftOut
        .filter((line) => line.element.kind === EXTRAS)
        .map((line) => [line.words, line.at]),
    ).toEqual([
      [
        'This recipe does not go to Bedrock (its own line under Left out says why), so nothing is added to it.',
        '/for',
      ],
    ]);
  });
});

describe('a loot table and spawn rules', () => {
  it('merge their lists item by item, the names checked against the facts', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const loot: BedrockLowering = {
      files: [
        {
          pack: 'behaviour',
          path: `${facts.paths.behaviour.lootTables}/ruby_mod/lamp.json`,
          contents: {
            json: {
              pools: [
                {
                  entries: [
                    {
                      functions: [{ count: 2, function: 'set_count' }],
                      name: 'minecraft:apple',
                      type: 'item',
                    },
                  ],
                  rolls: 1,
                },
              ],
            },
          },
        },
      ],
      entries: [],
      leftOut: [],
    };
    const spawn: BedrockLowering = {
      files: [
        {
          pack: 'behaviour',
          path: `${facts.paths.behaviour.spawnRules}/ruby_mod/boar.json`,
          contents: {
            json: {
              format_version: facts.formatVersions.spawn_rules,
              'minecraft:spawn_rules': {
                conditions: [
                  {
                    'minecraft:brightness_filter': { max: 15, min: 7 },
                    'minecraft:spawns_on_surface': {},
                  },
                ],
                description: { identifier: 'ruby_mod:boar', population_control: 'animal' },
              },
            },
          },
        },
      ],
      entries: [],
      leftOut: [],
    };
    const input = inputOf(
      addon,
      [
        element('minecraft:loot_table', 'ruby_mod:lamp', loot),
        element('msm:entity', 'ruby_mod:boar', spawn),
        element(
          EXTRAS,
          'ruby_mod:lamp_bedrock',
          extras('ruby_mod:lamp', 'loot_table', {
            pools: [
              {
                conditions: [{ condition: 'random_difficulty_chance', default_chance: 0.5 }],
                entries: [{ functions: [{}, { data: 3, function: 'set_data' }] }],
              },
            ],
          }),
        ),
        element(
          EXTRAS,
          'ruby_mod:boar_bedrock',
          extras('ruby_mod:boar', 'spawn_rules', {
            'minecraft:spawn_rules': {
              conditions: [
                {
                  'minecraft:brightness_filter': { max: 15, min: 9 },
                  'minecraft:made_up_filter': {},
                },
              ],
            },
          }),
        ),
      ],
      { output: 'folders' },
    );
    const result = build(input);
    expect(result.plan.leftOut).toEqual(plan(input).leftOut);
    const lootJson = JSON.parse(
      textOf(result.files, `${facts.paths.behaviour.lootTables}/ruby_mod/lamp.json`) ?? 'null',
    );
    expect(lootJson.pools[0].entries[0]).toEqual({
      functions: [
        { count: 2, function: 'set_count' },
        { data: 3, function: 'set_data' },
      ],
      name: 'minecraft:apple',
      type: 'item',
    });
    expect(lootJson.pools[0].conditions).toEqual([
      { condition: 'random_difficulty_chance', default_chance: 0.5 },
    ]);
    expect(lootJson.pools[0].rolls).toBe(1);
    expect(linesOf(result.plan, 'ruby_mod:lamp_bedrock')).toEqual([
      [
        'the loot condition random_difficulty_chance',
        'not-checked',
        '/merge/pools/0/conditions/0/condition',
      ],
      [
        'the loot function set_data',
        'not-checked',
        '/merge/pools/0/entries/0/functions/1/function',
      ],
    ]);
    const spawnJson = JSON.parse(
      textOf(result.files, `${facts.paths.behaviour.spawnRules}/ruby_mod/boar.json`) ?? 'null',
    );
    expect(spawnJson['minecraft:spawn_rules'].conditions).toEqual([
      {
        'minecraft:brightness_filter': { max: 15, min: 9 },
        'minecraft:made_up_filter': {},
        'minecraft:spawns_on_surface': {},
      },
    ]);
    expect(spawnJson['minecraft:spawn_rules'].description.identifier).toBe('ruby_mod:boar');
    expect(linesOf(result.plan, 'ruby_mod:boar_bedrock')).toEqual([
      [
        'the spawn condition minecraft:made_up_filter',
        'not-checked',
        '/merge/minecraft:spawn_rules/conditions/0/minecraft:made_up_filter',
      ],
    ]);
  });
});

describe('a function', () => {
  it('takes lines at its end, as written, its commands checked', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const path = `${facts.paths.behaviour.functions}/ruby_mod/greet${facts.paths.extensions.function}`;
    const input = inputOf(
      addon,
      [
        element('minecraft:function', 'ruby_mod:greet', {
          files: [{ pack: 'behaviour', path, contents: { text: 'say hi\n' } }],
          entries: [],
          leftOut: [],
        }),
        element(
          EXTRAS,
          'ruby_mod:greet_bedrock',
          extras('ruby_mod:greet', 'function', { a: 1 }, [
            '/say Bedrock only',
            '',
            '# a note\nnotacommand x',
          ]),
        ),
        element(EXTRAS, 'ruby_mod:greet_wrong', extras('ruby_mod:greet', 'recipe', {}, ['say no'])),
      ],
      { output: 'folders' },
    );
    const result = build(input);
    expect(textOf(result.files, path)).toBe('say hi\nsay Bedrock only\n# a note\nnotacommand x\n');
    expect(linesOf(result.plan, 'ruby_mod:greet_bedrock')).toEqual([
      ['its fields', 'not-checked', '/merge'],
      ['the command notacommand in line 3 of its lines', 'not-checked', '/append/2'],
    ]);
    expect(statusOf(result.plan, EXTRAS, 'ruby_mod:greet_wrong')).toBe('left-out');
  });

  it('adds nothing for lines that are not a list, and skips what is not text', async () => {
    const addon = await targetAddon('plain');
    expect(appendLines('say a\n', 'say b', addon.facts).text).toBe('say a\n');
    const added = appendLines('say a', ['say b', 3], addon.facts);
    expect(added.text).toBe('say a\nsay b\n');
    expect(added.lines.map((line) => line.at)).toEqual(['/append/1']);
  });

  it('the older file types merge as before, without a file type', async () => {
    const addon = await targetAddon('plain');
    const merged = mergeExtras({ a: 1 }, { b: 2 }, addon.facts);
    expect(merged.json).toEqual({ a: 1, b: 2 });
  });
});
