/**
 * The mod's own files, the only files that travel (ADR 0162 D4): ADR 0153's `inPoint`,
 * `msm.project.json`, every file under `content/` and every file under `assets/`. Never `.msm/`
 * (history, undo, trash, upgrades), `original/` (brought-in originals whose licences may not
 * allow sharing), `kept/` or anything else, and never a name starting with a dot.
 *
 * @packageDocumentation
 */

import { assetOfPath, inPoint } from '../history/paths';
import { TOGETHER_LIMITS } from './limits';
import type { FileEntry } from './messages';

/** Whether a project-relative path is one of the mod's own files, which may travel. */
export function isSharedFile(path: string): boolean {
  return inPoint(path);
}

/** The mod's own files among `paths`, sorted, each once. */
export function sharedFiles(paths: Iterable<string>): string[] {
  return [...new Set([...paths].filter(isSharedFile))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The project-relative path of an asset's bytes: `assets/<ns>/<path>`. */
export function assetFilePath(ns: string, path: string): string {
  const file = `assets/${ns}/${path}`;
  if (assetOfPath(file) === undefined) {
    throw new Error(`Not an asset of the mod: ${JSON.stringify(file)}.`);
  }
  return file;
}

/** Thrown for a list of files that breaks the rules or the limits. */
export class FileListError extends Error {
  constructor(reason: string) {
    super(`The mod's file list ${reason}.`);
    this.name = 'FileListError';
  }
}

/**
 * The list of files the host sends at a join, sorted by path, checked: every file one of the
 * mod's own, each within {@link TOGETHER_LIMITS.fileBytes}, all within
 * {@link TOGETHER_LIMITS.joinBytes} and {@link TOGETHER_LIMITS.joinFiles}.
 *
 * @param entries - Every file with its SHA-256 and size; files that are not the mod's own are
 *   left out, so a caller may pass a whole folder's listing.
 * @throws {@link FileListError} When a file or the whole is too big, or a path comes twice.
 */
export function fileList(entries: Iterable<FileEntry>): FileEntry[] {
  const list = [...entries]
    .filter((entry) => isSharedFile(entry.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  let total = 0;
  for (const [index, entry] of list.entries()) {
    if (list[index - 1]?.path === entry.path) throw new FileListError(`names ${entry.path} twice`);
    if (entry.size > TOGETHER_LIMITS.fileBytes) {
      throw new FileListError(
        `holds ${entry.path}, larger than ${TOGETHER_LIMITS.fileBytes} bytes`,
      );
    }
    total += entry.size;
  }
  if (total > TOGETHER_LIMITS.joinBytes) {
    throw new FileListError(`is larger than ${TOGETHER_LIMITS.joinBytes} bytes in all`);
  }
  if (list.length > TOGETHER_LIMITS.joinFiles) {
    throw new FileListError(`holds more than ${TOGETHER_LIMITS.joinFiles} files`);
  }
  return list;
}

/**
 * The SHA-256s of a list a copy must still ask for: those it does not hold, each once, in the
 * list's order (a second join and a re-join are quick, ADR 0162 D4).
 *
 * @param list - The host's list.
 * @param held - Whether this copy already holds bytes with a SHA-256.
 */
export function missingBytes(
  list: readonly FileEntry[],
  held: (sha256: string) => boolean,
): string[] {
  const missing = new Set<string>();
  for (const entry of list) if (!held(entry.sha256)) missing.add(entry.sha256);
  return [...missing];
}
