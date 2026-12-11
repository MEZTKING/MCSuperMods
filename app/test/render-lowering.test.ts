import type { Element, OutputFile } from '@msm/plugin-api';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createRenderLowering,
  SLOW_LOWERING_MS,
  TASK_LOWERING_MS,
} from '../src/renderer/src/session/render-lowering';

const file: OutputFile = {
  path: 'data/x/function/a.mcfunction',
  layer: 'datapack',
  contents: 'say hi',
};
const fileNamed = (name: string): OutputFile => ({ ...file, path: `data/x/structure/${name}.nbt` });
const element = (id = 'x:a', kind = 'sample:greeting'): Element =>
  ({ id, kind, data: {} }) as unknown as Element;

/** A clock the test moves: a fake lowering "takes" as long as the test says. */
function fakeClock(): { advance: (ms: number) => void } {
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  return {
    advance: (ms) => {
      now += ms;
    },
  };
}

// A lowering that has to wait loads the idle runner by `import()` (with the UI store it reads).
// Left to the first slow-kind test, Vitest transformed that chunk inside its one-second
// `vi.waitFor`, which a loaded machine overran (2026-12-11). Loaded once here, the runner's
// `import()` resolves from the module cache and the tests wait only on the idle slices.
beforeAll(async () => {
  await import('../src/renderer/src/session/render-lowering-idle');
}, 60_000);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createRenderLowering', () => {
  it('returns synchronous results each time', () => {
    const lowering = createRenderLowering(() => {});
    const lower = vi.fn(() => [file]);
    const el = element();
    expect(lowering(el, lower)).toEqual([file]);
    expect(lowering(el, lower)).toEqual([file]);
    expect(lower).toHaveBeenCalledTimes(2);
  });

  it('starts an asynchronous lowering once per element and keeps the files', async () => {
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled);
    const lower = vi.fn(async () => [file]);
    const el = element();
    expect(lowering(el, lower)).toEqual([]);
    expect(lowering(el, lower)).toEqual([]);
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(lowering(el, lower)).toEqual([file]);
    expect(lower).toHaveBeenCalledTimes(1);
    // A replaced element (an edit) is lowered again.
    expect(lowering(element(), lower)).toEqual([]);
    expect(lower).toHaveBeenCalledTimes(2);
  });

  it('throws a failed asynchronous lowering on later calls, with no unhandled rejection', async () => {
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled);
    const el = element();
    expect(lowering(el, () => Promise.reject(new Error('plugin.timeout')))).toEqual([]);
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(() => lowering(el, () => [file])).toThrow('plugin.timeout');
  });
});

