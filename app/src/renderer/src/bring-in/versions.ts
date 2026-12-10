/**
 * Which Minecraft a brought-in pack is for, and which of MSM's versions it comes in on (ADR 0151
 * D5): the formats the pack's `pack.mcmeta` says (B1238's `PackMeta`: `pack_format`,
 * `supported_formats`, `min_format` and `max_format`, and its overlays' formats) against each
 * target's `packFormats` and the target's **pack history** (B1241, `Target.loadPackHistory`),
 * which names the versions in words and holds the data pack folder renames of 1.21. No version
 * or format is written here: every one comes from the targets' facts (check-deps holds it).
 * Pure.
 *
 * @packageDocumentation
 */

import { compareFormats, formatInRange, type PackFormatRange, type PackMeta } from '@msm/interop';
import type { PackFolderRename, PackFormat, PackHistory, TargetFacts } from '@msm/plugin-api';

/** Which pack format a pack's numbers are in: the data pack's or the resource pack's. */
export type FormatLayer = 'data' | 'resource';

/**
 * The format numbering a pack's `pack.mcmeta` uses: the resource pack's for a pack with assets
 * and no data, else the data pack's (a pack with both writes the data pack's, as the census
 * found and the game reads it for the data pack).
 */
export function formatLayerOf(hasData: boolean, hasAssets: boolean): FormatLayer {
  return hasAssets && !hasData ? 'resource' : 'data';
}

/** Why the pack comes in on the version it does. */
export type TargetChoiceWhy =
  /** Its formats (or an overlay's) cover the version: the newest covered. */
  | 'covers'
  /** It is for an older Minecraft than every version MSM knows: the default, folders renamed. */
  | 'older'
  /** It is for a newer Minecraft than MSM knows: the newest MSM knows. */
  | 'newer'
  /** It says no format: the default. */
  | 'no-format';

/** The versions a pack says it is for, named from the pack history. */
export interface MadeFor {
  /** The oldest release whose format the pack's range holds. */
  readonly oldest: string;
  /** The newest such release. */
  readonly newest: string;
  /** The range goes past the newest release the history knows. */
  readonly andNewer: boolean;
}

/** The version a pack comes in on (D5). */
export interface TargetChoice {
  readonly targetId: string;
  readonly mcVersion: string;
  readonly why: TargetChoiceWhy;
  /** Every target the pack's formats (or one overlay's) cover, newest first. */
  readonly covered: readonly string[];
  /** The versions the pack says, in words, or `null` when it says none the history names. */
  readonly madeFor: MadeFor | null;
  /** Whether the older data pack folder names are renamed for the chosen version. */
  readonly renames: boolean;
  /** The open mod's version, newer than the chosen one: offer **Move to Minecraft …** after. */
  readonly moveTo?: { readonly targetId: string; readonly mcVersion: string };
  /** Online, the pack is listed for this version, which its own formats do not cover. */
  readonly listedFor?: string;
}

/** Input of {@link chooseTarget}. */
export interface ChooseTargetInput {
  readonly meta: PackMeta | null;
  readonly layer: FormatLayer;
  /** MSM's targets, in any order. */
  readonly targets: readonly TargetFacts[];
  /** The version a pack that says nothing, or something older, comes in on. */
  readonly defaultTargetId: string;
  /** The newest target's pack history, or `null` when it could not be loaded. */
  readonly history: PackHistory | null;
  /** The open mod's target, for **Add to my open mod** (D5's Move). */
  readonly openModTargetId?: string;
  /** The Minecraft version a site lists the pack for (Modrinth's), for the review's note (C5). */
  readonly listedFor?: string;
}

/** The format of `target` in `layer`. */
export function formatOf(target: TargetFacts, layer: FormatLayer): PackFormat {
  return layer === 'data' ? target.packFormats.data : target.packFormats.resource;
}

/** Whether `format` is covered by the pack's own range or one of its overlays'. */
function covers(meta: PackMeta, format: PackFormat): boolean {
  if (meta.range !== null && formatInRange(format, meta.range)) return true;
  return meta.overlays.some(
    (overlay) => overlay.formats !== null && formatInRange(format, overlay.formats),
  );
}

/**
 * The versions of `history` whose format in `layer` lies in `range`, oldest and newest; a range
 * reaching past the newest release says so. `null` when no release lies in it.
 */
