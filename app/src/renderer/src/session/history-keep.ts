/**
 * Keeping history small (ADR 0153 D9; B1282): the most a mod's history may take (Settings >
 * **History**, kept on this computer and applied to every mod), what it takes in words, and
 * pruning after a save when the last run was more than an hour ago. Loaded with `history-run.ts`
 * and the History views, never in first paint.
 *
 * @packageDocumentation
 */

import type { HistoryPlatform, HistoryPruneAnswer } from '../../../shared/history';
import { useHistoryView } from '../components/history/open';

/** One choice of the most history a mod may keep. */
export interface HistoryCapChoice {
  /** Stored and used as the select's value. */
  readonly id: '250mb' | '1gb' | '4gb' | 'none';
  /** The cap in stored bytes, or `null` for no cap. */
  readonly bytes: number | null;
  /** As the select says it. */
  readonly words: string;
}

const MB = 1024 * 1024;

/** The choices of ADR 0153 D9, smallest first. */
export const HISTORY_CAP_CHOICES: readonly HistoryCapChoice[] = [
  { id: '250mb', bytes: 250 * MB, words: '250 MB' },
  { id: '1gb', bytes: 1024 * MB, words: '1 GB' },
  { id: '4gb', bytes: 4096 * MB, words: '4 GB' },
  { id: 'none', bytes: null, words: 'No limit' },
];

/** The choice when none was made: 1 GB. */
export const DEFAULT_HISTORY_CAP: HistoryCapChoice['id'] = '1gb';

/** Where the choice is kept (this computer's local storage). */
export const HISTORY_CAP_KEY = 'msm.history.cap.v1';

/** Pruning after a save waits this long after the last run (ADR 0153 D9: an hour). */
export const PRUNE_EVERY_MS = 60 * 60 * 1000;

/** The stored choice, or the default when none was made or storage cannot be read. */
export function readHistoryCap(): HistoryCapChoice {
  let stored: string | null = null;
  try {
    stored = globalThis.localStorage?.getItem(HISTORY_CAP_KEY) ?? null;
  } catch {
    // Storage blocked: the default.
  }
  return (
    HISTORY_CAP_CHOICES.find((choice) => choice.id === stored) ??
    (HISTORY_CAP_CHOICES.find((choice) => choice.id === DEFAULT_HISTORY_CAP) as HistoryCapChoice)
  );
}

/** Keeps the choice; an unknown id is ignored. */
export function writeHistoryCap(id: string): void {
  if (!HISTORY_CAP_CHOICES.some((choice) => choice.id === id)) return;
  try {
    globalThis.localStorage?.setItem(HISTORY_CAP_KEY, id);
  } catch {
    // Storage blocked: the choice lasts until the window closes.
  }
}

/** "84 MB", "512 KB", "1.5 GB" (binary units, as the cap's choices). */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = value >= 10 ? Math.round(value).toString() : value.toFixed(1).replace(/\.0$/, '');
  return `${shown} ${units[unit]}`;
}

/** "History takes 84 MB for 312 points" (ADR 0153 D9). */
export function historySizeWords(bytes: number, points: number): string {
  if (points === 0) return 'History has no points yet.';
  return `History takes ${bytesWords(bytes)} for ${points} ${points === 1 ? 'point' : 'points'}.`;
}

/** Minutes east of UTC where the user's days begin. */
export function localOffsetMinutes(at: Date = new Date()): number {
  return -at.getTimezoneOffset();
}

/** What a pruning after a save keeps between runs. */
export interface PruneClock {
  /** When pruning last ran for the open mod, in milliseconds since 1970. */
  lastPruned?: number;
}

/**
 * Prunes after a save (ADR 0153 D9) when the last run was more than an hour ago and the
 * timeline is not open (so it never removes a point the timeline shows); the cap is this
 * computer's choice. Never rejects; resolves with main's answer, or `null` when it did not run.
 */
export async function pruneAfterSave(
  clock: PruneClock,
  history: Pick<HistoryPlatform, 'prune'>,
  now: number = Date.now(),
): Promise<HistoryPruneAnswer | null> {
  if (clock.lastPruned !== undefined && now - clock.lastPruned < PRUNE_EVERY_MS) return null;
  if (useHistoryView.getState().open) return null;
  clock.lastPruned = now;
  try {
    return await history.prune({
      capBytes: readHistoryCap().bytes,
      utcOffsetMinutes: localOffsetMinutes(new Date(now)),
    });
  } catch {
    return null;
  }
}
