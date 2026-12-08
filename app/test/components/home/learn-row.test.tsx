// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEARN_WORDS, LearnRow } from '../../../src/renderer/src/components/home/gallery/LearnRow';
import { expectPlain } from '../plain-sweep';

afterEach(cleanup);

describe("Home's row Learn (B911)", () => {
  it('shows the Redstone showroom first, then Your first mod, each opening its own', async () => {
    const onOpenShowroom = vi.fn();
    const onFirstMod = vi.fn();
    const user = userEvent.setup();
    render(<LearnRow onOpenShowroom={onOpenShowroom} onFirstMod={onFirstMod} />);
    expect(screen.getByRole('heading', { name: LEARN_WORDS.heading })).toBeTruthy();
    const cards = screen.getByTestId('home-learn').querySelectorAll('li');
    expect(cards[0]?.getAttribute('data-testid')).toBe('home-learn-showroom');
    expect(cards[1]?.getAttribute('data-testid')).toBe('home-learn-first-mod');
    await user.click(screen.getByTestId('home-learn-showroom-open'));
    expect(onOpenShowroom).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('home-learn-first-mod-open'));
    expect(onFirstMod).toHaveBeenCalledTimes(1);
    expectPlain(screen.getByTestId('home-learn'));
  });

  it('shows only the showroom without Your first mod', () => {
    render(<LearnRow onOpenShowroom={() => {}} />);
    expect(screen.getByTestId('home-learn-showroom')).toBeTruthy();
    expect(screen.queryByTestId('home-learn-first-mod')).toBeNull();
  });

  it("lays the two cards side by side in halves, with the host's pictures and no icon", () => {
    render(
      <LearnRow
        onOpenShowroom={() => {}}
        onFirstMod={() => {}}
        pictures={{
          showroom: <span data-testid="pic-showroom" />,
          firstMod: <span data-testid="pic-first-mod" />,
        }}
      />,
    );
    const list = screen.getByTestId('home-learn').querySelector('ul');
    expect(list?.className).toContain('grid-cols-2');
    expect(
      screen.getByTestId('home-learn-showroom').contains(screen.getByTestId('pic-showroom')),
    ).toBe(true);
    expect(
      screen.getByTestId('home-learn-first-mod').contains(screen.getByTestId('pic-first-mod')),
    ).toBe(true);
    // No arbitrary colours and no line icons (ADR 0143 D6).
    expect(screen.getByTestId('home-learn').innerHTML).not.toMatch(/#[0-9a-f]{6}|lucide/i);
    // One Tab stop a card: its action.
    expect(screen.getByTestId('home-learn').querySelectorAll('button')).toHaveLength(2);
  });
});