export function madeForOf(
  range: PackFormatRange,
  layer: FormatLayer,
  history: PackHistory | null,
): MadeFor | null {
  if (history === null || history.releases.length === 0) return null;
  const inRange = history.releases.filter((release) =>
    formatInRange(layer === 'data' ? release.data : release.resource, range),
  );
  if (inRange.length === 0) return null;
  const newestKnown = history.releases[0] as (typeof history.releases)[number];
  const newestFormat = layer === 'data' ? newestKnown.data : newestKnown.resource;
  return {
    oldest: (inRange[inRange.length - 1] as (typeof inRange)[number]).name,
    newest: (inRange[0] as (typeof inRange)[number]).name,
    andNewer: compareFormats(range.max, newestFormat) > 0,
  };
}

/** The versions in words: `Minecraft 1.20.1`, `Minecraft 1.20 to 1.20.1`, `Minecraft 1.20 and newer`. */
export function madeForWords(made: MadeFor): string {
  if (made.andNewer) return `Minecraft ${made.oldest} and newer`;
  return made.oldest === made.newest
    ? `Minecraft ${made.oldest}`
    : `Minecraft ${made.oldest} to ${made.newest}`;
}

/** D5: the version a pack comes in on, and what to tell the user about it. */
export function chooseTarget(input: ChooseTargetInput): TargetChoice {
  const { meta, layer, history } = input;
  const ordered = [...input.targets].sort((a, b) =>
    compareFormats(formatOf(b, layer), formatOf(a, layer)),
  );
  const fallback =
    ordered.find((target) => target.id === input.defaultTargetId) ?? (ordered[0] as TargetFacts);
  const covered =
    meta === null ? [] : ordered.filter((target) => covers(meta, formatOf(target, layer)));
  const range = meta?.range ?? null;
  const madeFor = range === null ? null : madeForOf(range, layer, history);
  let chosen: TargetFacts;
  let why: TargetChoiceWhy;
  if (covered.length > 0) {
    chosen = covered[0] as TargetFacts;
    why = 'covers';
  } else if (range === null) {
    chosen = fallback;
    why = 'no-format';
  } else if (
    ordered.length > 0 &&
    compareFormats(range.min, formatOf(ordered[0] as TargetFacts, layer)) > 0
  ) {
    chosen = ordered[0] as TargetFacts;
    why = 'newer';
  } else {
    chosen = fallback;
    why = 'older';
  }
  const open = ordered.find((target) => target.id === input.openModTargetId);
  const moveTo =
    open !== undefined &&
    open.id !== chosen.id &&
    compareFormats(formatOf(open, layer), formatOf(chosen, layer)) > 0
      ? { targetId: open.id, mcVersion: open.mcVersion }
      : undefined;
  const listed = ordered.find((target) => target.mcVersion === input.listedFor);
  const listedFor =
    listed !== undefined && !covered.includes(listed) ? listed.mcVersion : undefined;
  return {
    targetId: chosen.id,
    mcVersion: chosen.mcVersion,
    why,
    covered: covered.map((target) => target.id),
    madeFor,
    renames: layer === 'data',
    ...(moveTo === undefined ? {} : { moveTo }),
    ...(listedFor === undefined ? {} : { listedFor }),
  };
}

/**
 * A data pack path in an older folder renamed for the chosen version (D5): `data/<ns>/<from>/…`
 * to `data/<ns>/<to>/…` for a rename the target reads (`since` at or below its data format) and
 * the pack predates (its oldest format below `since`, or no format said). `null` when no rename
 * applies.
 */
export function renamedPath(
  path: string,
  renames: readonly PackFolderRename[],
  packFormat: PackFormat | null,
  targetFormat: PackFormat,
): string | null {
  const match = /^data\/([^/]+)\/(.+)$/.exec(path);
  if (match === null) return null;
  const namespace = match[1] as string;
  const rest = match[2] as string;
  let best: PackFolderRename | null = null;
  for (const rename of renames) {
    if (!rest.startsWith(`${rename.from}/`)) continue;
    if (compareFormats(rename.since, targetFormat) > 0) continue;
    if (packFormat !== null && compareFormats(packFormat, rename.since) >= 0) continue;
    if (best === null || rename.from.length > best.from.length) best = rename;
  }
  if (best === null) return null;
  return `data/${namespace}/${best.to}/${rest.slice(best.from.length + 1)}`;
}
