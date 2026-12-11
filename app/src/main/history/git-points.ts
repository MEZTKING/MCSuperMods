/**
 * Git in the history (ADR 0153 D8): the commits that touched a mod's files, read by
 * `@msm/interop`'s own reader, and a commit's files as a point of kind `git` (never stored).
 * Read only: no file under `.git` is written, no `git` program, hook or other program is run.
 * Main's reader keeps pack files open between ranges (a pack is read in many small pieces) and
 * inflates with Node's own zlib.
 *
 * @packageDocumentation
 */

import { type FileHandle, open, readdir, readFile, stat } from 'node:fs/promises';
import { constants, inflateSync } from 'node:zlib';
import {
  createPoint,
  elementBodyBytes,
  type HistoryPoint,
  inPoint,
  type PointFile,
  PROJECT_FILE,
  summaryOfProjectFile,
} from '@msm/core';
import {
  GIT_LOG_LIMIT,
  type GitCommit,
  type GitDirEntry,
  type GitFileReader,
  type GitInflate,
  type GitRepository,
  isGitReadError,
  openProjectRepository,
} from '@msm/interop';
import type { HistoryFileBytes, HistoryGitCommitView } from '../../shared/history';
import { sha256Hex } from './files';
import { registryOfKindFolders } from './kind-folders';

/** Node's zlib as the reader's inflate: whole objects, or as much of a prefix as inflates. */
export const nodeGitInflate: GitInflate = (bytes, options) => {
  const out =
    options?.partial === true
      ? inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH })
      : inflateSync(bytes);
  return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
};

/** The most files kept open at once by {@link NodeGitReader}. */
const OPEN_FILES = 16;

/**
 * A {@link GitFileReader} over `node:fs/promises` that keeps the files it reads ranges of open
 * (the newest {@link OPEN_FILES}), so walking a pack does not open it for every object.
 */
export class NodeGitReader implements GitFileReader {
  readonly #handles = new Map<string, Promise<FileHandle>>();

  async readFile(path: string): Promise<Uint8Array> {
    const buffer = await readFile(path);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }

  async readRange(path: string, offset: number, length: number): Promise<Uint8Array> {
    let handle = this.#handles.get(path);
    if (handle === undefined) {
      handle = open(path, 'r');
      this.#handles.set(path, handle);
      handle.catch(() => this.#handles.delete(path));
      while (this.#handles.size > OPEN_FILES) {
        const [oldest, closing] = this.#handles.entries().next().value as [
          string,
          Promise<FileHandle>,
        ];
        this.#handles.delete(oldest);
        void closing.then((h) => h.close()).catch(() => undefined);
      }
    } else {
      // Newest last, so the least used closes first.
      this.#handles.delete(path);
      this.#handles.set(path, handle);
    }
    const out = new Uint8Array(length);
    const { bytesRead } = await (await handle).read(out, 0, length, offset);
    return out.subarray(0, bytesRead);
  }

  async exists(path: string): Promise<boolean> {
    try {
      await stat(path);
      return true;
    } catch {
      return false;
    }
  }

  async list(path: string): Promise<GitDirEntry[]> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      const out: GitDirEntry[] = [];
      for (const entry of entries) {
        if (entry.isDirectory()) out.push({ name: entry.name, kind: 'directory', size: 0 });
        else if (entry.isFile()) {
          out.push({
            name: entry.name,
            kind: 'file',
            size: (await stat(`${path}/${entry.name}`)).size,
          });
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  /** Closes every open file. */
  async close(): Promise<void> {
    const handles = [...this.#handles.values()];
    this.#handles.clear();
    for (const handle of handles) {
      try {
        await (await handle).close();
      } catch {
        // Never opened, or closed already.
      }
    }
  }
}

/** The paths of a mod in a repository (ADR 0153 D1): its project file, content and assets. */
export const MOD_PATHS = [PROJECT_FILE, 'content', 'assets'] as const;

/** A refusal of the Git half, in one sentence. */
export class GitPointsError extends Error {
  readonly code: 'no-repository' | 'git-unreadable' | 'not-found' | 'too-large';
  constructor(code: GitPointsError['code'], message: string) {
    super(message);
    this.name = 'GitPointsError';
    this.code = code;
  }
}

function viewOfCommit(commit: GitCommit): HistoryGitCommitView {
  return {
    commit: commit.id,
    subject: commit.subject,
    author: commit.author.name,
    createdAt: new Date(commit.author.time).toISOString(),
  };
}

/** The reader's sentence for a refusal, or `undefined` for any other error. */
function refusalSentence(error: unknown): string | undefined {
  return isGitReadError(error) ? error.message : undefined;
}

/** What {@link GitPoints.read} answers. */
export interface GitPointRead {
  point: HistoryPoint;
  files: HistoryFileBytes[];
  /** Files Git LFS keeps outside the repository: left out of the point. */
  lfs: string[];
}

/** One project's Git history, read only. */
export class GitPoints {
  readonly #root: string;
  readonly #reader = new NodeGitReader();
  #repository: Promise<GitRepository | null> | null = null;
  /** Blob id to SHA-256, so a file met again is not hashed again. */
  readonly #hashes = new Map<string, { sha256: string; bodySha256?: string }>();

  /** @param root - The project's real path. */
  constructor(root: string) {
    this.#root = root;
  }

  async #repo(): Promise<GitRepository | null> {
    this.#repository ??= openProjectRepository(this.#root, this.#reader, {
      inflate: nodeGitInflate,
    });
    try {
      return await this.#repository;
    } catch (error) {
      this.#repository = null;
      throw new GitPointsError(
        'git-unreadable',
        refusalSentence(error) ?? 'Part of this Git repository cannot be read.',
      );
    }
  }

