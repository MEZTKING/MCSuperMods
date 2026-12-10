/**
 * Keeping history small (ADR 0153 D9): which points pruning removes, and which blobs no point
 * names any more. A choice only; the store deletes.
 *
 * @packageDocumentation
 */

import { type HistoryPoint, isKeptPoint } from './manifest';

/** What pruning reads of a point. */
export type PrunePoint = Pick<
  HistoryPoint,
  'id' | 'sequence' | 'createdAt' | 'kind' | 'name' | 'files'
>;

/** The default cap of a project's history: 1 GB (ADR 0153 D9). */
export const DEFAULT_HISTORY_CAP_BYTES = 1024 * 1024 * 1024;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Every automatic point younger than this is kept. */
export const KEEP_ALL_MS = DAY;

/** The last point of each day is kept this long, and `before` points as long. */
export const KEEP_DAILY_MS = 30 * DAY;

/** Options for {@link choosePrune}. */
export interface PruneOptions {
  /** The time now, as milliseconds since 1970 or an ISO 8601 time. */
  now: number | string;
  /** The most the history may take, in stored bytes; `undefined` or `null` for no cap. */
  capBytes?: number | null;
  /**
   * The stored (compressed) size of each blob, by SHA-256. A blob missing here counts at its
   * file's uncompressed size.
   */
  sizes: ReadonlyMap<string, number>;
  /** Points pruning must keep, by id: for example the ones the timeline has open. */
  held?: Iterable<string>;
  /** Minutes east of UTC where days and weeks begin (default 0). */
  utcOffsetMinutes?: number;
}

/** Why a point is removed. */
export type PruneReason = 'age' | 'cap';

/** A point pruning removes. */
export interface PrunedPoint {
  /** The point's id. */
  id: string;
  /** Its sequence number. */
  sequence: number;
  /** Why: past the age rules, or the oldest unnamed point while over the cap. */
  reason: PruneReason;
}

/** The result of {@link choosePrune}. */
export interface PruneChoice {
  /** The points to remove, oldest first. */
  remove: PrunedPoint[];
  /** The ids of the points kept, oldest first (git points are neither kept nor removed). */
  keep: string[];
  /** The stored bytes the points' blobs take before pruning. */
  bytesBefore: number;
  /** The stored bytes the kept points' blobs take. */
  bytesAfter: number;
  /** The blobs of removed points that no kept point names, sorted: delete them after. */
  blobs: string[];
}

function timeOf(value: number | string): number {
  return typeof value === 'number' ? value : Date.parse(value);
}

function bySequence(a: PrunePoint, b: PrunePoint): number {
  return a.sequence - b.sequence || timeOf(a.createdAt) - timeOf(b.createdAt);
}

function blobsOf(point: PrunePoint): Map<string, number> {
  const blobs = new Map<string, number>();
  for (const file of Object.values(point.files)) blobs.set(file.sha256, file.size);
  return blobs;
}

/**
 * Chooses what to prune (ADR 0153 D9):
 *
 * - never the newest point, a named or published point, a held point, or a git point (git
 *   points are read from the repository and never stored);
 * - automatic points (`save`, `outside`) younger than a day are kept; up to 30 days, the last
 *   of each day; after that, the last of each week (Monday to Sunday);
 * - `before` points are kept 30 days;
 * - then, while the kept points' blobs take more than `capBytes`, the oldest point that may be
 *   removed goes.
 *
 * @param points - Every point of the project, in any order.
 * @param options - The time now, the cap, the blobs' sizes and the held points.
 */
