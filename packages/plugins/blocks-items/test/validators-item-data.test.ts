/**
 * The item data validators (ADR 0149 D4; B1212): an item's **When a dispenser uses it** checked
 * against the target's dispense behaviours, and a custom material's repair tag against the item
 * tags, run through every validator of the plugin as the app does, on both built-in targets.
 */
import type { Element, Problem, TargetFacts } from '@msm/plugin-api';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, { BLOCKS_ITEMS_PROBLEM_CODES, ITEM_DATA_PROBLEM_CODES } from '../src/index';
import { element, indexesFor, PROJECT_IDS } from './support';

type Id = `${string}:${string}`;

async function validate(elements: Element[], bundle: TargetBundle): Promise<Problem[]> {
  const { vanilla } = await indexesFor(bundle);
  const registry = createRegistryIndex({
    vanilla,
    project: {
      ...PROJECT_IDS,
      item: [...(PROJECT_IDS.item ?? []), ...elements.map((e) => e.id)],
      'tag/item': [...(PROJECT_IDS['tag/item'] ?? []), 'demo:ruby_repair'],
    },
  });
  const target: TargetFacts = bundle.target;
  const results = await Promise.all(
    (plugin.contributes.validators ?? []).map((validator) =>
      validator.validate({ elements, target, registry }),
    ),
  );
  return results.flat().filter((problem) => ITEM_DATA_PROBLEM_CODES.includes(problem.code));
}

const codes = (problems: Problem[]): [string, string | undefined, string][] =>
  problems.map((problem) => [problem.code, problem.path, problem.elementId as string]);

const item = (id: Id, passthrough: Record<string, unknown>): Element =>
  element('msm:item', id, {
    format: 1,
    model: 'minecraft:item/stick',
    components: { 'msm:components': passthrough },
  } as never);

const behaviour = (id: Id): Element =>
  element('minecraft:dispense_behavior', id, [{ type: 'minecraft:drop_item' }] as never);

const PATH = '/components/msm:components/minecraft:dispense_behavior';

describe('item data validators', () => {
  it('lists codes the other blocks-items validators do not use', () => {
    for (const code of ITEM_DATA_PROBLEM_CODES) {
      expect(BLOCKS_ITEMS_PROBLEM_CODES).not.toContain(code);
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'item data validators on %s',
  (_id, bundle) => {
    const has = bundle.target.items?.dispenseBehaviours !== undefined;

    it('accepts a vanilla or project behaviour by id, and a list of known types', async () => {
      const problems = await validate(
        [
          behaviour('demo:shoot'),
          item('demo:a', { 'minecraft:dispense_behavior': 'minecraft:default_projectile' }),
          item('demo:b', { 'minecraft:dispense_behavior': 'demo:shoot' }),
          item('demo:c', {
            'minecraft:dispense_behavior': [
              { type: 'minecraft:place_block' },
              { type: 'drop_item' },
            ],
          }),
        ],
        bundle,
      );
      expect(codes(problems)).toEqual(
        has
          ? []
          : ['demo:a', 'demo:b', 'demo:c'].map((id) => [
              'blocks-items.dispense-not-in-version',
              PATH,
              id,
            ]),
      );
      if (!has) {
        expect(problems[0]?.message).toContain(
          `Minecraft ${bundle.target.mcVersion} has no dispense behaviours`,
        );
      }
    });

    it.skipIf(!has)('refuses a behaviour or a type that does not exist', async () => {
      const problems = await validate(
        [
          item('demo:a', { 'minecraft:dispense_behavior': 'demo:missing' }),
          item('demo:b', {
            dispense_behavior: [{ type: 'minecraft:drop_item' }, { type: 'minecraft:fly_away' }],
          }),
          element('msm:block', 'demo:c', {
            format: 1,
            model: 'minecraft:block/stone',
            item: {
              components: { 'msm:components': { 'minecraft:dispense_behavior': 'nothing_here' } },
            },
          } as never),
        ],
        bundle,
      );
      expect(codes(problems)).toEqual([
        ['blocks-items.dispense-behavior-unknown', PATH, 'demo:a'],
        [
          'blocks-items.dispense-behavior-unknown',
          '/components/msm:components/dispense_behavior/1/type',
          'demo:b',
        ],
        [
          'blocks-items.dispense-behavior-unknown',
          '/item/components/msm:components/minecraft:dispense_behavior',
          'demo:c',
        ],
      ]);
      expect(problems.every((problem) => problem.severity === 'error')).toBe(true);
    });

    it('refuses a repair tag no pack has, for tools and armour', async () => {
      const material = (repair: string) => ({
        durability: 500,
        speed: 7,
        attack_damage_bonus: 2,
        enchantment_value: 14,
        incorrect_blocks_for_drops: '#minecraft:incorrect_for_iron_tool',
        repair_items: repair,
      });
      const problems = await validate(
        [
          element('msm:item', 'demo:pick', {
            format: 1,
            model: 'minecraft:item/iron_pickaxe',
            components: { 'msm:tool': { type: 'pickaxe', tier: material('#demo:missing') } },
          } as never),
          element('msm:item', 'demo:helmet', {
            format: 1,
            model: 'minecraft:item/iron_helmet',
            components: {
              'msm:armor': { slot: 'helmet', material: { repair_items: '#demo:gone' } },
            },
          } as never),
          element('msm:item', 'demo:fine', {
            format: 1,
            model: 'minecraft:item/iron_pickaxe',
            components: {
              'msm:tool': { type: 'pickaxe', tier: material('#minecraft:iron_tool_materials') },
            },
          } as never),
          element('msm:item', 'demo:own', {
            format: 1,
            model: 'minecraft:item/iron_pickaxe',
            components: { 'msm:tool': { type: 'pickaxe', tier: material('#demo:ruby_repair') } },
          } as never),
        ],
        bundle,
      );
      expect(codes(problems)).toEqual([
        ['blocks-items.repair-tag-unknown', '/components/msm:tool/tier/repair_items', 'demo:pick'],
        [
          'blocks-items.repair-tag-unknown',
          '/components/msm:armor/material/repair_items',
          'demo:helmet',
        ],
      ]);
    });
  },
);
