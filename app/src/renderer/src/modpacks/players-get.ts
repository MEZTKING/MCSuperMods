/**
 * "What players get" (B750): the mods list of a modpack as the launcher will show it, worked out
 * from the modpack file and its members' card facts alone (no build), so it follows every change
 * at once. One row a mod file: each member found on disk (from MCSuperMods), Fabric API (named
 * "Fabric's mod library" in plain words; from Modrinth, in every Fabric pack, none in a NeoForge
 * one) and every extra Modrinth mod; sorted by name as Prism Launcher
 * sorts its Mods page. Pure; no DOM.
 *
 * @packageDocumentation
 */

import { DEFAULT_MOD_VERSION, sanitiseModId } from '@msm/exporters';
import type { TargetFacts } from '@msm/plugin-api';
import type { ModpackMemberSummary, ModpackView } from '../../../shared/platform';

/** Where a mod file comes from. */
export type PlayerModSource = 'msm' | 'modrinth';

/** One row of What players get. */
export interface PlayerModRow {
  /** The name the launcher shows. */
  readonly name: string;
  /** The version the launcher shows; `null` when only its file says it. */
  readonly version: string | null;
  readonly from: PlayerModSource;
  /** The jar's file name in `mods/` (shown under More options); `null` when not known yet. */
  readonly fileName: string | null;
}

/** The name Fabric API goes by in plain words (ADR 0130 D2); its file name shows under More options. */
export const FABRIC_API_NAME = "Fabric's mod library";

/** The words of the source column. */
export const SOURCE_WORDS: Readonly<Record<PlayerModSource, string>> = Object.freeze({
  msm: 'Made with MCSuperMods',
  modrinth: 'From Modrinth',
});

/** A version read from a Modrinth file name ("sodium-fabric-0.6.2+mc1.21.jar" gives "0.6.2+mc1.21"), or `null`. */
export function versionFromFileName(fileName: string): string | null {
  const stem = fileName.replace(/\.jar$/i, '');
  const match = /(?:^|[-_ ])v?(\d+(?:\.\d+)+[^\s-]*(?:-[a-z0-9.+]+)?)/i.exec(stem);
  return match?.[1] ?? null;
}

/**
 * The rows of What players get for `view`, with each member's card facts from `summaries` (by
 * member path; a member not read yet shows its project name and the jar's default version).
 */
export function whatPlayersGet(
  view: ModpackView,
  summaries: ReadonlyMap<string, ModpackMemberSummary>,
  target: TargetFacts | undefined,
): PlayerModRow[] {
  const rows: PlayerModRow[] = [];
  for (const member of view.members) {
    if (!member.found) continue;
    const summary = summaries.get(member.path);
    const projectName = member.name ?? member.path;
    const modId = summary?.modId ?? sanitiseModId(projectName) ?? null;
    rows.push({
      name: summary?.modName ?? projectName,
      version: summary?.modVersion ?? DEFAULT_MOD_VERSION,
      from: 'msm',
      fileName: modId === null ? null : `${modId}.jar`,
    });
  }
  // A NeoForge modpack needs nothing beside NeoForge itself (ADR 0159 D6).
  const api = view.modpack.loader === 'neoforge' ? undefined : target?.fabric;
  if (api !== undefined) {
    rows.push({
      name: FABRIC_API_NAME,
      version: api.api,
      from: 'modrinth',
      fileName: api.apiModrinth?.fileName ?? `fabric-api-${api.api}.jar`,
    });
  }
  for (const mod of view.modpack.mods) {
    rows.push({
      name: mod.title,
      version: versionFromFileName(mod.fileName),
      from: 'modrinth',
      fileName: mod.fileName,
    });
  }
  return rows.sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
      (a.fileName ?? '').localeCompare(b.fileName ?? ''),
  );
}
