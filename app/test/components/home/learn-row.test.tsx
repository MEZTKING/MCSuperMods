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
});
