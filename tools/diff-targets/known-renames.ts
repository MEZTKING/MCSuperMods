/**
 * Renames Mojang made that the candidate finder cannot see (ADR 0136 F9): a member renamed
 * across namespaces, split into several or merged into one that was already there. The only
 * ones known are the command argument types of the nested command report (`26.4-snapshot-8`
 * on), read from the tables of `sync-mcmeta`'s command report adapter (B831), so the differ and
 * the adapter cannot disagree:
 *
 * - renamed: `brigadier:bool`, `double`, `float`, `integer`, `long` to the bare names
 *   (`LEGACY_PARSER_OF`);
 * - split: `brigadier:string` into `word`, `quoted_string` and `greedy_string`
 *   (`LEGACY_STRING_TYPE_OF`);
 * - merged: `resource_key` into `resource` and `resource_or_tag_key` into `resource_or_tag`
 *   ({@link MERGED_KEY_TYPES}; the adapter's table says the merge cannot be undone from the
 *   report and leaves those two alone).
 *
 * A known rename turns its `member-removed` change into `member-renamed` with handling `none`
 * (no project holds an argument type id: MSM's command kind maps its own names through the
 * target's facts) and a candidate of its kind; it is applied only when the older registry had
 * the member and the newer one has every new name. The commands whose arguments changed only by
 * the merge are folded into one change by `commands.ts`.
 *
 * @packageDocumentation
 */

import { LEGACY_PARSER_OF, LEGACY_STRING_TYPE_OF } from '../sync-mcmeta/commands.ts';
import { changeId, round2, sortedStrings } from './change.ts';
import { nameScore } from './names.ts';
import type { Registries, RegistryDiff } from './registries.ts';
import type { TargetChange } from './types.ts';

/**
 * The key argument types Mojang merged into the general ones (the adapter's table, last row:
 * "Mojang merged `resource_key` and `resource_or_tag_key` into them").
 */
export const MERGED_KEY_TYPES: Readonly<Record<string, string>> = Object.freeze({
  'minecraft:resource_key': 'minecraft:resource',
  'minecraft:resource_or_tag_key': 'minecraft:resource_or_tag',
});

/** One rename the differ knows from a table. */
export interface KnownRename {
  /** The registry (no namespace), as in `registries.json`. */
  registry: string;
  /** The older member, as in `registries.json` (`brigadier:bool`, `resource_key`). */
  from: string;
  /** The newer member or members, sorted. */
  to: string[];
  kind: 'rename' | 'split' | 'merge';
  /** Why the differ knows it, in words for the draft. */
  reason: string;
}

/** A registry member as `registries.json` writes it: `minecraft:` left out, other namespaces kept. */
const member = (id: string): string => id.replace(/^minecraft:/, '');

const ARGUMENT_TYPES = 'command_argument_type';
const ADAPTER = "the command report adapter's tables (`tools/sync-mcmeta/commands.ts`, B831)";

/** Every rename the differ knows, from the adapter's tables. */
export function knownRenames(): KnownRename[] {
  const out: KnownRename[] = [];
  for (const [nested, legacy] of Object.entries(LEGACY_PARSER_OF)) {
    out.push({
      registry: ARGUMENT_TYPES,
      from: member(legacy),
      to: [member(nested)],
      kind: 'rename',
      reason: `renamed across namespaces, by ${ADAPTER}`,
    });
  }
  const strings = sortedStrings(Object.keys(LEGACY_STRING_TYPE_OF).map(member));
  if (strings.length > 0) {
    out.push({
      registry: ARGUMENT_TYPES,
      from: 'brigadier:string',
      to: strings,
      kind: 'split',
      reason: `split by its \`type\` property (${Object.entries(LEGACY_STRING_TYPE_OF)
        .map(([nested, type]) => `${type} as ${member(nested)}`)
        .join(', ')}), by ${ADAPTER}`,
    });
  }
  for (const [key, general] of Object.entries(MERGED_KEY_TYPES)) {
    out.push({
      registry: ARGUMENT_TYPES,
      from: member(key),
      to: [member(general)],
      kind: 'merge',
      reason: `merged into ${member(general)}, which was already there, by ${ADAPTER}`,
    });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/**
 * Turns the removed members a known rename explains into `member-renamed` changes, in place.
 *
 * @returns The renames applied, each with the id of its change.
 */
export function applyKnownRenames(
  changes: TargetChange[],
  registries: RegistryDiff,
  after: Registries,
  known: readonly KnownRename[] = knownRenames(),
): (KnownRename & { id: string })[] {
  const byId = new Map(changes.map((c) => [c.id, c]));
  const applied: (KnownRename & { id: string })[] = [];
  for (const rename of known) {
    const entry = registries.members.get(rename.registry);
    if (entry === undefined || !entry.removed.includes(rename.from)) continue;
    // Every new name is in the newer registry (a merge's was there before, too).
    const present = new Set(after[entry.pair.to] ?? []);
    if (!rename.to.every((to) => present.has(to))) continue;
    const id = changeId('ids', `${rename.registry}/${rename.from}`);
    const change = byId.get(id);
    if (change === undefined || change.what !== 'member-removed') continue;
    const first = rename.to[0] as string;
    change.what = 'member-renamed';
    change.to = rename.to.length === 1 ? first : [...rename.to];
    change.handling = 'none';
    change.candidate = {
      kind: rename.kind,
      to: first,
      name: round2(nameScore(rename.from, first)),
      shape: 'none',
    };
    applied.push({ ...rename, id });
  }
  return applied;
}
