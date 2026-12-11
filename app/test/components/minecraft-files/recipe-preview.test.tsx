// @vitest-environment happy-dom

/**
 * B1228b: a recipe picked in **Change something in Minecraft** is drawn by the recipe's live view
 * (the grid with its result), no longer "This kind has no live view yet." (B1224's finding). The
 * kinds' views are the real ones here; the "game" is B1222's listing of made-up paths answered
 * with MSM's own bytes.
 */

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MinecraftFilesDialog } from '../../../src/renderer/src/components/minecraft-files/MinecraftFilesDialog';
import { fakeHost } from './fake-host';

vi.setConfig({ testTimeout: 30_000 });

const SLOW = { timeout: 15_000 };

beforeEach(() => {
  window.msmMoreOptionsOpen = false;
});

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('a recipe in the Minecraft files picker (B1228b)', () => {
  it('shows the recipe’s grid and result instead of “no live view yet”', async () => {
    render(
      <MinecraftFilesDialog
        host={fakeHost()}
        readers={{ vanillaAssets: null, projectRoot: null }}
        request={{}}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByTestId('mc-files-group-crafting', {}, SLOW));
    fireEvent.click(
      await screen.findByTestId('mc-files-entry-data-minecraft-recipe-stone-bricks-json', {}, SLOW),
    );
    const live = await screen.findByTestId('recipe-live-view', {}, SLOW);
    expect(screen.queryByTestId('live-view-none')).toBeNull();
    expect(live.getAttribute('data-recipe-type')).toBe('crafting_shapeless');
    expect(within(live).getByRole('img', { name: 'Stone' })).toBeTruthy();
    const result = within(live).getByTestId('recipe-result');
    expect(within(result).getByRole('img').getAttribute('aria-label')).toMatch(/Stone bricks/i);
  });
});
