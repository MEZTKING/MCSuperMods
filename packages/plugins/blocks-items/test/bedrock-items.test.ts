/**
 * Items on Bedrock (ADR 0155 D6 and A4, B1306): the item file over the real add-on facts, with
 * its vanilla item references resolved through the target's measured item tables as the host
 * resolves them, keyed by `bedrockItemKey` (`name`, or `name:data` when the data value is not 0).
 */
import {
  type BedrockAddonFacts,
  type BedrockItemTables,
  type BedrockLowering,
  type Element,
  isBedrockRef,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';
import { defaultTargetId, targetById } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerBlock } from '../src/bedrock/blocks';
import { lowerItem } from '../src/bedrock/items';
import plugin from '../src/index';
import { addonFacts, contextFor, element, model, shortName } from './bedrock-support';

let facts: BedrockAddonFacts;
let tables: BedrockItemTables;
beforeAll(async () => {
  facts = await addonFacts();
  const conversion = await targetById(defaultTargetId)?.target.loadConversionFacts?.();
  const loaded = await conversion?.bedrock.loadItemTables?.();
  if (loaded === undefined) throw new Error('no item tables');
  tables = loaded;
});

/** A Bedrock item's key in the tables: its name, and `:` and the data value when not 0. */
const bedrockItemKey = (item: { name: string; data: number }): string =>
  item.data === 0 ? item.name : `${item.name}:${item.data}`;

/**
 * Resolves the item references of a file as the host does (A4): a name-only reference to an
 * item with a data value other than 0 has no answer; a reference without one is removed with
 * the parts left empty by it, and the Java item named in `refused`.
 */
function resolve(value: Json, refused: string[]): Json | undefined {
  if (isBedrockRef(value)) {
    const { ref, java, as } = value.$msm;
    const item = ref === 'item' ? tables.toBedrock[java as string] : undefined;
    if (item === undefined || ((as ?? 'name') === 'name' && item.data !== 0)) {
      refused.push(java as string);
      return undefined;
    }
    return as === 'key' ? bedrockItemKey(item) : item.name;
  }
  if (Array.isArray(value)) {
    const kept = value.map((one) => resolve(one, refused)).filter((one) => one !== undefined);
    return kept.length === 0 && value.length > 0 ? undefined : kept;
  }
  if (typeof value !== 'object' || value === null) return value;
  const out: JsonObject = {};
  for (const [key, one] of Object.entries(value)) {
    const resolved = resolve(one, refused);
    if (resolved !== undefined) out[key] = resolved;
  }
  return Object.keys(out).length === 0 && Object.keys(value).length > 0 ? undefined : out;
}

/** The JSON of a lowering's first file. */
function jsonOf(lowering: BedrockLowering): JsonObject {
  const contents = lowering.files[0]?.contents;
  if (contents === undefined || !('json' in contents)) throw new Error('no JSON file');
  return contents.json as JsonObject;
}

/** The resolved `minecraft:item` of a lowering, and the items refused on the way. */
function itemOf(lowering: BedrockLowering): { item: JsonObject; refused: string[] } {
  const refused: string[] = [];
  const json = resolve(jsonOf(lowering), refused) as JsonObject;
  return { item: json['minecraft:item'] as JsonObject, refused };
}

const components = (lowering: BedrockLowering): JsonObject =>
  itemOf(lowering).item.components as JsonObject;

const parts = (lowering: BedrockLowering): (string | undefined)[] =>
  lowering.leftOut.map((one) => one.part);

const flat = (id: string, texture: string, parent = 'minecraft:item/generated'): Element =>
  model(id, { parent, textures: { layer0: texture } });

const RUBY_TAG = element('minecraft:tag/item', 'demo:ruby_repair', {
  values: ['demo:ruby', 'minecraft:cobweb'],
});
const BED_TAG = element('minecraft:tag/item', 'demo:bed_repair', { values: ['minecraft:red_bed'] });

