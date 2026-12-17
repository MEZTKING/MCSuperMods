// @vitest-environment happy-dom
/**
 * Text holds and the field's words while working together (ADR 0162 D5, D6; brief B1482): a hold
 * taken, kept, sent and let go; typing blocked for the others with "Ann is writing here" in the
 * Function, Script-like and raw text editors; the note at a field with **Put mine back**, which
 * sends the change again; undo's words where undo was asked; and a mod not shared drawn as before.
 */

import type { Element } from '@msm/core';
import type { PendingChange } from '@msm/core/together';
import type { SchemaNode } from '@msm/schemas';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RawJsonPanel } from '../../src/renderer/src/components/RawJsonPanel';
import { writingWords } from '../../src/renderer/src/components/together/HoldBanner';
import { SchemaForm } from '../../src/renderer/src/forms';
import { createHolds, type HoldsSession } from '../../src/renderer/src/session/together/holds/feed';
import {
  HOLD_RESEND_MS,
  keyOfThing,
  ranksBefore,
  TogetherHolds,
} from '../../src/renderer/src/session/together/holds/store';
import { FunctionEditor } from '../../src/renderer/src/studios/FunctionEditor';

const RUBY = { ns: 'demo', id: 'demo:ruby', kind: 'msm:item' };
const START = { ns: 'demo', id: 'demo:start', kind: 'minecraft:function' };
const LINES = ['data', 'lines'];
const NAMES: Record<string, string> = { host: 'Ann', ben: 'Ben', cat: 'Cat' };

/** A clock and timers the test moves by hand. */
function clock() {
  let now = 1_000;
  const timers: { at: number; run: () => void }[] = [];
  return {
    now: () => now,
    schedule: (run: () => void, ms: number) => {
      const timer = { at: now + ms, run };
      timers.push(timer);
      return timer;
    },
    cancel: (timer: unknown) => {
      const at = timers.indexOf(timer as (typeof timers)[number]);
      if (at >= 0) timers.splice(at, 1);
    },
    advance(ms: number) {
      now += ms;
      for (;;) {
        const due = timers.filter((timer) => timer.at <= now).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        timers.splice(timers.indexOf(due), 1);
        due.run();
      }
    },
  };
}

function store(you: string, more: Partial<ConstructorParameters<typeof TogetherHolds>[0]> = {}) {
  const time = clock();
  const holds = new TogetherHolds({
    you,
    nameOf: (who) => NAMES[who],
    openElement: () => RUBY,
    now: time.now,
    schedule: time.schedule,
    cancel: time.cancel,
    ...more,
  });
  const sent: unknown[] = [];
  holds.onLocalHolds((message) => sent.push(message));
  return { holds, sent, time };
}

const hold = (who: string, element = START, path = LINES) => ({ type: 'hold', who, element, path });

function change(keys: string[]): PendingChange {
  return {
    type: 'change',
    id: 'c1',
    base: 3,
    label: 'Change Count',
    ops: [],
    keys,
    size: 10,
  } as unknown as PendingChange;
}

