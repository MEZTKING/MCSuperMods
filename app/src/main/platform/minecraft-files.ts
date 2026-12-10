/**
 * Minecraft's own files, listed and read from the user's own game at the moment asked (ADR 0150
 * D2, B1221): the client jar's `assets/minecraft/` and `data/minecraft/` entries through its
 * central directory, and the launcher's asset store keys that `isAllowedAssetKey` passes (the
 * language files, the store's pictures, `sounds.json`, the sounds and the unifont files).
 *
 * Nothing is cached but the jar's index (paths and sizes, never bytes), kept in memory for the
 * run by the jar's SHA-1, at most two jars. The bytes of a file go to the caller and are never
 * written by this module: the renderer writes a copy into the user's project only on the user's
 * pick (ADR 0150 D3, D9).
 *
 * @packageDocumentation
 */

import {
  type AssetIndex,
  type AssetStore,
  type ClientJarMatch,
  type InstallFileSystem,
  isAllowedAssetKey,
  isSafeJarPath,
  type JarIndex,
  JarIndexError,
  type RangeReader,
  readAssetObject,
  readJarEntry,
  readJarIndex,
} from '@msm/interop';
import { openNodeRangeFile, sha1OfFile } from '@msm/interop/node';
import {
  MINECRAFT_FILE_MAX_BYTES,
  MINECRAFT_FILES_ANSWER_MAX_BYTES,
  MINECRAFT_FILES_MAX_PATHS,
} from '../../shared/ipc-contract';
import type {
  MinecraftFileAnswer,
  MinecraftFileFailure,
  MinecraftFilesListing,
  MinecraftPathAnswer,
} from '../../shared/platform';

/** The two jar folders the reader serves. */
const JAR_PREFIXES = ['assets/minecraft/', 'data/minecraft/'] as const;

/** How many jars' indexes are kept for the run (the two targets). */
const KEPT_INDEXES = 2;

/** One file opened for range reads. */
export interface RangeFile {
  size: number;
  modifiedMs: number;
  read: RangeReader;
  close(): Promise<void>;
}

/** What the reader needs from its host. */
export interface MinecraftFilesDeps {
  fs: InstallFileSystem;
  /** The client jar serving `mcVersion` (found the way `extract` finds it), or `null`. */
  findJar(mcVersion: string): Promise<ClientJarMatch | null>;
  /** The asset store and its index for a jar's launcher and version, or `null`. */
  findStore(match: ClientJarMatch): Promise<{ store: AssetStore; index: AssetIndex } | null>;
  /** Opens a file for range reads. Defaults to `openNodeRangeFile`. */
  openFile?(absPath: string): Promise<RangeFile>;
  /** The lower-case hex SHA-1 of a file. Defaults to `sha1OfFile` (streamed). */
  hashFile?(absPath: string): Promise<string>;
}

/** The reader's three calls. */
export interface MinecraftFiles {
  /**
   * Every file of `mcVersion` the reader serves: the jar's entries below `assets/minecraft/` and
   * `data/minecraft/` with their inflated sizes, and the asset store's allowed keys with their
   * sizes (empty when the store cannot be read). `null` when no launcher MSM found holds the
   * version, or its jar cannot be read.
   */
  listMinecraftFiles(mcVersion: string): Promise<MinecraftFilesListing | null>;
  /** One file by its jar path or store key. */
  readMinecraftFile(mcVersion: string, path: string): Promise<MinecraftFileAnswer>;
  /**
   * Up to {@link MINECRAFT_FILES_MAX_PATHS} files in the order asked; once the answer would pass
   * {@link MINECRAFT_FILES_ANSWER_MAX_BYTES}, the files after answer `too-large`.
   *
   * @throws Error When more paths are asked than allowed.
   */
  readMinecraftFiles(mcVersion: string, paths: readonly string[]): Promise<MinecraftPathAnswer[]>;
}

