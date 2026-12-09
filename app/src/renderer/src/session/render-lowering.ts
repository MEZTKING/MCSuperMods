import type { Element, MaybePromise, OutputFile } from '@msm/plugin-api';

/**
 * Lowers one element for render-time checks (which layers a project has content for, which
 * problems belong to which export). `lower` runs the element's kind.
 */
export type RenderLowering = (
  element: Element,
  lower: () => MaybePromise<OutputFile[]>,
) => readonly OutputFile[];

/** A lowering that took longer than this many milliseconds is slow (ADR 0145 A10). */
export const SLOW_LOWERING_MS = 4;

/** The most time, in milliseconds, one task spends on lowerings run at once. */
export const TASK_LOWERING_MS = 50;

/** What a render lowering can be given besides `onSettled`; tests use it. */
export interface RenderLoweringOptions {
  /** The id of the element the user has selected; by default the app's own selection. */
  selected?: () => string | null;
}

/** One lowering waiting for an idle slice. */
export interface WaitingLowering {
  element: Element;
  key: string;
  lower: () => MaybePromise<OutputFile[]>;
}

/** What `render-lowering-idle.ts` works on: the state of one {@link createRenderLowering}. */
export interface RenderLoweringState {
  /** By element object: its files, its failure, or `pending` while it waits or runs. */
  settled: WeakMap<Element, readonly OutputFile[] | Error | 'pending'>;
  /** The lowerings waiting for an idle slice, oldest first. */
  waiting: WaitingLowering[];
  /** By kind and id: the newest element object asked for while it waited. */
  newest: Map<string, Element>;
  /** By kind and id: the files of the last lowering run for it, shown while a newer one waits. */
  last: Map<string, readonly OutputFile[]>;
  /** By kind, and by kind and id: how long the last lowering took, in milliseconds. */
  took: Map<string, number>;
  /** True while idle slices are booked. */
  running: boolean;
  onSettled: () => void;
  selected: (() => string | null) | undefined;
}

/**
 * A lowering function for render-time checks that keeps slow and asynchronous lowerings off
 * the critical path. Make a new one when the target changes.
 *
 * - A quick synchronous lowering is run at once and returned as is, as before.
 * - A kind that lowers asynchronously (a sandboxed third-party plugin, ADR 0035) is started
 *   once per element object (elements are replaced, never mutated, on every edit).
 * - A lowering known to be slow (ADR 0145 A10) waits for an idle slice instead of running
 *   at once. It is known to be slow when the last lowering of the same element (by kind and
 *   id) took more than {@link SLOW_LOWERING_MS}, or, for an element not lowered before, when
 *   the last lowering of its kind did; and anything not lowered yet waits once the lowerings
 *   run at once in the current task have taken {@link TASK_LOWERING_MS} together. Slices
 *   run one slow element each, the selected element first.
 *
 * While an element waits or runs it counts as the files of its previous version, or as no
 * files when it has none. Settled results are kept by element object: files are returned on
 * later calls, a failure is thrown so the checks count the element as content and its errors
 * surface when the export runs. `onSettled` is called when waiting lowerings settle, so the
 * caller can run its checks again.
 *
 * @param onSettled - Called after asynchronous and idle lowerings settle.
 * @param options - The selection, for tests.
 */
export function createRenderLowering(
  onSettled: () => void,
  options: RenderLoweringOptions = {},
): RenderLowering {
  const state: RenderLoweringState = {
    settled: new WeakMap(),
    waiting: [],
    newest: new Map(),
    last: new Map(),
    took: new Map(),
    running: false,
    onSettled,
    selected: options.selected,
  };
  const { settled, took } = state;
  // The time lowerings run at once have taken in the current task.
  let spent = 0;
  let resetBooked = false;
  return (element, lower) => {
    const known = settled.get(element);
    if (known instanceof Error) throw known;
    if (known !== undefined && known !== 'pending') return known;
    const key = `${element.kind} ${element.id}`;
    if (known === 'pending') {
      state.newest.set(key, element);
      return state.last.get(key) ?? [];
    }
    if (
      (took.get(key) ?? took.get(element.kind) ?? 0) > SLOW_LOWERING_MS ||
      spent > TASK_LOWERING_MS
    ) {
      settled.set(element, 'pending');
      state.newest.set(key, element);
      state.waiting.push({ element, key, lower });
      if (!state.running) {
        state.running = true;
        import('./render-lowering-idle').then(
          (idle) => idle.runWaitingLowerings(state),
          // The chunk did not load: the next lowering that has to wait asks for it again.
          () => {
            state.running = false;
          },
        );
      }
      return state.last.get(key) ?? [];
    }
    const start = performance.now();
    const files = lower();
    if (!Array.isArray(files)) {
      settled.set(element, 'pending');
      Promise.resolve(files).then(
        (result) => {
          settled.set(element, Array.isArray(result) ? result : []);
          onSettled();
        },
        (error: unknown) => {
          settled.set(element, error instanceof Error ? error : new Error(String(error)));
          onSettled();
        },
      );
      return [];
    }
    const ms = performance.now() - start;
    if (!resetBooked) {
      resetBooked = true;
      setTimeout(() => {
        resetBooked = false;
        spent = 0;
      }, 0);
    }
    spent += ms;
    if (ms > SLOW_LOWERING_MS) {
      // Paid for once: kept like a waiting lowering's result, and the next ones wait.
      took.set(key, ms);
      took.set(element.kind, ms);
      settled.set(element, files);
      state.last.set(key, files);
    } else if (took.has(key)) took.set(key, ms);
    return files;
  };
}
