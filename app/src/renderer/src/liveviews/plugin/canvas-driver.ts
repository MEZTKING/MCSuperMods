/**
 * What asks a plugin to draw a canvas live view (ADR 0137 D12 `canvas`, D7's limits; B853). The
 * canvas is handed to the plugin's worker once (spike B840 S2: a transferred `OffscreenCanvas`,
 * no message a frame) and the host asks for frames with `liveViewDraw`:
 *
 * - on every edit, 30 ms after it (debounced), so a repaint lands well inside 500 ms;
 * - while shown, at most 30 times a second, for drawings that move (`input.time`);
 * - never while hidden (the window in the background, the canvas out of sight or closed): the
 *   host drives every frame, so pausing is not asking, and no message tells the worker anything;
 * - one request out at a time, each with a deadline; the last good picture stays on the canvas,
 *   with "Catching up" once the newest edit has waited the wait and the soft line, and "This is slow"
 *   after three frames in a row past it. A frame that fails stops the moving frames until the
 *   next edit, so a broken drawing is not asked again thirty times a second.
 *
 * Pure but for timers.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/plugin-api';
import { SLOW_IN_A_ROW, SOFT_LINE_MS } from './follow-edits';

/** The wait after an edit before the frame that shows it. */
export const CANVAS_DEBOUNCE_MS = 30;

/** The time between moving frames: at most 30 a second (ADR 0137 D7). */
export const CANVAS_FRAME_MS = 1000 / 30;

/** The most one frame may take (the sandbox's `liveViewDraw` deadline is 1 s). */
export const CANVAS_DEADLINE_MS = 1200;

/** What the canvas shows besides the picture. */
export interface CanvasDriverState {
  /** The element of the last drawn frame, or `null` before the first. */
  readonly drawn: Element | null;
  readonly catchingUp: boolean;
  readonly slow: boolean;
  /** Why the newest edit is not drawn, or `null`. */
  readonly error: string | null;
}

/** Options of {@link CanvasDriver}. */
export interface CanvasDriverOptions {
  /** Asks the plugin for one frame. */
  draw(element: Element, time: number): Promise<unknown>;
  /** Frames while shown between edits (default true). */
  readonly moving?: boolean;
  readonly debounceMs?: number;
  readonly frameMs?: number;
  readonly deadlineMs?: number;
  readonly softMs?: number;
  /** The words for a missed deadline. */
  readonly lateWords?: string;
  now?(): number;
}

/** Drives one canvas live view; see the module comment. */
export class CanvasDriver {
  readonly #options: CanvasDriverOptions;
  readonly #listeners = new Set<() => void>();
  readonly #started: number;
  #state: CanvasDriverState = {
    drawn: null,
    catchingUp: false,
    slow: false,
    error: null,
  };
  #element: Element | null = null;
  #edit = 0;
  #drawnEdit = 0;
  #shown = false;
  #busy = false;
  #disposed = false;
  #moving: boolean;
  #misses = 0;
  #frames = 0;
  #lastFrame = Number.NEGATIVE_INFINITY;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #soft: ReturnType<typeof setTimeout> | null = null;

  constructor(options: CanvasDriverOptions) {
    this.#options = options;
    this.#moving = options.moving ?? true;
    this.#started = this.#now();
  }

  get state(): CanvasDriverState {
    return this.#state;
  }

  /** How many frames were drawn (not part of {@link state}: a moving frame paints nothing else). */
  get frames(): number {
    return this.#frames;
  }

  /** Whether frames are asked for now (shown, not disposed). */
  get running(): boolean {
    return this.#shown && !this.#disposed;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** The element as it is now (an edit when it differs from the last). */
  setElement(element: Element): void {
    if (this.#disposed || element === this.#element) return;
    this.#element = element;
    this.#edit += 1;
    this.#moving = this.#options.moving ?? true;
    const edit = this.#edit;
    if (this.#soft !== null) clearTimeout(this.#soft);
    this.#soft = setTimeout(
      () => {
        this.#soft = null;
        if (this.#edit === edit && this.#drawnEdit !== edit) this.#update({ catchingUp: true });
      },
      (this.#options.debounceMs ?? CANVAS_DEBOUNCE_MS) + (this.#options.softMs ?? SOFT_LINE_MS),
    );
    this.#kick(this.#options.debounceMs ?? CANVAS_DEBOUNCE_MS);
  }

  /** Shown (frames asked for) or hidden (none). */
  setShown(shown: boolean): void {
    if (this.#shown === shown) return;
    this.#shown = shown;
    if (shown) this.#kick(0);
    else if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  dispose(): void {
    this.#disposed = true;
    if (this.#timer !== null) clearTimeout(this.#timer);
    if (this.#soft !== null) clearTimeout(this.#soft);
    this.#listeners.clear();
  }

  #now(): number {
    return this.#options.now?.() ?? performance.now();
  }

  #kick(waitMs: number): void {
    if (this.#disposed || !this.#shown) return;
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = setTimeout(
      () => {
        this.#timer = null;
        void this.#step();
      },
      Math.max(0, waitMs),
    );
  }

  async #step(): Promise<void> {
    if (this.#disposed || !this.#shown || this.#busy || this.#element === null) return;
    const frameMs = this.#options.frameMs ?? CANVAS_FRAME_MS;
    const pending = this.#edit !== this.#drawnEdit;
    if (!pending) {
      if (!this.#moving) return;
      const since = this.#now() - this.#lastFrame;
      if (since < frameMs) {
        this.#kick(frameMs - since);
        return;
      }
    }
    await this.#frame(this.#element, this.#edit);
    if (this.#disposed) return;
    const next = this.#edit !== this.#drawnEdit ? 0 : this.#moving ? frameMs : null;
    if (next !== null) this.#kick(next);
  }

  async #frame(element: Element, edit: number): Promise<void> {
    this.#busy = true;
    const started = this.#now();
    this.#lastFrame = started;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(this.#options.lateWords ?? 'It did not answer in time.')),
        this.#options.deadlineMs ?? CANVAS_DEADLINE_MS,
      );
    });
    try {
      await Promise.race([this.#options.draw(element, Math.round(started - this.#started)), late]);
      if (this.#disposed) return;
      const took = this.#now() - started;
      this.#misses = took > (this.#options.softMs ?? SOFT_LINE_MS) ? this.#misses + 1 : 0;
      this.#drawnEdit = edit;
      this.#frames += 1;
      this.#update({
        drawn: element,
        catchingUp: this.#edit !== edit,
        slow: this.#misses >= SLOW_IN_A_ROW,
        error: null,
      });
    } catch (error) {
      if (this.#disposed) return;
      this.#misses += 1;
      this.#drawnEdit = edit;
      // A broken drawing is not asked again for moving frames; the next edit tries again.
      this.#moving = false;
      this.#update({
        catchingUp: this.#edit !== edit,
        slow: this.#misses >= SLOW_IN_A_ROW,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (timer !== null) clearTimeout(timer);
      this.#busy = false;
    }
  }

  #update(patch: Partial<CanvasDriverState>): void {
    const next = { ...this.#state, ...patch };
    const keys = Object.keys(next) as (keyof CanvasDriverState)[];
    if (keys.every((key) => Object.is(next[key], this.#state[key]))) return;
    this.#state = next;
    for (const listener of [...this.#listeners]) listener();
  }
}