/** Lowers an item of `data` with the project `others`. */
function lower(id: string, data: JsonObject, others: readonly Element[] = []): BedrockLowering {
  const item = element('msm:item', id, { format: 1, ...data });
  const project = [
    item,
    flat('demo:item/ruby', 'demo:item/ruby'),
    flat('demo:item/tool', 'demo:item/tool', 'minecraft:item/handheld'),
    RUBY_TAG,
    BED_TAG,
    ...others,
  ];
  return lowerItem(item, contextFor(facts, project, id));
}

const CUSTOM_TOOL = {
  attack_damage_bonus: 2.5,
  durability: 1000,
  enchantment_value: 15,
  incorrect_blocks_for_drops: '#minecraft:incorrect_for_iron_tool',
  repair_items: '#demo:ruby_repair',
  speed: 7,
};

describe('items on Bedrock (ADR 0155 D6 and A4, B1306)', () => {
  it('writes a plain item: icon, name, menu category and nothing left out', () => {
    const lowering = lower('demo:ruby', {
      model: 'demo:item/ruby',
      display_name: 'Ruby',
      creative_tab: 'minecraft:ingredients',
      rarity: 'rare',
      max_stack_size: 16,
      fuel: { burn_seconds: 40 },
    });
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.files.map((file) => file.path)).toEqual(['items/demo/ruby.json']);
    expect(jsonOf(lowering).format_version).toBe(facts.formatVersions.item);
    expect(itemOf(lowering).item).toEqual({
      description: { identifier: 'demo:ruby', menu_category: { category: 'items' } },
      components: {
        'minecraft:icon': shortName('demo:item/ruby'),
        'minecraft:display_name': { value: 'item.demo:ruby.name' },
        'minecraft:max_stack_size': 16,
        'minecraft:rarity': 'rare',
        'minecraft:fuel': { duration: 40 },
      },
    });
    expect(lowering.entries).toEqual([
      {
        kind: 'picture',
        list: 'item',
        name: shortName('demo:item/ruby'),
        java: 'assets/demo/textures/item/ruby.png',
      },
      {
        kind: 'language',
        pack: 'resources',
        code: 'en_US',
        key: 'item.demo:ruby.name',
        text: 'Ruby',
      },
    ]);
  });

  it('writes a sword of a vanilla tier with its damage, durability, enchanting and tier tag', () => {
    const lowering = lower('demo:blade', {
      model: 'demo:item/tool',
      creative_tab: 'minecraft:combat',
      components: { 'msm:tool': { type: 'sword', tier: 'diamond' } },
    });
    expect(lowering.leftOut).toEqual([]);
    expect(itemOf(lowering).item.description).toEqual({
      identifier: 'demo:blade',
      menu_category: { category: 'equipment' },
    });
    expect(components(lowering)).toEqual({
      'minecraft:icon': shortName('demo:item/tool'),
      'minecraft:hand_equipped': true,
      'minecraft:damage': 6,
      'minecraft:durability': { max_durability: 1561 },
      'minecraft:enchantable': { slot: 'sword', value: 10 },
      'minecraft:tags': { tags: ['minecraft:diamond_tier'] },
      'minecraft:max_stack_size': 1,
    });
  });

  it('writes a pickaxe of its own material, repaired with cobweb resolved to minecraft:web', () => {
    // Its damage of 3.5 goes as the nearest whole number: Bedrock refuses a fraction (B1445).
    const lowering = lower('demo:pick', {
      model: 'demo:item/tool',
      components: { 'msm:tool': { type: 'pickaxe', tier: CUSTOM_TOOL } },
    });
    const { item, refused } = itemOf(lowering);
    expect(refused).toEqual([]);
    expect(item.components).toMatchObject({
      'minecraft:damage': 4,
      'minecraft:durability': { max_durability: 1000 },
      'minecraft:enchantable': { slot: 'pickaxe', value: 15 },
      'minecraft:repairable': {
        repair_items: [{ items: ['demo:ruby'] }, { items: ['minecraft:web'] }],
      },
    });
    expect(tables.toBedrock['minecraft:cobweb']).toEqual({ name: 'minecraft:web', data: 0 });
    expect(parts(lowering)).toEqual(['its mining speed']);
    expect(lowering.leftOut[0]?.reason).toBe('not-checked');
  });

  it('leaves a coloured bed out of a repair list, which takes names only (A4)', () => {
    const lowering = lower('demo:pick', {
      model: 'demo:item/tool',
      components: {
        'msm:tool': { type: 'pickaxe', tier: { ...CUSTOM_TOOL, repair_items: '#demo:bed_repair' } },
      },
    });
    const bed = tables.toBedrock['minecraft:red_bed'];
    expect(bed?.data).not.toBe(0);
    expect(bedrockItemKey(bed as { name: string; data: number })).toBe(
      `minecraft:bed:${bed?.data}`,
    );
    const written = (jsonOf(lowering)['minecraft:item'] as JsonObject).components as JsonObject;
    expect(written['minecraft:repairable']).toEqual({
      repair_items: [
        {
          items: [
            {
              $msm: {
                ref: 'item',
                java: 'minecraft:red_bed',
                at: '/components/msm:tool/tier/repair_items',
              },
            },
          ],
        },
      ],
    });
    const { item, refused } = itemOf(lowering);
    expect(refused).toEqual(['minecraft:red_bed']);
    expect((item.components as JsonObject)['minecraft:repairable']).toBeUndefined();
    expect((item.components as JsonObject)['minecraft:durability']).toEqual({
      max_durability: 1000,
    });
  });

  it('writes food with its leftover as a reference, and names its effects', () => {
    const lowering = lower('demo:stew', {
      model: 'demo:item/ruby',
      creative_tab: 'minecraft:food_and_drinks',
      components: {
        'msm:food': { nutrition: 6, saturation: 0.6 },
        'msm:consumable': {
          seconds: 2,
          animation: 'eat',
          converts_to: 'minecraft:bowl',
          effects: [{ effect: 'minecraft:regeneration', seconds: 5 }],
        },
      },
    });
    expect(components(lowering)).toEqual({
      'minecraft:icon': shortName('demo:item/ruby'),
      'minecraft:food': {
        nutrition: 6,
        saturation_modifier: 0.6,
        can_always_eat: false,
        using_converts_to: 'minecraft:bowl',
      },
      'minecraft:use_modifiers': { use_duration: 2 },
      'minecraft:use_animation': 'eat',
    });
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'demo:stew', kind: 'msm:item' },
        reason: 'needs-code',
        part: 'its effects',
        words: 'The effects it gives are left out: a Bedrock item gives them only with code.',
        at: '/components/msm:consumable/effects',
      },
    ]);
  });

  it('writes a helmet as wearable with protection, its worn look named (reserve B1322)', () => {
    const lowering = lower('demo:helm', {
      model: 'demo:item/ruby',
      components: {
        'msm:armor': {
          slot: 'helmet',
          material: {
            defense: { helmet: 3, chestplate: 7, leggings: 5, boots: 2 },
            durability: 25,
            enchantment_value: 12,
            toughness: 1,
            knockback_resistance: 0,
            equipment_asset: 'demo:ruby',
          },
        },
      },
    });
    expect(components(lowering)).toEqual({
      'minecraft:icon': shortName('demo:item/ruby'),
      'minecraft:wearable': { slot: 'slot.armor.head', protection: 3 },
      'minecraft:durability': { max_durability: 275 },
      'minecraft:enchantable': { slot: 'armor_head', value: 12 },
      'minecraft:max_stack_size': 1,
    });
    expect(parts(lowering)).toEqual(['its toughness', 'its look when worn']);
  });

  it('names the numbers of vanilla armour, which MSM does not hold', () => {
    const lowering = lower('demo:iron_helm', {
      model: 'demo:item/ruby',
      components: { 'msm:armor': { slot: 'helmet', material: 'iron' } },
    });
    expect(components(lowering)['minecraft:wearable']).toEqual({ slot: 'slot.armor.head' });
    expect(parts(lowering)).toEqual(['its armour points', 'its look when worn']);
  });

  it.each([
    ['msm:throwable', {}, 'no-runtime'],
    ['msm:item_inventory', { layout: 'chest' }, 'needs-code'],
    ['msm:ranged_weapon', { type: 'bow' }, 'needs-code'],
  ])('leaves an item with %s out whole', (component, value, reason) => {
    const lowering = lower('demo:thing', {
      model: 'demo:item/ruby',
      components: { [component]: value },
    });
    expect(lowering.files).toEqual([]);
    expect(lowering.entries).toEqual([]);
    expect(lowering.leftOut).toHaveLength(1);
    expect(lowering.leftOut[0]).toMatchObject({ reason, element: { id: 'demo:thing' } });
    expect(lowering.leftOut[0]?.part).toBeUndefined();
  });

  it("leaves out an item in minecraft and one drawn with Minecraft's own model", () => {
    expect(lower('minecraft:stick', { model: 'demo:item/ruby' }).leftOut[0]?.reason).toBe(
      'minecraft-content',
    );
    expect(lower('demo:copy', { model: 'minecraft:item/iron_sword' }).leftOut[0]).toMatchObject({
      reason: 'not-checked',
    });
  });

  it("names MSM's events, a project tab, a stack past Bedrock's and a tier Bedrock lacks", () => {
    const lowering = lower('demo:wand', {
      model: 'demo:item/tool',
      creative_tab: 'demo:my_tab',
      max_stack_size: 99,
      components: {
        'msm:on_use': { event: 'demo:used' },
        'msm:tool': { type: 'shovel', tier: 'copper', attack_speed: -3 },
      },
    });
    expect(parts(lowering)).toEqual([
      'what it does when used',
      'its tier',
      'its mining speed',
      'its attack speed',
      'its creative tab',
    ]);
    expect(itemOf(lowering).item.description).toEqual({
      identifier: 'demo:wand',
      menu_category: { category: 'items' },
    });
    const big = lower('demo:pile', { model: 'demo:item/ruby', max_stack_size: 99 });
    expect(components(big)['minecraft:max_stack_size']).toBeUndefined();
    expect(big.leftOut[0]).toMatchObject({ reason: 'out-of-range', part: 'its stack size' });
  });

  it("leaves a block's item to the block: Bedrock gives every block its item (B1305)", () => {
    const block = element('msm:block', 'demo:ruby_block', {
      format: 1,
      model: 'demo:block/ruby_block',
      loot: 'self',
      item: { creative_tab: 'minecraft:building_blocks' },
    });
    const blockModel = model('demo:block/ruby_block', {
      parent: 'minecraft:block/cube_all',
      textures: { all: 'demo:block/ruby' },
    });
    const lowering = lowerBlock(block, contextFor(facts, [block, blockModel], block.id));
    expect(lowering.files.map((file) => file.path)).toEqual(['blocks/demo/ruby_block.json']);
    const json = jsonOf(lowering);
    expect(
      ((json['minecraft:block'] as JsonObject).description as JsonObject).menu_category,
    ).toEqual({ category: 'construction' });
  });

  it('gives the same item file for the same element twice', () => {
    const data = {
      model: 'demo:item/tool',
      components: { 'msm:tool': { type: 'axe', tier: 'iron' } },
    };
    expect(JSON.stringify(lower('demo:axe', data))).toBe(JSON.stringify(lower('demo:axe', data)));
  });

  it("is the kind's Bedrock hook", async () => {
    const kind = plugin.contributes.elementKinds?.find((one) => one.id === 'msm:item');
    const item = element('msm:item', 'demo:ruby', { format: 1, model: 'demo:item/ruby' });
    const context = contextFor(facts, [item, flat('demo:item/ruby', 'demo:item/ruby')], item.id);
    expect(await kind?.lowerBedrock?.(item, context)).toEqual(lowerItem(item, context));
  });
});
