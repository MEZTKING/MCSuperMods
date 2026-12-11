import type { ElementKind } from '@msm/plugin-api';
import { ElementKindRegistry } from '../../src/index';

/**
 * Stand-ins for Minecraft's own file kinds of the clash fixture (`fixtures/shared-ids/`): the
 * real kind ids and kind-folders, each holding its registry as its id space (ADR 0156 D2). Each
 * lowers its data as it is to `<layer>/<ns>/<folder>/<path>.json`.
 */
function minecraftKind(registry: string, folder: string, layer = 'datapack'): ElementKind {
  return {
    id: `minecraft:${registry}`,
    schema: `resource:${registry}`,
    folder,
    idSpaces: [registry],
    lower: (element) => {
      const [namespace, path] = element.id.split(':') as [string, string];
      return [
        {
          path: `${layer === 'datapack' ? 'data' : 'assets'}/${namespace}/${folder}/${path}.json`,
          contents: element.data,
          layer: layer === 'datapack' ? 'datapack' : 'resourcepack',
        },
      ];
    },
  };
}

export const blockDefinitionKind = minecraftKind('block_definition', 'blockstate', 'resource');
export const itemDefinitionKind = minecraftKind('item_definition', 'item_definition', 'resource');
export const blockTagKind = minecraftKind('tag/block', 'tags/block');
export const itemTagKind = minecraftKind('tag/item', 'tags/item');
/** The worldgen plugin's configured feature: kind `minecraft:worldgen/feature`, folder `worldgen/feature`. */
export const configuredFeatureKind = minecraftKind('worldgen/feature', 'worldgen/feature');
export const placedFeatureKind = minecraftKind(
  'worldgen/placed_feature',
  'worldgen/placed_feature',
);
export const lootTableKind = minecraftKind('loot_table', 'loot_table');
export const recipeKind = minecraftKind('recipe', 'recipe');
export const functionKind = minecraftKind('function', 'function');

/**
 * A stand-in for `msm:block` (B1242g): the spaces the blocks and items plugin declares on it (the
 * registries the runtime registers a block's id in and the files it writes at that id), lowered
 * to its runtime definition only.
 */
export const blockKind: ElementKind = {
  id: 'msm:block',
  schema: '::msm::Block',
  folder: 'block',
  registry: 'block',
  idSpaces: [
    'block',
    'item',
    'block_definition',
    'item_definition',
    'block_entity_type',
    'recipe_type',
    'recipe_serializer',
    'block_sound_set',
  ],
  lower: (element) => {
    const [namespace, path] = element.id.split(':') as [string, string];
    return [{ path: `msm/${namespace}/block/${path}.json`, contents: element.data, layer: 'msm' }];
  },
};

/** One of MSM's own kinds: it declares no spaces, so it holds the whole project (`*`). */
export const wholeKind: ElementKind = {
  id: 'test:whole',
  schema: '::test::Whole',
  folder: 'test/whole',
  lower: () => [],
};

/** Two kinds of one space, as `msm:entity` and `msm:vehicle` share `entity_type`. */
export const mobKind: ElementKind = {
  id: 'test:mob',
  schema: '::test::Mob',
  folder: 'test/mob',
  idSpaces: ['entity_type'],
  lower: () => [],
};
export const carKind: ElementKind = {
  id: 'test:car',
  schema: '::test::Car',
  folder: 'test/car',
  idSpaces: ['entity_type'],
  lower: () => [],
};

/** Every kind above, in registration order. */
export const sharedIdKinds: readonly ElementKind[] = [
  blockDefinitionKind,
  itemDefinitionKind,
  blockTagKind,
  itemTagKind,
  configuredFeatureKind,
  placedFeatureKind,
  lootTableKind,
  recipeKind,
  functionKind,
  blockKind,
  wholeKind,
  mobKind,
  carKind,
];

/** A registry of {@link sharedIdKinds}. */
export function sharedIdRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const kind of sharedIdKinds) registry.register(kind);
  return registry;
}
