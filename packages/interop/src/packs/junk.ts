/**
 * Junk an archiver or a file browser leaves in a pack (ADR 0151 D2): left out of what comes in
 * and listed under Left out.
 *
 * @packageDocumentation
 */

/** Folders whose whole tree is junk: macOS's resource fork copies. */
export const JUNK_FOLDERS: readonly string[] = Object.freeze(['__MACOSX']);

/** File names that are junk wherever they are (compared without case). */
export const JUNK_FILES: readonly string[] = Object.freeze([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
]);

/** Whether a path inside a pack is junk. */
export function isJunkPath(path: string): boolean {
  const parts = path.split('/');
  const name = (parts[parts.length - 1] ?? '').toLowerCase();
  if (JUNK_FILES.includes(name)) return true;
  return parts.slice(0, -1).some((part) => JUNK_FOLDERS.includes(part));
}

/** Splits paths into those that come in and the junk left out, each in the order given. */
export function splitJunk<T extends { path: string }>(
  entries: Iterable<T>,
): { kept: T[]; junk: T[] } {
  const kept: T[] = [];
  const junk: T[] = [];
  for (const entry of entries) (isJunkPath(entry.path) ? junk : kept).push(entry);
  return { kept, junk };
}
