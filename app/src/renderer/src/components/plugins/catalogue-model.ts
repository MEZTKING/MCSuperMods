/**
 * What Get more and Settings > Plugins work out from the catalogue's checked index (main's
 * `plugin-catalogue.ts`, B858) and the plugins installed (ADR 0137 D9): a card per listed
 * plugin with the version offered, the updates ready, the changes since the installed version,
 * and the plugins a mod names that are missing. A version that is recalled, needs a newer
 * MCSuperMods, or that the catalogue's re-check found not working with the newest release (its
 * `checked` mark, ADR 0161 D9; main refuses it too) is never offered.
 *
 * Pure; imported only by lazy chunks.
 *
 * @packageDocumentation
 */

import type {
  CatalogueIndex,
  CataloguePlugin,
  CatalogueVersion,
  InstalledPlugin,
  PluginsOverview,
} from '../../../../shared/platform';
import { apiVersionProblem } from '../../plugins/manifest';
import { projectPlugins } from '../../session/project-plugins';

/** Whether this MCSuperMods' plugin API satisfies a range. */
export type ApiCheck = (range: string) => boolean;

/** This MCSuperMods' own check (core's semver rule, as plugins are started with). */
export const appApiCheck: ApiCheck = (range) =>
  apiVersionProblem({ id: 'catalogue.version', apiVersion: range }) === null;

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Compares two versions: negative when `a` is older (a pre-release is older than its release). */
export function compareVersions(a: string, b: string): number {
  const ma = SEMVER.exec(a);
  const mb = SEMVER.exec(b);
  if (ma === null || mb === null) return a < b ? -1 : a > b ? 1 : 0;
  for (let part = 1; part <= 3; part += 1) {
    const diff = Number(ma[part]) - Number(mb[part]);
    if (diff !== 0) return diff;
  }
  const pa = ma[4];
  const pb = mb[4];
  if (pa === undefined || pb === undefined) return pa === pb ? 0 : pa === undefined ? 1 : -1;
  return pa < pb ? -1 : pa > pb ? 1 : 0;
}

/**
 * The MCSuperMods version a listed version does not work with, by the catalogue's re-check, or
 * `null`. The mark holds for every MCSuperMods: the re-check runs against the newest release.
 */
export function notWorkingWith(version: CatalogueVersion): string | null {
  return version.checked?.works === false ? version.checked.msm : null;
}

/** The words of such a version (main's `doesNotWorkWords` says the same). */
export function doesNotWorkWords(msm: string): string {
  return `Does not work with MCSuperMods ${msm} yet.`;
}

/** The recall of a version, if the index lists one. */
export function recallOf(index: CatalogueIndex, id: string, version: string) {
  return index.recalled.find(
    (line) => line.id === id && (line.version === '*' || line.version === version),
  );
}

/**
 * Where a listed plugin stands: `add` (offered), `added` (the newest offered is installed),
 * `update` (an installed older version), `needs-newer` (no version works with this MCSuperMods),
 * `does-not-work` (the newest is marked by the re-check and no other is offered), `recalled`
 * (every version is recalled).
 */
export type CatalogueCardState =
  | 'add'
  | 'added'
  | 'update'
  | 'needs-newer'
  | 'does-not-work'
  | 'recalled';

/** One plugin of Get more. */
export interface CatalogueCard {
  plugin: CataloguePlugin;
  /** The newest version offered, or `null`. */
  offered: CatalogueVersion | null;
  /** The newest version that is not recalled, offered or not. */
  newest: CatalogueVersion | null;
  /** The plugin as installed, or `null`. */
  installed: InstalledPlugin | null;
  state: CatalogueCardState;
  /** The MCSuperMods version the newest version does not work with, or `null`. */
  notWorking: string | null;
}

/** The installed version of a plugin, `null` when it has no usable manifest. */
export function installedVersion(installed: InstalledPlugin | null): string | null {
  return installed?.manifest?.version ?? null;
}

