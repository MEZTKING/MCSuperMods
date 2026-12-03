/**
 * Following edits for the plugin live views (ADR 0137 D12 with D7's deadlines; B853): an edit
 * is worked on after a short wait (debounced), one piece of work at a time, each with a deadline;
 * the last good result stays shown, with "Catching up" once the newest edit has waited the wait
 * and the soft line (100 ms) more, and "This is slow" after three answers in a row past it. Work that failed
 * or missed its deadline keeps the last good result and says so. Paused, the newest edit waits
 * until it is resumed.
 *
 * Pure but for timers; React's hook is {@link useFollowEdits}.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** The soft line of a view update (ADR 0137 D7): past it, an answer counts as slow. */
export const SOFT_LINE_MS = 100;

/** Answers in a row past the soft line before "This is slow" (ADR 0137 D7). */
export const SLOW_IN_A_ROW = 3;

/** What a follower shows. */
export interface FollowState<T> {
  /** The last good result, or `null` before the first. */
  readonly value: T | null;
  /** The input the value was made from (`undefined` before the first). */
  readonly madeFrom: unknown;
  /** The newest edit has waited past the soft line and is not shown yet. */
  readonly catchingUp: boolean;
  /** Three answers in a row took longer than the soft line. */
  readonly slow: boolean;
  /** Why the newest edit could not be shown (the last good result is kept), or `null`. */
  readonly error: string | null;
}

const NOTHING_YET: FollowState<never> = Object.freeze({
  value: null,
  madeFrom: undefined,
  catchingUp: false,
  slow: false,
  error: null,
});

/** Options of {@link EditFollower}. */
export interface FollowOptions<K, T> {
  /** Makes the result of one input; may reject. */
  work(input: K): Promise<T>;
  /** The wait after an edit before working on it. */
  readonly debounceMs: number;
  /** The most one piece of work may take before it counts as failed. */
  readonly deadlineMs: number;
  /** The soft line (default {@link SOFT_LINE_MS}). */
  readonly softMs?: number;
  /** Milliseconds now (tests). */
  now?(): number;
  /** The words for a missed deadline. */
  readonly lateWords?: string;
}

/** Follows the newest input; see the module comment. */
export class EditFollower<K, T> {
  readonly #options: FollowOptions<K, T>;
  readonly #listeners = new Set<() => void>();
  #state: FollowState<T> = {
    value: null,
    madeFrom: undefined,
    catchingUp: false,
    slow: false,
    error: null,
  };
  #wanted: { input: K } | null = null;
  #edits = 0;
  #working = false;
  #paused = false;
  #disposed = false;
  #misses = 0;
  /** The edit whose result is shown (`-1`: shown anew is wanted). */
  #done = 0;
  #debounce: ReturnType<typeof setTimeout> | null = null;
  #soft: ReturnType<typeof setTimeout> | null = null;

  constructor(options: FollowOptions<K, T>) {
    this.#options = options;
  }

  /** What to show now. */
  get state(): FollowState<T> {
    return this.#state;
  }

  /** Calls `listener` on every change of {@link state}; returns the undo. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** A new input (an edit): worked on after the wait. */
  set(input: K): void {
    if (this.#disposed) return;
    if (this.#wanted !== null && Object.is(this.#wanted.input, input)) return;
    this.#wanted = { input };
    this.#edits += 1;
    const edit = this.#edits;
    if (this.#soft !== null) clearTimeout(this.#soft);
    this.#soft = setTimeout(
      () => {
        this.#soft = null;
        if (this.#edits === edit && !this.#shown(edit)) this.#update({ catchingUp: true });
      },
      this.#options.debounceMs + (this.#options.softMs ?? SOFT_LINE_MS),
    );
    this.#schedule(this.#options.debounceMs);
  }

  /** Pauses (nothing is worked on) or resumes (the newest edit is worked on at once). */
  setPaused(paused: boolean): void {
    if (this.#paused === paused) return;
    this.#paused = paused;
    if (!paused) this.#schedule(0);
  }

  /** Works on the newest input again now (a canvas handed over anew). */
  refresh(): void {
    this.#done = -1;
    this.#schedule(0);
  }

  /** Stops every timer; later answers are dropped. */
  dispose(): void {
    this.#disposed = true;
    if (this.#debounce !== null) clearTimeout(this.#debounce);
    if (this.#soft !== null) clearTimeout(this.#soft);
    this.#listeners.clear();
  }

  #shown(edit: number): boolean {
    return this.#done === edit;
  }

  #schedule(waitMs: number): void {
    if (this.#debounce !== null) clearTimeout(this.#debounce);
    this.#debounce = setTimeout(() => {
      this.#debounce = null;
      void this.#run();
    }, waitMs);
  }

  async #run(): Promise<void> {
    if (this.#disposed || this.#paused || this.#working || this.#wanted === null) return;
    const edit = this.#edits;
    if (this.#shown(edit)) return;
    const { input } = this.#wanted;
    this.#working = true;
    const now = this.#options.now ?? (() => performance.now());
    const started = now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(this.#options.lateWords ?? 'It did not answer in time.')),
        this.#options.deadlineMs,
      );
    });
    try {
      const value = await Promise.race([this.#options.work(input), late]);
      if (this.#disposed) return;
      const took = now() - started;
      this.#misses = took > (this.#options.softMs ?? SOFT_LINE_MS) ? this.#misses + 1 : 0;
      this.#done = edit;
      this.#update({
        value,
        madeFrom: input,
        catchingUp: this.#edits !== edit,
        slow: this.#misses >= SLOW_IN_A_ROW,
        error: null,
      });
    } catch (error) {
      if (this.#disposed) return;
      this.#misses += 1;
      this.#done = edit;
      this.#update({
        catchingUp: this.#edits !== edit,
        slow: this.#misses >= SLOW_IN_A_ROW,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (timer !== null) clearTimeout(timer);
      this.#working = false;
    }
    // A newer edit came while this one was worked on: on to it at once (one piece out).
    if (!this.#disposed && this.#edits !== edit) this.#schedule(0);
  }

  #update(patch: Partial<FollowState<T>>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of [...this.#listeners]) listener();
  }
}

/**
 * Follows `input` (an edit is a new value by identity) with {@link EditFollower}. The options
 * are read when the hook is first used; `work` is always the newest one given.
 */
export function useFollowEdits<K, T>(
  input: K,
  options: Omit<FollowOptions<K, T>, 'work'> & { work(input: K): Promise<T>; paused?: boolean },
): FollowState<T> {
  const latest = useRef(options);
  latest.current = options;
  // Made in an effect (not in state), so StrictMode's second mount gets a live one.
  const [follower, setFollower] = useState<EditFollower<K, T> | null>(null);
  useEffect(() => {
    const { debounceMs, deadlineMs, softMs, now, lateWords } = latest.current;
    const made = new EditFollower<K, T>({
      debounceMs,
      deadlineMs,
      ...(softMs === undefined ? {} : { softMs }),
      ...(now === undefined ? {} : { now }),
      ...(lateWords === undefined ? {} : { lateWords }),
      work: (value) => latest.current.work(value),
    });
    setFollower(made);
    return () => made.dispose();
  }, []);
  useEffect(() => {
    follower?.set(input);
  }, [follower, input]);
  const paused = options.paused ?? false;
  useEffect(() => {
    follower?.setPaused(paused);
  }, [follower, paused]);
  const subscribe = useCallback(
    (listener: () => void) => follower?.subscribe(listener) ?? (() => undefined),
    [follower],
  );
  return useSyncExternalStore(subscribe, () => follower?.state ?? NOTHING_YET) as FollowState<T>;
}
