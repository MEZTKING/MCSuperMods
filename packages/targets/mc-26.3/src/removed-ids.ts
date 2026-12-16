/**
 * The removed-id tables of this target's move up from `mc-1.21.11` (ADR 0136 D3, ADR 0158 A6), as
 * a view of its change set once `loadChanges` has read it: registry members 1.21.11 has and this
 * version does not, the ids another registry still has, and the confirmed renames (none). Ids
 * carry no namespace, as in `registries.json`; consumers add `minecraft:`.
 *
 * Left out of what a move looks for: the changes handled `none`, which say no project holds the
 * id (the members of type registries only the game's codecs name, `changes/curated.ts`). No
 * registry is looked past as moved: between these two versions a moved registry is a new name,
 * not the same members (configured features moved to `worldgen/feature`, whose 1.21.11 members
 * were feature types), so the removed members of each are still looked for, under the registry
 * 1.21.11 named.
 */

import type { TargetChangeSet } from '@msm/plugin-api';
import { idTablesFromChangeSet, type RemovedIdTables } from '@msm/target-migrate';

/**
 * The removed members of `set` no move looks for: each `ids` change handled `none`, sorted.
 *
 * @param set - This target's merged change set.
 */
export function idsNoProjectHolds(set: TargetChangeSet): string[] {
  return set.changes
    .filter(
      (change) =>
        change.area === 'ids' &&
        (change.what === 'member-removed' || change.what === 'member-renamed') &&
        change.handling === 'none',
    )
    .map((change) => change.id)
    .sort();
}

/**
 * The tables a move up from `mc-1.21.11` reads, from this target's merged change set. A removed
 * member still registered elsewhere (a configured feature whose placed feature of the same name
 * remains) is looked for only under a `type` key, as the engine does for every target: a biome's
 * list of placed features names it too, and the walk cannot tell the two apart.
 *
 * @param set - This target's merged change set.
 * @returns The removed ids by registry, the moved registries (none looked past), the ids still
 *   registered elsewhere and the confirmed renames.
 */
export function removedIdTables(set: TargetChangeSet): RemovedIdTables {
  const skipped = new Set(idsNoProjectHolds(set));
  return idTablesFromChangeSet({
    ...set,
    changes: set.changes.filter(
      (change) => !skipped.has(change.id) && change.what !== 'registry-moved',
    ),
  });
}
