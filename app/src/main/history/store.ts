/**
 * One project's history store (ADR 0153 D2, D3, D9, D11; B1276): points made from the files the
 * window holds in memory (or, for a change outside MSM, from disk) and the pictures and sounds
 * on disk, hashed in place with a stat cache; blobs gzip'd and written before the manifest that
 * names them; no point when nothing differs from the newest; the lock; reading a point's files
 * back checked against its manifest; naming, deleting, the size and pruning. Every write goes
 * below `.msm/history/`; nothing else in the project is written or deleted. Calls run one at a
 * time. Pure Node: no `electron`, nothing from `platform/`.
 *
 * @packageDocumentation
 */

import { randomBytes } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import {
  ASSETS_DIR,
  CONTENT_DIR,
  createPoint,
  elementBodyBytes,
  HISTORY_DIR,
  type HistoryPoint,
  inPoint,
  type PointFile,
  PROJECT_FILE,
  summaryOfProjectFile,
} from '@msm/core';
import {
  HISTORY_READ_MAX_BYTES,
  type HistoryContentFile,
  type HistoryFileBytes,
  type HistoryPointView,
  type HistoryRecordKind,
} from '../../shared/history';
import { absoluteIn, BlobStore, DamagedBlobError } from './blobs';
import { isMissingError, readOrNull, sha256Hex } from './files';
import { registryOfKindFolders } from './kind-folders';
import { type IsProcessAlive, isProcessAlive, type LockOwner, releaseLock, takeLock } from './lock';
import { PointStore, viewOf } from './points';
import { StatCache } from './stat-cache';
import { type PruneResult, type PruneRules, prune, storeSize } from './sweep';

/** A refusal of the store; the service answers it with the code's sentence. */
export class HistoryStoreError extends Error {
  readonly code: 'locked' | 'not-found' | 'damaged' | 'too-large' | 'bad-request' | 'unsafe';
  /** A project-relative path the user may be told (a damaged file), when there is one. */
  readonly path: string | undefined;
  constructor(code: HistoryStoreError['code'], message: string, path?: string) {
    super(message);
    this.name = 'HistoryStoreError';
    this.code = code;
    this.path = path;
  }
}

/** What a store needs besides the project's folder. */
export interface HistoryStoreOptions {
  /** Who keeps the lock. */
  owner: LockOwner;
  /** Whether a process runs (tests). */
  alive?: IsProcessAlive;
  /** The time now (tests). */
  now?: () => number;
}

/** What `record` takes. */
export interface RecordInput {
  kind: HistoryRecordKind;
  label: string;
  name?: string;
  reason?: string;
  contentFiles?: readonly HistoryContentFile[];
  kindFolders?: Record<string, string>;
}

/** What `record` answers. */
export interface RecordResult {
  made: boolean;
  point: HistoryPointView | null;
  blobsWritten: number;
  bytesWritten: number;
}

/** Points that are skipped when nothing differs from the newest (ADR 0153 D3). */
const SKIP_WHEN_SAME: ReadonlySet<HistoryRecordKind> = new Set(['save', 'before', 'outside']);

/** How many files are read and hashed at once. */
const PARALLEL = 8;

async function eachLimited<T>(items: readonly T[], run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const item = items[next++] as T;
      await run(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
}

function isWithin(root: string, path: string): boolean {
  if (path === root) return true;
  return path.startsWith(root.endsWith(sep) ? root : `${root}${sep}`);
}

/** A file on disk the point takes. */
interface DiskFile {
  path: string;
  abs: string;
  size: number;
  mtimeMs: number;
}

function sameFiles(
  a: Readonly<Record<string, PointFile>>,
  b: Readonly<Record<string, PointFile>>,
): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((path) => b[path]?.sha256 === a[path]?.sha256);
}

function fileOf(path: string, bytes: Uint8Array): PointFile {
  const file: PointFile = { sha256: sha256Hex(bytes), size: bytes.byteLength };
  if (path.startsWith(`${CONTENT_DIR}/`) && path.endsWith('.json')) {
    const body = elementBodyBytes(bytes);
    if (body !== undefined) file.bodySha256 = sha256Hex(body);
  }
  return file;
}

/** One project's history. */
export class HistoryStore {
  /** The project folder as given. */
  readonly root: string;
  readonly #options: HistoryStoreOptions;
  #realRoot: Promise<string> | null = null;
  #locked = false;
  #queue: Promise<unknown> = Promise.resolve();
  #parts: { points: PointStore; blobs: BlobStore; cache: StatCache } | null = null;

