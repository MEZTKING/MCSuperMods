/**
 * Safe mode (ADR 0137 D8; B840's S11; B843): the app starts with every third-party plugin off
 * when started with `--safe-mode`, or by itself after it failed twice in a row to reach a usable
 * window with plugins on.
 *
 * Main keeps one small JSON file of marks in `<msmHome>` ({@link SAFE_MODE_FILE}), written
 * atomically:
 *
 * - at start, `pending` (this run has not reached a usable window yet);
 * - cleared as usable when the page itself still answers {@link USABLE_AFTER_MS} after it loaded
 *   with its plugins started (a timer in main alone counted a frozen page as usable, S11);
 * - cleared without counting on a clean quit before that;
 * - counted as a failure, once a run, when the page stops (`render-process-gone`), stops
 *   answering (`unresponsive`) or does not answer the check;
 * - a start that finds `pending` not yet counted counts the last run as failed;
 * - two failures in a row start in safe mode (and start the count again).
 *
 * The false alarm left is being killed twice within the first 3 s. In smoke and end-to-end runs
 * no marks are kept (`MSM_E2E_SAFE_MODE_MARKS=1` keeps them); the flag still works.
 *
 * The window stopping twice within a run (B870's `crash-recovery.ts`) is the third reason,
 * `stopped-twice`; the plugins service reads it from there.
 *
 * @packageDocumentation
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SafeModeInfo } from '../../shared/platform';

/** The marks file under the MSM home. */
export const SAFE_MODE_FILE = 'safe-mode.json';

/** The command-line flag that starts with plugins off. */
export const SAFE_MODE_FLAG = '--safe-mode';

/** How long after the page loaded with its plugins started it must still answer (S11). */
export const USABLE_AFTER_MS = 3000;

/** How long the page has to answer the check. */
export const ANSWER_WITHIN_MS = 2000;

/** How many checks a run gets before main stops asking (a page frozen for good). */
export const USABLE_CHECKS_MAX = 20;

/** Failed starts in a row that turn safe mode on. */
export const FAILED_STARTS_FOR_SAFE_MODE = 2;

/** The marks on disk. */
export interface SafeModeMarks {
  version: 1;
  /** This run (or the last one, read at start) has not reached a usable window or quit. */
  pending: boolean;
  /** The pending run's failure is already in `failures`. */
  counted: boolean;
  /** Failed starts in a row before this one. */
  failures: number;
  /** When the pending run started (ISO 8601). */
  startedAt?: string;
  /** Why the last failure counted. */
  lastFailure?: string;
}

const EMPTY: SafeModeMarks = { version: 1, pending: false, counted: false, failures: 0 };

/** Reads the marks; anything unreadable is no marks. */
export function readMarks(file: string): SafeModeMarks {
  try {
    const json = JSON.parse(readFileSync(file, 'utf8')) as Partial<SafeModeMarks>;
    return {
      version: 1,
      pending: json.pending === true,
      counted: json.counted === true,
      failures:
        typeof json.failures === 'number' && Number.isInteger(json.failures) && json.failures >= 0
          ? Math.min(json.failures, 100)
          : 0,
      ...(typeof json.startedAt === 'string' ? { startedAt: json.startedAt.slice(0, 64) } : {}),
      ...(typeof json.lastFailure === 'string'
        ? { lastFailure: json.lastFailure.slice(0, 200) }
        : {}),
    };
  } catch {
    return { ...EMPTY };
  }
}

