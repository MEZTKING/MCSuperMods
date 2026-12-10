/**
 * Element kinds contributed by `@msm/plugin-datapack`, one module per kind.
 */
import type { ElementKind } from '@msm/plugin-api';
import { advancementKind } from './advancement';
import { functionKind } from './function';
import { genericKinds, versionedGenericKinds } from './generic';
import { itemModifierKind } from './item-modifier';
import { lootTableKind } from './loot-table';
import { predicateKind } from './predicate';
import { recipeKind } from './recipe';
import { tagKinds } from './tag';

export { advancementKind } from './advancement';
export { functionKind } from './function';
export {
  GENERIC_DATA_REGISTRIES,
  type GenericDataRegistry,
  genericKind,
  genericKinds,
  VERSIONED_DATA_REGISTRIES,
  type VersionedDataRegistry,
  versionedGenericKinds,
} from './generic';
export { itemModifierKind } from './item-modifier';
export { lootTableKind } from './loot-table';
export { predicateKind } from './predicate';
export { recipeKind } from './recipe';
export { TAG_REGISTRIES, type TagRegistry, tagKind, tagKinds } from './tag';

/**
 * Every kind this plugin contributes, in a stable order: tier A, the tag kinds, then the
 * tier-B generic kinds, then the generic kinds only some targets write (ADR 0149 D4).
 */
export const dataPackKinds: readonly ElementKind[] = Object.freeze([
  recipeKind,
  lootTableKind,
  advancementKind,
  predicateKind,
  itemModifierKind,
  functionKind,
  ...tagKinds,
  ...genericKinds,
  ...versionedGenericKinds,
]);