  constructor(root: string, options: HistoryStoreOptions) {
    this.root = root;
    this.#options = options;
  }

  #now(): number {
    return (this.#options.now ?? Date.now)();
  }

  /** Runs calls one at a time. */
  #serial<T>(run: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(run, run);
    this.#queue = result.catch(() => undefined);
    return result;
  }

  async #real(): Promise<string> {
    this.#realRoot ??= realpath(this.root);
    const real = await this.#realRoot;
    // `.msm/` and `.msm/history/` must stay inside the project (no link out of it).
    for (const part of ['.msm', HISTORY_DIR]) {
      const abs = absoluteIn(real, part);
      try {
        const info = await lstat(abs);
        if (info.isSymbolicLink() && !isWithin(real, await realpath(abs))) {
          throw new HistoryStoreError('unsafe', "The mod's history folder leads outside the mod.");
        }
      } catch (error) {
        if (!isMissingError(error)) throw error;
      }
    }
    return real;
  }

  async #store(): Promise<{
    root: string;
    points: PointStore;
    blobs: BlobStore;
    cache: StatCache;
  }> {
    const root = await this.#real();
    this.#parts ??= {
      points: new PointStore(root),
      blobs: new BlobStore(root),
      cache: new StatCache(root),
    };
    return { root, ...this.#parts };
  }

  /** Takes (or keeps) the lock; refuses while another window holds it. */
  async #lock(root: string): Promise<void> {
    const result = await takeLock(root, this.#options.owner, this.#options.alive ?? isProcessAlive);
    if (result.state === 'other') {
      this.#locked = false;
      throw new HistoryStoreError('locked', 'Another window keeps this history.');
    }
    if (result.state === 'taken' && this.#locked) {
      // Someone removed our lock meanwhile: what we know of the store may be old.
      this.#parts = null;
    }
    this.#locked = true;
  }

  /** Whether this window may write the history: takes the lock to find out. */
  writable(): Promise<void> {
    return this.#serial(async () => {
      await this.#lock((await this.#store()).root);
    });
  }

  /** The files of `assets/`, real paths kept inside the project. */
  async #assetFiles(root: string): Promise<DiskFile[]> {
    const out: DiskFile[] = [];
    const seen = new Set<string>();
    const visit = async (abs: string, rel: string, depth: number): Promise<void> => {
      if (depth > 32) return;
      let entries: Dirent[];
      try {
        entries = await readdir(abs, { withFileTypes: true });
      } catch (error) {
        if (isMissingError(error)) return;
        throw error;
      }
      for (const entry of entries) {
        const childRel = `${rel}/${entry.name}`;
        const childAbs = join(abs, entry.name);
        if (entry.name.startsWith('.')) continue;
        let isDir = entry.isDirectory();
        let isFile = entry.isFile();
        let target = childAbs;
        if (entry.isSymbolicLink()) {
          try {
            target = await realpath(childAbs);
          } catch {
            continue;
          }
          if (!isWithin(root, target)) continue;
          const info = await stat(target);
          isDir = info.isDirectory();
          isFile = info.isFile();
        }
        if (isDir) {
          const real = entry.isSymbolicLink() ? target : childAbs;
          if (seen.has(real)) continue;
          seen.add(real);
          await visit(childAbs, childRel, depth + 1);
        } else if (isFile && inPoint(childRel)) {
          const info = await stat(target);
          out.push({ path: childRel, abs: childAbs, size: info.size, mtimeMs: info.mtimeMs });
        }
      }
    };
    await visit(absoluteIn(root, ASSETS_DIR), ASSETS_DIR, 0);
    return out;
  }

  /** `msm.project.json` and `content/` as they are on disk (a point of a change outside MSM). */
  async #diskContent(root: string): Promise<Map<string, Uint8Array>> {
    const files = new Map<string, Uint8Array>();
    const project = await readOrNull(absoluteIn(root, PROJECT_FILE));
    if (project === null) throw new HistoryStoreError('not-found', `${PROJECT_FILE} is missing.`);
    files.set(PROJECT_FILE, project);
    const visit = async (abs: string, rel: string, depth: number): Promise<void> => {
      if (depth > 32) return;
      let entries: Dirent[];
      try {
        entries = await readdir(abs, { withFileTypes: true });
      } catch (error) {
        if (isMissingError(error)) return;
        throw error;
      }
      for (const entry of entries) {
        const childRel = `${rel}/${entry.name}`;
        if (entry.name.startsWith('.')) continue;
        if (entry.isDirectory()) await visit(join(abs, entry.name), childRel, depth + 1);
        else if (entry.isFile() && inPoint(childRel)) {
          const buffer = await readFile(join(abs, entry.name));
          files.set(childRel, new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
        }
      }
    };
    await visit(absoluteIn(root, CONTENT_DIR), CONTENT_DIR, 0);
    return files;
  }

  /**
   * Makes a point (ADR 0153 D3, D4). Blobs first, then the manifest, then the index. A save,
   * before or outside point is not made when nothing differs from the newest point.
   */
  record(input: RecordInput): Promise<RecordResult> {
    return this.#serial(async () => {
      const { root, points, blobs, cache } = await this.#store();
      await this.#lock(root);

      const content = new Map<string, Uint8Array>();
      if (input.contentFiles === undefined) {
        for (const [path, bytes] of await this.#diskContent(root)) content.set(path, bytes);
      } else {
        for (const file of input.contentFiles) {
          const allowed =
            file.path === PROJECT_FILE ||
            (file.path.startsWith(`${CONTENT_DIR}/`) && inPoint(file.path));
          if (!allowed || content.has(file.path)) {
            throw new HistoryStoreError('bad-request', 'A file a point cannot hold.', file.path);
          }
          content.set(file.path, file.bytes);
        }
      }
      const projectBytes = content.get(PROJECT_FILE);
      if (projectBytes === undefined) {
        throw new HistoryStoreError('bad-request', `${PROJECT_FILE} is missing.`, PROJECT_FILE);
      }
      const project = summaryOfProjectFile(projectBytes);

      const files: Record<string, PointFile> = {};
      const pending = new Map<string, Uint8Array>();
      for (const [path, bytes] of content) {
        const file = fileOf(path, bytes);
        files[path] = file;
        if (!(await blobs.has(file.sha256))) pending.set(file.sha256, bytes);
      }

      // Pictures and sounds: hashed in place, read only when the cache does not know them or
      // the store lacks their blob.
      const assets = await this.#assetFiles(root);
      await eachLimited(assets, async (asset) => {
        const known = await cache.lookup(asset.path, asset.size, asset.mtimeMs);
        if (known !== undefined && ((await blobs.has(known)) || pending.has(known))) {
          files[asset.path] = { sha256: known, size: asset.size };
          return;
        }
        const buffer = await readFile(asset.abs);
        const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        const sha256 = sha256Hex(bytes);
        files[asset.path] = { sha256, size: bytes.byteLength };
        await cache.remember(asset.path, {
          size: bytes.byteLength,
          mtimeMs: asset.mtimeMs,
          sha256,
        });
        if (!(await blobs.has(sha256))) pending.set(sha256, bytes);
      });
      await cache.keepOnly(new Set(assets.map((asset) => asset.path)));

      const newest = await points.newest();
      if (SKIP_WHEN_SAME.has(input.kind) && newest !== null && sameFiles(newest.files, files)) {
        await cache.flush();
        return { made: false, point: viewOf(newest), blobsWritten: 0, bytesWritten: 0 };
      }

      let bytesWritten = 0;
      const writes = [...pending.entries()];
      await eachLimited(writes, async ([sha256, bytes]) => {
        bytesWritten += await blobs.put(sha256, bytes);
      });

      const sequence = await points.nextSequence();
      const point = createPoint(
        {
          id: `p${sequence}-${randomBytes(4).toString('hex')}`,
          sequence,
          createdAt: new Date(this.#now()).toISOString(),
          kind: input.kind,
          label: input.label,
          ...(input.name === undefined ? {} : { name: input.name }),
          ...(input.reason === undefined ? {} : { reason: input.reason }),
          project,
          files,
        },
        registryOfKindFolders(input.kindFolders),
      );
      await points.write(point);
      await cache.flush();
      return {
        made: true,
        point: viewOf(point),
        blobsWritten: writes.length,
        bytesWritten,
      };
    });
  }

  /** The timeline, oldest first, and the damaged manifests. */
  list(): Promise<{ views: HistoryPointView[]; damaged: { file: string; reason: string }[] }> {
    return this.#serial(async () => {
      const { points } = await this.#store();
      const { views, damaged } = await points.views();
      return { views: [...views], damaged: [...damaged] };
    });
  }

  async #find(points: PointStore, id: string): Promise<HistoryPoint> {
    let point: HistoryPoint | undefined;
    try {
      point = await points.find(id);
    } catch {
      throw new HistoryStoreError('damaged', 'The point is damaged.');
    }
    if (point === undefined) throw new HistoryStoreError('not-found', 'No such point.');
    return point;
  }

  /**
   * A point's manifest and the bytes of `paths` (every file when left out), each checked
   * against the manifest's SHA-256 and size before it is answered.
   */
  read(
    id: string,
    paths?: readonly string[],
  ): Promise<{ point: HistoryPoint; files: HistoryFileBytes[] }> {
    return this.#serial(async () => {
      const { points, blobs } = await this.#store();
      const point = await this.#find(points, id);
      const wanted = paths === undefined ? Object.keys(point.files).sort() : [...new Set(paths)];
      let total = 0;
      for (const path of wanted) {
        const file = point.files[path];
        if (file === undefined)
          throw new HistoryStoreError('bad-request', 'Not in the point.', path);
        total += file.size;
      }
      if (total > HISTORY_READ_MAX_BYTES) {
        throw new HistoryStoreError('too-large', 'Too many bytes at once.');
      }
      const files: HistoryFileBytes[] = [];
      for (const path of wanted) {
        const file = point.files[path] as PointFile;
        try {
          files.push({ path, bytes: await blobs.get(file.sha256, file.size) });
        } catch (error) {
          if (error instanceof DamagedBlobError) {
            throw new HistoryStoreError('damaged', 'A stored file is damaged.', path);
          }
          throw error;
        }
      }
      return { point, files };
    });
  }

  /** Names, renames or (with `null`) unnames a point. */
  name(id: string, name: string | null): Promise<HistoryPointView> {
    return this.#serial(async () => {
      const { root, points } = await this.#store();
      await this.#lock(root);
      const point = await this.#find(points, id);
      const named: HistoryPoint = { ...point };
      if (name === null) delete named.name;
      else named.name = name;
      await points.write(named);
      return viewOf(named);
    });
  }

  /**
   * Deletes a point (only on the user's press) and the blobs only it named.
   *
   * @returns The blobs deleted and their stored bytes.
   */
  delete(id: string): Promise<{ blobsDeleted: number; bytesFreed: number }> {
    return this.#serial(async () => {
      const { root, points, blobs } = await this.#store();
      await this.#lock(root);
      const point = await this.#find(points, id);
      const { points: all } = await points.readAll();
      const sizes = await blobs.sizes();
      await points.remove([point.sequence]);
      const named = new Set<string>();
      for (const other of all) {
        if (other.id === point.id) continue;
        for (const file of Object.values(other.files)) named.add(file.sha256);
      }
      let blobsDeleted = 0;
      let bytesFreed = 0;
      for (const sha256 of new Set(Object.values(point.files).map((file) => file.sha256))) {
        if (named.has(sha256)) continue;
        bytesFreed += sizes.get(sha256) ?? 0;
        await blobs.remove(sha256);
        blobsDeleted++;
      }
      return { blobsDeleted, bytesFreed };
    });
  }

  /** What the history takes on disk. */
  size(): Promise<{ bytes: number; points: number; blobs: number }> {
    return this.#serial(async () => {
      const { root, points } = await this.#store();
      const { views } = await points.views();
      return { ...(await storeSize(root)), points: views.length };
    });
  }

  /** Prunes by ADR 0153 D9's rules and sweeps (a dry run deletes nothing). */
  prune(rules: Omit<PruneRules, 'now'>): Promise<PruneResult> {
    return this.#serial(async () => {
      const { root, points, blobs } = await this.#store();
      if (rules.dryRun !== true) await this.#lock(root);
      return prune(root, points, blobs, { ...rules, now: this.#now() });
    });
  }

  /** Lets the project go: the lock is released (when this window held it). */
  dispose(): Promise<void> {
    return this.#serial(async () => {
      if (!this.#locked) return;
      this.#locked = false;
      try {
        await releaseLock(await this.#real(), this.#options.owner);
      } catch {
        // The folder went away: nothing to release.
      }
    });
  }
}
