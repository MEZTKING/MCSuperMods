/**
 * The Paper card's line for changes to Minecraft's looks and sounds (ADR 0150 D9, B1230): a
 * plugin carries the data half only, so a mod that changes Minecraft's pictures, sounds or words
 * is told they need the resource pack; a change of Minecraft's data alone says nothing.
 */

import type { Element, Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  changesMinecraftLooks,
  PAPER_WORDS,
  RESOURCE_PACK_KINDS,
} from '../../src/renderer/src/components/export-paper-model';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';

function projectWith(elements: { id: string; kind: string }[], assets: string[] = []): Project {
  return {
    formatVersion: 1,
    name: 'Fixture',
    namespaces: [
      {
        name: 'minecraft',
        elements: elements.map(
          (element) => ({ formatVersion: 1, ...element, data: {}, meta: {} }) as unknown as Element,
        ),
        assets: assets.map((path) => ({ path })),
      },
    ],
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
  } as unknown as Project;
}

describe('changesMinecraftLooks', () => {
  it('holds the resource pack plugin’s kinds', () => {
    const plugin = builtInPlugins.find((each) => each.id === 'msm.resourcepack');
    const kinds = (plugin?.contributes?.elementKinds ?? []).map((kind) => kind.id).sort();
    expect(kinds.length).toBeGreaterThan(0);
    expect([...RESOURCE_PACK_KINDS].sort()).toEqual(kinds);
  });

  it('says a change of Minecraft’s words, sounds or pictures needs the resource pack', () => {
    expect(
      changesMinecraftLooks(projectWith([{ id: 'minecraft:en_us', kind: 'minecraft:lang' }])),
    ).toBe(true);
    expect(changesMinecraftLooks(projectWith([], ['textures/block/stone.png']))).toBe(true);
    expect(PAPER_WORDS.minecraftLooks).toBe(
      'Changes to Minecraft’s looks and sounds need the resource pack.',
    );
  });

  it('says nothing for a change of Minecraft’s data or the pack settings alone', () => {
    expect(
      changesMinecraftLooks(
        projectWith([
          { id: 'minecraft:stone_bricks', kind: 'minecraft:recipe' },
          { id: 'minecraft:pack', kind: 'minecraft:pack_mcmeta' },
        ]),
      ),
    ).toBe(false);
    expect(changesMinecraftLooks(null)).toBe(false);
  });
});
