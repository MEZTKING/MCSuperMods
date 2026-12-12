/**
 * Bedrock packs found in what was opened (ADR 0151 R4): one pack (its manifest at the top, or in
 * the one folder at the top), or an add-on of several, each a folder with its own manifest or a
 * `.mcpack` file inside it. The `.mcpack` files are the only archives inside a pack MSM opens
 * (D2's one exception), one level deep: each is read whole into memory within the largest file
 * of D2's limits, and its files count with the outer ones against the limits on files and size
 * together. An archive inside a `.mcpack` is listed and never opened.
 *
 * The answer is one {@link OpenedPack} of every file: a `.mcpack`'s files below a folder named
 * after it (`<name>.mcpack/…`), the `.mcpack` file itself no longer listed. The folder and file
 * names are the facts' (`paths.manifest`, `paths.extensions.pack`). Nested bytes are read
 * through an injected reader ({@link archiveNestedReader}, {@link folderNestedReader}). Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';
import {
  type JarIndexError,
  type RangeReader,
  readJarEntry,
} from '../../minecraft-install/jar-index';
import {
  type OpenedPack,
  openPackArchive,
  type PackArchive,
  type PackEntry,
  type PackListing,
  type ReadPackEntryOptions,
} from '../../packs/archive';
import { isInsideFolder, type PackFolder, type PackFolderReader } from '../../packs/folder';
import { isJunkPath } from '../../packs/junk';
import {
  entryTooLarge,
  type PackLimits,
  PackReadError,
  pathOutside,
  tooLargeInAll,
  tooManyEntries,
} from '../../packs/limits';
import { findPackRootPrefix } from '../../packs/root';
import { type BedrockManifestRead, readBedrockManifest } from './manifest';

/** Reads a nested archive's bytes whole, refusing more than `maxBytes`. */
export type NestedArchiveReader = (path: string, maxBytes: number) => Promise<Uint8Array>;

/** One Bedrock pack found. */
export interface BedrockPackPart {
  /** Its folder among the answer's files: `''`, or a path ending in `/`. */
  folder: string;
  /** At the top, in a folder of what was opened, or inside a `.mcpack` file. */
  from: 'top' | 'folder' | 'mcpack';
  /** Its manifest as read, or why not. */
  manifest: BedrockManifestRead;
}

/** A `.mcpack` file inside that was not opened, and why, in one sentence. */
export interface BedrockPackRefused {
  path: string;
  reason: string;
}

/** What {@link openBedrockPacks} found. */
export interface BedrockPacksOpened {
  /** Every file, the opened `.mcpack` files' below their folders. */
  pack: OpenedPack;
  /** The packs, sorted by folder. */
  packs: BedrockPackPart[];
  refused: BedrockPackRefused[];
  /** More than one pack, or a pack inside a `.mcpack` or a folder of an add-on. */
  addon: boolean;
}

/** Options of {@link openBedrockPacks}. */
export interface OpenBedrockPacksOptions {
  /** Reads a `.mcpack` file inside what was opened. */
  readNested: NestedArchiveReader;
}

/** A manifest of the pack, read, or why not. */
async function manifestAt(pack: OpenedPack, path: string): Promise<BedrockManifestRead> {
  try {
    return readBedrockManifest(await pack.read(path, { maxBytes: 1024 * 1024 }));
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof PackReadError ? error.message : 'Its manifest.json could not be read.',
    };
  }
}

/** The one folder every real file is in, or `''`. */
function onlyFolder(paths: readonly string[]): string {
  let only: string | null = null;
  for (const path of paths) {
    const slash = path.indexOf('/');
    if (slash === -1) return '';
    const top = path.slice(0, slash + 1);
    if (only === null) only = top;
    else if (only !== top) return '';
  }
  return only ?? '';
}

/** A range reader over bytes in memory. */
function memoryReader(bytes: Uint8Array): RangeReader {
  return async (offset, length) => bytes.subarray(offset, offset + length);
}

interface Inner {
  /** `<path>/`: the opened `.mcpack`'s folder in the answer. */
  folder: string;
  pack: PackArchive;
}

/**
 * Finds the Bedrock packs in what was opened.
 *
 * @returns The packs, or `null` when there is no Bedrock pack (no manifest with a header, no
 * `.mcpack` file).
 * @throws PackReadError When the files of every pack together are over D2's limits.
 */
