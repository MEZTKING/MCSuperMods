/**
 * The data pack element templates (ADR 0020), in picker order: recipes, loot tables,
 * advancements, predicates, item modifiers, functions and function tags, other tags,
 * enchantments, then the other tier-B registries, the trades and the dispense behaviours. Every template uses only vanilla ids, ids
 * derived from the new element's own id, or the project's `root`, `tick` and `load`.
 */
import type { ElementTemplate, TargetFacts } from '@msm/plugin-api';
import { type AnyDataFolderKey, dataFolder, isVersionedDataFolder } from '../lowering/paths';
import { advancementTemplates } from './advancements';
import { dispenseTemplates } from './dispense';
import { functionTemplates } from './functions';
import { itemModifierTemplates } from './item-modifiers';
import { lootTableTemplates } from './loot-tables';
import { predicateTemplates } from './predicates';
import { recipeTemplates } from './recipes';
import { enchantmentTemplates, otherDataTemplates } from './registries';
import { tagTemplates } from './tags';
import { tradeTemplates } from './trades';

/**
 * The data folder a template's kind writes when only some targets have it (a generic kind
 * `minecraft:<registry>` or a tag of such a registry), or `undefined`.
 */
function versionedFolderOf(kind: string): AnyDataFolderKey | undefined {
  const registry = kind.replace(/^minecraft:(tag\/)?/, '') as AnyDataFolderKey;
  return isVersionedDataFolder(registry) ? registry : undefined;
}

/**
 * A template offered only where the target can take it (ADR 0149 D4, ADR 0158 A4): one whose
 * kind writes a folder only some targets have is offered where the target's game reads that
 * folder, on top of its own `supports`.
 */
function offeredWhereTheFolderIs(template: ElementTemplate): ElementTemplate {
  const folder = versionedFolderOf(template.kind);
  if (folder === undefined) return template;
  const own = template.supports;
  return {
    ...template,
    supports: (target: TargetFacts) =>
      dataFolder(target, folder) !== undefined && (own?.(target) ?? true),
  };
}

const ALL_TEMPLATES: readonly ElementTemplate[] = [
  ...recipeTemplates,
  ...lootTableTemplates,
  ...advancementTemplates,
  ...predicateTemplates,
  ...itemModifierTemplates,
  ...functionTemplates,
  ...tagTemplates,
  ...enchantmentTemplates,
  ...otherDataTemplates,
  ...tradeTemplates,
  ...dispenseTemplates,
];

export const dataPackTemplates: readonly ElementTemplate[] = Object.freeze(
  ALL_TEMPLATES.map(offeredWhereTheFolderIs),
);
