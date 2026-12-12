/**
 * A brought-in modpack's kept files in the Modpack Studio (ADR 0151 R3; B1343): the card
 * **Kept as they are** counts them by side, lists them and shows one file's text or picture
 * (its live view); the resource and data packs among them get **Bring this in**, which opens
 * Bring in a pack or mod on the kept copy, and once that new mod is open the Studio offers to
 * make it a member of the modpack in place of the kept pack ({@link PendingMember}).
 *
 * Pure but for the pending member, which is this module's own state: it outlives the Studio
 * while Bring in a pack or mod runs and opens the new mod.
 *
 * @packageDocumentation
 */

import type { ModpackKeptFile, ModpackSide } from '@msm/core';

/** The most kept files the card lists by name; the rest are counted. */
export const KEPT_LISTED_MAX = 40;
/** The most characters of a kept text file shown. */
export const KEPT_TEXT_MAX = 4000;

/** A resource or data pack among a modpack's kept files. */
export interface KeptPack {
  /** Its name: the zip's or the folder's. */
  name: string;
  /** Its place in the game folder: the zip, or the folder. */
  path: string;
  side: ModpackSide;
  /** Whether it is one zip rather than a folder of files. */
  archive: boolean;
  /** The kept files that make it up. */
  files: ModpackKeptFile[];
}

/** The pack folders of a game folder, by their path's start. */
const PACK_PLACES: readonly RegExp[] = [
  /^(resourcepacks\/[^/]+)(\/.*)?$/,
  /^(datapacks\/[^/]+)(\/.*)?$/,
  /^(saves\/[^/]+\/datapacks\/[^/]+)(\/.*)?$/,
];

/**
 * The resource and data packs among kept files: a zip in `resourcepacks/`, `datapacks/` or a
 * world's `datapacks/`, or a folder there holding `pack.mcmeta`.
 */
export function keptPacks(kept: readonly ModpackKeptFile[]): KeptPack[] {
  const packs = new Map<string, KeptPack>();
  for (const file of kept) {
    for (const place of PACK_PLACES) {
      const match = place.exec(file.path);
      if (match === null) continue;
      const path = match[1] ?? '';
      const archive = match[2] === undefined;
      if (archive && !/\.zip$/i.test(path)) break;
      const key = `${file.side}\n${path}`;
      const pack = packs.get(key) ?? {
        name: path.slice(path.lastIndexOf('/') + 1),
        path,
        side: file.side,
        archive,
        files: [],
      };
      pack.files.push(file);
      packs.set(key, pack);
      break;
    }
  }
  return [...packs.values()].filter(
    (pack) => pack.archive || pack.files.some((file) => file.path === `${pack.path}/pack.mcmeta`),
  );
}

/** How a kept file is shown: as text, as a picture, or only named. */
export type KeptLook = 'text' | 'picture' | 'none';

/** How a kept file is shown, from its name. */
export function keptLookOf(path: string): KeptLook {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  if (/\.png$/.test(name)) return 'picture';
  if (
    /\.(txt|json|json5|toml|cfg|conf|properties|yml|yaml|ini|mcmeta|mcfunction|lang|md|snbt|js|zs)$/.test(
      name,
    ) ||
    name === 'options.txt'
  ) {
    return 'text';
  }
  return 'none';
}

/** A kept file's text, cut at {@link KEPT_TEXT_MAX} characters. */
export function keptText(data: Uint8Array): { text: string; cut: boolean } {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(data);
  return text.length > KEPT_TEXT_MAX
    ? { text: text.slice(0, KEPT_TEXT_MAX), cut: true }
    : { text, cut: false };
}

/** The card's count line, in words. */
export function keptCountWords(kept: readonly ModpackKeptFile[]): string {
  const by: Record<ModpackSide, number> = { both: 0, client: 0, server: 0 };
  for (const file of kept) by[file.side] += 1;
  const parts = [
    by.both > 0 ? `${by.both} for both` : '',
    by.client > 0 ? `${by.client} for players’ games only` : '',
    by.server > 0 ? `${by.server} for the server only` : '',
  ].filter((part) => part !== '');
  const total = kept.length === 1 ? '1 file' : `${kept.length.toLocaleString('en-GB')} files`;
  return `${total} kept as they are: ${parts.join(', ')}.`;
}

/** Where a kept file or pack is on disk: `<root>/kept/<side>/<path>`, with the root's separator. */
export function keptDiskPath(root: string, side: ModpackSide, path: string): string {
  const sep = root.includes('\\') && !root.includes('/') ? '\\' : '/';
  const base = root.endsWith(sep) ? root.slice(0, -1) : root;
  return [base, 'kept', side, ...path.split('/')].join(sep);
}

/** A pack brought in from a modpack's kept files, waiting to become one of its members. */
export interface PendingMember {
  /** The modpack folder. */
  modpackRoot: string;
  /** The pack, by its place and side. */
  pack: Pick<KeptPack, 'name' | 'path' | 'side'>;
  /** The mod open when **Bring this in** was pressed (a new one opens once it is in). */
  since: string | null;
}

let pending: PendingMember | null = null;

/** Remembers the pack **Bring this in** opened. */
export function setPendingMember(member: PendingMember | null): void {
  pending = member;
}

/**
 * The pack waiting for the open mod `current` of modpack `root`: only once another mod than the
 * one open at the press is open.
 */
export function pendingMemberFor(root: string, current: string | null): PendingMember | null {
  if (pending === null || pending.modpackRoot !== root) return null;
  if (current === null || current === pending.since) return null;
  return pending;
}

/** The kept files left once a pack became a member: every file of it goes. */
export function keptWithout(
  kept: readonly ModpackKeptFile[],
  pack: Pick<KeptPack, 'path' | 'side'>,
): ModpackKeptFile[] {
  return kept.filter(
    (file) =>
      file.side !== pack.side ||
      (file.path !== pack.path && !file.path.startsWith(`${pack.path}/`)),
  );
}
