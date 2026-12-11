/**
 * The history's stat cache (ADR 0153 D2): a file's path, size and modified time to its
 * SHA-256, kept in `.msm/history/stat-cache.json`, so a picture or sound that did not change
 * is not read and hashed again for the next point. A damaged cache reads as empty.
 *
 * @packageDocumentation
 */

import { HISTORY_STAT_CACHE_FILE, isSha256, stableStringify } from '@msm/core';
import type { Json } from '@msm/plugin-api';
import { absoluteIn } from './blobs';
import { readOrNull, writeAtomic } from './files';

/** What the cache knows of one file. */
export interface StatEntry {
  size: number;
  mtimeMs: number;
  sha256: string;
}

const FORMAT_VERSION = 1;

/** One project's stat cache. */
export class StatCache {
  readonly #root: string;
  #entries: Map<string, StatEntry> | null = null;
  #dirty = false;

  /** @param root - The project's real path. */
  constructor(root: string) {
    this.#root = root;
  }

  async #load(): Promise<Map<string, StatEntry>> {
    if (this.#entries !== null) return this.#entries;
    const entries = new Map<string, StatEntry>();
    const bytes = await readOrNull(absoluteIn(this.#root, HISTORY_STAT_CACHE_FILE));
    if (bytes !== null) {
      try {
        const raw = JSON.parse(new TextDecoder().decode(bytes)) as {
          formatVersion?: unknown;
          files?: unknown;
        } | null;
        if (
          typeof raw === 'object' &&
          raw !== null &&
          raw.formatVersion === FORMAT_VERSION &&
          typeof raw.files === 'object' &&
          raw.files !== null
        ) {
          for (const [path, value] of Object.entries(raw.files as Record<string, unknown>)) {
            const entry = value as Partial<StatEntry> | null;
            if (
              entry !== null &&
              typeof entry === 'object' &&
              typeof entry.size === 'number' &&
              typeof entry.mtimeMs === 'number' &&
              isSha256(entry.sha256)
            ) {
              entries.set(path, { size: entry.size, mtimeMs: entry.mtimeMs, sha256: entry.sha256 });
            }
          }
        }
      } catch {
        // A damaged cache costs one full hashing, nothing more.
      }
    }
    this.#entries = entries;
    return entries;
  }

  /** The SHA-256 the cache knows for a file of this size and time, else `undefined`. */
  async lookup(path: string, size: number, mtimeMs: number): Promise<string | undefined> {
    const entry = (await this.#load()).get(path);
    return entry !== undefined && entry.size === size && entry.mtimeMs === mtimeMs
      ? entry.sha256
      : undefined;
  }

  /** Remembers a file's hash. */
  async remember(path: string, entry: StatEntry): Promise<void> {
    const entries = await this.#load();
    const known = entries.get(path);
    if (
      known?.size === entry.size &&
      known.mtimeMs === entry.mtimeMs &&
      known.sha256 === entry.sha256
    ) {
      return;
    }
    entries.set(path, entry);
    this.#dirty = true;
  }

  /** Keeps only the files named (files gone from the project leave the cache). */
  async keepOnly(paths: ReadonlySet<string>): Promise<void> {
    const entries = await this.#load();
    for (const path of [...entries.keys()]) {
      if (!paths.has(path)) {
        entries.delete(path);
        this.#dirty = true;
      }
    }
  }

  /** Writes the cache when it changed. */
  async flush(): Promise<void> {
    if (!this.#dirty || this.#entries === null) return;
    const files: Record<string, Json> = {};
    for (const [path, entry] of this.#entries) {
      files[path] = { mtimeMs: entry.mtimeMs, sha256: entry.sha256, size: entry.size };
    }
    await writeAtomic(
      absoluteIn(this.#root, HISTORY_STAT_CACHE_FILE),
      stableStringify({ files, formatVersion: FORMAT_VERSION }),
    );
    this.#dirty = false;
  }
}
