/**
 * Tree objects: entries of `<octal mode> <name>\0<20-byte id>`. Names git itself refuses to
 * write (empty, `.`, `..`, `.git` in any case, holding a slash) are refused here, so a path
 * built from a tree never leaves the tree.
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';
import { bytesToId } from './objects';

/** What an entry is, from its mode. */
export type GitTreeEntryKind = 'file' | 'executable' | 'symlink' | 'tree' | 'submodule';

/** One entry of a tree. */
export interface GitTreeEntry {
  name: string;
  /** The mode as git writes it (`100644`, `40000`). */
  mode: string;
  kind: GitTreeEntryKind;
  id: string;
}

function kindOf(mode: string): GitTreeEntryKind | undefined {
  switch (mode) {
    case '40000':
    case '040000':
      return 'tree';
    case '100644':
    case '100664': // Written by very old git; read as a plain file.
    case '100640':
      return 'file';
    case '100755':
      return 'executable';
    case '120000':
      return 'symlink';
    case '160000':
      return 'submodule';
    default:
      return undefined;
  }
}

const decoder = new TextDecoder();

/** Parses a tree object's bytes. */
export function parseTree(id: string, bytes: Uint8Array): GitTreeEntry[] {
  const entries: GitTreeEntry[] = [];
  let at = 0;
  while (at < bytes.length) {
    const space = bytes.indexOf(0x20, at);
    const nul = space < 0 ? -1 : bytes.indexOf(0, space + 1);
    if (space < 0 || nul < 0 || nul + 21 > bytes.length) {
      throw new GitReadError('damaged', `Tree ${id} cut short.`);
    }
    const mode = decoder.decode(bytes.subarray(at, space));
    const name = decoder.decode(bytes.subarray(space + 1, nul));
    const kind = kindOf(mode);
    if (kind === undefined) throw new GitReadError('damaged', `Tree ${id} has the mode ${mode}.`);
    if (
      name.length === 0 ||
      name === '.' ||
      name === '..' ||
      name.toLowerCase() === '.git' ||
      name.includes('/')
    ) {
      throw new GitReadError('unsafe-path', `Tree ${id} names ${JSON.stringify(name)}.`);
    }
    entries.push({ name, mode, kind, id: bytesToId(bytes, nul + 1) });
    at = nul + 21;
  }
  return entries;
}
