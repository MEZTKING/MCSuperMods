/**
 * The schema and registry indexes of the tests on a target that reads some data folders under
 * older names (`folders.dataRenamed`, ADR 0158 A4). The renames of every built-in target are
 * merged: on a target without them the older names hold no ids, so the indexes are unchanged.
 */
import type { TargetFacts } from '@msm/plugin-api';
import { createRegistryIndex, type RegistryIndex } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';

type Ids = Readonly<Record<string, readonly string[]>>;

const RENAMED: Readonly<Record<string, string>> = Object.assign(
  {},
  ...builtInTargets.map((bundle) => bundle.target.folders.dataRenamed ?? {}),
);

/**
 * Registry ids with the registries of renamed folders found under both names: an older target's
 * own schema names its features `worldgen/configured_feature` and their types `worldgen/feature`;
 * MSM's schemas and a project name the features by the current `worldgen/feature`, and the
 * types are the current `worldgen/feature_type`. An id in neither list is still unknown.
 */
export function registriesOn(ids: Ids): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, list] of Object.entries(ids)) out[name] = [...list];
  for (const [from, to] of Object.entries(RENAMED)) {
    const tags = from.startsWith('tags/');
    const [current, older] = tags
      ? [`tag/${from.slice('tags/'.length)}`, `tag/${to.slice('tags/'.length)}`]
      : [from, to];
    const olderIds = ids[older] ?? [];
    const currentIds = ids[current] ?? [];
    if (olderIds.length === 0 && currentIds.length === 0) continue;
    if (!tags && ids[`${current}_type`] === undefined) out[`${current}_type`] = [...currentIds];
    const both = [...new Set([...currentIds, ...olderIds])];
    out[current] = both;
    out[older] = [...both];
  }
  return out;
}

/** `createRegistryIndex` over {@link registriesOn}'s vanilla and project ids. */
export function registryIndexOn(input: { vanilla: Ids; project?: Ids }): RegistryIndex {
  return createRegistryIndex({
    vanilla: registriesOn(input.vanilla),
    ...(input.project !== undefined && { project: registriesOn(input.project) }),
  });
}

/** The schema index option naming a target's renamed folders, if it has any. */
export const renamedOf = (
  target: TargetFacts,
): { dataRenamed?: Readonly<Record<string, string>> } =>
  target.folders.dataRenamed === undefined ? {} : { dataRenamed: target.folders.dataRenamed };
