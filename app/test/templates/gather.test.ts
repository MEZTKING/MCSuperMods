/**
 * **Save as a template…**'s gathering (ADR 0161 D4; B1458): the chosen things, what they use,
 * the ticks for what they need and what uses them, and the bytes of their files. The mods are the
 * library's examples (MSM's own pictures).
 */

import { describe, expect, it } from 'vitest';
import {
  assetId,
  gatherTemplate,
  gatherWithDefaults,
  refKey,
  templateBundle,
} from '../../src/renderer/src/templates/gather';
import { exampleMod } from './fixture';

const keys = (elements: readonly { id: string; kind: string }[]) => elements.map(refKey).sort();

describe('gathering a template (ADR 0161 D4)', () => {
  it('takes a block with its item, loot table, models and pictures, and offers its recipe', async () => {
    const { project } = await exampleMod('example_popular_amber_realm');
    const gathered = gatherWithDefaults(project, [{ id: 'demo:amber_ore', kind: 'msm:block' }]);
    expect(keys(gathered.elements)).toEqual([
      'minecraft:loot_table demo:blocks/amber_ore',
      'minecraft:model demo:block/amber_ore',
      'minecraft:model demo:item/amber',
      'msm:block demo:amber_ore',
      'msm:item demo:amber',
    ]);
    expect(gathered.assets.map((asset) => `${asset.namespace}/${asset.path}`)).toEqual([
      'demo/textures/block/amber_ore.png',
      'demo/textures/item/amber.png',
    ]);
    const smelting = gathered.offers.find(
      (offer) => offer.element.id === 'demo:amber_from_smelting',
    );
    expect(smelting).toMatchObject({ why: 'uses', ticked: false });
    expect(smelting?.sentence).toBe(
      'The recipe Amber from smelting uses Amber Ore, which is in the template: include it too?',
    );
    // Ticked, the recipe comes, and what it needs with it.
    const more = gatherTemplate(
      project,
      [{ id: 'demo:amber_ore', kind: 'msm:block' }],
      new Set([...gathered.elements.map(refKey), 'minecraft:recipe demo:amber_from_smelting']),
    );
    expect(keys(more.elements)).toContain('minecraft:recipe demo:amber_from_smelting');
    expect(more.offers.some((offer) => offer.element.id === 'demo:amber_from_smelting')).toBe(
      false,
    );
  });

  it('takes a mob with its model, animations, picture and spawn egg picture', async () => {
    const { project } = await exampleMod('example_popular_ember_drake');
    const gathered = gatherWithDefaults(project, [{ id: 'demo:ember_drake', kind: 'msm:entity' }]);
    expect(keys(gathered.elements)).toEqual([
      'msm:animation demo:entity/ember_drake_animations',
      'msm:entity demo:ember_drake',
      'msm:geo_model demo:entity/ember_drake',
    ]);
    expect(gathered.assets.map(assetId)).toEqual([
      'demo:entity/ember_drake',
      'demo:item/ember_drake_spawn_egg',
    ]);
    const bytes = await templateBundle(gathered, async (namespace, path) =>
      new TextEncoder().encode(`${namespace}/${path}`),
    );
    expect(bytes.assets.map((asset) => new TextDecoder().decode(asset.bytes))).toEqual([
      'demo/textures/entity/ember_drake.png',
      'demo/textures/item/ember_drake_spawn_egg.png',
    ]);
    expect(bytes.elements.map((entry) => entry.id)).toEqual(
      gathered.elements.map((element) => element.id),
    );
  });

  it('offers what a chosen thing needs, and leaves it out unless ticked', async () => {
    const { project } = await exampleMod('example_popular_amber_realm');
    const chosen = [{ id: 'demo:amber_block_from_ambers', kind: 'minecraft:recipe' }];
    const gathered = gatherTemplate(project, chosen);
    expect(keys(gathered.elements)).toEqual(['minecraft:recipe demo:amber_block_from_ambers']);
    const needed = gathered.offers.filter((offer) => offer.why === 'needed');
    expect(needed.map((offer) => refKey(offer.element)).sort()).toEqual([
      'msm:block demo:amber_block',
      'msm:item demo:amber',
    ]);
    expect(needed.every((offer) => offer.ticked)).toBe(true);
    expect(needed.find((offer) => offer.element.id === 'demo:amber')?.sentence).toBe(
      'The recipe uses Amber, which is not in the template: include it?',
    );
  });

  it('takes the language lines that name a taken thing, and only those', async () => {
    const { project: opened } = await exampleMod('example_popular_amber_realm');
    const lang = {
      data: { 'block.demo.amber_ore': 'Amber Ore', 'item.demo.amber_ore_dust': 'Dust', 'x.y': 'z' },
      formatVersion: 1,
      id: 'demo:en_us' as never,
      kind: 'minecraft:lang',
      meta: { createdAt: '2026-12-17T00:00:00.000Z' },
    };
    const project = {
      ...opened,
      namespaces: opened.namespaces.map((space) => ({
        ...space,
        elements: [...space.elements, lang],
      })),
    };
    const gathered = gatherTemplate(project, [{ id: 'demo:amber_ore', kind: 'msm:block' }]);
    expect(gathered.elements.find((element) => element.kind === 'minecraft:lang')?.data).toEqual({
      'block.demo.amber_ore': 'Amber Ore',
    });
  });
});