describe('text holds (D5)', () => {
  it('takes a hold at the first keystroke, sends it, keeps it while typing and lets it go 10 s after', () => {
    const { holds, sent, time } = store('ben');
    const text = () => holds.text(START.id, START.kind, 'data/lines');
    expect(text().typing()).toBe(true);
    expect(sent).toEqual([{ type: 'hold', element: START, path: LINES }]);
    // Typing again within a second sends nothing more; after a second the hold is sent again.
    time.advance(300);
    text().typing();
    expect(sent).toHaveLength(1);
    time.advance(HOLD_RESEND_MS);
    text().typing();
    expect(sent).toHaveLength(2);
    // This person is never blocked by their own hold.
    expect(text().by).toBeNull();
    time.advance(10_000);
    expect(sent.at(-1)).toEqual({ type: 'release', element: START, path: LINES });
  });

  it('blocks typing for the others with "Ann is writing here" until the hold runs out', () => {
    const { holds, sent, time } = store('ben');
    holds.receive('host', hold('host'));
    const text = () => holds.text(START.id, START.kind, 'data/lines');
    expect(text().by).toBe('Ann');
    expect(writingWords(text().by as string)).toBe('Ann is writing here');
    expect(text().typing()).toBe(false);
    expect(sent).toEqual([]);
    // Another text of the same thing is free.
    expect(holds.text(START.id, START.kind, 'data').by).toBeNull();
    time.advance(10_000);
    expect(text().by).toBeNull();
    expect(text().typing()).toBe(true);
  });

  it('takes a release and a person leaving as the hold going', () => {
    const { holds } = store('host');
    holds.receive('ben', hold('ben'));
    expect(holds.text(START.id, START.kind, 'data/lines').by).toBe('Ben');
    holds.receive('ben', { ...hold('ben'), type: 'release' });
    expect(holds.text(START.id, START.kind, 'data/lines').by).toBeNull();
    holds.receive('ben', hold('ben'));
    holds.left('ben');
    expect(holds.text(START.id, START.kind, 'data/lines').by).toBeNull();
  });

  it('ignores a guest speaking for someone else, and malformed messages', () => {
    const { holds } = store('host');
    holds.receive('ben', hold('cat'));
    holds.receive('ben', { type: 'hold', who: 'ben', element: 'demo:start', path: LINES });
    holds.receive('ben', { type: 'hold', who: 'ben', element: START, path: [1] });
    expect(holds.text(START.id, START.kind, 'data/lines').by).toBeNull();
  });

  it('settles two people starting at once the same way on every copy: the host, else the first id', () => {
    expect(ranksBefore('host', 'ben')).toBe(true);
    expect(ranksBefore('ben', 'host')).toBe(false);
    expect(ranksBefore('ben', 'cat')).toBe(true);
    const ben = store('ben');
    const cat = store('cat');
    ben.holds.text(START.id, START.kind, 'data/lines').typing();
    cat.holds.text(START.id, START.kind, 'data/lines').typing();
    ben.holds.receive('host', hold('cat'));
    cat.holds.receive('host', hold('ben'));
    expect(ben.holds.text(START.id, START.kind, 'data/lines').by).toBeNull();
    expect(cat.holds.text(START.id, START.kind, 'data/lines').by).toBe('Ben');
  });

  it('names a thing by its id’s namespace', () => {
    expect(keyOfThing('demo:ruby', 'msm:item')).toEqual(RUBY);
    expect(keyOfThing('ruby', 'msm:item').ns).toBe('minecraft');
  });
});

describe('the field’s words (D5, D6)', () => {
  const WORDS = 'Ann changed this at the same moment; your change was not kept';
  const COUNT = 'n/demo/e/msm:item/demo:ruby/data/count';

  it('shows a change not kept at its field, and Put mine back sends it again', () => {
    const putBack = vi.fn(() => true);
    const { holds } = store('ben', { putBack });
    const refused = change([COUNT]);
    holds.notKept({ change: refused, words: WORDS, putBack: true });
    expect(holds.field('/name')).toBeNull();
    const note = holds.field('/count');
    expect(note?.words).toBe(WORDS);
    note?.putBack?.();
    expect(putBack).toHaveBeenCalledWith(refused);
    expect(holds.field('/count')).toBeNull();
  });

  it('says so when the change no longer fits, and offers no Put mine back where it may not', () => {
    const { holds } = store('ben', { putBack: () => false });
    holds.notKept({ change: change([COUNT]), words: WORDS, putBack: true });
    holds.field('/count')?.putBack?.();
    expect(holds.field('/count')).toMatchObject({
      words: 'Your change no longer fits, so it was not sent again.',
      putBack: null,
    });
    holds.field('/count')?.close();
    holds.notKept({
      change: change([COUNT]),
      words: 'You can only look at this mod.',
      putBack: false,
    });
    expect(holds.field('/count')?.putBack).toBeNull();
  });

  it('shows a change inside a list at the list, not at its items', () => {
    const { holds } = store('ben');
    holds.notKept({
      change: change(['n/demo/e/msm:item/demo:ruby/data/pools']),
      words: WORDS,
      putBack: false,
    });
    expect(holds.field('/pools')?.words).toBe(WORDS);
    expect(holds.field('/pools/0/rolls')).toBeNull();
  });

  it('shows a note only on the thing it is about', () => {
    const { holds } = store('ben', { openElement: () => keyOfThing('demo:sword', 'msm:item') });
    holds.notKept({ change: change([COUNT]), words: WORDS, putBack: false });
    expect(holds.field('/count')).toBeNull();
  });

  it('puts undo’s words where undo was asked: the focused field, else nowhere', () => {
    let focused: Element | null = null;
    const { holds } = store('ben', { focused: () => focused as unknown as globalThis.Element });
    document.body.innerHTML =
      '<div data-pointer="/count"><input id="count" type="checkbox"></div>' +
      '<button id="elsewhere"></button>';
    const words = 'Ann has changed this since; undo would lose their change';
    focused = document.getElementById('count') as unknown as Element;
    expect(holds.sayHere(words)).toBe(true);
    expect(holds.field('/count')).toMatchObject({ words, putBack: null });
    focused = document.getElementById('elsewhere') as unknown as Element;
    expect(holds.sayHere(words)).toBe(false);
    document.body.innerHTML = '';
  });
});

