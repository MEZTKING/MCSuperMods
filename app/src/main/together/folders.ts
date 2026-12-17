/**
 * Working together's folders (ADR 0162 D-e, E7; B1475): `<msmHome>/together/<id>/` with
 * `owner.json`, `incoming/` and a guest's `project/`; the mod's own paths; the start sweep; Keep
 * a copy.
 *
 * @packageDocumentation
 */

import { lstat, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isProjectRelativePath } from '@msm/plugin-api';
import { TOGETHER_SESSION_ID } from '../../shared/together';
import { writeFileAtomic } from '../platform/node-platform';
import {
  createScopedFileSystem,
  isWithin,
  PathEscapeError,
  realpathOfDeepestExisting,
} from '../platform/scoped-fs';
import {
  TOGETHER_DIR,
  TOGETHER_INCOMING_DIR,
  TOGETHER_OWNER_FILE,
  TOGETHER_PROJECT_DIR,
} from '../platform/together-facts';

/** The process that made a session's folder. */
export interface TogetherOwner {
  pid: number;
  /** When the process started, milliseconds since 1970 (two processes may share an id in turn). */
  startedAt: number;
}

/** Whether a process is running (`process.kill(pid, 0)`); injected for tests. */
export type IsAlive = (pid: number) => boolean;

/** Node's answer: a signal 0 that does not throw `ESRCH` means the process exists. */
export const isAlive: IsAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it exists, but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** This process as a folder's owner. */
export function thisOwner(): TogetherOwner {
  return { pid: process.pid, startedAt: Math.round(Date.now() - process.uptime() * 1000) };
}

/** `<msmHome>/together/`. */
export function togetherRoot(msmHome: string): string {
  return join(msmHome, TOGETHER_DIR);
}

/** A session's folder, `<msmHome>/together/<id>/`. */
export function sessionFolder(msmHome: string, sessionId: string): string {
  if (!TOGETHER_SESSION_ID.test(sessionId)) throw new Error('Not a session id.');
  return join(togetherRoot(msmHome), sessionId);
}

/** A session's working folder, `<msmHome>/together/<id>/project/`. */
export function workingFolder(msmHome: string, sessionId: string): string {
  return join(sessionFolder(msmHome, sessionId), TOGETHER_PROJECT_DIR);
}

/** A session's waiting bytes, `<msmHome>/together/<id>/incoming/`. */
export function incomingFolder(msmHome: string, sessionId: string): string {
  return join(sessionFolder(msmHome, sessionId), TOGETHER_INCOMING_DIR);
}

/** Makes a session's folder with its owner, if it is not there yet. */
export async function makeSessionFolder(
  msmHome: string,
  sessionId: string,
  owner: TogetherOwner,
): Promise<void> {
  const folder = sessionFolder(msmHome, sessionId);
  await mkdir(folder, { recursive: true });
  await writeFileAtomic(
    join(folder, TOGETHER_OWNER_FILE),
    new TextEncoder().encode(`${JSON.stringify({ pid: owner.pid, startedAt: owner.startedAt })}\n`),
  );
}

/** Deletes a session's folder and everything in it (no error when it is gone). */
export async function deleteSessionFolder(msmHome: string, sessionId: string): Promise<void> {
  await rm(sessionFolder(msmHome, sessionId), { recursive: true, force: true });
}

/** The owner a folder names, or `null` when its file is missing or damaged. */
async function readOwner(folder: string): Promise<TogetherOwner | null> {
  try {
    const raw = JSON.parse(await readFile(join(folder, TOGETHER_OWNER_FILE), 'utf8')) as unknown;
    if (typeof raw !== 'object' || raw === null) return null;
    const { pid, startedAt } = raw as Record<string, unknown>;
    if (!Number.isSafeInteger(pid) || (pid as number) <= 0) return null;
    if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return null;
    return { pid: pid as number, startedAt };
  } catch {
    return null;
  }
}

/**
 * The start sweep (E7): deletes the folders under `<msmHome>/together/` whose owner is gone or
 * unreadable and anything else there; another running MCSuperMods's folders stay.
 */