/** Writes the marks atomically (a temporary file renamed over them). */
export function writeMarks(file: string, marks: SafeModeMarks): void {
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(marks, null, 2)}\n`, 'utf8');
  renameSync(temporary, file);
}

/** Whether the command line asks for safe mode. */
export function hasSafeModeFlag(argv: readonly string[]): boolean {
  return argv.includes(SAFE_MODE_FLAG);
}

/** Safe mode for one run of the app. */
export interface SafeModeRun {
  /** Whether plugins are off for this run by the flag or the failed starts, and why. */
  info(): SafeModeInfo;
  /** Turns plugins back on for this run ("Turn them back on"); the run is pending again. */
  leave(): SafeModeInfo;
  /** The page stopped, stopped answering or did not answer: counts this run once. */
  markFailed(why: string): void;
  /** The page answered after loading with its plugins started: the start count is cleared. */
  markUsable(): void;
  /** The app is quitting cleanly: a pending run is not counted. */
  cleanQuit(): void;
  /** Whether this run still waits to be usable. */
  pending(): boolean;
}

/** Options of {@link startSafeMode}. */
export interface SafeModeOptions {
  /** The MSM home (the marks live there). */
  msmHome: string;
  /** The command line. */
  argv: readonly string[];
  /** Whether marks are kept (not in smoke and end-to-end runs unless asked). */
  keepMarks: boolean;
  /** The clock. */
  now?: () => Date;
  /** Problems writing the marks (logged; safe mode never stops the app starting). */
  log?: (message: string) => void;
}

/**
 * Reads the marks, decides whether this run is in safe mode and writes the start mark.
 *
 * @param options - Where the marks live, the command line, and whether to keep marks.
 */
export function startSafeMode(options: SafeModeOptions): SafeModeRun {
  const file = join(options.msmHome, SAFE_MODE_FILE);
  const now = options.now ?? (() => new Date());
  const log = options.log ?? ((message: string) => console.error(message));
  const flag = hasSafeModeFlag(options.argv);
  let marks: SafeModeMarks = options.keepMarks ? readMarks(file) : { ...EMPTY };
  const save = (next: SafeModeMarks): void => {
    marks = next;
    if (!options.keepMarks) return;
    try {
      mkdirSync(options.msmHome, { recursive: true });
      writeMarks(file, next);
    } catch (error) {
      log(`MSM safe mode: the marks could not be written (${(error as Error).message}).`);
    }
  };

  let failures = marks.failures + (marks.pending && !marks.counted ? 1 : 0);
  let reason: SafeModeInfo['reason'] = null;
  if (failures >= FAILED_STARTS_FOR_SAFE_MODE) {
    reason = 'failed-starts';
    failures = 0;
  } else if (flag) {
    reason = 'flag';
  }
  const startedAt = now().toISOString();
  save(
    reason === null
      ? { version: 1, pending: true, counted: false, failures, startedAt }
      : {
          version: 1,
          pending: false,
          counted: false,
          failures,
          ...(marks.lastFailure === undefined ? {} : { lastFailure: marks.lastFailure }),
        },
  );

  const info = (): SafeModeInfo => ({ on: reason !== null, reason });
  return {
    info,
    leave() {
      if (reason !== null) {
        reason = null;
        save({ ...marks, pending: true, counted: false, startedAt: now().toISOString() });
      }
      return info();
    },
    markFailed(why) {
      if (!marks.pending || marks.counted) return;
      save({ ...marks, counted: true, failures: marks.failures + 1, lastFailure: why });
    },
    markUsable() {
      if (!marks.pending) return;
      save({ version: 1, pending: false, counted: false, failures: 0 });
    },
    cleanQuit() {
      if (!marks.pending) return;
      save({ ...marks, pending: false });
    },
    pending: () => marks.pending,
  };
}

/** Timers, so the watch can be tested without waiting. */
export interface WatchTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: WatchTimers = {
  set: (callback, ms) => setTimeout(callback, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** What the window tells the watch. */
export interface UsableWatch {
  /** The page finished loading (also after a reload). */
  loaded(): void;
  /** The page says it has started its plugins. */
  pluginsStarted(): void;
  /** The page stopped (`render-process-gone`, not a clean exit). */
  gone(reason: string): void;
  /** The page stopped answering (`unresponsive`). */
  unresponsive(): void;
  /** The window closed. */
  closed(): void;
}

/**
 * Watches one window for the usable mark: {@link USABLE_AFTER_MS} after the page loaded (or said
 * its plugins started, whichever is later), main asks the page to answer; an answer within
 * {@link ANSWER_WITHIN_MS} marks the run usable, silence counts it failed and asks again later
 * (a page that recovers is still usable).
 *
 * @param run - The run's safe mode.
 * @param ping - Asks the page to answer; resolves `true` when it did.
 * @param timers - The timers (tests pass fake ones).
 */
export function watchUsable(
  run: SafeModeRun,
  ping: () => Promise<boolean>,
  timers: WatchTimers = realTimers,
): UsableWatch {
  let timer: unknown = null;
  let checks = 0;
  const cancel = (): void => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const schedule = (): void => {
    cancel();
    if (!run.pending() || checks >= USABLE_CHECKS_MAX) return;
    timer = timers.set(() => {
      timer = null;
      checks += 1;
      let settled = false;
      const silent = timers.set(() => {
        if (settled) return;
        settled = true;
        run.markFailed('the window did not answer');
        schedule();
      }, ANSWER_WITHIN_MS);
      ping().then(
        (answered) => {
          if (settled) {
            if (answered) run.markUsable();
            return;
          }
          settled = true;
          timers.clear(silent);
          if (answered) run.markUsable();
          else {
            run.markFailed('the window did not answer');
            schedule();
          }
        },
        () => {
          if (settled) return;
          settled = true;
          timers.clear(silent);
          run.markFailed('the window did not answer');
          schedule();
        },
      );
    }, USABLE_AFTER_MS);
  };
  return {
    loaded: schedule,
    pluginsStarted: schedule,
    gone(reason) {
      cancel();
      run.markFailed(`the window stopped (${reason})`);
    },
    unresponsive() {
      run.markFailed('the window stopped answering');
    },
    closed: cancel,
  };
}
