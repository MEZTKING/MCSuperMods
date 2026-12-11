/**
 * Keeping the history small (ADR 0153 D9): pruning by core's choice (`choosePrune`), then the
 * sweep: blobs no point names (pruned points' and any left by a point that was never finished)
 * and the store's own temporary files left by a crash. Only files inside `.msm/history/` are
 * ever deleted; a damaged manifest is never deleted (its blobs are kept too, in case it is
 * mended).
 *
 * @packageDocumentation
 */

import type { Dirent } from 'node:fs';
import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  choosePrune,
  DEFAULT_HISTORY_CAP_BYTES,
  HISTORY_BLOBS_DIR,
  HISTORY_DIR,
  type HistoryPoint,
  type PruneChoice,
  unreferencedBlobs,
} from '@msm/core';
import { absoluteIn, type BlobStore } from './blobs';
import { isMissingError, TEMP_SUFFIX } from './files';
import type { PointStore } from './points';

/** A temporary file older than this is a crash's leftover. */
const TEMP_AGE_MS = 60 * 60 * 1000;

/** What to prune by. */
export interface PruneRules {
  now: number;
  /** Stored bytes; `null` for no cap; left out, 1 GB. */
  capBytes?: number | null;
  held?: Iterable<string>;
  utcOffsetMinutes?: number;
  /** Say what would go, delete nothing. */
  dryRun?: boolean;
}

/** What pruning did (or, on a dry run, would do). */
export interface PruneResult {
  choice: PruneChoice;
  blobsDeleted: number;
}

/**
 * Prunes a project's history and sweeps what no point names.
 *
 * @param root - The project's real path.
 * @param points - The project's manifests.
 * @param blobs - The project's blobs. With a damaged manifest, only the pruned points' own
 *   blobs that no kept point names are swept (a damaged manifest may name others).
 */
export async function prune(
  root: string,
  points: PointStore,
  blobs: BlobStore,
  rules: PruneRules,
): Promise<PruneResult> {
  const { points: all, damaged } = await points.readAll();
  // Read the folder again: a crash may have left blobs this run never saw.
  blobs.forget();
  const sizes = await blobs.sizes();
  const choice = choosePrune(all, {
    now: rules.now,
    capBytes: rules.capBytes === undefined ? DEFAULT_HISTORY_CAP_BYTES : rules.capBytes,
    sizes,
    ...(rules.held === undefined ? {} : { held: rules.held }),
    ...(rules.utcOffsetMinutes === undefined ? {} : { utcOffsetMinutes: rules.utcOffsetMinutes }),
  });
  if (rules.dryRun === true) return { choice, blobsDeleted: 0 };

  await points.remove(choice.remove.map((point) => point.sequence));
  const removed = new Set(choice.remove.map((point) => point.id));
  const kept: HistoryPoint[] = all.filter((point) => !removed.has(point.id));
  // With a damaged manifest, only what the pruned points named and no kept point does.
  const candidates = damaged.length === 0 ? await blobs.all() : choice.blobs;
  const sweep = unreferencedBlobs(kept, candidates);
  for (const sha256 of sweep) await blobs.remove(sha256);
  await sweepTemporaryFiles(root, rules.now);
  return { choice, blobsDeleted: sweep.length };
}

/** Deletes the store's temporary files older than an hour (a write a crash cut short). */
export async function sweepTemporaryFiles(root: string, now: number): Promise<number> {
  let deleted = 0;
  const visit = async (dir: string, depth: number): Promise<void> => {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (isMissingError(error)) return;
      throw error;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && depth < 2) await visit(path, depth + 1);
      else if (entry.isFile() && entry.name.startsWith('.') && entry.name.endsWith(TEMP_SUFFIX)) {
        try {
          if (now - (await stat(path)).mtimeMs > TEMP_AGE_MS) {
            await rm(path, { force: true });
            deleted++;
          }
        } catch {
          // Renamed into place meanwhile.
        }
      }
    }
  };
  await visit(absoluteIn(root, HISTORY_DIR), 0);
  return deleted;
}

/** The bytes and files under `.msm/history/`, and the blobs among them. */
export async function storeSize(root: string): Promise<{ bytes: number; blobs: number }> {
  let bytes = 0;
  let blobs = 0;
  const blobsDir = absoluteIn(root, HISTORY_BLOBS_DIR);
  const visit = async (dir: string): Promise<void> => {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (isMissingError(error)) return;
      throw error;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) {
        try {
          bytes += (await stat(path)).size;
          if (dir.startsWith(blobsDir) && entry.name.endsWith('.gz')) blobs++;
        } catch {
          // Gone meanwhile.
        }
      }
    }
  };
  await visit(absoluteIn(root, HISTORY_DIR));
  return { bytes, blobs };
}
