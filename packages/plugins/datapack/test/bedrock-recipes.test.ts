/**
 * Recipes on Bedrock (ADR 0155 D6, A3, A4, B1307): every covered Java type over the real add-on
 * facts, with item references answered through the target's measured item tables as the host
 * answers them.
 */
import type { BedrockAddonFacts, BedrockItemTables, Element, Json } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerRecipe, MOST_RECIPES } from '../src/bedrock/recipes';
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

const recipe = (id: string, data: Json): Element => element('minecraft:recipe', id, data);

const lower = (one: Element, project: readonly Element[] = []) =>
  lowerRecipe(one, contextFor(facts, [one, ...project], one.id));

describe('recipes on Bedrock (B1307)', () => {
  it('writes a shaped recipe with its station tag, unlock and resolved items', () => {
    const lowering = lower(
      recipe('ruby_mod:ruby_block', {
        type: 'minecraft:crafting_shaped',
        group: 'rubies',
        pattern: ['RR', 'RC'],
        key: { R: 'ruby_mod:ruby', C: 'minecraft:cobweb' },
        result: { id: 'ruby_mod:ruby_block', count: 2 },
      }),
    );
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.files.map((file) => [file.pack, file.path])).toEqual([
      ['behaviour', 'recipes/ruby_mod/ruby_block.json'],
    ]);
    const { json, refused } = resolveFile(lowering.files[0], tables, facts, [
      'ruby_mod:ruby',
      'ruby_mod:ruby_block',
    ]);
    expect(refused).toBeUndefined();
    expect(json).toEqual({
      format_version: facts.formatVersions.recipe,
      'minecraft:recipe_shaped': {
        description: { identifier: 'ruby_mod:ruby_block' },
        tags: ['crafting_table'],
        group: 'rubies',
        pattern: ['RR', 'RC'],
        key: { C: { item: 'minecraft:web' }, R: { item: 'ruby_mod:ruby' } },
        unlock: { context: 'AlwaysUnlocked' },
        result: { item: 'ruby_mod:ruby_block', count: 2 },
      },
    });
  });

  it('writes a shapeless recipe, with a tier tag as an ingredient', () => {
    const lowering = lower(
      recipe('ruby_mod:mix', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:stick', '#minecraft:iron_tier', 'minecraft:stick'],
        result: { id: 'minecraft:stone' },
      }),
    );
    const { json } = resolveFile(lowering.files[0], tables, facts);
    expect(json['minecraft:recipe_shapeless']).toEqual({
      description: { identifier: 'ruby_mod:mix' },
      tags: ['crafting_table'],
      ingredients: [
        { item: 'minecraft:stick' },
        { tag: 'minecraft:iron_tier' },
        { item: 'minecraft:stick' },
      ],
      unlock: { context: 'AlwaysUnlocked' },
      result: { item: 'minecraft:stone' },
    });
  });

  it.each([
    ['minecraft:smelting', ['furnace']],
    ['minecraft:blasting', ['blast_furnace']],
    ['minecraft:smoking', ['smoker']],
    ['minecraft:campfire_cooking', ['campfire', 'soul_campfire']],
  ])('writes %s as a furnace recipe, its time and experience named', (type, tags) => {
    const lowering = lower(
      recipe('ruby_mod:cooked', {
        type,
        ingredient: 'minecraft:cobweb',
        result: { id: 'minecraft:string' },
        cookingtime: 100,
        experience: 0.1,
      }),
    );
    const { json } = resolveFile(lowering.files[0], tables, facts);
    expect(json).toEqual({
      format_version: facts.formatVersions.recipe,
      'minecraft:recipe_furnace': {
        description: { identifier: 'ruby_mod:cooked' },
        tags,
        input: 'minecraft:web',
        output: 'minecraft:string',
      },
    });
    expect(lowering.leftOut.map((line) => [line.part, line.reason])).toEqual([
      ['its cooking time and experience', 'no-component'],
    ]);
  });

  it('writes stonecutting as a shapeless recipe for the stonecutter', () => {
    const lowering = lower(
      recipe('ruby_mod:cut', {
        type: 'minecraft:stonecutting',
        ingredient: 'minecraft:stone',
        result: { id: 'minecraft:stone_bricks', count: 1 },
      }),
    );
    const { json } = resolveFile(lowering.files[0], tables, facts);
    expect(json['minecraft:recipe_shapeless']).toMatchObject({
      tags: ['stonecutter'],
      ingredients: [{ item: 'minecraft:stone' }],
      result: { item: 'minecraft:stone_bricks' },
    });
    expect(lowering.leftOut).toEqual([]);
  });

  it('writes a smithing transform', () => {
    const lowering = lower(
      recipe('ruby_mod:upgrade', {
        type: 'minecraft:smithing_transform',
        template: 'minecraft:netherite_upgrade_smithing_template',
        base: 'minecraft:diamond_sword',
        addition: 'ruby_mod:ruby',
        result: { id: 'ruby_mod:ruby_sword' },
      }),
    );
    const { json } = resolveFile(lowering.files[0], tables, facts, [
      'ruby_mod:ruby',
      'ruby_mod:ruby_sword',
    ]);
    expect(json['minecraft:recipe_smithing_transform']).toEqual({
      description: { identifier: 'ruby_mod:upgrade' },
      tags: ['smithing_table'],
      template: 'minecraft:netherite_upgrade_smithing_template',
      base: 'minecraft:diamond_sword',
      addition: 'ruby_mod:ruby',
      result: 'ruby_mod:ruby_sword',
    });
  });

  it('leaves out a recipe type without a twin, and one whose result carries extras', () => {
    const trim = lower(recipe('ruby_mod:trim', { type: 'minecraft:smithing_trim' }));
    expect(trim.files).toEqual([]);
    expect(trim.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:trim', kind: 'minecraft:recipe' },
        reason: 'no-twin',
        words: 'Bedrock has no smithing trim recipe that MSM writes.',
      },
    ]);
    const named = lower(
      recipe('ruby_mod:named', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:stick'],
        result: { id: 'minecraft:stick', components: { 'minecraft:custom_name': 'Wand' } },
      }),
    );
    expect(named.leftOut.map((line) => [line.part, line.reason])).toEqual([
      [undefined, 'no-component'],
    ]);
  });

  it('names an item Bedrock lacks, which removes the recipe', () => {
    const lowering = lower(
      recipe('ruby_mod:test', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:test_block'],
        result: { id: 'minecraft:stick' },
      }),
    );
    expect(resolveFile(lowering.files[0], tables, facts).refused).toEqual({
      java: 'minecraft:test_block',
      reason: 'missing-name',
    });
  });

  it('names a coloured bed by its name only, so its data value removes the recipe', () => {
    expect(tables.toBedrock['minecraft:red_bed']?.data).not.toBe(0);
    const lowering = lower(
      recipe('ruby_mod:bed', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:red_bed'],
        result: { id: 'minecraft:stick' },
      }),
    );
    const body = jsonOf(lowering.files[0])['minecraft:recipe_shapeless'] as {
      ingredients: Json[];
    };
    expect(body.ingredients).toEqual([
      { item: { $msm: { ref: 'item', java: 'minecraft:red_bed', at: '/ingredients/0' } } },
    ]);
    expect(resolveFile(lowering.files[0], tables, facts).refused).toEqual({
      java: 'minecraft:red_bed',
      reason: 'data-value',
    });
  });

  it("carries a bed's data value in a furnace's input", () => {
    const lowering = lower(
      recipe('ruby_mod:burn_bed', {
        type: 'minecraft:smelting',
        ingredient: 'minecraft:red_bed',
        result: { id: 'minecraft:charcoal' },
      }),
    );
    const bed = tables.toBedrock['minecraft:red_bed'];
    const { json, refused } = resolveFile(lowering.files[0], tables, facts);
    expect(refused).toBeUndefined();
    expect((json['minecraft:recipe_furnace'] as { input: string }).input).toBe(
      `${bed?.name}:${bed?.data}`,
    );
  });

  it("expands Java's choices and a project tag into one recipe a choice", () => {
    const gems = element('minecraft:tag/item', 'ruby_mod:gems', {
      values: ['ruby_mod:ruby', { id: 'ruby_mod:sapphire', required: false }, '#ruby_mod:more'],
    });
    const more = element('minecraft:tag/item', 'ruby_mod:more', { values: ['ruby_mod:ruby'] });
    const lowering = lower(
      recipe('ruby_mod:gem_tool', {
        type: 'minecraft:crafting_shaped',
        pattern: ['G', 'S'],
        key: { G: '#ruby_mod:gems', S: ['minecraft:stick', '#minecraft:wooden_tier'] },
        result: { id: 'ruby_mod:gem_tool' },
      }),
      [gems, more],
    );
    expect(lowering.files.map((file) => file.path)).toEqual([
      'recipes/ruby_mod/gem_tool.json',
      'recipes/ruby_mod/gem_tool_2.json',
      'recipes/ruby_mod/gem_tool_3.json',
      'recipes/ruby_mod/gem_tool_4.json',
    ]);
    const keys = lowering.files.map(
      (file) =>
        resolveFile(file, tables, facts, [
          'ruby_mod:ruby',
          'ruby_mod:sapphire',
          'ruby_mod:gem_tool',
        ]).json['minecraft:recipe_shaped'] as { key: Json; description: Json },
    );
    expect(keys.map((one) => one.key)).toEqual([
      { G: { item: 'ruby_mod:ruby' }, S: { item: 'minecraft:stick' } },
      { G: { item: 'ruby_mod:ruby' }, S: { tag: 'minecraft:wooden_tier' } },
      { G: { item: 'ruby_mod:sapphire' }, S: { item: 'minecraft:stick' } },
      { G: { item: 'ruby_mod:sapphire' }, S: { tag: 'minecraft:wooden_tier' } },
    ]);
    expect(keys[3]?.description).toEqual({ identifier: 'ruby_mod:gem_tool_4' });
    expect(lowering.leftOut.map((line) => line.part)).toEqual(['its choices of item']);
  });

  it('leaves out a recipe whose choices would make too many recipes', () => {
    const many = Array.from(
      { length: 5 },
      (_, i) => `minecraft:${['stone', 'dirt', 'sand', 'gravel', 'clay'][i]}`,
    );
    const lowering = lower(
      recipe('ruby_mod:many', {
        type: 'minecraft:crafting_shapeless',
        ingredients: [many, many, many],
        result: { id: 'minecraft:stick' },
      }),
    );
    // Shapeless choices in any order are one recipe: 35 of 125, still past the limit.
    expect(MOST_RECIPES).toBeLessThan(35);
    expect(lowering.files).toEqual([]);
    expect(lowering.leftOut[0]?.reason).toBe('too-large');
  });

  it('leaves out a furnace recipe that takes a vanilla tag', () => {
    const lowering = lower(
      recipe('ruby_mod:logs', {
        type: 'minecraft:smelting',
        ingredient: '#minecraft:logs',
        result: { id: 'minecraft:charcoal' },
      }),
    );
    expect(lowering.files).toEqual([]);
    expect(lowering.leftOut[0]?.reason).toBe('no-component');
  });

  it("leaves out a furnace recipe whose input Minecraft's own Bedrock recipes cook (F22)", () => {
    expect(facts.recipes.cookedByMinecraft?.furnace).toContain('minecraft:redstone_ore');
    const lowering = lower(
      recipe('ruby_mod:ruby', {
        type: 'minecraft:smelting',
        ingredient: 'minecraft:redstone_ore',
        result: { id: 'ruby_mod:ruby' },
      }),
    );
    expect(lowering).toEqual({
      files: [],
      entries: [],
      leftOut: [
        {
          element: { id: 'ruby_mod:ruby', kind: 'minecraft:recipe' },
          reason: 'minecraft-content',
          words:
            "Bedrock keeps one recipe for each thing a furnace cooks, and Minecraft's own recipes " +
            'already cook this in a furnace, so yours is left out. Pick another thing to cook to ' +
            'make it on Bedrock.',
          at: '/ingredient',
        },
      ],
    });
    // Without the measured list nothing is left out on this account.
    const unmeasured: BedrockAddonFacts = {
      ...facts,
      recipes: {
        types: facts.recipes.types,
        ingredientTags: facts.recipes.ingredientTags,
        unlockContexts: facts.recipes.unlockContexts,
      },
    };
    const one = recipe('ruby_mod:ruby', {
      type: 'minecraft:smelting',
      ingredient: 'minecraft:redstone_ore',
      result: { id: 'ruby_mod:ruby' },
    });
    expect(lowerRecipe(one, contextFor(unmeasured, [one], one.id)).files).toHaveLength(1);
  });

  it('keeps the choices and the stations Minecraft does not cook at (F22)', () => {
    const ores = element('minecraft:tag/item', 'ruby_mod:ores', {
      values: ['minecraft:redstone_ore', 'minecraft:cobweb'],
    });
    const mixed = lower(
      recipe('ruby_mod:mixed', {
        type: 'minecraft:blasting',
        ingredient: '#ruby_mod:ores',
        result: { id: 'minecraft:string' },
      }),
      [ores],
    );
    expect(mixed.files.map((file) => resolveFile(file, tables, facts).json)).toEqual([
      {
        format_version: facts.formatVersions.recipe,
        'minecraft:recipe_furnace': {
          description: { identifier: 'ruby_mod:mixed' },
          tags: ['blast_furnace'],
          input: 'minecraft:web',
          output: 'minecraft:string',
        },
      },
    ]);
    expect(mixed.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:mixed', kind: 'minecraft:recipe' },
        part: 'some of its choices',
        reason: 'minecraft-content',
        words:
          "Bedrock keeps one recipe for each thing a blast furnace cooks, and Minecraft's own " +
          'recipes already cook one of its choices there, so that one is left out.',
        at: '/ingredient',
      },
    ]);
    // One campfire of two: the recipe goes to the other.
    const oneCampfire: BedrockAddonFacts = {
      ...facts,
      recipes: {
        ...facts.recipes,
        cookedByMinecraft: { campfire: ['minecraft:cobweb'], soul_campfire: [] },
      },
    };
    const fire = recipe('ruby_mod:fire', {
      type: 'minecraft:campfire_cooking',
      ingredient: 'minecraft:cobweb',
      result: { id: 'minecraft:string' },
    });
    const lowering = lowerRecipe(fire, contextFor(oneCampfire, [fire], fire.id));
    expect(jsonOf(lowering.files[0])['minecraft:recipe_furnace']).toMatchObject({
      tags: ['soul_campfire'],
    });
    expect(lowering.leftOut.map((line) => [line.part, line.words])).toEqual([
      [
        'where it cooks',
        "Minecraft's own recipes already cook this in a campfire, and Bedrock keeps one recipe " +
          'for each thing it cooks, so yours goes only to a soul campfire.',
      ],
    ]);
  });

  it("keeps a crafting recipe with the ingredients of one of Minecraft's (F22: a warning)", () => {
    const lowering = lower(
      recipe('ruby_mod:frost_blade', {
        type: 'minecraft:crafting_shaped',
        pattern: ['D', 'D', 'S'],
        key: { D: 'minecraft:diamond', S: 'minecraft:stick' },
        result: { id: 'ruby_mod:frost_blade' },
      }),
    );
    expect(lowering.files).toHaveLength(1);
    expect(lowering.leftOut).toEqual([]);
  });

  it('gives an item tag nothing of its own: it goes with the recipes', () => {
    const tag = element('minecraft:tag/item', 'ruby_mod:gems', { values: ['ruby_mod:ruby'] });
    expect(lowerRecipe(tag, contextFor(facts, [tag], tag.id))).toEqual({
      files: [],
      entries: [],
      leftOut: [],
    });
  });

  it('gives the same answer twice', () => {
    const one = recipe('ruby_mod:again', {
      type: 'minecraft:crafting_shaped',
      pattern: ['A'],
      key: { A: ['minecraft:stone', 'minecraft:dirt'] },
      result: { id: 'minecraft:stick' },
    });
    expect(JSON.stringify(lower(one))).toBe(JSON.stringify(lower(one)));
  });
});

