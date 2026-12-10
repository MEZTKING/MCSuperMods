/**
 * A pack's folder read like an archive (ADR 0151 D2): a walk through an injected
 * {@link PackFolderReader}, every folder and file's real path checked to lie inside the chosen
 * folder, so a link cannot lead the reader out of it. Pure; the Node adapter is
 * `createNodePackFolderReader` in `@msm/interop/node`.
 *
 * @packageDocumentation
 */

import { isSafeJarPath } from '../minecraft-install/jar-index';
import {
  checkEntryBeforeRead,
  checkListingLimits,
  listedEntry,
  type OpenedPack,
  type OpenPackOptions,
  type PackEntry,
  type PackListing,
  packEntryOf,
} from './archive';
import { PackReadError, packLimits, pathOutside, tooManyEntries } from './limits';

/** One name in a folder, links already followed. */
export interface PackFolderItem {
  name: string;
  /** `other` for anything neither a file nor a folder (a broken link, a device). */
  kind: 'file' | 'directory' | 'other';
  /** A file's size in bytes; 0 otherwise. */
  size: number;
}

/** The file access {@link openPackFolder} needs; it never writes. */
export interface PackFolderReader {
  /** The names in a folder. */
  list(absDir: string): Promise<PackFolderItem[]>;
  /** The real, absolute path with every link resolved. */
  realpath(absPath: string): Promise<string>;
  /** A file's bytes, refusing (rejecting) when it holds more than `maxBytes`. */
  readFile(absPath: string, maxBytes: number): Promise<Uint8Array>;
}

/** A folder opened by {@link openPackFolder}. */
export interface PackFolder extends OpenedPack {
  /** The chosen folder's real path. */
  root: string;
}

/** A path with `/` separators and no trailing one, for comparing real paths. */
function comparable(path: string): string {
  const slashed = path.replace(/\\/g, '/');
  return slashed.length > 1 ? slashed.replace(/\/+$/, '') : slashed;
}

/** Whether the real path `inner` lies at or below the real path `root`. */
export function isInsideFolder(root: string, inner: string): boolean {
  const base = comparable(root);
  const path = comparable(inner);
  if (path === base) return true;
  return path.startsWith(base.endsWith('/') ? base : `${base}/`);
}

function join(root: string, relative: string): string {
  return relative === '' ? root : `${root.replace(/[/\\]+$/, '')}/${relative}`;
}

/**
 * Walks the folder at `absDir`, listing every file below it with its size.
 *
 * @throws PackReadError When a link leads outside the folder, or the folder is over a limit or
 * cannot be read.
 */
export async function openPackFolder(
  reader: PackFolderReader,
  absDir: string,
  options: OpenPackOptions = {},
): Promise<PackFolder> {
  const limits = packLimits(options.limits);
  let root: string;
  try {
    root = await reader.realpath(absDir);
  } catch {
    throw new PackReadError('not-found', 'That folder could not be opened.');
  }
  const entries: PackEntry[] = [];
  let totalBytes = 0;
  const seenFolders = new Set<string>([comparable(root)]);
  const pending: string[] = [''];
  while (pending.length > 0) {
    const relativeDir = pending.shift() as string;
    let items: PackFolderItem[];
    try {
      items = await reader.list(join(root, relativeDir));
    } catch {
      throw new PackReadError('damaged', 'A folder inside the pack could not be read.');
    }
    items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const item of items) {
      const relative = relativeDir === '' ? item.name : `${relativeDir}/${item.name}`;
      // A name the archive reader would skip (a backslash, a colon) cannot be a pack's file.
      if (!isSafeJarPath(relative) || item.kind === 'other') continue;
      let real: string;
      try {
        real = await reader.realpath(join(root, relative));
      } catch {
        continue; // Gone, or a link to nothing.
      }
      if (!isInsideFolder(root, real)) throw pathOutside();
      if (item.kind === 'directory') {
        const key = comparable(real);
        if (seenFolders.has(key)) continue; // A link back to a folder already walked.
        seenFolders.add(key);
        pending.push(relative);
        continue;
      }
      entries.push(packEntryOf(relative, item.size, limits));
      totalBytes += item.size;
      if (entries.length > limits.maxEntries) throw tooManyEntries(limits);
    }
  }
  const listing: PackListing = { source: 'folder', entries, totalBytes };
  checkListingLimits(listing, limits);
  return {
    root,
    listing,
    limits,
    async read(path, readOptions = {}) {
      const entry = checkEntryBeforeRead(listedEntry(listing, path), path, limits, readOptions);
      let real: string;
      try {
        real = await reader.realpath(join(root, path));
      } catch {
        throw new PackReadError('damaged', 'A file of the pack is no longer there.');
      }
      if (!isInsideFolder(root, real)) throw pathOutside();
      let bytes: Uint8Array;
      try {
        bytes = await reader.readFile(real, entry.size);
      } catch {
        throw new PackReadError('damaged', 'A file of the pack changed while MSM read it.');
      }
      if (bytes.byteLength !== entry.size) {
        throw new PackReadError('damaged', 'A file of the pack changed while MSM read it.');
      }
      return bytes;
    },
  };
}
