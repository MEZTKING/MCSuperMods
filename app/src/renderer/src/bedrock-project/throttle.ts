/**
 * The project plan's throttle (ADR 0160 D7 as found; B1432): a run at once on the first edit,
 * then at most one every 250 ms while edits keep coming, with a trailing run for the last edit,
 * and one at once after a save. Runs never overlap: an edit while a run is going waits for it,
 * then runs as the rules say.
 *
 * @packageDocumentation
 */

/** The least time between the starts of two runs while typing, in milliseconds. */
export const BEDROCK_PLAN_THROTTLE_MS = 250;

/** The clock the throttle runs on; tests pass their own. */
export interface ThrottleClock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** The window's clock. */
export const WINDOW_CLOCK: ThrottleClock = {
  now: () => performance.now(),
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** A throttled run. */
export interface Throttle {
  /** An edit: a run at once when none started in the last interval, else one when it ends. */
  poke(): void;
  /** A save: a run at once (after the run going, if one is). */
  now(): void;
  /** Forgets a run asked for and not started. */
  cancel(): void;
  /** Whether a run is going or asked for. */
  readonly busy: boolean;
}

/** Makes a {@link Throttle} over `run`. */
export function createThrottle(
  run: () => Promise<void>,
  interval: number = BEDROCK_PLAN_THROTTLE_MS,
  clock: ThrottleClock = WINDOW_CLOCK,
): Throttle {
  let lastStart = Number.NEGATIVE_INFINITY;
  let running = false;
  let wanted = false;
  let urgent = false;
  let timer: unknown = null;

  const clear = (): void => {
    if (timer === null) return;
    clock.clearTimeout(timer);
    timer = null;
  };

  const fire = (): void => {
    clear();
    if (!wanted || running) return;
    wanted = false;
    urgent = false;
    running = true;
    lastStart = clock.now();
    let done: Promise<void>;
    try {
      done = run();
    } catch {
      done = Promise.resolve();
    }
    done
      .catch(() => undefined)
      .then(() => {
        running = false;
        schedule();
      });
  };

  const schedule = (): void => {
    if (!wanted || running) return;
    const wait = urgent ? 0 : lastStart + interval - clock.now();
    if (wait <= 0) {
      fire();
      return;
    }
    if (timer === null) timer = clock.setTimeout(fire, wait);
  };

  return {
    poke() {
      wanted = true;
      schedule();
    },
    now() {
      wanted = true;
      urgent = true;
      clear();
      schedule();
    },
    cancel() {
      wanted = false;
      urgent = false;
      clear();
    },
    get busy() {
      return running || wanted;
    },
  };
}
