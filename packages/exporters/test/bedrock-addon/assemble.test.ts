/**
 * The assembler (B1303; ADR 0155 D6's "Pack" row, D8 to D10): made-up elements with fake
 * lowerings through `plan` and `build`, the parts as their stubs leave them or as fakes give
 * them.
 */

import { bedrockRef } from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import type { BedrockAddonParts, BedrockPart } from '../../src/bedrock-addon/index';
import {
  blockLowering,
  element,
  fileOf,
  inputOf,
  itemLowering,
  loadAddons,
  recipeLowering,
  targetAddon,
  versionWords,
} from './helpers';

beforeAll(...loadAddons);

const decoder = new TextDecoder();

/** The behaviour pack's files of a `.mcaddon` build. */
function packFiles(
  files: readonly { path: string; bytes: Uint8Array }[],
  pack: 'behaviour' | 'resources',
): Record<string, Uint8Array> {
  const addon = unzipSync(fileOf(files, 'Ruby Mod.mcaddon'));
  const inner = addon[`Ruby Mod ${pack}.mcpack`];
  if (inner === undefined) throw new Error(`no ${pack} pack in ${Object.keys(addon).join(', ')}`);
  return unzipSync(inner);
}

/** A fake part that writes one file a call and names nothing. */
const quietPart: BedrockPart = () => ({ files: [], leftOut: [] });

describe('elements as they come', () => {
  it('send a block and its item through whole', async () => {
    const addon = await targetAddon('plain');
    const parts: Partial<BedrockAddonParts> = { pictures: quietPart, words: quietPart };
    const result = plan(
      inputOf(addon, [
        element(
          'msm:block',
          'ruby_mod:ruby_block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
        element('msm:item', 'ruby_mod:ruby', itemLowering(addon.facts, 'ruby_mod:ruby')),
      ]),
      { parts },
    );
    expect(result.goes).toEqual([
      { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
      { id: 'ruby_mod:ruby', kind: 'msm:item' },
    ]);
    expect(result.leftOut).toEqual([]);
    expect(result.counts.blocks).toBe(1);
    expect(result.counts.items).toBe(1);
    expect(result.shared).toEqual({ pictures: 1, sounds: 0, languages: 1 });
    expect(result.bedrockVersion).toBe(versionWords(addon));
  });

  it('leave out a kind without a Bedrock lowering, with its sentence or the default one', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        {
          element: { id: 'ruby_mod:caves', kind: 'minecraft:worldgen/biome' },
          leftOut: 'Biomes stay in Java.',
        },
        element('acme:gizmo', 'ruby_mod:gizmo'),
      ]),
    );
    expect(result.leftOut.map((line) => [line.element.id, line.reason, line.words])).toEqual([
      [
        'ruby_mod:gizmo',
        'java-only',
        'This kind stays in the Java edition: Bedrock add-ons have nothing like it.',
      ],
      ['ruby_mod:caves', 'java-only', 'Biomes stay in Java.'],
    ]);
    expect(result.goes).toEqual([]);
  });

  it("keep a lowering's own lines: a whole one leaves the element out, a part one changes it", async () => {
    const addon = await targetAddon('plain');
    const block = blockLowering(addon.facts, 'ruby_mod:ruby_ore');
    const result = plan(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:ruby_ore', {
          ...block,
          leftOut: [
            {
              element: { id: 'ruby_mod:ruby_ore', kind: 'msm:block' },
              part: 'its ageing',
              reason: 'no-component',
              words: 'Bedrock blocks do not age.',
            },
          ],
        }),
        element('msm:block', 'ruby_mod:ruby_door', {
          files: [],
          entries: [],
          leftOut: [
            {
              element: { id: 'ruby_mod:ruby_door', kind: 'msm:block' },
              reason: 'needs-code',
              words: 'Doors need code on Bedrock.',
            },
          ],
        }),
      ]),
      { parts: { pictures: quietPart, words: quietPart } },
    );
    expect(result.goesWithChanges).toEqual([{ id: 'ruby_mod:ruby_ore', kind: 'msm:block' }]);
    expect(result.elements.find((e) => e.id === 'ruby_mod:ruby_door')?.status).toBe('left-out');
  });

  it('count an element with nothing of its own on Bedrock as carried, not listed', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        element('minecraft:model', 'ruby_mod:block/ruby', { files: [], entries: [], leftOut: [] }),
      ]),
    );
    expect(result.elements[0]?.status).toBe('carried');
    expect(result.goes).toEqual([]);
    expect(result.leftOut).toEqual([]);
  });
});

