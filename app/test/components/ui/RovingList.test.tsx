// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { RovingList } from '../../../src/renderer/src/components/ui/RovingList';
import { ROVING_HINT } from '../../../src/renderer/src/components/ui/roving-keys';

afterEach(() => {
  cleanup();
});

/** A list of shops, each with a name field, a remove button and a list of offers inside. */
function Shops(props: { start: number; nested?: boolean }) {
  const [shops, setShops] = useState(() =>
    Array.from({ length: props.start }, (_, index) => `Shop ${index + 1}`),
  );
  return (
    <>
      <button type="button">Before</button>
      <RovingList label="Shops" testId="shops">
        {shops.map((name) => (
          <li key={name} aria-label={name} data-testid={`row-${name}`}>
            <input aria-label={`${name} name`} defaultValue={name} />
            <button type="button" onClick={() => setShops(shops.filter((one) => one !== name))}>
              {`Remove ${name}`}
            </button>
            {props.nested === true && (
              <RovingList label={`${name} offers`}>
                {[1, 2, 3].map((offer) => (
                  <li key={offer} aria-label={`${name} offer ${offer}`}>
                    <input aria-label={`${name} offer ${offer} count`} />
                  </li>
                ))}
              </RovingList>
            )}
          </li>
        ))}
      </RovingList>
      <button type="button" onClick={() => setShops([...shops, `Shop ${shops.length + 9}`])}>
        Add a shop
      </button>
    </>
  );
}

const row = (name: string): HTMLElement => screen.getByRole('listitem', { name });

/** Renders and waits until every list has its keys (they are loaded when a list is shown). */
async function shown(ui: ReactElement): Promise<void> {
  render(ui);
  await waitFor(() => {
    const lists = Array.from(document.querySelectorAll('[data-roving-list]'));
    expect(lists.length).toBeGreaterThan(0);
    expect(lists.every((list) => list.hasAttribute('data-roving-ready'))).toBe(true);
  });
}

