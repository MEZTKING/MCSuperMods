/**
 * The history's blobs (ADR 0153 D2): each distinct file content once, gzip-compressed with
 * Node's own zlib, at `.msm/history/blobs/<first two hex>/<sha256>.gz`, named by the SHA-256 of
 * the uncompressed bytes. A blob is written before the manifest that names it; a blob read back
 * is checked against its name before anyone uses it.
 *
 * @packageDocumentation
 */

import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { blobPath, HISTORY_BLOBS_DIR, isSha256 } from '@msm/core';
import { isMissingError, readOrNull, sha256Hex, writeAtomic } from './files';

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

/** A blob whose bytes are not what its name says, or that is missing. */
export class DamagedBlobError extends Error {
  readonly sha256: string;
  constructor(sha256: string, why: 'missing' | 'damaged') {
    super(why === 'missing' ? `Blob ${sha256} is missing.` : `Blob ${sha256} is damaged.`);
    this.name = 'DamagedBlobError';
    this.sha256 = sha256;
  }
}

/** The absolute path of a project-relative store path. */
export function absoluteIn(root: string, projectPath: string): string {
  return join(root, ...projectPath.split('/'));
}

/** The blobs of one project's history. */
export class BlobStore {
  readonly #root: string;
  #known: Set<string> | null = null;

  /** @param root - The project's real path. */
  constructor(root: string) {
    this.#root = root;
  }

  /** Every blob in the store, by SHA-256 (read once, then kept up to date). */
  async all(): Promise<Set<string>> {
    if (this.#known !== null) return this.#known;
    const known = new Set<string>();
    const dir = absoluteIn(this.#root, HISTORY_BLOBS_DIR);
    let folders: string[];
    try {
      folders = await readdir(dir);
    } catch (error) {
      if (!isMissingError(error)) throw error;
      folders = [];
    }
    for (const folder of folders) {
      if (!/^[0-9a-f]{2}$/.test(folder)) continue;
      let names: string[];
      try {
        names = await readdir(join(dir, folder));
      } catch {
        continue;
      }
      for (const name of names) {
        const sha256 = name.endsWith('.gz') ? name.slice(0, -3) : '';
        if (isSha256(sha256) && sha256.startsWith(folder)) known.add(sha256);
      }
    }
    this.#known = known;
    return known;
  }

  /** Forgets what is known, so the next call reads the folder again. */
  forget(): void {
    this.#known = null;
  }

  /** Whether the store holds a blob. */
  async has(sha256: string): Promise<boolean> {
    return (await this.all()).has(sha256);
  }

  /**
   * Stores bytes under their SHA-256 unless the store already has them.
   *
   * @returns The stored (compressed) size written, or 0 when the blob was there.
   */
  async put(sha256: string, bytes: Uint8Array): Promise<number> {
    const known = await this.all();
    if (known.has(sha256)) return 0;
    const compressed = await gzipAsync(bytes);
    await writeAtomic(absoluteIn(this.#root, blobPath(sha256)), compressed);
    known.add(sha256);
    return compressed.byteLength;
  }

  /**
   * A blob's uncompressed bytes, checked against its SHA-256 (and its size when given).
   *
   * @throws {@link DamagedBlobError} When it is missing, does not inflate or does not match.
   */
  async get(sha256: string, size?: number): Promise<Uint8Array> {
    const stored = await readOrNull(absoluteIn(this.#root, blobPath(sha256)));
    if (stored === null) throw new DamagedBlobError(sha256, 'missing');
    let bytes: Uint8Array;
    try {
      const out = await gunzipAsync(stored);
      bytes = new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    } catch {
      throw new DamagedBlobError(sha256, 'damaged');
    }
    if ((size !== undefined && bytes.byteLength !== size) || sha256Hex(bytes) !== sha256) {
      throw new DamagedBlobError(sha256, 'damaged');
    }
    return bytes;
  }

  /** The stored size of every blob, by SHA-256. */
  async sizes(): Promise<Map<string, number>> {
    const sizes = new Map<string, number>();
    for (const sha256 of await this.all()) {
      try {
        sizes.set(sha256, (await stat(absoluteIn(this.#root, blobPath(sha256)))).size);
      } catch {
        // Gone since it was listed: it takes nothing.
      }
    }
    return sizes;
  }

  /** Deletes a blob (pruning and sweeping only). */
  async remove(sha256: string): Promise<void> {
    await rm(absoluteIn(this.#root, blobPath(sha256)), { force: true });
    this.#known?.delete(sha256);
  }
}