describe('identifiers (D10, A8)', () => {
  it('turn /, - and . into _ and name the change', async () => {
    const addon = await targetAddon('plain');
    const id = 'ruby_mod:gems/ruby-block.big';
    const result = plan(
      inputOf(addon, [
        element('msm:block', id, blockLowering(addon.facts, 'ruby_mod:gems_ruby_block_big')),
      ]),
      { parts: { pictures: quietPart, words: quietPart } },
    );
    expect(result.elements[0]?.bedrockId).toBe('ruby_mod:gems_ruby_block_big');
    expect(result.goesWithChanges).toEqual([{ id, kind: 'msm:block' }]);
    expect(result.leftOut).toEqual([
      {
        element: { id, kind: 'msm:block' },
        part: 'its name on Bedrock',
        reason: 'identifier-changed',
        words: 'Bedrock names take no -, . and /, so each becomes _.',
        section: 'name',
      },
    ]);
  });

  it('leave out both elements the change makes one name', async () => {
    const addon = await targetAddon('plain');
    const a = 'ruby_mod:gems/ruby';
    const b = 'ruby_mod:gems_ruby';
    const result = plan(
      inputOf(addon, [
        element('msm:item', a, itemLowering(addon.facts, 'ruby_mod:gems_ruby'), 'Ruby one'),
        element('msm:item', b, itemLowering(addon.facts, 'ruby_mod:gems_ruby'), 'Ruby two'),
      ]),
    );
    expect(result.goes).toEqual([]);
    const clash = result.leftOut.filter((line) => line.reason === 'identifier-clash');
    expect(clash.map((line) => [line.element.id, line.words])).toEqual([
      [a, 'On Bedrock it would have the same name as Ruby two.'],
      [b, 'On Bedrock it would have the same name as Ruby one.'],
    ]);
  });

  it('leave out both elements of different kinds that write one file', async () => {
    const addon = await targetAddon('plain');
    const same = itemLowering(addon.facts, 'ruby_mod:ruby');
    const result = plan(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:ruby', same),
        element('acme:gem', 'ruby_mod:ruby', same),
      ]),
    );
    expect(result.goes).toEqual([]);
    expect(result.leftOut.map((line) => line.words)).toEqual([
      'It writes the same Bedrock file as ruby_mod:ruby.',
      'It writes the same Bedrock file as ruby_mod:ruby.',
    ]);
  });

  it("leave out an element in Minecraft's own namespace, but keep the tick list", async () => {
    const addon = await targetAddon('plain');
    const tick = {
      files: [
        {
          pack: 'behaviour' as const,
          path: addon.facts.paths.behaviour.tickList,
          contents: { json: { values: ['ruby_mod/tick'] } },
        },
      ],
      entries: [],
      leftOut: [],
    };
    // The function it runs, so the list keeps it (B1331).
    const { functions } = addon.facts.paths.behaviour;
    const ending = addon.facts.paths.extensions.function;
    const run = {
      files: [
        {
          pack: 'behaviour' as const,
          path: `${functions}/ruby_mod/tick${ending}`,
          contents: { text: 'say tick\n' },
        },
      ],
      entries: [],
      leftOut: [],
    };
    const result = plan(
      inputOf(addon, [
        element('msm:block', 'minecraft:stone', blockLowering(addon.facts, 'minecraft:stone')),
        element('minecraft:function', 'ruby_mod:tick', run),
        element('minecraft:tag/function', 'minecraft:tick', tick),
      ]),
    );
    expect(result.goes).toEqual([
      { id: 'ruby_mod:tick', kind: 'minecraft:function' },
      { id: 'minecraft:tick', kind: 'minecraft:tag/function' },
    ]);
    expect(result.leftOut).toEqual([
      {
        element: { id: 'minecraft:stone', kind: 'msm:block' },
        reason: 'minecraft-content',
        words: "Changes to Minecraft's own content stay in the Java edition.",
      },
    ]);
  });

  it('leave out an element whose file path is not plain, with a problem', async () => {
    const addon = await targetAddon('plain');
    const lowering = itemLowering(addon.facts, 'ruby_mod:ruby');
    const result = build(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:ruby', {
          ...lowering,
          files: lowering.files.map((file) => ({ ...file, path: '../escape.json' })),
        }),
      ]),
    );
    expect(result.plan.elements[0]?.status).toBe('left-out');
    expect(result.problems.map((problem) => problem.code)).toContain('bedrock.unsafe-path');
  });
});