describe('createRenderLowering with a slow kind', () => {
  const SLOW = SLOW_LOWERING_MS + 3;
  const KIND = 'sample:slow';

  /** A fake slow kind: each lowering takes `ms` on the test's clock and is recorded. */
  function slowKind(clock: { advance: (ms: number) => void }) {
    const order: string[] = [];
    const lowerOf = (el: Element, ms = SLOW, fail = false) =>
      vi.fn(() => {
        order.push(el.id);
        clock.advance(ms);
        if (fail) throw new Error(`cannot lower ${el.id}`);
        return [fileNamed(el.id)];
      });
    return { order, lowerOf };
  }

  it('runs the first slow lowering at once and keeps its files', () => {
    const clock = fakeClock();
    const { lowerOf } = slowKind(clock);
    const lowering = createRenderLowering(() => {});
    const first = element('x:first', KIND);
    const lower = lowerOf(first);
    expect(lowering(first, lower)).toEqual([fileNamed('x:first')]);
    expect(lowering(first, lower)).toEqual([fileNamed('x:first')]);
    expect(lower).toHaveBeenCalledTimes(1);
  });

  it('counts the next elements of the kind as pending, then settles them in idle slices', async () => {
    const clock = fakeClock();
    const { order, lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => null });
    const first = element('x:first', KIND);
    lowering(first, lowerOf(first));
    const others = ['x:b', 'x:c', 'x:d'].map((id) => element(id, KIND));
    const lowers = others.map((el) => lowerOf(el));
    // Pending: no files, and nothing lowered in this task, however often the checks ask.
    for (let pass = 0; pass < 3; pass += 1) {
      others.forEach((el, i) => {
        expect(lowering(el, lowers[i] as () => OutputFile[])).toEqual([]);
      });
    }
    expect(order).toEqual(['x:first']);
    await vi.waitFor(() => expect(order).toHaveLength(4));
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalled());
    others.forEach((el, i) => {
      expect(lowering(el, lowers[i] as () => OutputFile[])).toEqual([fileNamed(el.id)]);
      expect(lowers[i]).toHaveBeenCalledTimes(1);
    });
    // Oldest first when nothing is selected.
    expect(order).toEqual(['x:first', 'x:b', 'x:c', 'x:d']);
    // The checks were told when everything had settled, not once an element.
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('lowers the selected element first and tells the checks at once', async () => {
    const clock = fakeClock();
    const { order, lowerOf } = slowKind(clock);
    const seen: string[][] = [];
    const lowering = createRenderLowering(() => seen.push([...order]), {
      selected: () => 'x:d',
    });
    const first = element('x:first', KIND);
    lowering(first, lowerOf(first));
    for (const id of ['x:b', 'x:c', 'x:d', 'x:e']) {
      const el = element(id, KIND);
      lowering(el, lowerOf(el));
    }
    await vi.waitFor(() => expect(order).toHaveLength(5));
    expect(order).toEqual(['x:first', 'x:d', 'x:b', 'x:c', 'x:e']);
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    // Told once the selected element had settled, and again at the end.
    expect(seen[0]).toEqual(['x:first', 'x:d']);
    expect(seen[1]).toHaveLength(5);
  });

  it('keeps a failure of a waiting lowering and throws it on later calls', async () => {
    const clock = fakeClock();
    const { lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => null });
    const first = element('x:first', KIND);
    lowering(first, lowerOf(first));
    const bad = element('x:bad', KIND);
    const lower = lowerOf(bad, SLOW, true);
    expect(lowering(bad, lower)).toEqual([]);
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(() => lowering(bad, lower)).toThrow('cannot lower x:bad');
    expect(() => lowering(bad, lower)).toThrow('cannot lower x:bad');
    expect(lower).toHaveBeenCalledTimes(1);
  });

  it('shows an edited slow element as its previous files while the new ones wait', async () => {
    const clock = fakeClock();
    const { lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => 'x:a' });
    const before = element('x:a', KIND);
    expect(lowering(before, lowerOf(before))).toHaveLength(1);
    // The edit: a new object with the same id. Its last lowering was slow, so it waits.
    const after = element('x:a', KIND);
    const edited = vi.fn(() => {
      clock.advance(SLOW);
      return [fileNamed('x:a'), fileNamed('x:a2')];
    });
    expect(lowering(after, edited)).toEqual([fileNamed('x:a')]);
    expect(edited).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    expect(lowering(after, edited)).toHaveLength(2);
    expect(edited).toHaveBeenCalledTimes(1);
  });

  it('does not lower a waiting element that an edit has replaced', async () => {
    const clock = fakeClock();
    const { order, lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => null });
    const first = element('x:first', KIND);
    lowering(first, lowerOf(first));
    const old = element('x:b', KIND);
    const oldLower = lowerOf(old);
    lowering(old, oldLower);
    const replaced = element('x:b', KIND);
    const newLower = lowerOf(replaced);
    lowering(replaced, newLower);
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalled());
    expect(oldLower).not.toHaveBeenCalled();
    expect(newLower).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['x:first', 'x:b']);
    // Undo brings the old object back: it is asked for again, not left pending for ever.
    expect(lowering(old, oldLower)).toEqual([fileNamed('x:b')]);
    await vi.waitFor(() => expect(oldLower).toHaveBeenCalledTimes(1));
  });

  it('goes back to lowering at once when the kind is quick again', async () => {
    const clock = fakeClock();
    const { lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => null });
    const first = element('x:first', KIND);
    lowering(first, lowerOf(first));
    const small = element('x:small', KIND);
    lowering(small, lowerOf(small, 1));
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
    // The kind's last lowering was quick: an element not seen before runs at once.
    const next = element('x:next', KIND);
    expect(lowering(next, lowerOf(next, 1))).toEqual([fileNamed('x:next')]);
    // The slow element itself still waits when it is edited.
    const firstEdited = element('x:first', KIND);
    const lower = lowerOf(firstEdited);
    expect(lowering(firstEdited, lower)).toEqual([fileNamed('x:first')]);
    expect(lower).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(lower).toHaveBeenCalledTimes(1));
  });

  it('lets many quick lowerings wait once one task has spent its time on them', async () => {
    const clock = fakeClock();
    const { order, lowerOf } = slowKind(clock);
    const onSettled = vi.fn();
    const lowering = createRenderLowering(onSettled, { selected: () => null });
    const each = SLOW_LOWERING_MS - 1;
    const count = Math.ceil(TASK_LOWERING_MS / each) + 10;
    const elements = Array.from({ length: count }, (_, i) => element(`x:p${i}`, KIND));
    const lowers = elements.map((el) => lowerOf(el, each));
    elements.forEach((el, i) => {
      lowering(el, lowers[i] as () => OutputFile[]);
    });
    // No single lowering was slow, yet the task stopped a little past its time.
    const atOnce = order.length;
    expect(atOnce).toBeLessThan(count);
    expect(atOnce * each).toBeLessThanOrEqual(TASK_LOWERING_MS + each);
    await vi.waitFor(() => expect(order).toHaveLength(count));
    await vi.waitFor(() => expect(onSettled).toHaveBeenCalled());
    // What waited is kept; a later task lowers the quick first ones at once again.
    const last = elements[count - 1] as Element;
    expect(lowering(last, lowers[count - 1] as () => OutputFile[])).toHaveLength(1);
    expect(lowers[count - 1]).toHaveBeenCalledTimes(1);
  });
});
