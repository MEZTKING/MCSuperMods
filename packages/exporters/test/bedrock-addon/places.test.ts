/**
 * Where a part left out is (ADR 0160 D3 and D6, B1431): the assembler's own lines carry the
 * reference's `at` or the well-known `name` section, so a Studio can mark the field; neither is
 * written to the add-on's files or the report.
 */

import { bedrockRef } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import type { BedrockAddonParts, BedrockPart } from '../../src/bedrock-addon/index';
import { createResolver } from '../../src/bedrock-addon/resolve';
import { functionElement, inputOf as functionsInput, settingOf } from './commands/support';
import {
  blockLowering,
  element,
  inputOf,
  itemLowering,
  loadAddons,
  recipeLowering,
  targetAddon,
} from './helpers';

beforeAll(...loadAddons);

const quietPart: BedrockPart = () => ({ files: [], leftOut: [] });
const quiet: Partial<BedrockAddonParts> = { pictures: quietPart, words: quietPart };

describe('a reference with no answer', () => {
  it("answers with the reference's own place, and with none when it has none", async () => {
    const addon = await targetAddon('plain');
    const resolve = createResolver({
      facts: addon.facts,
      blockTables: addon.blockTables,
      itemTables: addon.itemTables,
      provided: {
        blocks: new Set(),
        items: new Set(),
        entities: new Set(),
        itemTags: new Set(),
        sounds: new Set(),
        pictures: new Set(),
        leftOut: new Set(),
      },
    });
    const placed = resolve(bedrockRef('item', 'minecraft:test_block', undefined, '/result/id'));
    expect(placed).toMatchObject({ ok: false, at: '/result/id' });
    const bare = resolve(bedrockRef('item', 'minecraft:test_block'));
    expect(bare.ok).toBe(false);
    expect('at' in bare).toBe(false);
    const found = resolve(bedrockRef('item', 'minecraft:cobweb', undefined, '/key/A'));
    expect(found).toEqual({ ok: true, value: 'minecraft:web' });
  });

  it('marks the element left out whole at the field that named it', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        element(
          'minecraft:recipe',
          'ruby_mod:odd',
          recipeLowering(addon.facts, 'ruby_mod:odd', {
            result: { item: bedrockRef('item', 'minecraft:test_block', undefined, '/result/id') },
          }),
        ),
      ]),
    );
    expect(result.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:odd', kind: 'minecraft:recipe' },
        reason: 'missing-name',
        words: 'Bedrock has no item called minecraft:test_block.',
        at: '/result/id',
      },
    ]);
  });

  it('marks the part of a file it removes at the field that named it', async () => {
    const addon = await targetAddon('plain');
    const block = blockLowering(addon.facts, 'ruby_mod:ruby_block');
    const result = plan(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:ruby_block', {
          ...block,
          files: [
            ...block.files,
            {
              pack: 'behaviour',
              path: `${addon.facts.paths.behaviour.lootTables}/ruby_mod/ruby_block.json`,
              contents: {
                json: {
                  pools: [
                    {
                      entries: [
                        { name: bedrockRef('item', 'minecraft:nope', undefined, '/loot_table') },
                      ],
                    },
                  ],
                },
              },
            },
          ],
        }),
      ]),
      { parts: quiet },
    );
    expect(result.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
        part: 'its loot table',
        reason: 'missing-name',
        words: 'Bedrock has no item called minecraft:nope.',
        at: '/loot_table',
      },
    ]);
  });

  it("marks a sound entry's part at the field that named it", async () => {
    const addon = await targetAddon('plain');
    const item = itemLowering(addon.facts, 'ruby_mod:ruby');
    const result = plan(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:ruby', {
          ...item,
          entries: [
            ...item.entries,
            {
              kind: 'sound',
              event: 'ruby_mod:ruby.chime',
              definition: {
                sounds: [{ name: bedrockRef('item', 'minecraft:nope', undefined, '/sounds/0') }],
              },
            },
          ],
        }),
      ]),
      { parts: { ...quiet, sounds: quietPart } },
    );
    const line = result.leftOut.find((one) => one.part === 'its sound ruby_mod:ruby.chime');
    expect(line?.at).toBe('/sounds/0');
  });
});