describe('references in a build', () => {
  it('resolve every reference and leave none behind', async () => {
    const addon = await targetAddon('plain');
    const result = build(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:ruby', itemLowering(addon.facts, 'ruby_mod:ruby')),
        element(
          'minecraft:recipe',
          'ruby_mod:ruby_from_web',
          recipeLowering(addon.facts, 'ruby_mod:ruby_from_web', {
            ingredients: [{ item: bedrockRef('item', 'minecraft:cobweb') }],
            result: { item: bedrockRef('item', 'ruby_mod:ruby') },
          }),
        ),
      ]),
    );
    const recipe = decoder.decode(
      packFiles(result.files, 'behaviour')['recipes/ruby_mod/ruby_from_web.json'],
    );
    expect(recipe).toContain('"minecraft:web"');
    expect(recipe).toContain('"ruby_mod:ruby"');
    expect(recipe).not.toContain('$msm');
  });

  it('remove a recipe naming an item Bedrock lacks, and say why', async () => {
    const addon = await targetAddon('plain');
    const result = plan(
      inputOf(addon, [
        element(
          'minecraft:recipe',
          'ruby_mod:odd',
          recipeLowering(addon.facts, 'ruby_mod:odd', {
            result: { item: bedrockRef('item', 'minecraft:test_block') },
          }),
        ),
      ]),
    );
    expect(result.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:odd', kind: 'minecraft:recipe' },
        reason: 'missing-name',
        words: 'Bedrock has no item called minecraft:test_block.',
      },
    ]);
  });

  it('take a recipe out with the project item it needs, when that item is left out', async () => {
    const addon = await targetAddon('plain');
    const item = itemLowering(addon.facts, 'ruby_mod:ruby', {
      icon: bedrockRef('picture', 'minecraft:item/emerald'),
    });
    const result = plan(
      inputOf(addon, [
        element('msm:item', 'ruby_mod:ruby', item),
        element(
          'minecraft:recipe',
          'ruby_mod:ruby',
          recipeLowering(addon.facts, 'ruby_mod:ruby_recipe', {
            result: { item: bedrockRef('item', 'ruby_mod:ruby') },
          }),
        ),
      ]),
    );
    expect(result.goes).toEqual([]);
    expect(result.leftOut.map((line) => [line.element.kind, line.reason, line.words])).toEqual([
      ['minecraft:recipe', 'missing-name', 'It needs ruby_mod:ruby, which does not go to Bedrock.'],
      [
        'msm:item',
        'not-checked',
        "MSM has not checked Bedrock's name for Minecraft's picture minecraft:item/emerald yet.",
      ],
    ]);
  });

  it('keep an element whose other file lost a reference, going with changes', async () => {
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
                json: { pools: [{ entries: [{ name: bedrockRef('item', 'minecraft:nope') }] }] },
              },
            },
          ],
        }),
      ]),
      { parts: { pictures: quietPart, words: quietPart } },
    );
    expect(result.goesWithChanges).toEqual([{ id: 'ruby_mod:ruby_block', kind: 'msm:block' }]);
    expect(result.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
        part: 'its loot table',
        reason: 'missing-name',
        words: 'Bedrock has no item called minecraft:nope.',
      },
    ]);
  });

  it('leave a function out whole, naming its first three lines, through the translator', async () => {
    const addon = await targetAddon('plain');
    const fn = (id: string, lines: string[]) =>
      element('minecraft:function', id, {
        files: [
          {
            pack: 'behaviour',
            path: `${addon.facts.paths.behaviour.functions}/ruby_mod/${id.split(':')[1]}${addon.facts.paths.extensions.function}`,
            contents: { lines: bedrockRef('function_lines', { path: id, lines }) },
          },
        ],
        entries: [],
        leftOut: [],
      });
    const translate: BedrockAddonParts['translate'] = (lines) =>
      lines.every((line) => line.startsWith('say'))
        ? { lines }
        : {
            leftOut: lines.map((_, i) => ({
              line: i + 1,
              reason: 'no-command' as const,
              words: 'Bedrock has no data command.',
            })),
          };
    const input = inputOf(addon, [
      fn('ruby_mod:hello', ['say hello']),
      fn('ruby_mod:store', ['data a', 'data b', 'data c', 'data d']),
    ]);
    const planned = plan(input, { parts: { translate } });
    expect(planned.goes).toEqual([{ id: 'ruby_mod:hello', kind: 'minecraft:function' }]);
    const store = planned.leftOut.filter((line) => line.element.id === 'ruby_mod:store');
    expect(store.map((line) => line.part ?? 'whole')).toEqual([
      'whole',
      'line 1',
      'line 2',
      'line 3',
    ]);
    const built = build(input, { parts: { translate } });
    expect(
      decoder.decode(packFiles(built.files, 'behaviour')['functions/ruby_mod/hello.mcfunction']),
    ).toBe('say hello\n');
    // With the built-in translator (B1309), `data` has no Bedrock form: the function is left out
    // whole with its first three lines named, as with the made-up translator above.
    const builtIn = plan(input).leftOut.filter((line) => line.element.id === 'ruby_mod:store');
    expect(builtIn.map((line) => line.part ?? 'whole')).toEqual([
      'whole',
      'line 1',
      'line 2',
      'line 3',
    ]);
    expect(new Set(builtIn.map((line) => line.reason))).toEqual(new Set(['no-command']));
  });
});

