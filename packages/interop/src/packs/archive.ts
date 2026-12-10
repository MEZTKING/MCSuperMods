/**
 * Any zip or jar read as a pack or mod (ADR 0151 D2), over B1221's zip reader with every entry
 * kept. The listing holds paths and sizes only; an entry's bytes are read one at a time on
 * demand, inflated in slices and checked against its size and CRC-32. Nothing here runs,
 * loads or writes anything, and an archive inside the pack is listed by name and size but
 * never opened.
 *
 * Pure over an injected {@link RangeReader} (`openNodeRangeFile` in `@msm/interop/node`).
 *
 * @packageDocumentation
 */

import {
  type JarIndex,
  JarIndexError,
  type RangeReader,
  readJarEntry,
  readJarIndex,
} from '../minecraft-install/jar-index';
import {
  entryTooLarge,
  fileTooLarge,
  nestedArchive,
  type PackLimits,
  PackReadError,
  packLimits,
  pathOutside,
  tooLargeInAll,
  tooManyEntries,
} from './limits';

/** One file of a pack, archive or folder alike. */
export interface PackEntry {
  /** The path inside the archive or below the folder, with `/` separators. */
  path: string;
  /** The bytes it holds (inflated, for an archive's entry). */
  size: number;
  /** An archive inside the pack (a mod's `META-INF/jars/` jar): listed, never opened. */
  nested: boolean;
  /** Larger than {@link PackLimits.maxEntryBytes}: listed, never read. */
  tooLarge: boolean;
}

/** What a pack holds, before its root is found. */
export interface PackListing {
  /** A zip or jar, or a folder. */
  source: 'archive' | 'folder';
  /** Every file, in the archive's order or the walk's (folders sorted by name). */
  entries: readonly PackEntry[];
  /** Every entry's size together. */
  totalBytes: number;
}

/** Options of {@link readPackEntry} and {@link OpenedPack.read}. */
export interface ReadPackEntryOptions {
  /** A smaller cap than the pack's limit for this read, in bytes. */
  maxBytes?: number;
}

/** A pack opened for reading: its listing, and its entries one at a time. */
export interface OpenedPack {
  listing: PackListing;
  /** The limits it was opened with. */
  limits: PackLimits;
  /**
   * One entry's bytes.
   *
   * @throws PackReadError With `not-found`, `entry-too-large`, `nested-archive` or `damaged`.
   */
  read(path: string, options?: ReadPackEntryOptions): Promise<Uint8Array>;
}

/** Options of {@link openPackArchive} and `openPackFolder`. */
export interface OpenPackOptions {
  /** Smaller limits than ADR 0151 D2's (tests, or the census's own). */
  limits?: Partial<PackLimits>;
}

/** An archive opened by {@link openPackArchive}. */
export interface PackArchive extends OpenedPack {
  /** B1221's index of every entry. */
  index: JarIndex;
}

/** File endings of archives the reader lists and never opens. */
export const NESTED_ARCHIVE_ENDINGS: readonly string[] = Object.freeze([
  '.jar',
  '.zip',
  '.mrpack',
  '.mcpack',
  '.mcaddon',
  '.mcworld',
  '.mctemplate',
  '.7z',
  '.rar',
  '.tar',
  '.tgz',
  '.war',
]);

/** Whether a path names an archive the reader never opens. */
export function isNestedArchivePath(path: string): boolean {
  const lower = path.toLowerCase();
  return NESTED_ARCHIVE_ENDINGS.some((ending) => lower.endsWith(ending));
}

/** Builds a listing's entry, marking nested archives and entries over the limit. */
export function packEntryOf(path: string, size: number, limits: PackLimits): PackEntry {
  return {
    path,
    size,
    nested: isNestedArchivePath(path),
    tooLarge: size > limits.maxEntryBytes,
  };
}

const byPathOf = new WeakMap<PackListing, Map<string, PackEntry>>();

