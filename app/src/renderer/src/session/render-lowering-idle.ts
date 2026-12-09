import type { OutputFile } from '@msm/plugin-api';
import { useUiStore } from '../store/ui-store';
import {
  type RenderLoweringState,
  SLOW_LOWERING_MS,
  type WaitingLowering,
} from './render-lowering';

/** An idle slice is given at the latest after this many milliseconds of a busy app. */
const IDLE_TIMEOUT_MS = 1000;

/** The part of the browser's `IdleDeadline` a slice reads. */
interface Deadline {
  timeRemaining(): number;
}

function whenIdle(run: (deadline?: Deadline) => void): void {
  // Read off `globalThis`: Node, where the unit tests run, has no idle periods.
  const request = (
    globalThis as {
      requestIdleCallback?: (
        run: (deadline: Deadline) => void,
        options: { timeout: number },
      ) => void;
    }
  ).requestIdleCallback;
  if (request === undefined) setTimeout(run, 0);
  else request(run, { timeout: IDLE_TIMEOUT_MS });
}

/**
 * Runs a render lowering's waiting lowerings in idle slices until none is left (ADR 0145
 * A10; the lazy half of `render-lowering.ts`). A slice runs one element, the selected one
 * first and otherwise the oldest, and goes on to the next only while the browser says the
 * idle period has more than {@link SLOW_LOWERING_MS} left (an idle period is at most 50 ms,
 * and has nothing left when the slice was given after a busy second); without idle periods
 * (tests), only while the slice has taken no more than that. An element that
 * was replaced while it waited is not lowered. The checks are told (`onSettled`) when the
 * selected element settles and when nothing is left: not once an element, which would draw
 * the whole app again each time.
 *
 * @param state - The state of the render lowering that booked the run.
 */
export function runWaitingLowerings(state: RenderLoweringState): void {
  const { settled, waiting, took } = state;
  const selected = state.selected ?? (() => useUiStore.getState().selectedId);
  let untold = false;
  let open = 0;

  const tell = (): void => {
    untold = false;
    state.onSettled();
  };
  const keep = (item: WaitingLowering, result: readonly OutputFile[] | Error, first: boolean) => {
    settled.set(item.element, result);
    if (!(result instanceof Error)) state.last.set(item.key, result);
    untold = true;
    if (first || (waiting.length === 0 && open === 0)) tell();
  };
  const failure = (error: unknown): Error =>
    error instanceof Error ? error : new Error(String(error));

  const one = (): void => {
    const id = selected();
    const at = id === null ? -1 : waiting.findIndex((item) => item.element.id === id);
    const first = at >= 0;
    const [item] = waiting.splice(first ? at : 0, 1);
    if (item === undefined) return;
    if (state.newest.get(item.key) !== item.element) {
      // Replaced by an edit: forgotten, so that it is asked for again if it comes back.
      settled.delete(item.element);
      untold = true;
      return;
    }
    const start = performance.now();
    let files: ReturnType<WaitingLowering['lower']>;
    try {
      files = item.lower();
    } catch (error) {
      keep(item, failure(error), first);
      return;
    }
    if (Array.isArray(files)) {
      const ms = performance.now() - start;
      took.set(item.key, ms);
      took.set(item.element.kind, ms);
      keep(item, files, first);
      return;
    }
    open += 1;
    Promise.resolve(files).then(
      (result) => {
        open -= 1;
        keep(item, Array.isArray(result) ? result : [], first);
      },
      (error: unknown) => {
        open -= 1;
        keep(item, failure(error), first);
      },
    );
  };

  const slice = (deadline?: Deadline): void => {
    const start = performance.now();
    do one();
    while (
      waiting.length > 0 &&
      (deadline === undefined
        ? performance.now() - start <= SLOW_LOWERING_MS
        : deadline.timeRemaining() > SLOW_LOWERING_MS)
    );
    if (waiting.length > 0) {
      whenIdle(slice);
      return;
    }
    state.running = false;
    if (untold && open === 0) tell();
  };
  whenIdle(slice);
}
