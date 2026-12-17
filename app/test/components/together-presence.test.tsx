// @vitest-environment happy-dom
/**
 * Presence while working together (ADR 0162 D4, D11; brief B1480): the store behind the feed the
 * runners (B1479) call, the marks on the element list's rows, at the Studio's head and at the
 * field, **Who is here**, the read-only line for a missing plugin's thing, and a mod not shared
 * drawn exactly as before.
 */

import type { Element } from '@msm/core';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorArea } from '../../src/renderer/src/components/EditorArea';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import { initialColour } from '../../src/renderer/src/components/together/PresenceBadge';
import { openWords, WhoIsHere } from '../../src/renderer/src/components/together/WhoIsHere';
import {
  createPresenceFeed,
  type PresenceSession,
} from '../../src/renderer/src/session/together/presence/feed';
import {
  colourFor,
  PERSON_COLOURS,
  PresenceStore,
} from '../../src/renderer/src/session/together/presence/store';
import {
  fieldControl,
  fieldOfPointer,
  pointerOfField,
} from '../../src/renderer/src/session/together/presence/where';
import { element, sampleProject } from './fixtures';

let open: PresenceSession | null = null;
afterEach(() => {
  act(() => open?.close());
  open = null;
  cleanup();
});

const ruby = { ns: 'demo', id: 'demo:ruby', kind: 'msm:item' };
const sword = { ns: 'demo', id: 'demo:sword', kind: 'msm:item' };

function presence(who: string, name: string, more: Record<string, unknown> = {}) {
  return { type: 'presence', who, name, colour: '#7b3fa0', ...more };
}

function project() {
  const base = sampleProject();
  return {
    ...base,
    namespaces: [
      {
        name: 'demo',
        elements: [element('demo:ruby', 'msm:item'), element('demo:sword', 'msm:item')],
        assets: [],
      },
    ],
  };
}

function studioElement(kind = 'msm:item'): Element {
  return {
    id: 'demo:ruby',
    kind,
    formatVersion: 1,
    data: { count: 1 },
    meta: { createdAt: '2026-01-01T00:00:00.000Z' },
  };
}

