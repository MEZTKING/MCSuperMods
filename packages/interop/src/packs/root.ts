/**
 * Where the pack starts inside what was opened (ADR 0151 D2): the archive's top, or the one
 * folder at its top that holds the pack (a zip of a pack's folder is common). Junk beside that
 * folder (`__MACOSX/`) does not count against it being the only one.
 *
 * @packageDocumentation
 */

import type { PackEntry } from './archive';
import { isJunkPath } from './junk';

/**
 * Files whose presence marks a pack's or mod's top: a pack, a mod of each loader, a modpack, a
 * Bedrock pack and a world (so `identifyPack` can name one inside a folder too).
 */
export const PACK_ROOT_FILES: readonly string[] = Object.freeze([
  'pack.mcmeta',
  'fabric.mod.json',
  'quilt.mod.json',
  'modrinth.index.json',
  'manifest.json',
  'level.dat',
]);

/** A folder whose presence marks a jar's top. */
export const PACK_ROOT_FOLDER = 'META-INF/';

/** The pack's root and its files relative to it. */
export interface PackRoot {
  /** The folder the pack is in, ending in `/`, or `''` for the top. */
  prefix: string;
  /** The files below the root, paths relative to it, junk left out. */
  entries: PackEntry[];
  /** Junk anywhere (with its full path), left out and listed. */
  junk: PackEntry[];
  /** Files beside the root folder, outside the pack (left out, listed). */
  outside: PackEntry[];
}

function marksRoot(paths: ReadonlySet<string>, prefix: string): boolean {
  if (PACK_ROOT_FILES.some((name) => paths.has(`${prefix}${name}`))) return true;
  const folder = `${prefix}${PACK_ROOT_FOLDER}`;
  for (const path of paths) if (path.startsWith(folder)) return true;
  return false;
}

/** The root's prefix among the given paths: `''`, or `<folder>/`. */
export function findPackRootPrefix(paths: Iterable<string>): string {
  const real = new Set<string>();
  for (const path of paths) if (!isJunkPath(path)) real.add(path);
  if (marksRoot(real, '')) return '';
  let only: string | null = null;
  for (const path of real) {
    const slash = path.indexOf('/');
    if (slash === -1) return ''; // A file at the top: the top is the root.
    const top = path.slice(0, slash + 1);
    if (only === null) only = top;
    else if (only !== top) return '';
  }
  return only !== null && marksRoot(real, only) ? only : '';
}

/** Finds the pack's root among a listing's entries and gives their paths relative to it. */
export function findPackRoot(entries: readonly PackEntry[]): PackRoot {
  const prefix = findPackRootPrefix(entries.map((entry) => entry.path));
  const inside: PackEntry[] = [];
  const junk: PackEntry[] = [];
  const outside: PackEntry[] = [];
  for (const entry of entries) {
    if (isJunkPath(entry.path)) junk.push(entry);
    else if (entry.path.startsWith(prefix)) {
      inside.push({ ...entry, path: entry.path.slice(prefix.length) });
    } else outside.push(entry);
  }
  return { prefix, entries: inside, junk, outside };
}