export async function openBedrockPacks(
  outer: OpenedPack,
  facts: BedrockAddonFacts,
  options: OpenBedrockPacksOptions,
): Promise<BedrockPacksOpened | null> {
  const manifestName = facts.paths.manifest;
  const packEnding = facts.paths.extensions.pack;
  const limits: PackLimits = outer.limits;
  const real = outer.listing.entries.filter((entry) => !isJunkPath(entry.path));
  const paths = real.map((entry) => entry.path);
  const present = new Set(paths);

  // One pack: its manifest at the top, or in the one folder at the top.
  const prefix = findPackRootPrefix(paths);
  if (present.has(`${prefix}${manifestName}`)) {
    const manifest = await manifestAt(outer, `${prefix}${manifestName}`);
    if (!manifest.ok) return null;
    return {
      pack: outer,
      packs: [{ folder: prefix, from: prefix === '' ? 'top' : 'folder', manifest }],
      refused: [],
      addon: false,
    };
  }

  // An add-on: folders with a manifest and `.mcpack` files, at the top or in its one folder.
  const base = onlyFolder(paths);
  const folders = new Set<string>();
  const mcpacks: PackEntry[] = [];
  for (const entry of real) {
    if (!entry.path.startsWith(base)) continue;
    const rest = entry.path.slice(base.length);
    const parts = rest.split('/');
    if (parts.length === 1 && rest.toLowerCase().endsWith(packEnding)) mcpacks.push(entry);
    else if (parts.length === 2 && parts[1] === manifestName) {
      folders.add(`${base}${parts[0]}/`);
    }
  }
  if (folders.size === 0 && mcpacks.length === 0) return null;

  const packs: BedrockPackPart[] = [];
  const refused: BedrockPackRefused[] = [];
  for (const folder of [...folders].sort()) {
    const manifest = await manifestAt(outer, `${folder}${manifestName}`);
    if (manifest.ok) packs.push({ folder, from: 'folder', manifest });
  }

  const inners: Inner[] = [];
  let entryCount = real.length;
  let totalBytes = outer.listing.totalBytes;
  for (const entry of [...mcpacks].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    if (entry.size > limits.maxEntryBytes) {
      refused.push({ path: entry.path, reason: entryTooLarge(entry.path, limits).message });
      continue;
    }
    let inner: PackArchive;
    try {
      const bytes = await options.readNested(entry.path, limits.maxEntryBytes);
      inner = await openPackArchive(memoryReader(bytes), bytes.byteLength, {
        limits: {
          ...limits,
          maxEntries: Math.max(0, limits.maxEntries - entryCount),
          maxTotalBytes: Math.max(0, limits.maxTotalBytes - totalBytes),
        },
      });
    } catch (error) {
      if (error instanceof PackReadError) {
        if (error.code === 'too-many-entries') throw tooManyEntries(limits);
        if (error.code === 'too-large-in-all') throw tooLargeInAll(limits);
        refused.push({ path: entry.path, reason: error.message });
      } else {
        refused.push({ path: entry.path, reason: 'MSM could not open this pack.' });
      }
      continue;
    }
    entryCount += inner.listing.entries.length;
    totalBytes += inner.listing.totalBytes;
    const folder = `${entry.path}/`;
    const innerPaths = inner.listing.entries
      .map((one) => one.path)
      .filter((one) => !isJunkPath(one));
    const innerPrefix = findPackRootPrefix(innerPaths);
    const manifest = innerPaths.includes(`${innerPrefix}${manifestName}`)
      ? await manifestAt(inner, `${innerPrefix}${manifestName}`)
      : null;
    if (manifest === null || !manifest.ok) {
      refused.push({
        path: entry.path,
        reason:
          manifest === null
            ? 'It has no manifest.json, so it is not a Bedrock pack.'
            : manifest.reason,
      });
      continue;
    }
    inners.push({ folder, pack: inner });
    packs.push({ folder: `${folder}${innerPrefix}`, from: 'mcpack', manifest });
  }
  if (packs.length === 0) return null;
  packs.sort((a, b) => (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0));

  const opened = new Set(inners.map((inner) => inner.folder.slice(0, -1)));
  const entries: PackEntry[] = outer.listing.entries.filter((entry) => !opened.has(entry.path));
  for (const inner of inners) {
    for (const entry of inner.pack.listing.entries) {
      entries.push({ ...entry, path: `${inner.folder}${entry.path}` });
    }
  }
  const listing: PackListing = {
    source: outer.listing.source,
    entries,
    totalBytes: entries.reduce((sum, entry) => sum + entry.size, 0),
  };
  const pack: OpenedPack = {
    listing,
    limits,
    read(path: string, readOptions?: ReadPackEntryOptions): Promise<Uint8Array> {
      for (const inner of inners) {
        if (path.startsWith(inner.folder)) {
          return inner.pack.read(path.slice(inner.folder.length), readOptions);
        }
      }
      if (opened.has(path)) {
        return Promise.reject(new PackReadError('not-found', 'That file is not in the pack.'));
      }
      return outer.read(path, readOptions);
    },
  };
  return { pack, packs, refused, addon: true };
}

/** Reads a nested archive of an archive opened by `openPackArchive`. */
export function archiveNestedReader(read: RangeReader, archive: PackArchive): NestedArchiveReader {
  return async (path, maxBytes) => {
    const entry = archive.index.entries.get(path);
    if (entry === undefined) throw new PackReadError('not-found', 'That file is not in the pack.');
    if (entry.size > maxBytes)
      throw entryTooLarge(path, { ...archive.limits, maxEntryBytes: maxBytes });
    try {
      return await readJarEntry(read, archive.index, path, { maxBytes });
    } catch (error) {
      const code = (error as JarIndexError | undefined)?.code;
      throw new PackReadError(
        code === 'encrypted' ? 'not-a-zip' : 'damaged',
        'A pack inside this file is damaged, so MSM cannot read it.',
      );
    }
  };
}

/** Reads a nested archive of a folder opened by `openPackFolder`, inside its real path. */
export function folderNestedReader(
  reader: PackFolderReader,
  folder: PackFolder,
): NestedArchiveReader {
  return async (path, maxBytes) => {
    const at = `${folder.root.replace(/[/\\]+$/, '')}/${path}`;
    let real: string;
    try {
      real = await reader.realpath(at);
    } catch {
      throw new PackReadError('damaged', 'A file of the pack is no longer there.');
    }
    if (!isInsideFolder(folder.root, real)) {
      throw pathOutside();
    }
    try {
      return await reader.readFile(real, maxBytes);
    } catch {
      throw new PackReadError('damaged', 'A file of the pack changed while MSM read it.');
    }
  };
}