describe('the presence store', () => {
  it('moves a person’s marks with them between things', () => {
    const store = new PresenceStore({ you: 'host', name: 'Ann' });
    store.receive('g1', presence('g1', 'Ben', { element: ruby }));
    expect(store.on('demo:ruby').map((each) => each.who)).toEqual(['g1']);
    store.receive('g1', presence('g1', 'Ben', { element: sword, section: 'Looks' }));
    expect(store.on('demo:ruby')).toEqual([]);
    expect(store.on('demo:sword', 'msm:item').map((each) => each.section)).toEqual(['Looks']);
    expect(store.on('demo:sword', 'msm:block')).toEqual([]);
  });

  it('clears a person’s marks when they leave', () => {
    const store = new PresenceStore({ you: 'host', name: 'Ann' });
    const changed = vi.fn();
    store.subscribe(changed);
    store.receive('g1', presence('g1', 'Ben', { element: ruby }));
    store.receive('g2', presence('g2', 'Cat', { element: ruby }));
    store.left('g1');
    expect(store.people().map((each) => each.who)).toEqual(['g2']);
    expect(store.on('demo:ruby').map((each) => each.who)).toEqual(['g2']);
    changed.mockClear();
    store.left('g9');
    expect(changed).not.toHaveBeenCalled();
  });

  it('takes only well-formed presence, about its sender unless the host passes it on', () => {
    const store = new PresenceStore({ you: 'g2', name: 'Cat' });
    store.receive('g1', presence('g3', 'Dan', { element: ruby }));
    store.receive('host', presence('g1', 'Ben', { element: { ns: 'demo' } }));
    store.receive('host', presence('g1', 'Ben', { colour: 'red' }));
    store.receive('host', presence('g1', '', {}));
    store.receive('host', presence('G1', 'Ben', {}));
    store.receive('host', { type: 'hold', who: 'g1' });
    store.receive('host', presence('g2', 'Cat', {}));
    expect(store.people()).toEqual([]);
    store.receive('host', presence('g1', 'Ben', { element: ruby, field: ['data', 'count'] }));
    store.receive('host', presence('host', 'Ann', {}));
    expect(store.people().map((each) => each.name)).toEqual(['Ann', 'Ben']);
  });

  it('sends only the name, colour, thing, section and field, at most five times a second', () => {
    let time = 1_000;
    const timers: { run: () => void; at: number }[] = [];
    const store = new PresenceStore({
      you: 'g1',
      name: 'Ben',
      now: () => time,
      schedule: (run, ms) => {
        const timer = { run, at: time + ms };
        timers.push(timer);
        return timer;
      },
      cancel: (timer) => timers.splice(timers.indexOf(timer as never), 1),
    });
    const sent: Record<string, unknown>[] = [];
    store.onLocalPresence((message) => sent.push(message as Record<string, unknown>));
    expect(sent).toEqual([{ type: 'presence', who: 'g1', name: 'Ben', colour: colourFor('g1') }]);
    // Twenty changes within a second: one waits, the latest wins.
    for (let step = 0; step < 20; step += 1) {
      time += 9;
      store.setLocal({ element: ruby, section: 'Looks', field: ['data', `n${step}`] });
    }
    expect(sent).toHaveLength(1);
    time = 1_200;
    for (const timer of timers.splice(0)) timer.run();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual({
      type: 'presence',
      who: 'g1',
      name: 'Ben',
      colour: colourFor('g1'),
      element: ruby,
      section: 'Looks',
      field: ['data', 'n19'],
    });
    for (const message of sent) {
      for (const key of Object.keys(message)) {
        expect(['type', 'who', 'name', 'colour', 'element', 'section', 'field']).toContain(key);
      }
      expect(Object.keys((message.element as object | undefined) ?? {}).sort()).toEqual(
        message.element === undefined ? [] : ['id', 'kind', 'ns'],
      );
    }
    // The same place again sends nothing; at most five in any second over a long run.
    store.setLocal({ element: ruby, section: 'Looks', field: ['data', 'n19'] });
    expect(timers).toHaveLength(0);
    const at: number[] = [];
    store.onLocalPresence(() => at.push(time));
    at.length = 0;
    for (let step = 0; step < 300; step += 1) {
      time += 7;
      for (const timer of timers.filter((each) => each.at <= time)) {
        timers.splice(timers.indexOf(timer), 1);
        timer.run();
      }
      store.setLocal({ element: step % 2 ? ruby : sword });
    }
    for (let index = 5; index < at.length; index += 1) {
      expect((at[index] as number) - (at[index - 5] as number)).toBeGreaterThanOrEqual(1000);
    }
    expect(at.length).toBeGreaterThan(5);
  });

  it('gives the host the first colour and everyone a readable initial', () => {
    expect(colourFor('host')).toBe(PERSON_COLOURS[0]);
    for (const colour of PERSON_COLOURS) {
      const text = initialColour(colour);
      const lum = (hex: string) =>
        [1, 3, 5]
          .map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
          .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
          .reduce(
            (sum, value, index) => sum + value * ([0.2126, 0.7152, 0.0722][index] as number),
            0,
          );
      const [a, b] = [lum(colour), lum(text)];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('reads fields from pointers and back', () => {
    expect(fieldOfPointer('')).toEqual(['data']);
    expect(fieldOfPointer('/looks/a~1b')).toEqual(['data', 'looks', 'a/b']);
    expect(pointerOfField(['data', 'looks', 'a/b'])).toBe('/looks/a~1b');
    expect(pointerOfField(['meta', 'notes'])).toBeNull();
    const root = document.createElement('div');
    root.innerHTML =
      '<div data-pointer=""><div data-pointer="/looks"><input data-pointer="/looks/colour"></div></div>';
    expect(fieldControl(root, ['data', 'looks', 'colour', '0'])?.dataset.pointer).toBe(
      '/looks/colour',
    );
    expect(fieldControl(root, ['data', 'other'])).toBeUndefined();
  });
});

describe('the marks', () => {
  it('draws the list and the Studio’s head unchanged while the mod is not shared', () => {
    const props = { project: project(), selectedId: null, onSelect: vi.fn(), onRemove: vi.fn() };
    const list = render(<ElementSidebar {...props} />);
    const before = list.container.innerHTML;
    const head = render(<EditorArea element={studioElement()} onApply={vi.fn()} />);
    const headBefore = head.container.innerHTML;
    act(() => {
      open = createPresenceFeed({ you: 'host', name: 'Ann' });
    });
    act(() => open?.close());
    open = null;
    expect(list.container.innerHTML).toBe(before);
    expect(head.container.innerHTML).toBe(headBefore);
    expect(screen.queryByTestId('presence-read-only')).toBeNull();
  });

  it('follows a person on the element list’s rows, and drops them when they leave', async () => {
    act(() => {
      open = createPresenceFeed({ you: 'host', name: 'Ann' });
    });
    render(
      <ElementSidebar
        project={project()}
        selectedId={null}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    act(() => open?.receive('g1', presence('g1', 'Ben', { element: ruby })));
    const mark = await screen.findByTestId('presence-row-demo:ruby');
    expect(mark.textContent).toBe('B');
    expect(screen.queryByTestId('presence-row-demo:sword')).toBeNull();
    act(() => open?.receive('g1', presence('g1', 'Ben', { element: sword })));
    await screen.findByTestId('presence-row-demo:sword');
    expect(screen.queryByTestId('presence-row-demo:ruby')).toBeNull();
    act(() => open?.left('g1'));
    expect(screen.queryByTestId('presence-row-demo:sword')).toBeNull();
  });

  it('shows the others at the Studio’s head and at their field, and says where this person is', async () => {
    act(() => {
      open = createPresenceFeed({ you: 'host', name: 'Ann' });
    });
    const sent: unknown[] = [];
    open?.onLocalPresence((message) => sent.push(message));
    render(
      <EditorArea
        element={studioElement()}
        onApply={vi.fn()}
        form={
          <section aria-label="Looks">
            <div data-pointer="/count">
              <input aria-label="Count" />
            </div>
          </section>
        }
      />,
    );
    act(() =>
      open?.receive('g1', presence('g1', 'Ben', { element: ruby, field: ['data', 'count'] })),
    );
    expect((await screen.findByTestId('presence-head')).textContent).toBe('B');
    const field = await screen.findByTestId('presence-field-g1');
    expect(field.closest('[data-pointer]')?.getAttribute('data-pointer')).toBe('/count');
    expect(screen.queryByTestId('presence-read-only')).toBeNull();
    // This person's own place: the thing, then the section and field around the focus.
    await waitFor(() => expect(open?.store.message().element).toEqual(ruby));
    act(() => screen.getByLabelText('Count').focus());
    await waitFor(() =>
      expect(open?.store.message()).toMatchObject({ section: 'Looks', field: ['data', 'count'] }),
    );
    expect(sent.length).toBeGreaterThan(0);
  });

  it('says a thing is read-only only when its plugin is missing', async () => {
    act(() => {
      open = createPresenceFeed({
        you: 'g1',
        name: 'Ben',
        missingPlugin: (kind) => (kind === 'ruby:tool' ? 'Ruby Tools' : undefined),
      });
    });
    const { rerender } = render(
      <EditorArea element={studioElement('ruby:tool')} onApply={vi.fn()} />,
    );
    expect((await screen.findByTestId('presence-read-only')).textContent).toBe(
      'Get the Ruby Tools plugin to change this.',
    );
    rerender(<EditorArea element={studioElement('msm:item')} onApply={vi.fn()} />);
    await waitFor(() => expect(screen.queryByTestId('presence-read-only')).toBeNull());
  });

  it('lists who is here and what they have open', async () => {
    const store = new PresenceStore({ you: 'host', name: 'Ann' });
    const mod = project();
    render(<WhoIsHere store={store} project={mod} />);
    expect(screen.getByTestId('who-is-here-empty').textContent).toBe('Nobody else is here yet.');
    act(() => {
      store.receive('g1', presence('g1', 'Ben', { element: ruby, section: 'Looks' }));
      store.receive('g2', presence('g2', 'Cat'));
    });
    expect(screen.getByTestId('who-is-here-g1').textContent).toContain('Ben');
    expect(openWords(store.people()[0] as never, mod)).toMatch(/, in Looks$/);
    expect(openWords(store.people()[1] as never, mod)).toBe('Looking around');
  });
});
