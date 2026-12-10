/**
 * Finding and opening a repository (ADR 0153 D8). `findRepository` walks up from the project
 * folder to the first `.git` (a folder, or a file `gitdir: <path>` as worktrees and submodules
 * write) and stops at the file system's root; `openRepository` reads `config` (SHA-256 and
 * reftable repositories are refused), the refs and the object store, and answers a
 * {@link GitRepository}: HEAD, branches, commits, trees, the files of a commit and a blob's
 * bytes, all read, nothing written, no program started.
 *
 * @packageDocumentation
 */

import { type GitCommit, parseCommit, parseTag } from './commit';
import { GitReadError } from './errors';
import { type GitLog, type GitLogOptions, readGitLog } from './log';
import {
  assertObjectId,
  fflateGitInflate,
  type GitInflate,
  type GitObjectLimits,
  GitObjectStore,
} from './objects';
import {
  assertSafeName,
  type GitFileReader,
  hasControl,
  isAbsolutePath,
  joinPath,
  normaliseSlashes,
  parentPath,
  projectPathSegments,
  relativeSegments,
  resolvePath,
} from './paths';
import { type GitBranch, type GitHead, GitRefs, isSafeRefName } from './refs';
import { type GitTreeEntry, parseTree } from './tree';

/** Where a project's repository is. Paths are absolute with forward slashes. */
export interface GitLocation {
  /** The folder holding `.git`: the repository's working tree. */
  workTree: string;
  /** The git directory: `HEAD` and this worktree's own files. */
  gitDir: string;
  /** The shared git directory: `objects/`, `refs/`, `packed-refs`, `config`. */
  commonDir: string;
  /** The project folder below `workTree`, as `/`-joined segments (`''` at the top). */
  projectPath: string;
}

const decoder = new TextDecoder();

async function readText(reader: GitFileReader, path: string): Promise<string | undefined> {
  if (!(await reader.exists(path))) return undefined;
  try {
    return decoder.decode(await reader.readFile(path));
  } catch {
    return undefined;
  }
}

/**
 * Finds the repository holding `projectRoot` (an absolute path), or `null` when there is none.
 * The first `.git` found going up decides: one that is not a repository (no `HEAD`, no
 * `objects/`, a `.git` file naming nothing) answers `null` rather than a repository further up.
 * A `.git` file naming a path with control characters is refused.
 */
