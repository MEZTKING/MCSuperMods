/**
 * `<msmHome>/plugins.lock.json` (ADR 0137 D4, D8; B843): one entry per plugin installed from a
 * package, with where it came from, the package's SHA-256, each file's SHA-256, size and time,
 * and the permissions the user granted. Granted permissions live here, in main, never in the
 * renderer.
 *
 * At each start (and whenever main lists plugins) an installed plugin's folder is checked
 * against its entry: a file added, removed or of another size means "changed"; a file whose time
 * changed is hashed again, and a different hash means "changed" (the same hash only updates the
 * time). A changed plugin stays off. Folders copied in by hand have no entry and are not pinned.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import {
  PLUGIN_PACKAGE_FILES_MAX,
  PLUGIN_SOURCES,
  type PluginSource,
} from '../../shared/ipc-channels';
import { pluginPermissionSchema } from '../../shared/ipc-contract';

/** The lock file's name under the MSM home. */
export const PLUGIN_LOCK_FILE = 'plugins.lock.json';

/** The lock file's format version. */
export const PLUGIN_LOCK_VERSION = 1;

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

const lockedFileSchema = z
  .object({
    sha256,
    size: z.number().int().min(0),
    mtimeMs: z.number().min(0),
  })
  .strict();

const lockedVersionShape = {
  id: z.string().min(1).max(64),
  version: z.string().min(1).max(64),
  folder: z.string().min(1).max(255),
  source: z.enum(PLUGIN_SOURCES),
  sourceUrl: z.string().max(2048).optional(),
  packageSha256: sha256,
  packageBytes: z.number().int().min(0),
  files: z.record(z.string().min(1).max(512), lockedFileSchema),
  permissions: z.array(pluginPermissionSchema).max(16),
  installedAt: z.string().max(64),
};

const lockedVersionSchema = z.object(lockedVersionShape).strict();

const lockEntrySchema = z
  .object({ ...lockedVersionShape, previous: lockedVersionSchema.optional() })
  .strict();

const lockFileSchema = z
  .object({
    lockVersion: z.literal(PLUGIN_LOCK_VERSION),
    plugins: z.record(z.string(), lockEntrySchema),
  })
  .strict();

/** One file of an installed plugin as it was installed. */
export type LockedFile = z.output<typeof lockedFileSchema>;

/** One installed version of a plugin. */
export type LockedVersion = z.output<typeof lockedVersionSchema>;

/** One plugin's entry: the installed version and the one before, if kept. */
export type LockEntry = z.output<typeof lockEntrySchema>;

/** The whole lock file. */
export interface PluginLock {
  lockVersion: typeof PLUGIN_LOCK_VERSION;
  /** By plugin id. */
  plugins: Record<string, LockEntry>;
}

/** An empty lock. */
export function emptyLock(): PluginLock {
  return { lockVersion: PLUGIN_LOCK_VERSION, plugins: {} };
}

/** JSON with sorted keys and two spaces, as MSM writes its files. */
function sortedJson(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (item !== null && typeof item === 'object' && !(item instanceof Uint8Array)) {
      return Object.fromEntries(
        Object.keys(item as Record<string, unknown>)
          .sort()
          .map((key) => [key, sort((item as Record<string, unknown>)[key])]),
      );
    }
    return item;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/**
 * Reads the lock file. A missing file is an empty lock; an unreadable one too (its plugins then
 * show as folders copied by hand: unpinned and granted nothing, never more than before).
 */
export async function readLock(path: string): Promise<PluginLock> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    return emptyLock();
  }
  try {
    const parsed = lockFileSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return emptyLock();
    return parsed.data as PluginLock;
  } catch {
    return emptyLock();
  }
}

/** Writes the lock file atomically (a temporary file renamed over it). */
export async function writeLock(path: string, lock: PluginLock): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, sortedJson(lock), 'utf8');
  await rename(temporary, path);
}

/** The SHA-256 of a file on disk (streamed). */
export function hashFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

/** A file found in a plugin folder: its `/` path, size and time; `link` when it is not a file. */
interface FoundFile {
  path: string;
  size: number;
  mtimeMs: number;
}

