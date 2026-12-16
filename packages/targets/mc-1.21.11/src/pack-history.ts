/**
 * The pack history (ADR 0151 D5 and D15, plugin API `PackHistory`), loaded on first use through
 * `Target.loadPackHistory` so it stays out of every start-up bundle. The same file in every
 * built-in target.
 *
 * `releases` comes from `vendor/mcmeta/versions.json`, mcmeta's version list compacted to rows
 * of releases (name, data pack major and minor, resource pack major and minor, release day) and
 * cut at this target's version by `node tools/sync-mcmeta/index.ts --only versions`; never edit
 * it by hand.
 *
 * `renames` are the data pack folders Minecraft 1.21's development versions renamed, and where
 * each fact comes from:
 *
 * - The folder renames start at data pack format 45 (24w21a) and the tag folder renames at 43
 *   (24w19a): measured on mcmeta's `<version>-data` tag trees (B1241, 2026-12-10), where
 *   `24w20a` (44) still has `loot_tables`, `recipes`, `structures` and `advancements` and
 *   `24w21a` (45) has the singular names, and `24w18a` (42) still has `tags/blocks`,
 *   `tags/entity_types`, `tags/fluids`, `tags/game_events` and `tags/items` and `24w19a` (43)
 *   the singular ones. The formats are each version's `data_pack_version` in mcmeta's list.
 * - `functions`, `predicates`, `item_modifiers` and `tags/functions` are not in Minecraft's own
 *   data, so the trees cannot show them: they follow Minecraft's changelogs for 24w21a and
 *   24w19a (verify at implementation).
 *
 * `@msm/targets`' `pack-history.test.ts` checks that every new name is a folder this target has.
 */
import type { PackFolderRename, PackHistory, PackHistoryRelease } from '@msm/plugin-api';
import versions from '../vendor/mcmeta/versions.json' with { type: 'json' };

/** The first data pack format with the singular folder names (24w21a). */
const FOLDERS = { major: 45, minor: 0 } as const;
/** The first data pack format with the singular tag folder names (24w19a). */
const TAG_FOLDERS = { major: 43, minor: 0 } as const;

const RENAMES: readonly PackFolderRename[] = [
  { from: 'advancements', to: 'advancement', since: FOLDERS },
  { from: 'functions', to: 'function', since: FOLDERS },
  { from: 'item_modifiers', to: 'item_modifier', since: FOLDERS },
  { from: 'loot_tables', to: 'loot_table', since: FOLDERS },
  { from: 'predicates', to: 'predicate', since: FOLDERS },
  { from: 'recipes', to: 'recipe', since: FOLDERS },
  { from: 'structures', to: 'structure', since: FOLDERS },
  { from: 'tags/blocks', to: 'tags/block', since: TAG_FOLDERS },
  { from: 'tags/entity_types', to: 'tags/entity_type', since: TAG_FOLDERS },
  { from: 'tags/fluids', to: 'tags/fluid', since: TAG_FOLDERS },
  { from: 'tags/functions', to: 'tags/function', since: TAG_FOLDERS },
  { from: 'tags/game_events', to: 'tags/game_event', since: TAG_FOLDERS },
  { from: 'tags/items', to: 'tags/item', since: TAG_FOLDERS },
];

/** A row of `versions.json`, in the order of its `columns`. */
type Row = readonly [string, number, number, number, number, string];

function releaseOf([
  name,
  dataMajor,
  dataMinor,
  resourceMajor,
  resourceMinor,
  released,
]: Row): PackHistoryRelease {
  return {
    name,
    data: { major: dataMajor, minor: dataMinor },
    resource: { major: resourceMajor, minor: resourceMinor },
    released,
  };
}

let loaded: Promise<PackHistory> | undefined;

/** This target's pack history; every call gives the same promise. */
export function loadPackHistory(): Promise<PackHistory> {
  loaded ??= Promise.resolve({
    releases: (versions.releases as unknown as readonly Row[]).map(releaseOf),
    renames: RENAMES,
  });
  return loaded;
}
