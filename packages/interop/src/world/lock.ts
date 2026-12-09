/**
 * Whether Minecraft has a world open (ADR 0145 A6; B1112, CQ10). The game opens
 * `<world>/session.lock`, writes three bytes into it and locks the whole file for as long as
 * the world is open. The file stays after the game closes, so its presence says nothing; only
 * the lock does. {@link isWorldOpen} looks at the lock from outside and never takes one itself.
 *
 * - Linux: the lock is a POSIX (`fcntl`) write lock, listed in `/proc/locks` with the file's
 *   inode.
 * - Windows: the lock is a mandatory byte-range lock, so reading the file's bytes fails with
 *   `EBUSY` or `EPERM` while the game holds it (verify at implementation on a real machine).
 * - Anything else (macOS): nothing tells from outside yet, so the answer is `unknown`, and
 *   Straight into the save is not offered there.
 *
 * @packageDocumentation
 */

import { worldPath } from './box';

/** The answer of {@link isWorldOpen}. */
export type WorldOpenState = 'open' | 'closed' | 'unknown';

/** What {@link isWorldOpen} asks of the machine the world is on. */
export interface WorldLockFileSystem {
  /** The machine's platform, as `process.platform` names it (`linux`, `win32`, `darwin`). */
  platform: string;
  /**
   * A file's inode number, or `null` when the file does not exist. A `bigint` keeps large
   * numbers whole (`fs.stat` with `bigint: true`).
   */
  inode(path: string): Promise<bigint | number | null>;
  /**
   * Reads a whole file; resolves `null` when it does not exist. When the system refuses the
   * read, the rejection carries the system's `code` (`EBUSY`, `EPERM`), as Node's errors do.
   */
  readFile(path: string): Promise<Uint8Array | null>;
}

/** Where Linux lists the locks held on files. */
export const PROC_LOCKS_PATH = '/proc/locks';

/** The file the game locks while a world is open, inside the world folder. */
export const SESSION_LOCK_FILE = 'session.lock';

/**
 * The inodes that hold a POSIX or open-file-description write lock, from the text of
 * `/proc/locks`. A line reads `1: POSIX  ADVISORY  WRITE 13504 fe:00:15090117 0 EOF` (a waiting
 * lock has `->` after the number and is left out, as are `FLOCK` locks, which Java does not
 * take and which a second `flock` does not see).
 *
 * @returns The inode numbers as decimal strings.
 */
export function lockedInodes(procLocks: string): Set<string> {
  const inodes = new Set<string>();
  for (const line of procLocks.split('\n')) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 6 || fields[1] === '->') continue;
    const [, kind, , access, , file] = fields;
    if ((kind !== 'POSIX' && kind !== 'OFDLCK') || access !== 'WRITE') continue;
    const inode = file?.split(':')[2];
    if (inode !== undefined && /^\d+$/.test(inode)) inodes.add(inode);
  }
  return inodes;
}

/** Error codes of a read that the game's lock on the file refuses (Windows). */
const LOCKED_READ_CODES: ReadonlySet<string> = new Set(['EBUSY', 'EPERM']);

/**
 * Tells whether the game has the world open, without disturbing it.
 *
 * `closed` is only answered when the check itself worked: a world without a `session.lock` has
 * never been opened and is closed; anything the check cannot read gives `unknown`. A caller
 * that writes into the save must treat `unknown` as it treats `open`.
 *
 * @param fs - The machine's platform and the two reads the check needs.
 * @param worldDir - The world folder (the one that holds `level.dat`).
 */
export async function isWorldOpen(
  fs: WorldLockFileSystem,
  worldDir: string,
): Promise<WorldOpenState> {
  const lock = worldPath(worldDir, SESSION_LOCK_FILE);
  try {
    if (fs.platform === 'linux') {
      const inode = await fs.inode(lock);
      if (inode === null) return 'closed';
      const locks = await fs.readFile(PROC_LOCKS_PATH);
      if (locks === null) return 'unknown';
      return lockedInodes(new TextDecoder().decode(locks)).has(String(inode)) ? 'open' : 'closed';
    }
    if (fs.platform === 'win32') {
      try {
        await fs.readFile(lock);
        return 'closed';
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return typeof code === 'string' && LOCKED_READ_CODES.has(code) ? 'open' : 'unknown';
      }
    }
  } catch {
    return 'unknown';
  }
  return 'unknown';
}