describe("a function's lines", () => {
  it('are each marked at their place in the lines, the whole function at the list', async () => {
    const setting = await settingOf();
    const input = await functionsInput(setting, [
      functionElement('demo:store', ['say first', 'data merge entity @s {Glowing:1b}']),
    ]);
    const lines = plan(input).leftOut.filter((line) => line.element.id === 'demo:store');
    expect(lines.map((line) => [line.part ?? 'whole', line.at])).toEqual([
      ['whole', '/lines'],
      ['line 2', '/lines/1'],
    ]);
  });

  it('take no place when the lowering gave none', async () => {
    const addon = await targetAddon('plain');
    const translate: BedrockAddonParts['translate'] = () => ({
      leftOut: [{ line: 1, reason: 'no-command', words: 'Bedrock has no data command.' }],
    });
    const result = plan(
      inputOf(addon, [
        element('minecraft:function', 'ruby_mod:store', {
          files: [
            {
              pack: 'behaviour',
              path: `${addon.facts.paths.behaviour.functions}/ruby_mod/store${addon.facts.paths.extensions.function}`,
              contents: {
                lines: bedrockRef('function_lines', { path: 'ruby_mod:store', lines: ['data a'] }),
              },
            },
          ],
          entries: [],
          leftOut: [],
        }),
      ]),
      { parts: { translate } },
    );
    expect(result.leftOut.every((line) => line.at === undefined)).toBe(true);
  });
});

describe('names', () => {
  it('put a changed name and a clash in the name section, never at a field', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:gems/ruby', itemLowering(addon.facts, 'ruby_mod:gems_ruby')),
        element('msm:item', 'ruby_mod:gems_ruby', itemLowering(addon.facts, 'ruby_mod:gems_ruby')),
        element(
          'msm:block',
          'ruby_mod:ruby-block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
      ]),
      { parts: quiet },
    );
    expect(result.leftOut.map((line) => [line.element.id, line.reason, line.section])).toEqual([
      ['ruby_mod:ruby-block', 'identifier-changed', 'name'],
      ['ruby_mod:gems/ruby', 'identifier-clash', 'name'],
      ['ruby_mod:gems/ruby', 'identifier-changed', 'name'],
      ['ruby_mod:gems_ruby', 'identifier-clash', 'name'],
    ]);
    expect(result.leftOut.some((line) => line.at !== undefined)).toBe(false);
  });
});

describe('the tick list', () => {
  it("marks a function it drops at the tag's list", async () => {
    const setting = await settingOf();
    const input = await functionsInput(setting, [
      functionElement('demo:fine', ['say fine']),
      functionElement('demo:java_only', ['data merge entity @s {Glowing:1b}']),
      {
        formatVersion: 1,
        id: 'minecraft:tick' as never,
        kind: 'minecraft:tag/function',
        data: { replace: false, values: ['demo:fine', 'demo:java_only'] },
        meta: { createdAt: '2026-12-11T00:00:00.000Z' },
      },
    ]);
    const lines = plan(input).leftOut.filter((line) => line.element.id === 'minecraft:tick');
    expect(lines.map((line) => [line.part, line.at])).toEqual([
      ['the function demo:java_only', '/values'],
    ]);
  });
});

describe('the add-on', () => {
  it('writes no place into its files or its report', async () => {
    const addon = await targetAddon('plain');
    const input = inputOf(addon, [
      element(
        'minecraft:recipe',
        'ruby_mod:odd',
        recipeLowering(addon.facts, 'ruby_mod:odd', {
          result: { item: bedrockRef('item', 'minecraft:test_block', undefined, '/result/id') },
        }),
      ),
      element('msm:item', 'ruby_mod:gems/ruby', itemLowering(addon.facts, 'ruby_mod:gems_ruby')),
    ]);
    const built = build({ ...input, output: 'folders' });
    const decoder = new TextDecoder();
    for (const file of built.files) {
      const text = decoder.decode(file.bytes);
      expect(text).not.toContain('/result/id');
      expect(text).not.toContain('"section"');
    }
    expect(built.report).not.toContain('/result/id');
  });
});