describe('the parts', () => {
  it('name what a part stub leaves out as not yet', async () => {
    const addon = await targetAddon('plain');
    const stub = () => undefined;
    const result = plan(
      inputOf(addon, [
        element(
          'msm:block',
          'ruby_mod:ruby_block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
      ]),
      // Stubs in place of the parts B1304 wrote.
      { parts: { pictures: stub, words: stub } },
    );
    expect(result.goesWithChanges).toHaveLength(1);
    expect(result.leftOut.map((line) => [line.part, line.reason])).toEqual([
      ['its pictures', 'not-yet'],
      ['its words', 'not-yet'],
    ]);
  });

  it("write a part's files with their origins, and give it only what goes", async () => {
    const addon = await targetAddon('plain');
    let seen: string[] = [];
    const pictures: BedrockPart = (_input, context) => {
      seen = context.entries.map((item) => item.element.id);
      return {
        files: context.entries.map((item) => ({
          pack: 'resources' as const,
          path: `${addon.facts.paths.resources.blockTextures}/${item.element.id.replace(':', '/')}.png`,
          bytes: new Uint8Array([1]),
          from: { asset: 'assets/ruby_mod/textures/block/ruby_block.png' },
        })),
        leftOut: [],
      };
    };
    const result = build(
      inputOf(addon, [
        element(
          'msm:block',
          'ruby_mod:ruby_block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
        element('msm:block', 'minecraft:stone', blockLowering(addon.facts, 'minecraft:stone')),
      ]),
      { parts: { pictures, words: quietPart } },
    );
    expect(seen).toEqual(['ruby_mod:ruby_block']);
    expect(result.origins).toContainEqual({
      pack: 'resources',
      path: 'textures/blocks/ruby_mod/ruby_block.png',
      from: { asset: 'assets/ruby_mod/textures/block/ruby_block.png' },
    });
    expect(result.origins).toContainEqual({
      pack: 'behaviour',
      path: 'blocks/ruby_mod/ruby_block.json',
      from: { element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' } },
    });
    expect(
      result.origins.every(
        (origin) => 'msm' in origin.from || 'asset' in origin.from || 'element' in origin.from,
      ),
    ).toBe(true);
  });

  it('leave an element out when a part leaves it out whole, and take its users with it', async () => {
    const addon = await targetAddon('plain');
    const pictures: BedrockPart = (_input, context) => ({
      files: [],
      leftOut: context.entries.map((item) => ({
        element: item.element,
        reason: 'too-large' as const,
        words: 'Its picture is too large.',
      })),
    });
    const result = plan(
      inputOf(addon, [
        element(
          'msm:block',
          'ruby_mod:ruby_block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
        element(
          'minecraft:recipe',
          'ruby_mod:ruby_block',
          recipeLowering(addon.facts, 'ruby_mod:ruby_block', {
            result: { item: bedrockRef('item', 'ruby_mod:ruby_block') },
          }),
        ),
      ]),
      { parts: { pictures, words: quietPart } },
    );
    expect(result.goes).toEqual([]);
    expect(result.leftOut.map((line) => [line.element.kind, line.words])).toEqual([
      ['minecraft:recipe', 'It needs ruby_mod:ruby_block, which does not go to Bedrock.'],
      ['msm:block', 'Its picture is too large.'],
    ]);
  });

  it('send structure jobs to the structures part and write what it writes', async () => {
    const addon = await targetAddon('plain');
    const structure = (id: string) =>
      element('msm:building', id, {
        files: [
          {
            pack: 'behaviour',
            path: `${addon.facts.paths.behaviour.structures}/ruby_mod/${id.split(':')[1]}${addon.facts.paths.extensions.structure}`,
            contents: {
              structure: {
                size: [1, 1, 1],
                palette: ['minecraft:stone'],
                blocks: Int32Array.from([0]),
              },
            },
          },
        ],
        entries: [],
        leftOut: [],
      });
    const structures: BedrockPart = (input, context) => ({
      files: context.structures
        .filter((file) => file.element.id === 'ruby_mod:hut')
        .map((file) => ({
          pack: file.pack,
          path: file.path,
          ...(context.mode === 'build' ? { bytes: input.writeMcstructure(file.job) } : {}),
          from: { element: file.element },
        })),
      leftOut: [
        {
          element: { id: 'ruby_mod:tower', kind: 'msm:building' },
          reason: 'too-large',
          words: 'It is taller than Bedrock takes.',
        },
      ],
    });
    const input = inputOf(addon, [structure('ruby_mod:hut'), structure('ruby_mod:tower')]);
    const result = build(input, { parts: { structures } });
    expect(result.plan.goes).toEqual([{ id: 'ruby_mod:hut', kind: 'msm:building' }]);
    expect(packFiles(result.files, 'behaviour')['structures/ruby_mod/hut.mcstructure']).toEqual(
      Uint8Array.from([1, 1, 1]),
    );
    expect(
      plan(input, { parts: { structures: () => undefined } }).leftOut.map((line) => [
        line.element.id,
        line.reason,
      ]),
    ).toEqual([
      ['ruby_mod:hut', 'not-yet'],
      ['ruby_mod:tower', 'not-yet'],
    ]);
  });

  it('report a part that throws as a problem and leave its part out', async () => {
    const addon = await targetAddon('plain');
    const result = build(
      inputOf(addon, [
        element(
          'msm:block',
          'ruby_mod:ruby_block',
          blockLowering(addon.facts, 'ruby_mod:ruby_block'),
        ),
      ]),
      {
        parts: {
          pictures: () => {
            throw new Error('boom');
          },
        },
      },
    );
    expect(result.problems.map((problem) => problem.code)).toContain('bedrock.part-failed');
    expect(result.plan.leftOut.map((line) => line.part)).toContain('its pictures');
  });

  it('write blocks.json from the block sound entries', async () => {
    const addon = await targetAddon('plain');
    const block = blockLowering(addon.facts, 'ruby_mod:ruby_block');
    const result = build(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:ruby_block', {
          ...block,
          entries: [
            ...block.entries,
            { kind: 'block_sound', block: 'ruby_mod:ruby_block', sound: 'stone' },
          ],
        }),
      ]),
    );
    const list = JSON.parse(decoder.decode(packFiles(result.files, 'resources')['blocks.json']));
    expect(list).toEqual({
      format_version: addon.facts.formatVersions.blocks_list,
      'ruby_mod:ruby_block': { sound: 'stone' },
    });
  });
});

