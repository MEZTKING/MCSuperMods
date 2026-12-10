/**
 * Refs: `HEAD` (a symbolic ref `ref: refs/heads/<name>` or a detached object name), loose refs
 * under `refs/`, and `packed-refs` (`<id> <name>` lines, `^<id>` peeling the line before, a
 * `#` header). A loose ref wins over a packed one. Every ref name is checked against git's own
 * rules for names (git-check-ref-format) before it becomes a path, so a ref cannot lead the
 * reader outside the repository.
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';
import { isObjectId } from './objects';
import { type GitFileReader, hasControl, joinPath } from './paths';

/** Where the repository's files are: `HEAD` in `gitDir`, everything shared in `commonDir`. */
export interface GitDirs {
  gitDir: string;
  commonDir: string;
}

/** A branch: its short name, its full ref and the commit it names. */
export interface GitBranch {
  name: string;
  ref: string;
  id: string;
}

/** What `HEAD` names. `id` is `null` on a branch with no commit yet. */
export type GitHead =
  | { kind: 'branch'; ref: string; branch: string; id: string | null }
  | { kind: 'detached'; id: string };

/** Packed refs: name to id, and the peeled ids of annotated tags. */
export interface PackedRefs {
  refs: Map<string, string>;
  peeled: Map<string, string>;
}

const BAD_REF_CHARS = /[ ~^:?*[\\]/;

/** True when `name` is a full ref name git itself would make (`refs/heads/main`). */
export function isSafeRefName(name: string): boolean {
  if (!name.startsWith('refs/') || name.endsWith('/') || name.endsWith('.')) return false;
  if (name.includes('..') || name.includes('@{') || name.includes('//')) return false;
  if (hasControl(name) || BAD_REF_CHARS.test(name)) return false;
  for (const part of name.split('/')) {
    if (part.length === 0 || part.startsWith('.') || part.endsWith('.lock')) return false;
  }
  return true;
}

function assertRefName(name: string): void {
  if (!isSafeRefName(name)) {
    throw new GitReadError('unsafe-path', `Ref name ${JSON.stringify(name)}.`);
  }
}

const decoder = new TextDecoder();

async function readTextIfThere(reader: GitFileReader, path: string): Promise<string | undefined> {
  if (!(await reader.exists(path))) return undefined;
  try {
    return decoder.decode(await reader.readFile(path));
  } catch {
    return undefined; // A folder with the name, or gone since: no ref.
  }
}

/** Parses `packed-refs`. Lines with a name git would not make are refused. */
export function parsePackedRefs(text: string): PackedRefs {
  const refs = new Map<string, string>();
  const peeled = new Map<string, string>();
  let last: string | undefined;
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.length === 0 || line.startsWith('#')) continue;
    if (line.startsWith('^')) {
      const id = line.slice(1);
      if (last === undefined || !isObjectId(id)) {
        throw new GitReadError('damaged', 'A peeled line in packed-refs without its ref.');
      }
      peeled.set(last, id);
      continue;
    }
    const space = line.indexOf(' ');
    const id = line.slice(0, space);
    const name = line.slice(space + 1);
    if (space !== 40 || !isObjectId(id)) {
      throw new GitReadError('damaged', `packed-refs line ${JSON.stringify(line)}.`);
    }
    assertRefName(name);
    refs.set(name, id);
    last = name;
  }
  return { refs, peeled };
}

/** Reads the refs of one repository. */
export class GitRefs {
  private packed: PackedRefs | undefined;
  private readonly reader: GitFileReader;
  private readonly dirs: GitDirs;

  constructor(reader: GitFileReader, dirs: GitDirs) {
    this.reader = reader;
    this.dirs = dirs;
  }

  /** `packed-refs`, read once. */
  async packedRefs(): Promise<PackedRefs> {
    if (this.packed !== undefined) return this.packed;
    const text = await readTextIfThere(this.reader, joinPath(this.dirs.commonDir, 'packed-refs'));
    this.packed =
      text === undefined ? { refs: new Map(), peeled: new Map() } : parsePackedRefs(text);
    return this.packed;
  }

  /** The object a full ref names (symbolic refs followed), or `null` when there is none. */
  async resolve(name: string): Promise<string | null> {
    let current = name;
    for (let hops = 0; hops < 6; hops++) {
      assertRefName(current);
      const text = await readTextIfThere(this.reader, joinPath(this.dirs.commonDir, current));
      if (text === undefined) return (await this.packedRefs()).refs.get(current) ?? null;
      const value = text.trim();
      if (value.startsWith('ref:')) {
        current = value.slice(4).trim();
        continue;
      }
      if (!isObjectId(value)) throw new GitReadError('damaged', `Ref ${current} holds ${value}.`);
      return value;
    }
    throw new GitReadError('damaged', `Ref ${name} goes round in circles.`);
  }

  /** What `HEAD` names. */
  async head(): Promise<GitHead> {
    const text = await readTextIfThere(this.reader, joinPath(this.dirs.gitDir, 'HEAD'));
    if (text === undefined) throw new GitReadError('damaged', 'HEAD is missing.');
    const value = text.trim();
    if (value.startsWith('ref:')) {
      const ref = value.slice(4).trim();
      assertRefName(ref);
      const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : ref;
      return { kind: 'branch', ref, branch, id: await this.resolve(ref) };
    }
    if (!isObjectId(value)) throw new GitReadError('damaged', `HEAD holds ${value}.`);
    return { kind: 'detached', id: value };
  }

  /** Every branch, loose and packed, by name. */
  async branches(): Promise<GitBranch[]> {
    const found = new Map<string, string>();
    for (const [ref, id] of (await this.packedRefs()).refs) {
      if (ref.startsWith('refs/heads/')) found.set(ref, id);
    }
    const walk = async (segments: string[]): Promise<void> => {
      const dir = joinPath(this.dirs.commonDir, ...segments);
      for (const entry of await this.reader.list(dir)) {
        const next = [...segments, entry.name];
        const ref = next.join('/');
        if (entry.kind === 'directory') {
          if (isSafeRefName(`${ref}/x`)) await walk(next);
          continue;
        }
        if (!isSafeRefName(ref)) continue; // `main.lock` while git writes: not a branch.
        const id = await this.resolve(ref);
        if (id !== null) found.set(ref, id);
      }
    };
    await walk(['refs', 'heads']);
    return [...found]
      .map(([ref, id]) => ({ name: ref.slice('refs/heads/'.length), ref, id }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
}
