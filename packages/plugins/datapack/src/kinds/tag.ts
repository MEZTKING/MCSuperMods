/**
 * `minecraft:tag/<registry>`: a tag of one registry (`data/<ns>/<tags>/<registry>/<path>.json`),
 * validated against the per-registry schema reference `tag:<registry>` (ADR 0015). Outputs
 * declare `merge: 'tag'`, so several elements may contribute to one tag file (ADR 0027).
 */
import type { ElementKind } from '@msm/plugin-api';
import { BEDROCK_DATA, lowerBedrock } from '../bedrock-hook';
import { lowerJsonData } from '../lowering/json-data';
import { type AnyDataFolderKey, dataFolder, isVersionedDataFolder } from '../lowering/paths';

/** The registries that have a tag kind, in a stable order. */
export const TAG_REGISTRIES = Object.freeze([
  'block',
  'item',
  'entity_type',
  'fluid',
  'game_event',
  'function',
  'damage_type',
  'enchantment',
  'painting_variant',
  'villager_trade',
  'banner_pattern',
  'dialog',
  'instrument',
  'point_of_interest_type',
  'potion',
  'timeline',
  'worldgen/biome',
  'worldgen/feature',
  'worldgen/flat_level_generator_preset',
  'worldgen/structure',
  'worldgen/world_preset',
] as const);

/** A registry with a tag kind. */
export type TagRegistry = (typeof TAG_REGISTRIES)[number];

/**
 * Creates the tag kind of one registry: id `minecraft:tag/<registry>`, schema
 * `tag:<registry>`, kind-folder `tags/<registry>`.
 *
 * @param registry - The registry whose ids the tag lists, such as `item`.
 * @returns The element kind.
 */
export function tagKind(registry: string): ElementKind {
  const schema = `tag:${registry}`;
  return {
    id: `minecraft:tag/${registry}`,
    // ADR 0156 D2: ids unique within the kind's registry, not across the project.
    idSpaces: [`tag/${registry}`],
    schema,
    folder: `tags/${registry}`,
    defaultData: { replace: false, values: [] },
    // Live views 2 (ADR 0120 D2); the merchant trade tags already have Try it's merchant screen.
    ...(registry === 'villager_trade' ? {} : { previewKind: 'live_view' }),
    // An item tag goes as recipe ingredients, a function tag only as `#minecraft:tick`'s list.
    ...(registry === 'item' || registry === 'function'
      ? { lowerBedrock, bedrockSupport: 'partial' as const }
      : { bedrockLeftOut: BEDROCK_DATA, bedrockSupport: 'none' as const }),
    // A tag of a registry only some targets have (the villager trades) is written only where the
    // target reads that folder; a validator says why elsewhere (ADR 0158 A4).
    lower: (element, target) =>
      isVersionedDataFolder(registry as AnyDataFolderKey) &&
      dataFolder(target, registry as AnyDataFolderKey) === undefined
        ? []
        : lowerJsonData(element, target, 'tags', schema, registry).map((file) => ({
            ...file,
            merge: 'tag',
          })),
  };
}

/** The tag kinds of {@link TAG_REGISTRIES}, in the same order. */
export const tagKinds: readonly ElementKind[] = Object.freeze(TAG_REGISTRIES.map(tagKind));
