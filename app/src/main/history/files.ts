/**
 * Small file helpers of the history store (ADR 0153 D2): atomic writes (a temporary file, then
 * a rename), the SHA-256 every blob is named by, and the errors that mean a folder cannot be
 * written. Pure Node: no `electron`, nothing from `platform/`.
 *
 * @packageDocumentation
 */

import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

/** Lower-case hex SHA-256 of bytes. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The suffix of the store's temporary files; a sweep removes old ones. */
export const TEMP_SUFFIX = '.tmp';

/**
 * Writes `data` to `path` through a temporary file beside it, then renames it into place, so a
 * reader (or a crash) never sees a half-written file. The folder is made when missing.
 */
export async function writeAtomic(path: string, data: Uint8Array | string): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
  const temp = join(dir, `.${basename(path)}.${randomBytes(6).toString('hex')}${TEMP_SUFFIX}`);
  try {
    await writeFile(temp, data, { flag: 'wx' });
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

/** A file's bytes, or `null` when it is missing. */
export async function readOrNull(path: string): Promise<Uint8Array | null> {
  try {
    const buffer = await readFile(path);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  } catch (error) {
    if (errorCode(error) === 'ENOENT' || errorCode(error) === 'ENOTDIR') return null;
    throw error;
  }
}

/** The `code` of a Node file error, or `undefined`. */
export function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

/** Whether an error means the folder cannot be written (ADR 0153 D11: history turns itself off). */
export function isReadOnlyError(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'EACCES' || code === 'EPERM' || code === 'EROFS';
}

/** Whether an error means the file or folder is not there. */
export function isMissingError(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR';
}
