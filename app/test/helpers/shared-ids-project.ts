/**
 * The app's in-memory twin of core's clash fixture (`packages/core/test/fixtures/shared-ids/`,
 * ADR 0156): MSM's own made-up project in which two things of different kinds share a name, as
 * they do in Minecraft. A block state and an item definition `demo:ruby`, a block tag and an
 * item tag `demo:ores`, a configured and a placed feature `demo:spring`, a loot table and a
 * recipe `demo:ruby_block`, and a function naming `demo:ruby`. The kinds are the built-in
 * plugins' own, each holding its registry as its id space (B1242b).
 */

import {
  createMemoryFileSystem,
  type Element,
  ElementKindRegistry,
  type Json,
  type MemoryFileSystem,
  type Project,
  registerPlugin,
  saveProject,
} from '@msm/core';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { defaultTarget, newSession } from '../session-fixture';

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
          conditions: [{ condition: 'minecraft:survives_explosion' }],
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
    kind: 'minecraft:worldgen/configured_feature',
    data: {
      config: {
        hole_count: 1,
        requires_block_below: true,
        rock_count: 4,
        state: { Name: 'minecraft:water', Properties: { falling: 'true' } },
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
      type: 'minecraft:spring_feature',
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
export function sharedIdsProject(targetId: string = defaultTarget.id): Project {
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

/** Writes the fixture's files into `fs` (each element in its own kind's folder). */
export async function writeSharedIdsProject(
  fs: MemoryFileSystem,
  targetId: string = defaultTarget.id,
): Promise<void> {
  await saveProject(fs, sharedIdsProject(targetId), builtInKindRegistry());
}

/**
 * A session with the fixture open from its files, its schemas loaded and the first validation
 * pass done.
 */
export async function openSharedIdsProject() {
  const fs = createMemoryFileSystem();
  await writeSharedIdsProject(fs);
  const { session, calls, platform } = newSession(fs);
  const outcome = await session.openProject();
  if (!outcome.ok) throw new Error(`The clash fixture did not open: ${JSON.stringify(outcome)}`);
  await session.schemas();
  await session.flushValidation();
  return { session, fs, calls, platform };
}

/** The element of `project` with `id` and `kind`. */
export function elementOf(project: Project | null, id: string, kind: string): Element | undefined {
  return project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === id && element.kind === kind);
}