describe("the library's recipes on Bedrock (B1307)", () => {
  it('classifies every recipe of the examples, resolved over the item tables, none throwing', async () => {
    const counts = { recipes: 0, goes: 0, goesWithChanges: 0, leftOut: 0, someFilesRemoved: 0 };
    const reasons: Record<string, number> = {};
    const count = (words: string): void => {
      reasons[words] = (reasons[words] ?? 0) + 1;
    };
    for (const { targetId, elements } of await libraryProjects()) {
      const own = await loadFacts(targetId);
      // The project's items, blocks and item tags, as the host would find them going.
      const names = elements
        .filter((one) => ['msm:item', 'msm:block', 'minecraft:tag/item'].includes(one.kind))
        .map((one) => (one.kind === 'minecraft:tag/item' ? `#${one.id}` : one.id));
      for (const one of elements.filter((e) => e.kind === 'minecraft:recipe')) {
        counts.recipes++;
        const lowering = lowerRecipe(one, contextFor(own.facts, elements, one.id, targetId));
        const whole = lowering.leftOut.find((line) => line.part === undefined);
        if (whole !== undefined) {
          counts.leftOut++;
          count(whole.words);
          continue;
        }
        const refused = lowering.files
          .map((file) => resolveFile(file, own.tables, own.facts, names).refused)
          .filter((one) => one !== undefined);
        for (const one of refused) count(`${one.reason} ${one.java}`);
        if (refused.length === lowering.files.length) counts.leftOut++;
        else if (refused.length > 0) counts.someFilesRemoved++;
        else if (lowering.leftOut.length > 0) counts.goesWithChanges++;
        else counts.goes++;
        for (const line of lowering.leftOut) count(line.part ?? line.words);
      }
    }
    expect(counts.recipes).toBeGreaterThan(0);
    expect(counts.goes + counts.goesWithChanges + counts.leftOut + counts.someFilesRemoved).toBe(
      counts.recipes,
    );
    if (process.env.MSM_PRINT_COUNTS === '1')
      console.log(JSON.stringify({ counts, reasons }, null, 1));
  });
});