/** Thrown inside {@link walkFolder} for what makes a folder "changed" by itself. */
class FolderChanged extends Error {}

/** Every file under a folder; a link or a special file, or too many files, is a change. */
async function walkFolder(root: string): Promise<FoundFile[]> {
  const out: FoundFile[] = [];
  const visit = async (folder: string, prefix: string): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true });
    for (const entry of entries) {
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      const full = join(folder, entry.name);
      if (entry.isDirectory()) {
        await visit(full, relative);
      } else if (entry.isFile()) {
        const info = await lstat(full);
        out.push({ path: relative, size: info.size, mtimeMs: info.mtimeMs });
        if (out.length > PLUGIN_PACKAGE_FILES_MAX) throw new FolderChanged('too many files');
      } else {
        throw new FolderChanged(`${relative} is a link or a special file`);
      }
    }
  };
  await visit(root, '');
  return out;
}

/** The outcome of {@link checkFolder}. */
export type FolderCheck =
  | {
      ok: true;
      /** The entry's files with times brought up to date, when only times changed. */
      updated: Record<string, LockedFile> | null;
    }
  | { ok: false; reason: string };

/**
 * Checks an installed plugin's folder against its locked files: the same paths, the same sizes,
 * and for every file whose time changed, the same SHA-256.
 *
 * @param folder - The plugin's folder (absolute).
 * @param files - The locked files.
 */
export async function checkFolder(
  folder: string,
  files: Record<string, LockedFile>,
): Promise<FolderCheck> {
  let found: FoundFile[];
  try {
    const info = await lstat(folder);
    if (!info.isDirectory()) return { ok: false, reason: 'its folder is not a folder' };
    found = await walkFolder(folder);
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof FolderChanged ? error.message : 'its folder cannot be read',
    };
  }
  const expected = Object.keys(files);
  if (found.length !== expected.length) {
    return { ok: false, reason: 'files were added or removed' };
  }
  let updated: Record<string, LockedFile> | null = null;
  for (const file of found) {
    const locked = files[file.path];
    if (locked === undefined) return { ok: false, reason: `${file.path} was added` };
    if (locked.size !== file.size) return { ok: false, reason: `${file.path} changed` };
    if (locked.mtimeMs !== file.mtimeMs) {
      let hash: string;
      try {
        hash = await hashFile(join(folder, ...file.path.split('/')));
      } catch {
        return { ok: false, reason: `${file.path} cannot be read` };
      }
      if (hash !== locked.sha256) return { ok: false, reason: `${file.path} changed` };
      updated ??= { ...files };
      updated[file.path] = { ...locked, mtimeMs: file.mtimeMs };
    }
  }
  return { ok: true, updated };
}

/**
 * Records a folder just written from a package: each file's hash (from the package's bytes,
 * which are what was written) with its size and time on disk.
 *
 * @param folder - The plugin's folder (absolute).
 * @param bytes - The package's files by path.
 */
export async function recordFolder(
  folder: string,
  bytes: ReadonlyMap<string, Uint8Array>,
): Promise<Record<string, LockedFile>> {
  const out: Record<string, LockedFile> = {};
  for (const [path, data] of bytes) {
    const info = await lstat(join(folder, ...path.split('/')));
    out[path] = {
      sha256: createHash('sha256').update(data).digest('hex'),
      size: info.size,
      mtimeMs: info.mtimeMs,
    };
  }
  return out;
}

/** A new locked version. */
export function lockedVersion(input: {
  id: string;
  version: string;
  folder: string;
  source: PluginSource;
  sourceUrl?: string;
  packageSha256: string;
  packageBytes: number;
  files: Record<string, LockedFile>;
  permissions: LockedVersion['permissions'];
  installedAt: string;
}): LockedVersion {
  return {
    id: input.id,
    version: input.version,
    folder: input.folder,
    source: input.source,
    ...(input.sourceUrl === undefined ? {} : { sourceUrl: input.sourceUrl }),
    packageSha256: input.packageSha256,
    packageBytes: input.packageBytes,
    files: input.files,
    permissions: input.permissions,
    installedAt: input.installedAt,
  };
}
