// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  YOUR_MODPACKS_WORDS,
  YourModpacks,
} from '../../../src/renderer/src/components/home/YourModpacks';
import { expectPlain } from '../plain-sweep';

afterEach(cleanup);

describe("Home's Your modpacks (B750)", () => {
  it('shows a card per modpack; Open opens the Studio on it, All modpacks on none', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(
      <YourModpacks
        modpacks={[
          { root: '/packs/cosy', name: 'Cosy Pack', found: true },
          { root: '/packs/old', name: null, found: false },
        ]}
        offerNew
        onOpen={onOpen}
      />,
    );
    expect(screen.getByRole('heading', { name: YOUR_MODPACKS_WORDS.heading })).toBeTruthy();
    expect(screen.getByTestId('home-modpack-card-0').textContent).toContain('Cosy Pack');
    expect(screen.getByTestId('home-modpack-missing-1').textContent).toBe(YOUR_MODPACKS_WORDS.gone);
    expect(screen.queryByTestId('home-modpack-1')).toBeNull();
    await user.click(screen.getByTestId('home-modpack-0'));
    expect(onOpen).toHaveBeenLastCalledWith('/packs/cosy');
    await user.click(screen.getByTestId('home-modpacks-all'));
    expect(onOpen).toHaveBeenLastCalledWith(null);
    expectPlain(screen.getByTestId('home-your-modpacks'));
  });

  it('offers Make a modpack when there are mods but no modpack, and nothing otherwise', async () => {
    const onOpen = vi.fn();
    const { rerender } = render(<YourModpacks modpacks={[]} offerNew onOpen={onOpen} />);
    await userEvent.setup().click(screen.getByTestId('home-modpack-new'));
    expect(onOpen).toHaveBeenCalledWith(null);
    rerender(<YourModpacks modpacks={[]} offerNew={false} onOpen={onOpen} />);
    expect(screen.queryByTestId('home-your-modpacks')).toBeNull();
  });
});
