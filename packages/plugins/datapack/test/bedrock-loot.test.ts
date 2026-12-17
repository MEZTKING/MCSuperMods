/**
 * Loot tables on Bedrock (ADR 0155 D6, A3, A6, B1307): pools with twins, pools left out whole,
 * `survives_explosion` dropped and named, and the library's loot tables classified.
 */
import type { BedrockAddonFacts, BedrockItemTables, Element, Json } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { DROP_LISTED_CONDITIONS, lowerLootTable } from '../src/bedrock/loot';
import {
  contextFor,
  element,
  jsonOf,
  libraryProjects,
  loadFacts,
  resolveFile,
} from './bedrock-support';

let facts: BedrockAddonFacts;
let tables: BedrockItemTables;
beforeAll(async () => {
  ({ facts, tables } = await loadFacts());
});

const table = (id: string, data: Json): Element => element('minecraft:loot_table', id, data);

const lower = (one: Element, project: readonly Element[] = []) =>
  lowerLootTable(one, contextFor(facts, [one, ...project], one.id));

const ruby = { type: 'minecraft:item', name: 'ruby_mod:ruby' };

describe('loot tables on Bedrock (B1307)', () => {
  it('writes the pools with twins at the Java path, vanilla items with their data value', () => {
    const lowering = lower(
      table('ruby_mod:blocks/ruby_ore', {
        type: 'minecraft:block',
        pools: [
          {
            rolls: { type: 'minecraft:uniform', min: 1, max: 2 },
            bonus_rolls: 0,
            condition: { type: 'minecraft:killed_by_player' },
            modifier: { type: 'minecraft:explosion_decay' },
            entries: [
              {
                ...ruby,
                weight: 3,
                modifier: [
                  {
                    type: 'minecraft:set_count',
                    count: { type: 'minecraft:uniform', min: 1, max: 3 },
                  },
                  {
                    type: 'minecraft:enchanted_count_increase',
                    enchantment: 'minecraft:looting',
                    count: { type: 'minecraft:uniform', min: 0, max: 1 },
                  },
                ],
              },
              { type: 'minecraft:item', name: 'minecraft:red_bed' },
              { type: 'minecraft:empty' },
            ],
          },
          {
            rolls: 1,
            entries: [
              {
                type: 'minecraft:item',
                name: 'minecraft:cobweb',
                condition: [
                  { type: 'minecraft:random_chance', chance: 0.5 },
                  { type: 'minecraft:match_tool', predicate: { items: 'minecraft:shears' } },
                  {
                    type: 'minecraft:random_chance_with_enchanted_bonus',
                    enchantment: 'minecraft:looting',
                    unenchanted_chance: 0.025,
                    enchanted_chance: {
                      type: 'minecraft:linear',
                      base: 0.035,
                      per_level_above_first: 0.01,
                    },
                  },
                ],
                modifier: { type: 'minecraft:set_name', name: { text: 'Web' } },
              },
            ],
          },
        ],
        random_sequence: 'ruby_mod:blocks/ruby_ore',
      }),
    );
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.files.map((file) => [file.pack, file.path])).toEqual([
      ['behaviour', 'loot_tables/ruby_mod/blocks/ruby_ore.json'],
    ]);
    const bed = tables.toBedrock['minecraft:red_bed'];
    const { json, refused } = resolveFile(lowering.files[0], tables, facts, ['ruby_mod:ruby']);
    expect(refused).toBeUndefined();
    expect(json).toEqual({
      pools: [
        {
          rolls: { min: 1, max: 2 },
          conditions: [{ condition: 'killed_by_player' }],
          entries: [
            {
              type: 'item',
              name: 'ruby_mod:ruby',
              weight: 3,
              functions: [
                { function: 'set_count', count: { min: 1, max: 3 } },
                { function: 'looting_enchant', count: { min: 0, max: 1 } },
                { function: 'explosion_decay' },
              ],
            },
            {
              type: 'item',
              name: bed?.name,
              functions: [
                { function: 'set_data', data: bed?.data },
                { function: 'explosion_decay' },
              ],
            },
            { type: 'empty', functions: [{ function: 'explosion_decay' }] },
          ],
        },
        {
          rolls: 1,
          entries: [
            {
              type: 'item',
              name: 'minecraft:web',
              conditions: [
                { condition: 'random_chance', chance: 0.5 },
                { condition: 'match_tool', item: 'minecraft:shears' },
                {
                  condition: 'random_chance_with_looting',
                  chance: 0.025,
                  looting_multiplier: 0.01,
                },
              ],
              functions: [
                { function: 'set_data', data: 0 },
                { function: 'set_name', name: 'Web' },
              ],
            },
          ],
        },
      ],
    });
  });

  it('leaves out a pool with a function without a twin, and keeps the others', () => {
    const lowering = lower(
      table('ruby_mod:chests/odd', {
        pools: [
          { rolls: 1, entries: [ruby] },
          {
            rolls: 1,
            entries: [{ ...ruby, modifier: { type: 'minecraft:set_components', components: {} } }],
          },
        ],
      }),
    );
    expect((jsonOf(lowering.files[0]).pools as Json[]).length).toBe(1);
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:chests/odd', kind: 'minecraft:loot_table' },
        part: 'pool 2',
        reason: 'no-twin',
        words: "Bedrock has no twin for Java's set components function.",
        at: '/pools/1',
      },
    ]);
  });

  it('leaves out a pool with apply_bonus whole', () => {
    const lowering = lower(
      table('ruby_mod:blocks/ore', {
        pools: [
          {
            rolls: 1,
            entries: [
              {
                ...ruby,
                modifier: [
                  { type: 'minecraft:set_count', count: 2 },
                  {
                    type: 'minecraft:apply_bonus',
                    enchantment: 'minecraft:fortune',
                    formula: 'minecraft:ore_drops',
                  },
                ],
              },
            ],
          },
        ],
      }),
    );
    expect(jsonOf(lowering.files[0])).toEqual({ pools: [] });
    expect(lowering.leftOut.map((line) => [line.part, line.reason, line.words])).toEqual([
      ['pool 1', 'no-twin', "Bedrock has no twin for Java's apply bonus function."],
    ]);
  });

  it('drops survives_explosion, names it and keeps the pool (vetoable default 11)', () => {
    expect(DROP_LISTED_CONDITIONS).toBe(true);
    const lowering = lower(
      table('ruby_mod:blocks/ruby_block', {
        pools: [{ rolls: 1, condition: { type: 'minecraft:survives_explosion' }, entries: [ruby] }],
      }),
    );
    expect(resolveFile(lowering.files[0], tables, facts, ['ruby_mod:ruby']).json).toEqual({
      pools: [{ rolls: 1, entries: [{ type: 'item', name: 'ruby_mod:ruby' }] }],
    });
    expect(lowering.leftOut.map((line) => [line.part, line.reason])).toEqual([
      ['pool 1', 'no-twin'],
    ]);
  });

  it('names what has no Bedrock form: entries, numbers, text, potions and tool checks', () => {
    const pool = (entry: Json, extra: Json = {}): Json => ({
      rolls: 1,
      entries: [entry],
      ...(extra as object),
    });
    const lowering = lower(
      table('ruby_mod:mixed', {
        pools: [
          pool({ type: 'minecraft:alternatives', children: [ruby] }),
          pool(ruby, { rolls: { type: 'minecraft:binomial', n: 3, p: 0.5 } }),
          pool({ ...ruby, modifier: { type: 'minecraft:set_name', name: { translate: 'x' } } }),
          pool({ ...ruby, modifier: { type: 'minecraft:set_potion', id: 'minecraft:swiftness' } }),
          pool({
            ...ruby,
            condition: { type: 'minecraft:match_tool', predicate: { items: '#minecraft:axes' } },
          }),
          pool({ ...ruby, condition: { type: 'minecraft:killed_by_player', inverse: true } }),
          pool({ type: 'minecraft:loot_table', value: 'minecraft:chests/simple_dungeon' }),
          pool({ type: 'minecraft:loot_table', value: 'ruby_mod:chests/extra' }),
          pool(ruby, { condition: { type: 'minecraft:entity_properties', entity: 'this' } }),
        ],
      }),
      [table('ruby_mod:chests/extra', { pools: [] })],
    );
    expect(lowering.leftOut.map((line) => [line.part, line.reason])).toEqual([
      ['pool 1', 'no-twin'],
      ['pool 2', 'no-twin'],
      ['pool 3', 'formatting'],
      ['pool 4', 'not-checked'],
      ['pool 5', 'no-twin'],
      ['pool 6', 'no-twin'],
      ['pool 7', 'not-checked'],
      ['pool 9', 'no-twin'],
    ]);
    expect(jsonOf(lowering.files[0]).pools).toEqual([
      {
        rolls: 1,
        entries: [{ type: 'loot_table', name: 'loot_tables/ruby_mod/chests/extra.json' }],
      },
    ]);
  });

  it('gives the same answer twice', () => {
    const one = table('ruby_mod:again', { pools: [{ rolls: 2, entries: [ruby] }] });
    expect(JSON.stringify(lower(one))).toBe(JSON.stringify(lower(one)));
  });
});