/** The newest version of a plugin that is offered (not recalled, works with this app). */
export function offeredVersion(
  index: CatalogueIndex,
  plugin: CataloguePlugin,
  apiOk: ApiCheck = appApiCheck,
): CatalogueVersion | null {
  const sorted = [...plugin.versions].sort((a, b) => compareVersions(b.version, a.version));
  return (
    sorted.find(
      (version) =>
        recallOf(index, plugin.id, version.version) === undefined &&
        apiOk(version.api) &&
        notWorkingWith(version) === null,
    ) ?? null
  );
}

/** The cards of Get more, in the index's order. */
export function catalogueCards(
  index: CatalogueIndex,
  overview: PluginsOverview | null,
  apiOk: ApiCheck = appApiCheck,
): CatalogueCard[] {
  return index.plugins.map((plugin) => {
    const sorted = [...plugin.versions].sort((a, b) => compareVersions(b.version, a.version));
    const newest =
      sorted.find((version) => recallOf(index, plugin.id, version.version) === undefined) ?? null;
    const offered = offeredVersion(index, plugin, apiOk);
    const installed = overview?.plugins.find((entry) => entry.id === plugin.id) ?? null;
    const have = installedVersion(installed);
    const notWorking = newest === null ? null : notWorkingWith(newest);
    let state: CatalogueCardState;
    if (newest === null) state = 'recalled';
    else if (offered === null) {
      state = have !== null ? 'added' : notWorking !== null ? 'does-not-work' : 'needs-newer';
    } else if (installed === null) state = 'add';
    else if (have !== null && compareVersions(offered.version, have) > 0) state = 'update';
    else state = 'added';
    return { plugin, offered, newest, installed, state, notWorking };
  });
}

/** An update ready for an installed plugin (ADR 0137 D9: never installed by itself). */
export interface UpdateReady {
  id: string;
  name: string;
  /** The installed version. */
  from: string;
  /** The version offered. */
  to: CatalogueVersion;
  /** Every listed version after `from` up to `to`, newest first: their changelogs. */
  changes: CatalogueVersion[];
}

/**
 * The updates ready: installed plugins (from a package, not a folder copied by hand) whose
 * catalogue entry offers a newer version.
 */
export function updatesReady(
  index: CatalogueIndex | null,
  overview: PluginsOverview | null,
  apiOk: ApiCheck = appApiCheck,
): UpdateReady[] {
  if (index === null || overview === null) return [];
  const out: UpdateReady[] = [];
  for (const card of catalogueCards(index, overview, apiOk)) {
    const from = installedVersion(card.installed);
    if (card.state !== 'update' || card.offered === null || from === null) continue;
    if (card.installed?.source === 'folder') continue;
    out.push({
      id: card.plugin.id,
      name: card.plugin.name,
      from,
      to: card.offered,
      changes: changesBetween(card.plugin, from, card.offered.version),
    });
  }
  return out;
}

/** The listed versions after `from` up to and with `to`, newest first. */
export function changesBetween(
  plugin: CataloguePlugin,
  from: string,
  to: string,
): CatalogueVersion[] {
  return plugin.versions
    .filter(
      (version) =>
        compareVersions(version.version, from) > 0 && compareVersions(version.version, to) <= 0,
    )
    .sort((a, b) => compareVersions(b.version, a.version));
}

/** A plugin a mod names that is not installed. */
export interface MissingPlugin {
  id: string;
  /** Its name from the catalogue, else its id. */
  name: string;
  /** Whether the kept index lists it. */
  listed: boolean;
}

/**
 * The third-party plugins a mod's `plugins` list names that are not installed (the app's own,
 * `msm.*`, never count). One that is installed but off is not missing.
 */
export function missingPlugins(
  list: readonly string[],
  overview: PluginsOverview | null,
  index: CatalogueIndex | null,
): MissingPlugin[] {
  const installed = new Set((overview?.plugins ?? []).map((plugin) => plugin.id));
  return projectPlugins(list)
    .filter((entry) => !/^(?:msm|minecraft)(?:\.|$)/.test(entry.id) && !installed.has(entry.id))
    .map((entry) => {
      const plugin = index?.plugins.find((other) => other.id === entry.id);
      return { id: entry.id, name: plugin?.name ?? entry.id, listed: plugin !== undefined };
    });
}