export function choosePrune(points: readonly PrunePoint[], options: PruneOptions): PruneChoice {
  const now = timeOf(options.now);
  const offset = (options.utcOffsetMinutes ?? 0) * 60 * 1000;
  const held = new Set(options.held ?? []);
  const stored = points.filter((point) => point.kind !== 'git').sort(bySequence);
  const newest = stored[stored.length - 1];

  const dayOf = (time: number): number => Math.floor((time + offset) / DAY);
  const weekOf = (time: number): number => Math.floor((dayOf(time) + 3) / 7);

  // The last automatic point of each day and of each week.
  const lastOfDay = new Map<number, PrunePoint>();
  const lastOfWeek = new Map<number, PrunePoint>();
  for (const point of stored) {
    if (point.kind !== 'save' && point.kind !== 'outside') continue;
    const time = timeOf(point.createdAt);
    if (Number.isNaN(time)) continue;
    lastOfDay.set(dayOf(time), point);
    lastOfWeek.set(weekOf(time), point);
  }

  const protectedPoint = (point: PrunePoint): boolean =>
    point === newest || isKeptPoint(point) || held.has(point.id);

  const removed = new Map<string, PrunedPoint>();
  for (const point of stored) {
    if (protectedPoint(point)) continue;
    const time = timeOf(point.createdAt);
    if (Number.isNaN(time)) continue;
    const age = now - time;
    if (age <= KEEP_ALL_MS) continue;
    let keep: boolean;
    if (point.kind === 'before') keep = age <= KEEP_DAILY_MS;
    else if (age <= KEEP_DAILY_MS) keep = lastOfDay.get(dayOf(time)) === point;
    else keep = lastOfWeek.get(weekOf(time)) === point;
    if (!keep) removed.set(point.id, { id: point.id, sequence: point.sequence, reason: 'age' });
  }

  // Reference counts and sizes over every stored point, then over the kept ones.
  const sizeOf = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const point of stored) {
    for (const [sha256, size] of blobsOf(point)) {
      if (!sizeOf.has(sha256)) sizeOf.set(sha256, options.sizes.get(sha256) ?? size);
    }
  }
  const total = (): number => {
    let sum = 0;
    for (const sha256 of counts.keys()) sum += sizeOf.get(sha256) ?? 0;
    return sum;
  };
  const add = (point: PrunePoint): void => {
    for (const sha256 of blobsOf(point).keys()) counts.set(sha256, (counts.get(sha256) ?? 0) + 1);
  };
  /** Drops a point's references; returns the stored bytes freed. */
  const drop = (point: PrunePoint): number => {
    let freed = 0;
    for (const sha256 of blobsOf(point).keys()) {
      const left = (counts.get(sha256) ?? 1) - 1;
      if (left <= 0) {
        counts.delete(sha256);
        freed += sizeOf.get(sha256) ?? 0;
      } else {
        counts.set(sha256, left);
      }
    }
    return freed;
  };
  for (const point of stored) add(point);
  const bytesBefore = total();
  for (const point of stored) if (removed.has(point.id)) drop(point);

  let bytes = total();
  const cap = options.capBytes;
  if (cap !== undefined && cap !== null && bytes > cap) {
    for (const point of stored) {
      if (bytes <= cap) break;
      if (removed.has(point.id) || protectedPoint(point)) continue;
      removed.set(point.id, { id: point.id, sequence: point.sequence, reason: 'cap' });
      bytes -= drop(point);
    }
  }

  const blobs = new Set<string>();
  for (const point of stored) {
    if (!removed.has(point.id)) continue;
    for (const sha256 of blobsOf(point).keys()) if (!counts.has(sha256)) blobs.add(sha256);
  }

  return {
    remove: stored
      .filter((point) => removed.has(point.id))
      .map((point) => removed.get(point.id) as PrunedPoint),
    keep: stored.filter((point) => !removed.has(point.id)).map((point) => point.id),
    bytesBefore,
    bytesAfter: bytes,
    blobs: [...blobs].sort(),
  };
}

/**
 * The blobs no point names: after pruning, and for blobs left behind by a point that was never
 * finished (a blob is written before the manifest that names it, ADR 0153 D2).
 *
 * @param points - Every point kept.
 * @param blobs - Every blob in the store, by SHA-256.
 * @returns The blobs to delete, sorted.
 */
export function unreferencedBlobs(
  points: readonly Pick<HistoryPoint, 'files'>[],
  blobs: Iterable<string>,
): string[] {
  const named = new Set<string>();
  for (const point of points) {
    for (const file of Object.values(point.files)) named.add(file.sha256);
  }
  return [...new Set(blobs)].filter((sha256) => !named.has(sha256)).sort();
}
