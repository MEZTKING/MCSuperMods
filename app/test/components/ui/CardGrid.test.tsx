// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardGrid } from '../../../src/renderer/src/components/ui/CardGrid';
import { PageColumn } from '../../../src/renderer/src/components/ui/PageColumn';

beforeEach(() => {
  vi.stubGlobal('innerWidth', 1920);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function cards(count: number, buttons = 1) {
  return Array.from({ length: count }, (_, index) => (
    <li key={`card-${index + 1}`} data-testid={`card-${index + 1}`}>
      {Array.from({ length: buttons }, (_, button) => (
        <button key={`b${button + 1}`} type="button">
          {`Card ${index + 1} button ${button + 1}`}
        </button>
      ))}
    </li>
  ));
}

describe('CardGrid (ADR 0143 D2, D24)', () => {
  it('shows one row of whole cards at --page-cards 7', () => {
    render(
      <PageColumn>
        <CardGrid rows={1} label="Featured" testId="grid">
          {cards(12)}
        </CardGrid>
      </PageColumn>,
    );
    const grid = screen.getByRole('list', { name: 'Featured' });
    expect(grid.style.getPropertyValue('--page-cards')).toBe('7');
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
  });

  it('shows every card with rows all, and takes its count from cards where given', () => {
    render(
      <CardGrid rows="all" label="Everything" cards={4}>
        {cards(12)}
      </CardGrid>,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(12);
    expect(screen.getByRole('list').style.getPropertyValue('--page-cards')).toBe('4');
  });

  it('moves the current card with the arrow keys, Home and End', async () => {
    render(
      <CardGrid rows="all" label="Cards" cards={4}>
        {cards(10)}
      </CardGrid>,
    );
    const user = userEvent.setup();
    const button = (n: number) => screen.getByRole('button', { name: `Card ${n} button 1` });
    await user.tab();
    expect(document.activeElement).toBe(button(1));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(button(2));
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(button(6));
    await user.keyboard('{ArrowUp}{ArrowLeft}');
    expect(document.activeElement).toBe(button(1));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(button(1));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(button(10));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(button(1));
  });

  it('holds two Tab stops for ten cards of two buttons, and Tab leaves after them', async () => {
    render(
      <>
        <button type="button">Before</button>
        <CardGrid rows="all" label="Cards" cards={5}>
          {cards(10, 2)}
        </CardGrid>
        <button type="button">After</button>
      </>,
    );
    const user = userEvent.setup();
    const name = () => document.activeElement?.textContent;
    await user.tab();
    expect(name()).toBe('Before');
    await user.tab();
    expect(name()).toBe('Card 1 button 1');
    await user.tab();
    expect(name()).toBe('Card 1 button 2');
    await user.tab();
    expect(name()).toBe('After');
    // The current card moves; Tab now reaches that card's two controls only.
    await user.tab({ shift: true });
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(name()).toBe('Card 3 button 1');
    await user.tab({ shift: true });
    expect(name()).toBe('Before');
    await user.tab();
    expect(name()).toBe('Card 3 button 1');
    await user.tab();
    await user.tab();
    expect(name()).toBe('After');
    const tabbable = Array.from(document.querySelectorAll('li button')).filter(
      (element) => element.getAttribute('tabindex') !== '-1',
    );
    expect(tabbable).toHaveLength(2);
  });

  it('keeps a Tab stop when the current card has no control of its own (a Coming soon card)', async () => {
    render(
      <>
        <button type="button">Before</button>
        <CardGrid rows="all" label="Cards" cards={4}>
          <li data-testid="soon">
            Coming soon
            <button type="button" disabled>
              Make this
            </button>
          </li>
          {cards(2)}
        </CardGrid>
        <button type="button">After</button>
      </>,
    );
    const user = userEvent.setup();
    const soon = screen.getByTestId('soon');
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(soon);
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Card 1 button 1' }));
    // Only the current card is a stop: the Coming soon card has left the Tab order.
    expect(soon.hasAttribute('tabindex')).toBe(false);
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(soon);
    await user.tab();
    expect(document.activeElement?.textContent).toBe('After');
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(soon);
  });
});
