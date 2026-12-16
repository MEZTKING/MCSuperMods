/**
 * The schema context of an older target (ADR 0158 A5, B1377b), loaded on first use. Element data
 * is always in the current formats (the plugins are version-free; the older target converts only
 * the lowered files), so the forms, Studios and checks read an older target's elements with the
 * schema and registries of the target they are converted from (`elementFormatsTarget`),
 * and its lowered files with its own, the project's ids under the folder names its game reads.
 * The session hands it its loader.
 *
 * @packageDocumentation
 */

import { elementFormatsTarget } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import type { SchemaContext } from './schema-context';

/**
 * The project ids of `ids` under the registry names a target's game reads them by (its
 * `folders.dataRenamed`, `renamed`; ADR 0158 A4): a renamed folder's registry, and its tags',
 * moved to the folder's name there.
 */
export function renamedRegistryIds(
  ids: Record<string, string[]>,
  renamed: Readonly<Record<string, string>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [registry, list] of Object.entries(ids)) {
    const [, tag = '', plain = registry] = /^(tag\/)?(.*)$/.exec(registry) ?? [];
    const name = tag + (renamed[plain] ?? plain);
    out[name] = [...(out[name] ?? []), ...list];
  }
  return out;
}

/**
 * The schema context of the older target `target`: its elements with the target among `targets`
 * they are converted from, its lowered files with its own.
 *
 * @param load - One target's context (`loadSchemaContext` with the session's platform, kinds and
 *   plugin symbols), with the project's ids read through `idsFor`.
 */
export async function olderContext(
  load: (
    target: Target,
    idsFor?: (ids: Record<string, string[]>) => Record<string, string[]>,
  ) => Promise<SchemaContext>,
  target: Target,
  targets: readonly Target[],
): Promise<SchemaContext> {
  const elementsTarget = elementFormatsTarget(target, targets);
  const renamed = target.folders.dataRenamed;
  const own = load(target, renamed && ((ids) => renamedRegistryIds(ids, renamed)));
  const [lowered, side] = await Promise.all([
    own,
    elementsTarget === target ? own : load(elementsTarget),
  ]);
  return { ...side, target, elementsTarget, lowered };
}