describe('RovingList (ADR 0143 D24, F6)', () => {
  it('is one Tab stop: Tab goes from before the list to its row, then past the list', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={5} />);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Before' }));
    await user.tab();
    expect(document.activeElement).toBe(row('Shop 1'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a shop' }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(row('Shop 1'));
  });

  it('moves with the arrow keys, Home and End, and Tab leaves from the row it is on', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={5} />);
    row('Shop 1').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row('Shop 2'));
    await user.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(row('Shop 4'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(row('Shop 3'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(row('Shop 5'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row('Shop 5'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(row('Shop 1'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(row('Shop 1'));
    await user.keyboard('{End}');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a shop' }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(row('Shop 5'));
  });

  it('opens a row with Enter or F2, Tabs through its fields, and Escape goes back', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={3} />);
    row('Shop 2').focus();
    // Closed: the row's fields are out of the Tab order.
    expect(screen.getByLabelText('Shop 2 name').getAttribute('tabindex')).toBe('-1');
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Shop 2 name'));
    expect(row('Shop 2').hasAttribute('data-open')).toBe(true);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Shop 2' }));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(row('Shop 2'));
    expect(row('Shop 2').hasAttribute('data-open')).toBe(false);
    expect(screen.getByLabelText('Shop 2 name').getAttribute('tabindex')).toBe('-1');
    await user.keyboard('{F2}');
    expect(document.activeElement).toBe(screen.getByLabelText('Shop 2 name'));
    // Arrow keys in a field move its caret, not the row.
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByLabelText('Shop 2 name'));
    // Tab past the row's last button leaves the list, and the row closes.
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a shop' }));
    expect(row('Shop 2').hasAttribute('data-open')).toBe(false);
    expect(screen.getByLabelText('Shop 2 name').getAttribute('tabindex')).toBe('-1');
    // The list remembers the row it was on.
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(row('Shop 2'));
  });

  it('opens the row a click lands in', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={3} />);
    await user.click(screen.getByLabelText('Shop 3 name'));
    expect(row('Shop 3').hasAttribute('data-open')).toBe(true);
    expect(row('Shop 3').getAttribute('tabindex')).toBe('0');
    expect(row('Shop 1').getAttribute('tabindex')).toBe('-1');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Shop 3' }));
  });

  it('keeps the focus when a row is removed from inside it, and across an add', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={3} />);
    row('Shop 2').focus();
    await user.keyboard('{Enter}');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listitem', { name: 'Shop 2' })).toBeNull();
    // The row now in its place holds the focus, closed.
    expect(document.activeElement).toBe(row('Shop 3'));
    expect(row('Shop 3').hasAttribute('data-open')).toBe(false);
    // The last row removed: the row before it takes the focus.
    await user.keyboard('{Enter}');
    await user.tab();
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(row('Shop 1'));
    // An add from outside the list leaves the focus where it is and the stop on its row.
    await user.click(screen.getByRole('button', { name: 'Add a shop' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a shop' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(row('Shop 1'));
    expect(row('Shop 10').getAttribute('tabindex')).toBe('-1');
  });

  it('keeps one stop when the row it was on goes from the end without the focus', async () => {
    function Lose() {
      const [count, setCount] = useState(3);
      return (
        <>
          <RovingList label="Things">
            {Array.from({ length: count }, (_, index) => (
              <li key={index} aria-label={`Thing ${index + 1}`}>
                <span>{index}</span>
              </li>
            ))}
          </RovingList>
          <button type="button" onClick={() => setCount(count - 1)}>
            Fewer
          </button>
        </>
      );
    }
    const user = userEvent.setup();
    await shown(<Lose />);
    row('Thing 1').focus();
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(row('Thing 3'));
    await user.click(screen.getByRole('button', { name: 'Fewer' }));
    expect(row('Thing 2').getAttribute('tabindex')).toBe('0');
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(row('Thing 2'));
  });

  it('names the list and each row for a screen reader, with the keys as a description', async () => {
    await shown(<Shops start={2} />);
    const list = screen.getByRole('list', { name: 'Shops' });
    expect(list).toBeTruthy();
    const first = row('Shop 1');
    expect(first.getAttribute('aria-description')).toBe(ROVING_HINT);
    expect(first.getAttribute('aria-label')).toBe('Shop 1');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('keeps a list inside a row as one stop of the open row, out of the Tab order when closed', async () => {
    const user = userEvent.setup();
    await shown(<Shops start={2} nested />);
    // Closed: neither the inner rows nor their fields are Tab stops.
    for (const one of screen.getAllByRole('listitem', { name: /offer/ })) {
      expect(one.getAttribute('tabindex')).toBe('-1');
    }
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(row('Shop 1'));
    await user.keyboard('{Enter}');
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(row('Shop 1 offer 1'));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row('Shop 1 offer 2'));
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByLabelText('Shop 1 offer 2 count'));
    // Escape goes back one level at a time: to the offer, then to the shop.
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(row('Shop 1 offer 2'));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(row('Shop 1'));
    expect(row('Shop 1 offer 2').getAttribute('tabindex')).toBe('-1');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a shop' }));
  });
});

describe('attachRovingList', () => {
  it('names rows by their section or label, and puts every field back when undone', async () => {
    const { attachRovingList } = await import(
      '../../../src/renderer/src/components/ui/roving-keys'
    );
    const list = document.createElement('ol');
    list.setAttribute('data-roving-list', '');
    list.innerHTML =
      '<li><section aria-label="Taming"><input aria-label="a"><button type="button" tabindex="2">b</button></section></li><li><label>Idle animation<input aria-label="c"></label></li>';
    document.body.append(list);
    const undo = attachRovingList(list);
    // Attached twice (React's strict mode): one list, one undo.
    expect(attachRovingList(list)).toBe(undo);
    const [a, b, c] = Array.from(list.querySelectorAll<HTMLElement>('input,button'));
    expect([a, b, c].map((one) => one?.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1']);
    expect(Array.from(list.children).map((one) => one.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
    ]);
    // Rows without a name of their own are named by their section, else their label.
    expect(Array.from(list.children).map((one) => one.getAttribute('aria-label'))).toEqual([
      'Taming',
      'Idle animation',
    ]);
    undo();
    expect([a, b, c].map((one) => one?.getAttribute('tabindex'))).toEqual([null, '2', null]);
    expect(Array.from(list.children).map((one) => one.hasAttribute('tabindex'))).toEqual([
      false,
      false,
    ]);
    list.remove();
  });
});
