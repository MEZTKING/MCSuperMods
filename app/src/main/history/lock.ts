/**
 * The history's lock (ADR 0153 D2): one MSM window keeps a project's history at a time. The
 * lock file `.msm/history/lock.json` names the process (its id, when it started and the
 * computer); it is released when the window lets the project go and taken over when the
 * process that wrote it is gone (or the file is damaged, or was written on another computer,
 * where its process cannot be asked: a folder synced between computers must not lock for ever).
 *
 * @packageDocumentation
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { HISTORY_LOCK_FILE } from '@msm/core';
import { absoluteIn } from './blobs';
import { errorCode, writeAtomic } from './files';

/** Who holds, or asks for, the lock. */
export interface LockOwner {
  pid: number;
  /** When the process started, milliseconds since 1970 (two processes may share an id in turn). */
  startedAt: number;
  /** The computer's name. */
  host: string;
}

/** Whether a process is running (`process.kill(pid, 0)`); injected for tests. */
export type IsProcessAlive = (pid: number) => boolean;

/** Node's answer: a signal 0 that does not throw `ESRCH` means the process exists. */
export const isProcessAlive: IsProcessAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it exists, but belongs to someone else.
    return errorCode(error) === 'EPERM';
  }
};

/** How taking the lock went. */
export type LockResult =
  | { state: 'held' }
  | { state: 'taken'; over: LockOwner | null }
  | { state: 'other'; owner: LockOwner };

function parseOwner(text: string): LockOwner | null {
  try {
    const raw = JSON.parse(text) as unknown;
    if (typeof raw !== 'object' || raw === null) return null;
    const { pid, startedAt, host } = raw as Record<string, unknown>;
    if (!Number.isSafeInteger(pid) || (pid as number) <= 0) return null;
    if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return null;
    if (typeof host !== 'string') return null;
    return { pid: pid as number, startedAt, host };
  } catch {
    return null;
  }
}

function lockText(owner: LockOwner): string {
  return `${JSON.stringify({ host: owner.host, pid: owner.pid, startedAt: owner.startedAt }, null, 2)}\n`;
}

const same = (a: LockOwner, b: LockOwner): boolean =>
  a.pid === b.pid && a.startedAt === b.startedAt && a.host === b.host;

/**
 * Takes the lock of a project's history for `me`.
 *
 * @param root - The project's real path.
 * @throws When the folder cannot be written (the caller turns history off for it).
 */
export async function takeLock(
  root: string,
  me: LockOwner,
  alive: IsProcessAlive = isProcessAlive,
): Promise<LockResult> {
  const path = absoluteIn(root, HISTORY_LOCK_FILE);
  let text: string | null = null;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
  }
  if (text === null) {
    try {
      await writeAtomicExclusive(path, lockText(me));
      return { state: 'taken', over: null };
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') throw error;
      // Another process took it at the same moment: read what it wrote.
      text = await readFile(path, 'utf8');
    }
  }
  const owner = parseOwner(text);
  if (owner !== null && same(owner, me)) return { state: 'held' };
  if (owner !== null && owner.host === me.host && owner.pid !== me.pid && alive(owner.pid)) {
    return { state: 'other', owner };
  }
  // Stale: its process is gone (or is this one, started again), damaged, or another computer's.
  await writeAtomic(path, lockText(me));
  const check = parseOwner(await readFile(path, 'utf8'));
  if (check === null || !same(check, me)) {
    return check === null ? { state: 'taken', over: owner } : { state: 'other', owner: check };
  }
  return { state: 'taken', over: owner };
}

/** A new file that must not exist yet (`wx`), written whole. */
async function writeAtomicExclusive(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, { flag: 'wx' });
}

/** Releases the lock when `me` holds it; a lock someone else holds is left alone. */
export async function releaseLock(root: string, me: LockOwner): Promise<void> {
  const path = absoluteIn(root, HISTORY_LOCK_FILE);
  try {
    const owner = parseOwner(await readFile(path, 'utf8'));
    if (owner !== null && same(owner, me)) await rm(path, { force: true });
  } catch {
    // Gone already, or the folder went away: nothing to release.
  }
}