export async function sweepTogetherFolders(
  msmHome: string,
  me: TogetherOwner,
  alive: IsAlive = isAlive,
): Promise<string[]> {
  const root = togetherRoot(msmHome);
  let names: string[];
  try {
    names = await readdir(root);
  } catch {
    return [];
  }
  const swept: string[] = [];
  for (const name of names.sort()) {
    const path = join(root, name);
    try {
      const info = await lstat(path);
      if (info.isDirectory() && TOGETHER_SESSION_ID.test(name)) {
        const owner = await readOwner(path);
        const gone =
          owner === null ||
          !alive(owner.pid) ||
          (owner.pid === me.pid && owner.startedAt !== me.startedAt);
        if (!gone) continue;
      }
      // A link is removed itself, never what it points at.
      await rm(path, { recursive: info.isDirectory(), force: true });
      swept.push(name);
    } catch {
      // A folder that cannot be removed now is tried again at the next start.
    }
  }
  return swept;
}

/** The project file at a mod's root (`@msm/core`'s `PROJECT_FILE`). */
const PROJECT_FILE = 'msm.project.json';

/**
 * The segments of one of the mod's own files (`@msm/core`'s `inPoint`, written here to keep core
 * out of this chunk; a test holds them equal), or `null`.
 */
export function ownFileSegments(path: string): string[] | null {
  if (!isProjectRelativePath(path)) return null;
  if (path === PROJECT_FILE) return [path];
  const segments = path.split('/');
  if (segments.length < 2 || (segments[0] !== 'content' && segments[0] !== 'assets')) return null;
  return segments.every((segment) => !segment.startsWith('.')) ? segments : null;
}

/** Whether a working folder takes `path` as a whole file: `msm.project.json` or under `content/`. */
export function isModJsonPath(path: string): boolean {
  const segments = ownFileSegments(path);
  return segments !== null && (path === PROJECT_FILE || segments[0] === 'content');
}

/** Whether `path` is an asset's file, `assets/<namespace>/<path>` (`@msm/core`'s `assetOfPath`). */
export function isAssetPath(path: string): boolean {
  const segments = ownFileSegments(path);
  return (
    segments !== null &&
    segments[0] === 'assets' &&
    segments.length >= 3 &&
    /^[a-z0-9_.-]+$/.test(segments[1] as string)
  );
}

/** `path` below `root`, checked as the scoped file system checks it. @throws PathEscapeError */
export async function containedPath(root: string, path: string): Promise<string> {
  const base = await realpathOfDeepestExisting(root);
  const realRoot = base.rest.length === 0 ? base.real : join(base.real, ...base.rest);
  const target = join(realRoot, ...path.split('/'));
  const { real, dangling } = await realpathOfDeepestExisting(target);
  if (dangling || !isWithin(realRoot, real)) throw new PathEscapeError(path);
  return target;
}

/** Every file of the mod's own (ADR 0153's `inPoint`) under `root`, by project-relative path. */
export async function modFiles(root: string): Promise<string[]> {
  const fs = createScopedFileSystem(root);
  const files: string[] = [];
  if (await fs.exists(PROJECT_FILE)) files.push(PROJECT_FILE);
  const walk = async (dir: string): Promise<void> => {
    if (!(await fs.exists(dir))) return;
    for (const entry of await fs.readDir(dir)) {
      const path = `${dir}/${entry.name}`;
      if (entry.kind === 'directory') {
        if (!entry.name.startsWith('.')) await walk(path);
      } else if (ownFileSegments(path) !== null) files.push(path);
    }
  };
  await walk('content');
  await walk('assets');
  return files;
}

/** Keep a copy (D7): the mod's own files of `from` into an empty `to`; `false` when not empty. */
export async function copyModFiles(from: string, to: string): Promise<boolean> {
  try {
    const info = await lstat(to);
    if (!info.isDirectory() || (await readdir(to)).length > 0) return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  await mkdir(to, { recursive: true });
  const source = createScopedFileSystem(from);
  const target = createScopedFileSystem(to);
  for (const path of await modFiles(from)) {
    await target.writeFile(path, await source.readFile(path));
  }
  return true;
}