describe("the library's loot tables on Bedrock (B1307)", () => {
  it('classifies every loot table of the examples, none throwing', async () => {
    const counts = { tables: 0, whole: 0, someLeftOut: 0, everyPoolLeftOut: 0, withDropped: 0 };
    const reasons: Record<string, number> = {};
    for (const { targetId, elements } of await libraryProjects()) {
      const { facts: own } = await loadFacts(targetId);
      for (const one of elements.filter((e) => e.kind === 'minecraft:loot_table')) {
        counts.tables++;
        const lowering = lowerLootTable(one, contextFor(own, elements, one.id, targetId));
        const kept = (jsonOf(lowering.files[0]).pools as Json[]).length;
        const lost = lowering.leftOut.filter((line) => !line.words.includes('survives'));
        if (lowering.leftOut.some((line) => line.words.includes('survives'))) counts.withDropped++;
        if (lost.length === 0) counts.whole++;
        else if (kept === 0) counts.everyPoolLeftOut++;
        else counts.someLeftOut++;
        for (const line of lost) reasons[line.words] = (reasons[line.words] ?? 0) + 1;
      }
    }
    expect(counts.tables).toBeGreaterThan(0);
    expect(counts.whole + counts.someLeftOut + counts.everyPoolLeftOut).toBe(counts.tables);
    if (process.env.MSM_PRINT_COUNTS === '1')
      console.log(JSON.stringify({ counts, reasons }, null, 1));
  });
});