describe('determinism', () => {
  it('gives the same bytes for the same input twice', async () => {
    const addon = await targetAddon('plain');
    const make = () =>
      build(
        inputOf(addon, [
          element(
            'msm:block',
            'ruby_mod:ruby_block',
            blockLowering(addon.facts, 'ruby_mod:ruby_block'),
          ),
          element('msm:item', 'ruby_mod:ruby', itemLowering(addon.facts, 'ruby_mod:ruby')),
        ]),
      );
    const a = make();
    const b = make();
    expect(a.files.map((file) => file.path)).toEqual(b.files.map((file) => file.path));
    for (const [i, file] of a.files.entries()) expect(file.bytes).toEqual(b.files[i]?.bytes);
  });

  it('gives the same plan whatever order the elements come in', async () => {
    const addon = await targetAddon('plain');
    const list = [
      element(
        'msm:block',
        'ruby_mod:ruby_block',
        blockLowering(addon.facts, 'ruby_mod:ruby_block'),
      ),
      element('msm:item', 'ruby_mod:ruby', itemLowering(addon.facts, 'ruby_mod:ruby')),
      element('acme:gizmo', 'ruby_mod:gizmo'),
    ];
    expect(plan(inputOf(addon, [...list].reverse()))).toEqual(plan(inputOf(addon, list)));
  });
});