/** A listing's entry by its path (indexed once per listing). */
export function listedEntry(listing: PackListing, path: string): PackEntry | undefined {
  let byPath = byPathOf.get(listing);
  if (byPath === undefined) {
    byPath = new Map(listing.entries.map((entry) => [entry.path, entry]));
    byPathOf.set(listing, byPath);
  }
  return byPath.get(path);
}

/** Refuses a listing over the entry count or the size in all. */
export function checkListingLimits(listing: PackListing, limits: PackLimits): void {
  if (listing.entries.length > limits.maxEntries) throw tooManyEntries(limits);
  if (listing.totalBytes > limits.maxTotalBytes) throw tooLargeInAll(limits);
}

/** The refusals every reader shares before an entry's bytes are read. */
export function checkEntryBeforeRead(
  entry: PackEntry | undefined,
  path: string,
  limits: PackLimits,
  options: ReadPackEntryOptions,
): PackEntry {
  if (entry === undefined) {
    throw new PackReadError('not-found', 'That file is not in the pack.');
  }
  if (entry.nested) throw nestedArchive(path);
  const cap = Math.min(limits.maxEntryBytes, options.maxBytes ?? limits.maxEntryBytes);
  if (entry.size > cap) throw entryTooLarge(path, { ...limits, maxEntryBytes: cap });
  return entry;
}

function fromJarIndexError(error: unknown): unknown {
  if (!(error instanceof JarIndexError)) return error;
  switch (error.code) {
    case 'not-a-zip':
      return new PackReadError('not-a-zip', 'This file is not a zip or jar MSM can open.');
    case 'zip64':
      return new PackReadError(
        'not-a-zip',
        'This file is a very large kind of zip (Zip64) that MSM does not read.',
      );
    case 'multi-disk':
      return new PackReadError('not-a-zip', 'This zip is split over several files.');
    case 'encrypted':
      return new PackReadError(
        'not-a-zip',
        'This zip is protected by a password, so MSM cannot read it.',
      );
    case 'not-found':
      return new PackReadError('not-found', 'That file is not in the pack.');
    case 'too-large':
      return new PackReadError('entry-too-large', 'That file is larger than MSM reads.');
    default:
      return new PackReadError('damaged', 'This zip is damaged, so MSM cannot read it.');
  }
}

/**
 * Opens a zip or jar of `size` bytes behind `read`: its directory read in two ranges, every
 * file listed with its inflated size.
 *
 * @throws PackReadError When the file is over a limit, is not a zip MSM reads, is damaged or
 * names a path outside itself.
 */
export async function openPackArchive(
  read: RangeReader,
  size: number,
  options: OpenPackOptions = {},
): Promise<PackArchive> {
  const limits = packLimits(options.limits);
  if (size > limits.maxFileBytes) throw fileTooLarge(limits);
  let index: JarIndex;
  try {
    index = await readJarIndex(read, size);
  } catch (error) {
    throw fromJarIndexError(error);
  }
  if (index.skipped > 0) throw pathOutside();
  const entries: PackEntry[] = [];
  let totalBytes = 0;
  for (const entry of index.entries.values()) {
    entries.push(packEntryOf(entry.path, entry.size, limits));
    totalBytes += entry.size;
  }
  const listing: PackListing = { source: 'archive', entries, totalBytes };
  checkListingLimits(listing, limits);
  const archive: PackArchive = {
    index,
    listing,
    limits,
    read: (path, readOptions) => readPackEntry(read, archive, path, readOptions),
  };
  return archive;
}

/**
 * Reads one entry of an archive opened by {@link openPackArchive}.
 *
 * @throws PackReadError With `not-found`, `entry-too-large`, `nested-archive` or `damaged`.
 */
export async function readPackEntry(
  read: RangeReader,
  archive: PackArchive,
  path: string,
  options: ReadPackEntryOptions = {},
): Promise<Uint8Array> {
  checkEntryBeforeRead(listedEntry(archive.listing, path), path, archive.limits, options);
  try {
    return await readJarEntry(read, archive.index, path, {
      maxBytes: Math.min(archive.limits.maxEntryBytes, options.maxBytes ?? Infinity),
    });
  } catch (error) {
    throw fromJarIndexError(error);
  }
}
