// @vitest-environment happy-dom
/**
 * The catalogue of game types (B731): the heading, Start from an empty game, the chips by mouse
 * and keyboard, the cards in the mock-up's order with their three pills, Coming soon, Make this
 * and Try it through the hub's handlers (leaving the catalogue), More to start from, the drawn
 * pictures, and the default view in plain words. B1056 (ADR 0143 D5, D9, D24): the facts line in
 * place of the pills, Plays without mods said once in the section's sentence, Needs MSM's mod on
 * the exceptions, and each grid one Tab stop.
 */
import type { Element } from '@msm/core';
import type { ExampleProject, ProjectStarter } from '@msm/plugin-api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Catalogue, withoutModsWords } from '../../../src/renderer/src/gamehub/Catalogue';
import { GAME_TYPES } from '../../../src/renderer/src/gamehub/catalogue-model';
import { useHubStore } from '../../../src/renderer/src/gamehub/hub-store';
import {
  type HubActions,
  type HubContextValue,
  type HubLibrary,
  HubProvider,
} from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { expectPlain } from '../plain-sweep';

vi.mock('../../../src/renderer/src/components/home/gallery/card-picture', () => ({
  lookStill: vi.fn(async () => 'data:image/png;base64,AAAA'),
}));

const starter = (id: string, extra: Partial<ProjectStarter> = {}): ProjectStarter => ({
  id,
  title: id,
  description: `A game of ${id} to play with friends.`,
  category: 'content',
  layers: ['datapack'],
  requiresKinds: [],
  build: () => ({ elements: [], assets: [] }),
  ...extra,
});

const example = (id: string): ExampleProject =>
  ({
    id,
    title: id,
    description: '',
    kind: 'msm:game',
    category: 'Games',
    requiresKinds: [],
    build: () => ({ elements: [], assets: [] }),
  }) as unknown as ExampleProject;

/** Spleef and Lifesteal built (Lifesteal with an example), Prison needing the mod, one flow. */
const LIBRARY: HubLibrary = {
  starters: [
    starter('lifesteal', { game: { category: 'survival', players: [2, 100] } }),
    starter('spleef', { game: { category: 'minigame', players: [2, 16] } }),
    starter('prison', { game: { category: 'economy', players: [1, 50] }, layers: ['msm'] }),
    starter('race', {
      title: 'Race',
      creator: { group: 'games', blurb: 'A course with a start, checkpoints and a finish.' },
    }),
  ],
  examples: [example('lifesteal')],
  target: null,
};

const GAME = { id: 'demo:game', kind: 'msm:game', data: {} } as unknown as Element;

function show(
  options: { actions?: HubActions; game?: Element | null; library?: HubLibrary | null } = {},
) {
  const onMakeNew = vi.fn();
  const value: HubContextValue = {
    project: null,
    game: options.game ?? null,
    selectedId: null,
    selectedPointer: null,
    studio: null,
    onOpen: () => {},
    onMakeNew,
    actions: options.actions ?? {},
    library: options.library === undefined ? LIBRARY : options.library,
  };
  const utils = render(
    <HubProvider value={value}>
      <Catalogue />
    </HubProvider>,
  );
  return { ...utils, onMakeNew };
}

const cardTitles = (): string[] =>
  within(screen.getByTestId('catalogue-types'))
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent ?? '');

beforeEach(() => {
  useHubStore.setState({ open: true, projectKey: '/mods/test', tab: 'game', catalogue: true });
});
afterEach(cleanup);

