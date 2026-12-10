/**
 * What a history point holds and where the store keeps it (ADR 0153 D1, D2).
 *
 * Pure path logic: no file is read or written here. The store itself is the host's (main's
 * `app/src/main/history/`), which uses these names so that every writer agrees on them.
 *
 * @packageDocumentation
 */

import { isProjectRelativePath } from '../fs/paths';
import { ASSETS_DIR, CONTENT_DIR, PROJECT_FILE, UNKNOWN_KIND_FOLDER } from '../io/layout';
import { isValidNamespace } from '../model/resource-location';
import type { ElementKindRegistry } from '../registry/element-kind-registry';

/** The history's folder inside a project (ADR 0153 D2). Nothing else in a project is history's. */
export const HISTORY_DIR = '.msm/history';

/** Each distinct file content once, gzip-compressed: `blobs/<first two hex>/<sha256>.gz`. */
export const HISTORY_BLOBS_DIR = `${HISTORY_DIR}/blobs`;

/** One manifest per point: `points/<sequence>.json`. */
export const HISTORY_POINTS_DIR = `${HISTORY_DIR}/points`;

/** The timeline's list, rebuilt from `points/` when missing or damaged. */
export const HISTORY_INDEX_FILE = `${HISTORY_DIR}/index.json`;

/** Path, size and modified time to hash, so unchanged assets are not hashed again. */
export const HISTORY_STAT_CACHE_FILE = `${HISTORY_DIR}/stat-cache.json`;

/** The lock a window holds while it owns the project's history. */
export const HISTORY_LOCK_FILE = `${HISTORY_DIR}/lock.json`;

const SHA256 = /^[0-9a-f]{64}$/;

/** Whether a string is a lower-case hex SHA-256. */
export function isSha256(value: unknown): value is string {
  return typeof value === 'string' && SHA256.test(value);
}

/**
 * The project-relative path of a blob in the store.
 *
 * @param sha256 - The SHA-256 of the uncompressed bytes, lower-case hex.
 * @throws Error If `sha256` is not a SHA-256.
 */
export function blobPath(sha256: string): string {
  if (!isSha256(sha256)) throw new Error(`Not a SHA-256: ${JSON.stringify(sha256)}.`);
  return `${HISTORY_BLOBS_DIR}/${sha256.slice(0, 2)}/${sha256}.gz`;
}

/**
 * The project-relative path of a point's manifest.
 *
 * @param sequence - The point's sequence number, a non-negative integer.
 * @throws Error If `sequence` is not a non-negative safe integer.
 */
export function pointPath(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 0) {
    throw new Error(`Not a point sequence: ${String(sequence)}.`);
  }
  return `${HISTORY_POINTS_DIR}/${sequence}.json`;
}

/**
 * The sequence number a manifest's file name carries (`points/<sequence>.json`), or
 * `undefined` for any other name.
 *
 * @param name - A file name inside `points/`, without the folder.
 */
export function sequenceOfPointFile(name: string): number | undefined {
  const match = /^(0|[1-9][0-9]*)\.json$/.exec(name);
  if (match === null) return undefined;
  const sequence = Number(match[1]);
  return Number.isSafeInteger(sequence) ? sequence : undefined;
}

/**
 * Whether a project-relative path belongs in a point (ADR 0153 D1): `msm.project.json`,
 * every file under `content/` and every file under `assets/`. Never `.msm/` (history itself),
 * `original/` (a brought-in mod's untouched download) or anything else at the root, and never
 * a name starting with `.`, which the loader skips too.
 *
 * @param path - A project-relative POSIX path.
 */
export function inPoint(path: string): boolean {
  if (!isProjectRelativePath(path)) return false;
  if (path === PROJECT_FILE) return true;
  const segments = path.split('/');
  if (segments.length < 2) return false;
  if (segments[0] !== CONTENT_DIR && segments[0] !== ASSETS_DIR) return false;
  return segments.every((segment) => segment !== '' && !segment.startsWith('.'));
}

/** An element as a point names it: its file, id and kind (ADR 0156: never by id alone). */
export interface PointElementRef {
  /** The project-relative path, `content/<ns>/<kind-folder>/<path>.json`. */
  path: string;
  /** The element's id, `<ns>:<path>`. */
  id: string;
  /**
   * The element's kind: the registered kind owning the folder, the kind an `_unknown/` folder
   * names, or `undefined` when no registered kind owns the folder.
   */
  kind: string | undefined;
  /** The kind-folder, for example `recipe` or `msm/block`. */
  folder: string;
}

/**
 * The element a content file is, read from its path alone (`content/<ns>/<folder>/<path>.json`):
 * the folder is the longest leading part a registered kind owns, or
 * `_unknown/<kind ns>/<kind path>` for a kind not registered. A folder no kind owns is
 * taken as its first segment, with no kind.
 *
 * @param path - A project-relative path.
 * @param registry - The kind registry.
 * @returns The element, or `undefined` when the path is not an element file.
 */
export function elementOfPath(
  path: string,
  registry: ElementKindRegistry,
): PointElementRef | undefined {
  if (!inPoint(path) || !path.startsWith(`${CONTENT_DIR}/`) || !path.endsWith('.json')) {
    return undefined;
  }
  const segments = path.slice(CONTENT_DIR.length + 1, -'.json'.length).split('/');
  const namespace = segments[0] as string;
  if (!isValidNamespace(namespace) || segments.length < 3) return undefined;
  const rest = segments.slice(1);

  if (rest[0] === UNKNOWN_KIND_FOLDER) {
    if (rest.length < 4) return undefined;
    const folder = rest.slice(0, 3).join('/');
    return {
      path,
      id: `${namespace}:${rest.slice(3).join('/')}`,
      kind: `${rest[1]}:${rest[2]}`,
      folder,
    };
  }
  for (let length = rest.length - 1; length >= 1; length--) {
    const folder = rest.slice(0, length).join('/');
    const kind = registry.kindForFolder(folder);
    if (kind !== undefined) {
      return { path, id: `${namespace}:${rest.slice(length).join('/')}`, kind: kind.id, folder };
    }
  }
  return {
    path,
    id: `${namespace}:${rest.slice(1).join('/')}`,
    kind: undefined,
    folder: rest[0] as string,
  };
}

/** A picture, sound or other file of a namespace, as a point names it. */
export interface PointAssetRef {
  /** The project-relative path, `assets/<ns>/<path>`. */
  path: string;
  /** The namespace. */
  namespace: string;
  /** The path inside the namespace's asset root, as an `Asset` record holds it. */
  assetPath: string;
}

/**
 * The asset a file under `assets/` is.
 *
 * @param path - A project-relative path.
 * @returns The asset, or `undefined` when the path is not `assets/<ns>/<path>`.
 */
export function assetOfPath(path: string): PointAssetRef | undefined {
  if (!inPoint(path) || !path.startsWith(`${ASSETS_DIR}/`)) return undefined;
  const segments = path.split('/');
  const namespace = segments[1] as string;
  if (segments.length < 3 || !isValidNamespace(namespace)) return undefined;
  return { path, namespace, assetPath: segments.slice(2).join('/') };
}
