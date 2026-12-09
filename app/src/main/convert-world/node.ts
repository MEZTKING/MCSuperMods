/**
 * Convert a world's Node adapters (B1145): the file system the copy goes through, the process
 * starter of the converter and the game's server (no shell, a forced stop after a polite one),
 * a folder's size, and the lock check of a Bedrock world. No `electron`.
 *
 * @packageDocumentation
 */

import { spawn } from 'node:child_process';
import { copyFile, lstat, readdir, readFile, stat, statfs } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import {
  type ConvertFileSystem,
  type ConvertProcess,
  isWorldOpen,
  SESSION_LOCK_FILE,
  type StartProcess,
  type WorldLockFileSystem,
  type WorldOpenState,
} from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';

/** How long a process may take to end after a polite stop before it is ended by force. */
export const FORCE_STOP_AFTER_MS = 5000;

/** The copy's file system over `node:fs`. */
export function nodeConvertFileSystem(): ConvertFileSystem {
  return {
    ...createNodeInstallFileSystem(),
    async stat(absPath) {
      try {
        const info = await stat(normalize(absPath));
        return { size: info.size, modified: info.mtimeMs };
      } catch {
        return null;
      }
    },
    async copyFile(from, to) {
      await copyFile(normalize(from), normalize(to));
    },
    freeBytes: freeBytesOf,
  };
}

/** The free bytes for this user on the volume that holds `path`, or `null`. */
export async function freeBytesOf(path: string): Promise<number | null> {
  try {
    const info = await statfs(normalize(path));
    return Number(info.bavail) * Number(info.bsize);
  } catch {
    return null;
  }
}

/** The bytes of a folder's files, links not followed; at most `depth` folders down. */
export async function folderBytes(dir: string, depth = 32): Promise<number> {
  let total = 0;
  let entries: import('node:fs').Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (depth > 0) total += await folderBytes(path, depth - 1);
    } else if (entry.isFile()) {
      try {
        total += (await lstat(path)).size;
      } catch {
        // Gone while counting.
      }
    }
  }
  return total;
}

/**
 * Starts a process without a shell. Its output (standard output and error together) is held
 * until the listener comes; `kill` stops it politely and by force five seconds later.
 */
export const nodeStartProcess: StartProcess = (command) =>
  new Promise<ConvertProcess>((resolve, reject) => {
    const child = spawn(command.program, command.args, {
      cwd: command.cwd,
      env: command.env,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let listener: ((text: string) => void) | null = null;
    const held: string[] = [];
    const take = (chunk: Buffer | string): void => {
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      if (listener === null) held.push(text);
      else listener(text);
    };
    child.stdout?.on('data', take);
    child.stderr?.on('data', take);
    let ended = false;
    const exited = new Promise<{ code: number | null }>((done) => {
      child.once('close', (code) => {
        ended = true;
        done({ code });
      });
    });
    child.stdin?.on('error', () => {
      // Writing to a process that has just ended: nothing to do.
    });
    child.once('error', (error) => {
      if (!ended && child.pid === undefined) reject(error);
    });
    child.once('spawn', () => {
      resolve({
        onOutput(next) {
          listener = next;
          for (const text of held.splice(0)) next(text);
        },
        exited,
        write(text) {
          if (!ended && child.stdin?.writable === true) child.stdin.write(text);
        },
        kill() {
          if (ended) return;
          child.kill();
          const timer = setTimeout(() => {
            if (!ended) child.kill('SIGKILL');
          }, FORCE_STOP_AFTER_MS);
          timer.unref?.();
        },
      });
    });
  });

/** The game's lock check over `node:fs`, with `/proc/locks` on Linux. */
export const nodeWorldLock: WorldLockFileSystem = {
  platform: process.platform,
  async inode(path) {
    try {
      return (await stat(path, { bigint: true })).ino;
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return null;
      throw error;
    }
  },
  async readFile(path) {
    try {
      return new Uint8Array(await readFile(path));
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return null;
      throw error;
    }
  },
};

/** The database's lock file a running Bedrock game holds, inside `db/`. */
export const BEDROCK_DB_LOCK = 'LOCK';

/**
 * Whether Bedrock has the world open: its database's `db/LOCK` held, told the way the Java
 * check tells `session.lock` (a held read on Windows, `/proc/locks` on Linux).
 */
export function isBedrockWorldOpen(
  lock: WorldLockFileSystem,
  worldDir: string,
): Promise<WorldOpenState> {
  const rename = (path: string): string =>
    path.endsWith(SESSION_LOCK_FILE)
      ? `${path.slice(0, -SESSION_LOCK_FILE.length)}${BEDROCK_DB_LOCK}`
      : path;
  return isWorldOpen(
    {
      platform: lock.platform,
      inode: (path) => lock.inode(rename(path)),
      readFile: (path) => lock.readFile(rename(path)),
    },
    join(worldDir, 'db'),
  );
}