describe('Catalogue', () => {
  it('shows the mock-up’s heading, sentence and every type in its order', () => {
    show();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Pick a game type');
    expect(screen.getByTestId('game-hub-catalogue').textContent).toContain(
      'Each starts as a working game you can play in Try it at once, then change: teams, timers, kits, arenas, rules and the map. All of it is your own copy.',
    );
    expect(cardTitles()).toEqual(GAME_TYPES.map((entry) => entry.title));
  });

  it('shows the three pills read from the library, and Coming soon for the rest', () => {
    show({ actions: { onMakeGameType: vi.fn(), onTryGameType: vi.fn() } });
    expect(screen.getByTestId('catalogue-kind-lifesteal').textContent).toBe('Survival');
    expect(screen.getByTestId('catalogue-players-lifesteal').textContent).toBe('2-100 players');
    expect(screen.getByTestId('catalogue-mark-lifesteal').textContent).toBe('Plays without mods');
    expect(screen.getByTestId('catalogue-mark-prison').textContent).toBe('Needs MSM’s mod');
    expect(screen.getByTestId('catalogue-players-duels').textContent).toBe('2 players');

    const manhunt = screen.getByTestId('catalogue-card-manhunt');
    expect(manhunt.dataset.comingSoon).toBe('true');
    expect(within(manhunt).getByTestId('catalogue-soon-manhunt').textContent).toBe('Coming soon');
    expect(within(manhunt).queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('catalogue-mark-manhunt')).toBeNull();
    // Still listed with its kind and players, so it can be found.
    expect(screen.getByTestId('catalogue-kind-manhunt').textContent).toBe('Chase');

    expect(screen.getByTestId('catalogue-card-spleef').dataset.comingSoon).toBe('false');
    expect(screen.getByTestId('catalogue-make-spleef')).toBeTruthy();
    // Try it only where the type has an example.
    expect(screen.getByTestId('catalogue-try-lifesteal')).toBeTruthy();
    expect(screen.queryByTestId('catalogue-try-spleef')).toBeNull();
  });

  it('Make this and Try it call the hub’s handlers; Make this leaves the catalogue', () => {
    const onMakeGameType = vi.fn();
    const onTryGameType = vi.fn();
    show({ actions: { onMakeGameType, onTryGameType } });
    fireEvent.click(screen.getByTestId('catalogue-try-lifesteal'));
    expect(onTryGameType).toHaveBeenCalledWith('lifesteal', 'lifesteal');
    expect(useHubStore.getState().catalogue).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Make this: Spleef' }));
    expect(onMakeGameType).toHaveBeenCalledWith('spleef');
    expect(useHubStore.getState().catalogue).toBe(false);
  });

  it('hides Make this and Try it while the app gives no handler', () => {
    show();
    expect(screen.queryByTestId('catalogue-make-spleef')).toBeNull();
    expect(screen.queryByTestId('catalogue-try-lifesteal')).toBeNull();
  });

  it('starts from an empty game, and not while the mod has one', () => {
    const { onMakeNew, unmount } = show();
    expect(screen.queryByTestId('catalogue-has-game')).toBeNull();
    fireEvent.click(screen.getByTestId('catalogue-empty-game'));
    expect(onMakeNew).toHaveBeenCalledWith('msm:game');
    expect(useHubStore.getState().catalogue).toBe(false);
    unmount();

    show({ game: GAME });
    expect((screen.getByTestId('catalogue-empty-game') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('catalogue-has-game').textContent).toContain(
      'Make this asks whether to add the new game to this mod',
    );
  });

  it('filters by the chips with the mouse', () => {
    show();
    fireEvent.click(screen.getByTestId('catalogue-chip-team'));
    expect(screen.getByTestId('catalogue-chip-team').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('catalogue-chip-all').getAttribute('aria-pressed')).toBe('false');
    expect(cardTitles()).toEqual(['Bed Wars-style', 'Capture the flag', 'King of the hill']);
    fireEvent.click(screen.getByTestId('catalogue-chip-economy'));
    expect(cardTitles()).toEqual(['Prison']);
    fireEvent.click(screen.getByTestId('catalogue-chip-all'));
    expect(cardTitles()).toHaveLength(18);
  });

  it('moves through the chips with the keyboard as one Tab stop', async () => {
    const user = userEvent.setup();
    show();
    const chips = within(screen.getByTestId('catalogue-chips')).getAllByRole('button');
    expect(chips.filter((chip) => chip.tabIndex === 0)).toHaveLength(1);
    await user.click(screen.getByTestId('catalogue-chip-all'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByTestId('catalogue-chip-survival'));
    expect(cardTitles()).toEqual(['Lifesteal', 'UHC', 'Skyblock', 'One block']);
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByTestId('catalogue-chip-economy'));
    expect(cardTitles()).toEqual(['Prison']);
    await user.keyboard('{Home}');
    expect(cardTitles()).toHaveLength(18);
    expect(screen.getByTestId('catalogue-chip-all').tabIndex).toBe(0);
  });

  it('lists the other game flows under More to start from', () => {
    show({ actions: { onMakeGameType: vi.fn() } });
    const more = screen.getByTestId('catalogue-more');
    expect(
      within(more).getByRole('heading', { level: 3, name: 'More to start from' }),
    ).toBeTruthy();
    expect(within(more).getByTestId('catalogue-card-race').textContent).toContain(
      'A course with a start, checkpoints and a finish.',
    );
    expect(within(more).getByTestId('catalogue-make-race')).toBeTruthy();
  });

  it('draws each card’s picture', async () => {
    show();
    await waitFor(() =>
      expect(screen.getByTestId('catalogue-picture-spleef').dataset.loaded).toBe('true'),
    );
  });

  it('with no library, lists every type as Coming soon', () => {
    show({ library: null });
    expect(cardTitles()).toHaveLength(18);
    expect(screen.queryByTestId('catalogue-more')).toBeNull();
    for (const entry of GAME_TYPES) {
      expect(screen.getByTestId(`catalogue-card-${entry.id}`).dataset.comingSoon).toBe('true');
    }
  });

  it('is in plain words, with and without a game', () => {
    const { unmount } = show({ actions: { onMakeGameType: vi.fn(), onTryGameType: vi.fn() } });
    expectPlain(screen.getByTestId('game-hub-catalogue'));
    unmount();
    show({ game: GAME });
    expectPlain(screen.getByTestId('game-hub-catalogue'));
  });

  it('says the kind and players as a facts line, not pills, and Plays without mods once', () => {
    show({ actions: { onMakeGameType: vi.fn() } });
    expect(screen.getByTestId('catalogue-facts-lifesteal').textContent).toBe(
      'Survival·2-100 playersPlays without mods',
    );
    // Said once for the section, kept on the card for screen readers only.
    expect(screen.getByTestId('catalogue-types-sentence').textContent).toBe(
      'Each plays without mods except where it says Needs MSM’s mod.',
    );
    expect(screen.getByTestId('catalogue-mark-lifesteal').className).toContain('sr-only');
    const prison = screen.getByTestId('catalogue-mark-prison');
    expect(prison.className).not.toContain('sr-only');
    expect(prison.className).toContain('text-warning');
    expect(screen.getByTestId('catalogue-facts-prison').textContent).toBe(
      'Economy·1-50 players·Needs MSM’s mod',
    );
    // No pill classes are left on a card.
    expect(
      screen.getByTestId('game-hub-catalogue').querySelectorAll('.rounded-full.text-xs'),
    ).toHaveLength(0);
  });

  it('says Plays without mods once for a section, by its cards’ marks', () => {
    const card = (mark: 'without-mods' | 'needs-mod' | null) =>
      ({ mark }) as unknown as Parameters<typeof withoutModsWords>[0][number];
    expect(withoutModsWords([card('without-mods'), card(null)], 'game type')).toBe(
      'Every game type here plays without mods.',
    );
    expect(withoutModsWords([card('needs-mod')])).toBe('Each of these needs MSM’s mod.');
    expect(withoutModsWords([card(null)])).toBe('');
  });

  it('keeps each grid to one Tab stop, the arrow keys moving between cards', async () => {
    const user = userEvent.setup();
    show({ actions: { onMakeGameType: vi.fn(), onTryGameType: vi.fn() } });
    const grid = screen.getByTestId('catalogue-types');
    expect(grid.getAttribute('role')).toBe('list');
    const reachable = (): HTMLElement[] =>
      within(grid)
        .queryAllByRole('button')
        .filter((button) => button.tabIndex >= 0);
    // Only the current card's actions are in the Tab order.
    const first = reachable();
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first.map((button) => button.closest('li')))).toHaveProperty('size', 1);
    // The arrow key moves the current card on: Lifesteal's actions leave the Tab order.
    screen.getByTestId('catalogue-make-lifesteal').focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByTestId('catalogue-make-lifesteal').tabIndex).toBe(-1);
    expect(screen.getByTestId('catalogue-try-lifesteal').tabIndex).toBe(-1);
  });
});
