/**
 * The file reader the git reader is given, and the path arithmetic it does itself (no
 * `node:path`, so the reader runs anywhere). Paths handed to the reader are absolute, with
 * forward slashes: `/home/a/mod/.git/HEAD` or `C:/Users/a/mod/.git/HEAD` (Node on Windows takes
 * forward slashes). A path the reader is asked for is always built from checked segments.
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';

/** One entry of a folder, as {@link GitFileReader.list} answers it. */
export interface GitDirEntry {
  name: string;
  kind: 'file' | 'directory';
  /** The size in bytes (files; directories may answer 0). */
  size: number;
}

/**
 * What the git reader may do with files: read, never write. A Node adapter in main answers
 * these over `node:fs/promises`; tests answer them from memory or a temporary folder.
 */
export interface GitFileReader {
  /** A whole file. Throws when it is missing or is a folder. */
  readFile(path: string): Promise<Uint8Array>;
  /** Up to `length` bytes from `offset`: fewer only at the end of the file. */
  readRange(path: string, offset: number, length: number): Promise<Uint8Array>;
  /** True when a file or folder is at `path`. */
  exists(path: string): Promise<boolean>;
  /** The entries of a folder; an empty list when it is missing. */
  list(path: string): Promise<GitDirEntry[]>;
}

/** Forward slashes, no repeated or trailing slash (but the root's own). */
export function normaliseSlashes(path: string): string {
  let out = path.replace(/\\/g, '/');
  const unc = out.startsWith('//');
  out = out.replace(/\/{2,}/g, '/');
  if (unc) out = `/${out}`;
  if (out.length > 1 && out.endsWith('/') && !/^[A-Za-z]:\/$/.test(out)) out = out.slice(0, -1);
  return out;
}

/** True for `/x`, `C:/x` and `//server/share/x` (after {@link normaliseSlashes}). */
export function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:\//.test(path) || /^[A-Za-z]:$/.test(path);
}

/** The root part of an absolute path (`/`, `C:/`, `//server/share/`) and the rest's segments. */
function splitAbsolute(path: string): { root: string; segments: string[] } {
  const p = normaliseSlashes(path);
  let root: string;
  let rest: string;
  const uncMatch = /^\/\/[^/]+\/[^/]+/.exec(p);
  if (uncMatch !== null) {
    root = `${uncMatch[0]}/`;
    rest = p.slice(uncMatch[0].length);
  } else if (/^[A-Za-z]:/.test(p)) {
    root = `${p.slice(0, 2)}/`;
    rest = p.slice(2);
  } else {
    root = '/';
    rest = p;
  }
  return { root, segments: rest.split('/').filter((s) => s.length > 0) };
}

/** `.` and `..` resolved; `..` never climbs above the root. */
function collapse(segments: string[]): string[] {
  const out: string[] = [];
  for (const segment of segments) {
    if (segment === '.') continue;
    if (segment === '..') out.pop();
    else out.push(segment);
  }
  return out;
}

/** An absolute path from `base` and a path that may be relative to it. */
export function resolvePath(base: string, path: string): string {
  const p = normaliseSlashes(path);
  const { root, segments } = isAbsolutePath(p)
    ? splitAbsolute(p)
    : (() => {
        const b = splitAbsolute(base);
        return { root: b.root, segments: [...b.segments, ...p.split('/')] };
      })();
  const kept = collapse(segments);
  return kept.length === 0 ? root : `${root}${kept.join('/')}`;
}

/** The folder holding `path`; the root answers itself. */
export function parentPath(path: string): string {
  const { root, segments } = splitAbsolute(path);
  if (segments.length === 0) return root;
  segments.pop();
  return segments.length === 0 ? root : `${root}${segments.join('/')}`;
}

/** `path` with checked segments added. Each segment is one name: no slash, not `.` or `..`. */
export function joinPath(path: string, ...segments: string[]): string {
  let out = normaliseSlashes(path);
  for (const segment of segments) {
    for (const part of segment.split('/')) {
      assertSafeName(part, segment);
      out = out.endsWith('/') ? `${out}${part}` : `${out}/${part}`;
    }
  }
  return out;
}

/** The segments of `path` below `base`, or `null` when `path` is not inside `base`. */
export function relativeSegments(base: string, path: string): string[] | null {
  const b = splitAbsolute(base);
  const p = splitAbsolute(path);
  if (b.root.toLowerCase() !== p.root.toLowerCase()) return null;
  const bs = collapse(b.segments);
  const ps = collapse(p.segments);
  if (ps.length < bs.length) return null;
  for (let i = 0; i < bs.length; i++) if (bs[i] !== ps[i]) return null;
  return ps.slice(bs.length);
}

/** Refuses a name that is empty, `.`, `..`, or holds a slash, a backslash or a control character. */
export function assertSafeName(name: string, context = name): void {
  if (
    name.length === 0 ||
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\\') ||
    hasControl(name)
  ) {
    throw new GitReadError('unsafe-path', `Unsafe path segment in ${JSON.stringify(context)}.`);
  }
}

/** True when the text holds a character below U+0020 or U+007F. */
export function hasControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return true;
  }
  return false;
}

/**
 * Checks a project-relative path given by a caller (`content`, `assets/x/y.png`) and answers its
 * segments. Empty answers no segments (the whole project folder).
 */
export function projectPathSegments(path: string): string[] {
  const p = path.replace(/\\/g, '/');
  if (p === '' || p === '.') return [];
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) {
    throw new GitReadError('unsafe-path', `Not a project-relative path: ${JSON.stringify(path)}.`);
  }
  const segments = p.split('/').filter((s) => s.length > 0);
  for (const s of segments) assertSafeName(s, path);
  return segments;
}