/** Whether `path` is a jar path the reader serves: below the two folders, and safe. */
export function isMinecraftJarPath(path: string): boolean {
  return (
    JAR_PREFIXES.some((prefix) => path.startsWith(prefix) && path.length > prefix.length) &&
    isSafeJarPath(path) &&
    /^[A-Za-z0-9_.+/-]+$/.test(path)
  );
}

/** Which source a path names: the jar, the asset store, or neither. */
export function minecraftFileSource(path: string): 'jar' | 'store' | null {
  if (isMinecraftJarPath(path)) return 'jar';
  if (isAllowedAssetKey(path)) return 'store';
  return null;
}

const failure = (reason: MinecraftFileFailure): MinecraftFileAnswer => ({ ok: false, reason });

/** Creates the reader. */
export function createMinecraftFiles(deps: MinecraftFilesDeps): MinecraftFiles {
  const openFile = deps.openFile ?? openNodeRangeFile;
  const hashFile = deps.hashFile ?? sha1OfFile;
  /** A jar's SHA-1 by its path, size and modification time, so a jar is hashed once a run. */
  const hashes = new Map<string, string>();
  /** The jar indexes of the run by SHA-1, oldest first; at most {@link KEPT_INDEXES}. */
  const indexes = new Map<string, JarIndex>();
  /** Indexes being read, by the jar's identity, so concurrent calls share one read. */
  const pending = new Map<string, Promise<JarIndex>>();

  const remember = (sha1: string, index: JarIndex): void => {
    indexes.delete(sha1);
    indexes.set(sha1, index);
    while (indexes.size > KEPT_INDEXES) indexes.delete(indexes.keys().next().value as string);
  };

  /** The index of an opened jar, read once a run per SHA-1. */
  const indexOf = (jarPath: string, file: RangeFile): Promise<JarIndex> => {
    const identity = `${jarPath}\u0000${file.size}\u0000${file.modifiedMs}`;
    const known = hashes.get(identity);
    const kept = known === undefined ? undefined : indexes.get(known);
    if (known !== undefined && kept !== undefined) {
      remember(known, kept);
      return Promise.resolve(kept);
    }
    const running = pending.get(identity);
    if (running !== undefined) return running;
    const work = (async () => {
      const sha1 = known ?? (await hashFile(jarPath));
      hashes.set(identity, sha1);
      while (hashes.size > KEPT_INDEXES * 2) hashes.delete(hashes.keys().next().value as string);
      const already = indexes.get(sha1);
      if (already !== undefined) {
        remember(sha1, already);
        return already;
      }
      const index = await readJarIndex(file.read, file.size, { keep: isMinecraftJarPath });
      remember(sha1, index);
      return index;
    })().finally(() => pending.delete(identity));
    pending.set(identity, work);
    return work;
  };

  const findJar = async (mcVersion: string): Promise<ClientJarMatch | null> => {
    try {
      return await deps.findJar(mcVersion);
    } catch {
      return null;
    }
  };

  const findStore = async (
    match: ClientJarMatch,
  ): Promise<{ store: AssetStore; index: AssetIndex } | null> => {
    try {
      return await deps.findStore(match);
    } catch {
      return null;
    }
  };

  /** Opens the jar, runs `use` with it and its index, and closes it; `null` when it cannot. */
  const withJar = async <T>(
    match: ClientJarMatch,
    use: (file: RangeFile, index: JarIndex) => Promise<T>,
  ): Promise<T | null> => {
    let file: RangeFile;
    try {
      file = await openFile(match.jarPath);
    } catch {
      return null;
    }
    try {
      let index: JarIndex;
      try {
        index = await indexOf(match.jarPath, file);
      } catch {
        return null;
      }
      return await use(file, index);
    } finally {
      await file.close();
    }
  };

  const readFromJar = async (
    file: RangeFile,
    index: JarIndex,
    path: string,
    maxBytes: number,
  ): Promise<MinecraftFileAnswer> => {
    const entry = index.entries.get(path);
    if (entry === undefined) return failure('not-found');
    if (entry.size > maxBytes) return failure('too-large');
    try {
      return { ok: true, bytes: await readJarEntry(file.read, index, path, { maxBytes }) };
    } catch (error) {
      if (error instanceof JarIndexError && error.code === 'too-large') {
        return failure('too-large');
      }
      // A broken entry is not one that can be read: the picker shows it as missing.
      return failure('not-found');
    }
  };

  const readFromStore = async (
    found: { store: AssetStore; index: AssetIndex } | null,
    key: string,
    maxBytes: number,
  ): Promise<MinecraftFileAnswer> => {
    if (found === null) return failure('no-minecraft');
    const read = await readAssetObject(deps.fs, found.store, found.index, key, { maxBytes });
    if (read.ok) return read;
    switch (read.reason) {
      case 'not_allowed':
        return failure('not-allowed');
      case 'too_large':
        return failure('too-large');
      case 'not_set_up':
      case 'no_index':
        return failure('no-minecraft');
      default:
        return failure('not-found');
    }
  };

  const readAll = async (
    mcVersion: string,
    paths: readonly string[],
  ): Promise<MinecraftPathAnswer[]> => {
    const sources = paths.map(minecraftFileSource);
    const answers: MinecraftFileAnswer[] = [];
    const match = sources.some((source) => source !== null) ? await findJar(mcVersion) : null;
    /** The store, looked up once an answer and only when a store key is asked. */
    let store: Promise<{ store: AssetStore; index: AssetIndex } | null> | undefined;
    let total = 0;
    /** The cap of the next file: each file and the whole answer have one. */
    const cap = () =>
      Math.max(0, Math.min(MINECRAFT_FILE_MAX_BYTES, MINECRAFT_FILES_ANSWER_MAX_BYTES - total));
    const readEach = async (jar: { file: RangeFile; index: JarIndex } | null): Promise<void> => {
      for (let n = 0; n < paths.length; n += 1) {
        const path = paths[n] as string;
        const source = sources[n];
        let answer: MinecraftFileAnswer;
        if (source === null) answer = failure('not-allowed');
        else if (match === null) answer = failure('no-minecraft');
        else if (source === 'store') {
          store ??= findStore(match);
          answer = await readFromStore(await store, path, cap());
        } else if (jar === null) answer = failure('no-minecraft');
        else answer = await readFromJar(jar.file, jar.index, path, cap());
        if (answer.ok) total += answer.bytes.byteLength;
        answers[n] = answer;
      }
    };
    if (match !== null && sources.includes('jar')) {
      const done = await withJar(match, async (file, index) => {
        await readEach({ file, index });
        return true;
      });
      if (done === null) await readEach(null);
    } else {
      await readEach(null);
    }
    return paths.map((path, n) => ({ path, ...(answers[n] as MinecraftFileAnswer) }));
  };

  return {
    async listMinecraftFiles(mcVersion) {
      const match = await findJar(mcVersion);
      if (match === null) return null;
      const jar = await withJar(match, async (_file, index) =>
        [...index.entries.values()].map((entry) => ({ path: entry.path, size: entry.size })),
      );
      if (jar === null) return null;
      const found = await findStore(match);
      const store: { key: string; size: number }[] = [];
      if (found !== null) {
        for (const [key, entry] of found.index.objects) {
          if (isAllowedAssetKey(key)) store.push({ key, size: entry.size });
        }
      }
      const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
      jar.sort((a, b) => order(a.path, b.path));
      store.sort((a, b) => order(a.key, b.key));
      return { version: match.versionId, jar, store };
    },

    async readMinecraftFile(mcVersion, path) {
      const [answer] = await readAll(mcVersion, [path]);
      const { path: _path, ...rest } = answer as MinecraftPathAnswer;
      return rest as MinecraftFileAnswer;
    },

    async readMinecraftFiles(mcVersion, paths) {
      if (paths.length > MINECRAFT_FILES_MAX_PATHS) {
        throw new Error(
          `At most ${MINECRAFT_FILES_MAX_PATHS} of Minecraft's files are read at once.`,
        );
      }
      return readAll(mcVersion, paths);
    },
  };
}