export async function findRepository(
  projectRoot: string,
  reader: GitFileReader,
): Promise<GitLocation | null> {
  const start = normaliseSlashes(projectRoot);
  if (!isAbsolutePath(start) || hasControl(start)) {
    throw new GitReadError('unsafe-path', `The project folder ${JSON.stringify(projectRoot)}.`);
  }
  const project = resolvePath('/', start);
  let dir = project;
  for (;;) {
    const dotGit = joinPath(dir, '.git');
    if (await reader.exists(dotGit)) {
      const gitDir = await gitDirOf(reader, dir, dotGit);
      if (gitDir === null) return null;
      const commonText = await readText(reader, joinPath(gitDir, 'commondir'));
      const commonDir =
        commonText === undefined ? gitDir : checkedPath(gitDir, firstLine(commonText));
      if (!(await reader.exists(joinPath(commonDir, 'objects')))) return null;
      const below = relativeSegments(dir, project) ?? [];
      return { workTree: dir, gitDir, commonDir, projectPath: below.join('/') };
    }
    const up = parentPath(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function firstLine(text: string): string {
  const nl = text.indexOf('\n');
  const line = nl < 0 ? text : text.slice(0, nl);
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function checkedPath(base: string, value: string): string {
  if (value.length === 0 || hasControl(value)) {
    throw new GitReadError('unsafe-path', `A git directory named ${JSON.stringify(value)}.`);
  }
  return resolvePath(base, value);
}

async function gitDirOf(
  reader: GitFileReader,
  dir: string,
  dotGit: string,
): Promise<string | null> {
  if (await reader.exists(joinPath(dotGit, 'HEAD'))) return dotGit;
  const text = await readText(reader, dotGit);
  if (text === undefined || !text.startsWith('gitdir:')) return null;
  const gitDir = checkedPath(dir, firstLine(text).slice('gitdir:'.length).trim());
  return (await reader.exists(joinPath(gitDir, 'HEAD'))) ? gitDir : null;
}

/** A small reader of git's `config`: `section.key` (lower case) to the last value. */
export function parseGitConfig(text: string): Map<string, string> {
  const values = new Map<string, string>();
  let section = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith('#') || line.startsWith(';')) continue;
    const header = /^\[([A-Za-z0-9.-]+)(?:\s+"(.*)")?\]/.exec(line);
    if (header !== null) {
      const name = (header[1] as string).toLowerCase();
      section = header[2] === undefined ? name : `${name}.${header[2]}`;
      continue;
    }
    const pair = /^([A-Za-z][A-Za-z0-9-]*)\s*(?:=\s*(.*))?$/.exec(line);
    if (pair === null) continue;
    let value = (pair[2] ?? 'true').replace(/\s[#;].*$/, '').trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2)
      value = value.slice(1, -1);
    values.set(`${section}.${(pair[1] as string).toLowerCase()}`, value);
  }
  return values;
}

/** Options of {@link openRepository}. */
export interface OpenRepositoryOptions {
  /** Inflate (fflate when left out; Node's `zlib` in main). */
  inflate?: GitInflate;
  /** Limits of the object store. */
  limits?: Partial<GitObjectLimits>;
}

/** A file of a commit's tree, by its project-relative path. */
export interface GitTreeFile {
  /** Project-relative, `/`-separated. */
  path: string;
  id: string;
  /** Bytes; `-1` when sizes were not asked for. */
  size: number;
  executable: boolean;
  /** True when the file is a Git LFS pointer (asked with `lfs: true`). */
  lfs?: boolean;
}

/** What {@link GitRepository.readTreeFiles} finds. */
export interface GitTreeFiles {
  commit: string;
  tree: string;
  files: GitTreeFile[];
  /** Symbolic links, never followed. */
  symlinks: string[];
  /** Submodules: folders whose files are in another repository ({@link GIT_SUBMODULE_SENTENCE}). */
  submodules: string[];
}

/** Options of {@link GitRepository.readTreeFiles}. */
export interface ReadTreeFilesOptions {
  /** Project-relative paths (a file or a folder); left out or empty: the whole project folder. */
  paths?: readonly string[];
  /** Read each file's size (on by default). */
  sizes?: boolean;
  /** Read files of at most 1 KB to see whether they are Git LFS pointers (off by default). */
  lfs?: boolean;
}

/** A Git LFS pointer: the object it names and its size. */
export interface GitLfsPointer {
  oid: string;
  size: number;
}

/** A blob read. */
export interface GitBlob {
  id: string;
  bytes: Uint8Array;
  /** Set when the blob is a Git LFS pointer: the file itself is not in the repository. */
  lfsPointer?: GitLfsPointer;
}

/** The first line of a Git LFS pointer. */
export const GIT_LFS_POINTER_START = 'version https://git-lfs.github.com/spec/v1';

/** Reads a Git LFS pointer, or `undefined` when the bytes are not one. */
export function parseLfsPointer(bytes: Uint8Array): GitLfsPointer | undefined {
  if (bytes.length > 1024) return undefined;
  const text = decoder.decode(bytes);
  if (!text.startsWith(`${GIT_LFS_POINTER_START}\n`)) return undefined;
  const oid = /^oid sha256:([0-9a-f]{64})$/m.exec(text)?.[1];
  const size = /^size ([0-9]+)$/m.exec(text)?.[1];
  if (oid === undefined || size === undefined) return undefined;
  return { oid, size: Number(size) };
}

const TREE_CACHE_ENTRIES = 4096;

/** A repository opened for reading. */
export class GitRepository {
  readonly refs: GitRefs;
  readonly objects: GitObjectStore;
  private readonly commits = new Map<string, GitCommit>();
  private readonly trees = new Map<string, GitTreeEntry[]>();
  private readonly projectSegments: string[];
  readonly location: GitLocation;
  /** The ids `shallow` lists: commits whose parents this copy does not have. */
  readonly shallow: ReadonlySet<string>;

  constructor(
    location: GitLocation,
    reader: GitFileReader,
    shallow: ReadonlySet<string>,
    options: OpenRepositoryOptions,
  ) {
    this.location = location;
    this.shallow = shallow;
    this.refs = new GitRefs(reader, location);
    this.objects = new GitObjectStore(
      reader,
      joinPath(location.commonDir, 'objects'),
      options.inflate ?? fflateGitInflate,
      options.limits,
    );
    this.projectSegments = location.projectPath === '' ? [] : location.projectPath.split('/');
  }

  /** What `HEAD` names. */
  head(): Promise<GitHead> {
    return this.refs.head();
  }

  /** Every branch. */
  branches(): Promise<GitBranch[]> {
    return this.refs.branches();
  }

  /**
   * The commit a name gives: `HEAD`, a full ref (`refs/heads/main`), a branch's short name, or
   * an object id; annotated tags are peeled. `null` when `HEAD` or the ref names nothing yet.
   */
  async resolveCommit(name = 'HEAD'): Promise<string | null> {
    let id: string | null;
    if (name === 'HEAD') id = (await this.refs.head()).id;
    else if (/^[0-9a-f]{40}$/.test(name)) id = name;
    else if (name.startsWith('refs/')) id = await this.refs.resolve(name);
    else if (isSafeRefName(`refs/heads/${name}`))
      id = await this.refs.resolve(`refs/heads/${name}`);
    else throw new GitReadError('unsafe-path', `Ref name ${JSON.stringify(name)}.`);
    for (let hops = 0; id !== null && hops < 8; hops++) {
      const object = await this.objects.read(id);
      if (object.type === 'commit') return id;
      if (object.type !== 'tag') throw new GitReadError('damaged', `${id} is a ${object.type}.`);
      id = parseTag(id, object.bytes).object;
    }
    if (id === null) return null;
    throw new GitReadError('damaged', `${name} does not lead to a commit.`);
  }

  /** A commit, read once. */
  async readCommit(id: string): Promise<GitCommit> {
    const known = this.commits.get(id);
    if (known !== undefined) return known;
    const commit = parseCommit(id, await this.objects.readTyped(id, 'commit'));
    this.commits.set(id, commit);
    return commit;
  }

  /** A tree's entries, read once (a few thousand kept). */
  async readTree(id: string): Promise<GitTreeEntry[]> {
    const known = this.trees.get(id);
    if (known !== undefined) return known;
    const entries = parseTree(id, await this.objects.readTyped(id, 'tree'));
    if (this.trees.size >= TREE_CACHE_ENTRIES) {
      const oldest = this.trees.keys().next();
      if (oldest.done !== true) this.trees.delete(oldest.value);
    }
    this.trees.set(id, entries);
    return entries;
  }

  /**
   * The entry at repository-relative segments below a tree, or `null` when there is none. The
   * empty path answers the tree itself as a `tree` entry.
   */
  async entryAt(treeId: string, segments: readonly string[]): Promise<GitTreeEntry | null> {
    let entry: GitTreeEntry = { name: '', mode: '40000', kind: 'tree', id: treeId };
    for (const segment of segments) {
      if (entry.kind !== 'tree') return null;
      const found = (await this.readTree(entry.id)).find((e) => e.name === segment);
      if (found === undefined) return null;
      entry = found;
    }
    return entry;
  }

  /** Project-relative paths as repository-relative segments. */
  repositorySegments(projectPath: string): string[] {
    return [...this.projectSegments, ...projectPathSegments(projectPath)];
  }

  /** The commits that touched the given paths, newest first ({@link readGitLog}). */
  log(options: GitLogOptions = {}): Promise<GitLog> {
    return readGitLog(this, options);
  }

  /**
   * The files of a commit below the project folder (and below `paths` when given), with their
   * blob ids and sizes, by project-relative path in tree order.
   */
  async readTreeFiles(commitId: string, options: ReadTreeFilesOptions = {}): Promise<GitTreeFiles> {
    assertObjectId(commitId);
    const commit = await this.readCommit(commitId);
    const result: GitTreeFiles = {
      commit: commitId,
      tree: commit.tree,
      files: [],
      symlinks: [],
      submodules: [],
    };
    const wanted = options.paths === undefined || options.paths.length === 0 ? [''] : options.paths;
    const seen = new Set<string>();
    for (const path of wanted) {
      const projectSegments = projectPathSegments(path);
      const entry = await this.entryAt(commit.tree, [...this.projectSegments, ...projectSegments]);
      if (entry === null) continue;
      await this.collect(entry, projectSegments, result, seen, options);
    }
    return result;
  }

  private async collect(
    entry: GitTreeEntry,
    segments: string[],
    result: GitTreeFiles,
    seen: Set<string>,
    options: ReadTreeFilesOptions,
  ): Promise<void> {
    const path = segments.join('/');
    if (seen.has(path)) return;
    seen.add(path);
    switch (entry.kind) {
      case 'tree':
        for (const child of await this.readTree(entry.id)) {
          assertSafeName(child.name, `${path}/${child.name}`);
          await this.collect(child, [...segments, child.name], result, seen, options);
        }
        return;
      case 'symlink':
        result.symlinks.push(path);
        return;
      case 'submodule':
        result.submodules.push(path);
        return;
      default: {
        const size = options.sizes === false ? -1 : (await this.objects.header(entry.id)).size;
        const file: GitTreeFile = {
          path,
          id: entry.id,
          size,
          executable: entry.kind === 'executable',
        };
        if (options.lfs === true && size >= 0 && size <= 1024) {
          const blob = await this.readBlob(entry.id);
          if (blob.lfsPointer !== undefined) file.lfs = true;
        }
        result.files.push(file);
      }
    }
  }

  /**
   * A blob's bytes. Refuses one over `maxBytes` (64 MB when left out) before inflating it, and
   * names a Git LFS pointer.
   */
  async readBlob(id: string, options: { maxBytes?: number } = {}): Promise<GitBlob> {
    const maxBytes = options.maxBytes ?? this.objects.maxObjectBytes;
    const header = await this.objects.header(id);
    if (header.type !== 'blob') throw new GitReadError('damaged', `${id} is a ${header.type}.`);
    if (header.size > maxBytes) {
      throw new GitReadError('object-too-large', `${id} is ${header.size} bytes.`);
    }
    const bytes = await this.objects.readTyped(id, 'blob');
    const blob: GitBlob = { id, bytes };
    const pointer = parseLfsPointer(bytes);
    if (pointer !== undefined) blob.lfsPointer = pointer;
    return blob;
  }
}

/**
 * Opens a found repository. Refuses a SHA-256 repository (`extensions.objectformat`), a
 * reftable one (`extensions.refstorage`) and a repository format version above 1.
 */
export async function openRepository(
  location: GitLocation,
  reader: GitFileReader,
  options: OpenRepositoryOptions = {},
): Promise<GitRepository> {
  const configText = await readText(reader, joinPath(location.commonDir, 'config'));
  const config = parseGitConfig(configText ?? '');
  const version = config.get('core.repositoryformatversion') ?? '0';
  if (version !== '0' && version !== '1') {
    throw new GitReadError('unsupported', `Repository format version ${version}.`);
  }
  const format = config.get('extensions.objectformat')?.toLowerCase();
  if (format !== undefined && format !== 'sha1') throw new GitReadError('sha256', format);
  const refStorage = config.get('extensions.refstorage')?.toLowerCase();
  if (refStorage !== undefined && refStorage !== 'files')
    throw new GitReadError('reftable', refStorage);
  const shallowText = await readText(reader, joinPath(location.commonDir, 'shallow'));
  const shallow = new Set<string>();
  for (const line of (shallowText ?? '').split('\n')) {
    const id = line.trim();
    if (/^[0-9a-f]{40}$/.test(id)) shallow.add(id);
  }
  return new GitRepository(location, reader, shallow, options);
}

/**
 * Finds and opens the repository of a project folder, or answers `null` when the folder is in
 * none. Refusals are thrown as {@link GitReadError}.
 */
export async function openProjectRepository(
  projectRoot: string,
  reader: GitFileReader,
  options: OpenRepositoryOptions = {},
): Promise<GitRepository | null> {
  const location = await findRepository(projectRoot, reader);
  return location === null ? null : openRepository(location, reader, options);
}