  /** The newest commits that touched the mod's files, newest first. */
  async log(limit = GIT_LOG_LIMIT): Promise<{
    repository: boolean;
    commits: HistoryGitCommitView[];
    sentence: string | null;
  }> {
    const repo = await this.#repo();
    if (repo === null) return { repository: false, commits: [], sentence: null };
    try {
      const log = await repo.log({ paths: MOD_PATHS, limit });
      return {
        repository: true,
        commits: log.commits.map(viewOfCommit),
        sentence: log.sentence ?? null,
      };
    } catch (error) {
      const sentence = refusalSentence(error);
      if (sentence === undefined) throw error;
      throw new GitPointsError('git-unreadable', sentence);
    }
  }

  /**
   * A commit's mod files as a point of kind `git`: each file's SHA-256 from its bytes, the
   * project from its `msm.project.json`, and the bytes of `paths` (every file when left out).
   */
  async read(
    commitId: string,
    options: { paths?: readonly string[]; kindFolders?: Record<string, string>; maxBytes: number },
  ): Promise<GitPointRead> {
    const repo = await this.#repo();
    if (repo === null) {
      throw new GitPointsError('no-repository', "This mod's folder is not in a Git repository.");
    }
    try {
      const commit = await repo.readCommit(commitId);
      const tree = await repo.readTreeFiles(commitId, { paths: MOD_PATHS, sizes: true });
      const wanted = options.paths === undefined ? null : new Set(options.paths);
      const files: Record<string, PointFile> = {};
      const out: HistoryFileBytes[] = [];
      const lfs: string[] = [];
      let projectBytes: Uint8Array | undefined;
      let total = 0;
      for (const file of tree.files) {
        if (!inPoint(file.path)) continue;
        const known = this.#hashes.get(file.id);
        const needBytes = wanted === null || wanted.has(file.path) || file.path === PROJECT_FILE;
        let bytes: Uint8Array | undefined;
        if (known === undefined || needBytes) {
          const blob = await repo.readBlob(file.id);
          if (blob.lfsPointer !== undefined) {
            lfs.push(file.path);
            continue;
          }
          bytes = blob.bytes;
        }
        let hashes = known;
        if (hashes === undefined) {
          const data = bytes as Uint8Array;
          hashes = { sha256: sha256Hex(data) };
          if (file.path.startsWith('content/') && file.path.endsWith('.json')) {
            const body = elementBodyBytes(data);
            if (body !== undefined) hashes.bodySha256 = sha256Hex(body);
          }
          this.#hashes.set(file.id, hashes);
        }
        files[file.path] = {
          sha256: hashes.sha256,
          size: bytes?.byteLength ?? file.size,
          ...(hashes.bodySha256 === undefined ? {} : { bodySha256: hashes.bodySha256 }),
        };
        if (file.path === PROJECT_FILE) projectBytes = bytes;
        if (bytes !== undefined && (wanted === null || wanted.has(file.path))) {
          total += bytes.byteLength;
          if (total > options.maxBytes) {
            throw new GitPointsError('too-large', 'That is too much to read at once.');
          }
          out.push({ path: file.path, bytes });
        }
      }
      if (projectBytes === undefined) {
        throw new GitPointsError('not-found', 'This commit holds no MCSuperMods mod.');
      }
      const point = createPoint(
        {
          id: `git-${commit.id}`,
          sequence: 0,
          createdAt: new Date(commit.author.time).toISOString(),
          kind: 'git',
          label: commit.subject,
          project: summaryOfProjectFile(projectBytes),
          files,
        },
        registryOfKindFolders(options.kindFolders),
      );
      return { point, files: out, lfs };
    } catch (error) {
      if (error instanceof GitPointsError) throw error;
      const sentence = refusalSentence(error);
      if (sentence === undefined) throw error;
      throw new GitPointsError(
        isGitReadError(error, 'object-too-large') ? 'too-large' : 'git-unreadable',
        sentence,
      );
    }
  }

  /** Closes the files the reader keeps open. */
  close(): Promise<void> {
    this.#repository = null;
    return this.#reader.close();
  }
}