describe('the editors', () => {
  let session: HoldsSession | null = null;
  beforeEach(() => {
    window.msmNoMonaco = true;
  });
  afterEach(() => {
    act(() => session?.close());
    session = null;
    cleanup();
    delete window.msmNoMonaco;
  });

  function share(you = 'ben', more: Partial<ConstructorParameters<typeof TogetherHolds>[0]> = {}) {
    session = createHolds({
      you,
      nameOf: (who) => NAMES[who],
      openElement: () => RUBY,
      ...more,
    });
    return session;
  }

  it('leaves the Function editor unchanged while the mod is not shared', () => {
    const onChange = vi.fn();
    const { container } = render(
      <FunctionEditor lines={['say hi']} onChange={onChange} functionId="demo:start" />,
    );
    const area = screen.getByLabelText('Function source') as HTMLTextAreaElement;
    expect(area.readOnly).toBe(false);
    expect(screen.queryByTestId('hold-banner')).toBeNull();
    expect(container.querySelector('[data-together-text]')).toBeNull();
  });

  it('shows "Ann is writing here" over a function Ann holds, reads it live and takes no typing', async () => {
    const onChange = vi.fn();
    const shared = share();
    const view = render(
      <FunctionEditor lines={['say hi']} onChange={onChange} functionId="demo:start" />,
    );
    act(() => shared.receive('host', hold('host')));
    expect(await screen.findByText('Ann is writing here')).toBeTruthy();
    const area = screen.getByLabelText('Function source') as HTMLTextAreaElement;
    expect(area.readOnly).toBe(true);
    fireEvent.change(area, { target: { value: 'say mine' } });
    expect(area.value).toBe('say hi');
    // Ann's typing arrives as the element's lines.
    view.rerender(
      <FunctionEditor lines={['say hello']} onChange={onChange} functionId="demo:start" />,
    );
    expect((screen.getByLabelText('Function source') as HTMLTextAreaElement).value).toBe(
      'say hello',
    );
    act(() => shared.left('host'));
    await waitFor(() => expect(screen.queryByText('Ann is writing here')).toBeNull());
    expect((screen.getByLabelText('Function source') as HTMLTextAreaElement).readOnly).toBe(false);
  });

  it('takes the hold when this person types in a function', () => {
    const shared = share();
    const sent: unknown[] = [];
    shared.onLocalHolds((message) => sent.push(message));
    render(<FunctionEditor lines={['say hi']} onChange={vi.fn()} functionId="demo:start" />);
    fireEvent.change(screen.getByLabelText('Function source'), { target: { value: 'say mine' } });
    expect(sent).toEqual([{ type: 'hold', element: START, path: LINES }]);
    expect((screen.getByLabelText('Function source') as HTMLTextAreaElement).value).toBe(
      'say mine',
    );
  });

  it('holds the raw text view the same way', async () => {
    const element = {
      id: 'demo:ruby',
      kind: 'msm:item',
      data: { count: 1 },
    } as unknown as Element;
    const shared = share();
    render(<RawJsonPanel element={element} onApply={vi.fn()} />);
    act(() => shared.receive('host', hold('host', RUBY, ['data'])));
    expect(await screen.findByText('Ann is writing here')).toBeTruthy();
    const area = document.querySelector('textarea') as HTMLTextAreaElement;
    expect(area.readOnly).toBe(true);
    const before = area.value;
    fireEvent.change(area, { target: { value: '{}' } });
    expect(area.value).toBe(before);
  });

  it('shows the note at the field with Put mine back', async () => {
    const putBack = vi.fn(() => true);
    const shared = share('ben', { putBack });
    const node = {
      kind: 'struct',
      fields: [{ key: 'count', type: { kind: 'number', numberKind: 'int' }, optional: true }],
      spreads: [],
    } as unknown as SchemaNode;
    render(<SchemaForm node={node} value={{ count: 2 }} onChange={vi.fn()} />);
    expect(screen.queryByTestId('field-note')).toBeNull();
    const refused = change(['n/demo/e/msm:item/demo:ruby/data/count']);
    act(() =>
      shared.notKept({
        change: refused,
        words: 'Ann changed this at the same moment; your change was not kept',
        putBack: true,
      }),
    );
    const note = await screen.findByTestId('field-note');
    expect(note.closest('[data-pointer]')?.getAttribute('data-pointer')).toBe('/count');
    fireEvent.click(screen.getByRole('button', { name: 'Put mine back' }));
    expect(putBack).toHaveBeenCalledWith(refused);
    await waitFor(() => expect(screen.queryByTestId('field-note')).toBeNull());
  });
});
