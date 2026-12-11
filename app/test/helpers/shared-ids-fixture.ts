/**
 * The clash fixture's pure half (ADR 0156, B1242c): the elements, the project and the built-in
 * kinds, with no Node module, so happy-dom component tests use it too (B1242f).
 * `shared-ids-project.ts` re-exports it and adds the session over the fixture's files.
 */

import {
  type Element,
  ElementKindRegistry,
  type Json,
  type Project,
  registerPlugin,
} from '@msm/core';
import { defaultTargetId } from '@msm/targets';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';

/** One element of the fixture. */
export interface SharedIdsEntry {
  readonly id: string;
  readonly kind: string;
  readonly data: Json;
}

/** The elements of the clash fixture, in core's fixture's order (by id, then kind). */
export const SHARED_IDS_ENTRIES: readonly SharedIdsEntry[] = Object.freeze([
  {
    id: 'demo:ores',
    kind: 'minecraft:tag/block',
    data: { values: ['minecraft:emerald_ore', 'minecraft:deepslate_emerald_ore'] },
  },
  {
    id: 'demo:ores',
    kind: 'minecraft:tag/item',
    data: { values: ['minecraft:emerald', 'minecraft:emerald_block'] },
  },
  {
    id: 'demo:ruby',
    kind: 'minecraft:block_definition',
    data: { variants: { '': { model: 'minecraft:block/emerald_block' } } },
  },
  {
    id: 'demo:ruby',
    kind: 'minecraft:item_definition',
    data: { model: { model: 'minecraft:item/emerald', type: 'minecraft:model' } },
  },
  {
    id: 'demo:ruby_block',
    kind: 'minecraft:loot_table',
    data: {
      pools: [
        {
          bonus_rolls: 0,
          entries: [{ name: 'minecraft:emerald_block', type: 'minecraft:item' }],
          rolls: 1,
        },
      ],
      type: 'minecraft:block',
    },
  },
  {
    id: 'demo:ruby_block',
    kind: 'minecraft:recipe',
    data: {
      category: 'building',
      key: { '#': 'minecraft:emerald' },
      pattern: ['###', '###', '###'],
      result: { count: 1, id: 'minecraft:emerald_block' },
      type: 'minecraft:crafting_shaped',
    },
  },
  {
    id: 'demo:ruby_tools',
    kind: 'minecraft:function',
    data: {
      lines: [
        '# Names demo:ruby, which a block state and an item definition share.',
        'loot give @s loot demo:ruby_block',
        'execute if block ~ ~-1 ~ #demo:ores run say demo:ruby',
      ],
    },
  },
  {
    id: 'demo:spring',
    kind: 'minecraft:worldgen/feature',
    data: {
      hole_count: 1,
      requires_block_below: true,
      rock_count: 4,
      state: { id: 'minecraft:water', properties: { falling: 'true' } },
      type: 'minecraft:spring_feature',
      valid_blocks: [
        'minecraft:stone',
        'minecraft:granite',
        'minecraft:diorite',
        'minecraft:andesite',
        'minecraft:deepslate',
        'minecraft:tuff',
        'minecraft:calcite',
        'minecraft:dirt',
      ],
    },
  },
  {
    id: 'demo:spring',
    kind: 'minecraft:worldgen/placed_feature',
    data: {
      feature: 'demo:spring',
      placement: [
        { count: 25, type: 'minecraft:count' },
        { type: 'minecraft:in_square' },
        {
          height: {
            max_inclusive: { absolute: 192 },
            min_inclusive: { above_bottom: 0 },
            type: 'minecraft:uniform',
          },
          type: 'minecraft:height_range',
        },
        { type: 'minecraft:biome' },
      ],
    },
  },
]);

/** The ids two things share in the fixture. */
export const SHARED_IDS = Object.freeze([
  'demo:ores',
  'demo:ruby',
  'demo:ruby_block',
  'demo:spring',
]);

const CREATED_AT = '2026-12-10T12:00:00.000Z';

/** The fixture as a project for `targetId` (the default target unless given). */
export function sharedIdsProject(targetId: string = defaultTargetId): Project {
  const elements: Element[] = SHARED_IDS_ENTRIES.map((entry) => ({
    formatVersion: 1,
    id: entry.id as Element['id'],
    kind: entry.kind,
    data: structuredClone(entry.data),
    meta: { createdAt: CREATED_AT },
  }));
  return {
    formatVersion: 1,
    name: 'Shared ids',
    targets: [targetId],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  } as unknown as Project;
}

/** The built-in plugins' kinds, as the session registers them. */
export function builtInKindRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
  return registry;
}

/** The element of `project` with `id` and `kind`. */
export function elementOf(project: Project | null, id: string, kind: string): Element | undefined {
  return project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === id && element.kind === kind);
}
