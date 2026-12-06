// @vitest-environment happy-dom
/**
 * B889 (ADR 0132 D10, E5, E6): the hub with several games. The row of the mod's games above the
 * tabs and each tab following the chosen one (kept per mod); **Make this** in a mod with a game
 * asking **Add it to this mod** (both games, a main lobby, the Game tab on the new game, one undo
 * step) or **Start a new mod** (the host's own handler); **Turn this into a game** on a mod with a
 * world setup and no game; the Lobby tab's two parts and **Make a main lobby**; the default views
 * in plain words. The mods are made by the real starters and the real add plan.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeItem } from '../../../src/renderer/src/changeset/changeset';
import GameHub from '../../../src/renderer/src/gamehub/GameHub';
import { storedHubGame, useHubStore } from '../../../src/renderer/src/gamehub/hub-store';
import type { HubActions } from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../src/renderer/src/studios/blocks-items/host';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { element } from '../fixtures';
import { expectPlain } from '../plain-sweep';
import { applyItems, elementsOfProject, firstGame, modOf } from './add-game-support';

const target = builtInTargets[0]?.target as unknown as TargetFacts;

const reset = (): void => {
  cleanup();
  localStorage.clear();
  useHubStore.setState({
    open: false,
    projectKey: null,
    tab: 'game',
    catalogue: false,
    chosen: {},
    game: null,
  });
  useUiStore.setState({ selectedId: null, selectedPointer: null, selectedRange: null });
};
beforeEach(reset);
afterEach(reset);

let TWO: Project;
let ONE: Project;
beforeAll(async () => {
  TWO = await modOf(['spleef', 'tnt-run'], target as never);
  ONE = await firstGame('spleef', target as never);
}, 60_000);

/** The selected thing, as the fake Studio shows it. */
function FakeStudio() {
  const id = useUiStore((state) => state.selectedId);
  const pointer = useUiStore((state) => state.selectedPointer);
  return (
    <p data-testid="fake-studio" data-selected={id ?? ''} data-pointer={pointer ?? ''}>
      The Studio of the chosen thing
    </p>
  );
}

/** The hub over a project the host changes, as App holds it. */
function Live(props: {
  start: Project;
  actions: HubActions;
  onApply: (items: readonly ChangeItem[], label: string) => void;
  onAdd: (input: { id: ResourceLocation; kind: string; data: unknown }) => void;
}) {
  const [project, setProject] = useState(props.start);
  const host: BlocksItemsStudioHost = {
    thumbnail: async () => new Uint8Array(),
    revision: 0,
    paintTexture: () => {},
    addElement: (input) => {
      props.onAdd(input);
      setProject((now) =>
        applyItems(now, [
          {
            itemId: 'add',
            op: 'create',
            elementId: input.id,
            kind: input.kind,
            after: input.data,
            accepted: true,
            problems: [],
          },
        ]),
      );
    },
    applyChanges: async (items, label) => {
      props.onApply(items, label);
      setProject((now) => applyItems(now, items));
    },
  };
  return (
    <BlocksItemsStudioHostContext.Provider value={host}>
      <GameHub
        project={project}
        root="/mods/test"
        studio={<FakeStudio />}
        onMakeNew={() => {}}
        actions={props.actions}
        library={{ starters: libraryStarters, examples: [], target }}
      />
      <output data-testid="ids">
        {elementsOfProject(project)
          .map((one) => one.id)
          .join(' ')}
      </output>
    </BlocksItemsStudioHostContext.Provider>
  );
}

function hub(start: Project, actions: HubActions = {}) {
  const onApply = vi.fn();
  const onAdd = vi.fn();
  const utils = render(<Live start={start} actions={actions} onApply={onApply} onAdd={onAdd} />);
  return { ...utils, onApply, onAdd };
}

const tab = (id: string) => fireEvent.mouseDown(screen.getByTestId(`game-hub-tab-${id}`));
const ids = () => (screen.getByTestId('ids').textContent ?? '').split(' ');
const selected = () => useUiStore.getState().selectedId;

describe('the row of games', () => {
  it('is not shown with one game', () => {
    hub(ONE);
    expect(screen.queryByTestId('game-hub-games')).toBeNull();
    expect(screen.getByTestId('game-hub-game-name').textContent).toBe('Your game: Spleef');
  });

  it('lists the games by name, the first chosen, and keeps the choice per mod', () => {
    const first = hub(TWO);
    const row = screen.getByTestId('game-hub-games');
    expect(
      within(row)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Spleef', 'TNT run']);
    expect(screen.getByTestId('game-hub-game-1').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('game-hub-game-name').textContent).toBe(
      '2 games in this mod. Showing: Spleef',
    );
    expect(selected()).toBe('demo:spleef');
    fireEvent.click(screen.getByTestId('game-hub-game-2'));
    expect(screen.getByTestId('game-hub-game-2').getAttribute('aria-pressed')).toBe('true');
    expect(selected()).toBe('demo:tnt_run');
    expect(storedHubGame('/mods/test')).toBe('demo:tnt_run');
    first.unmount();
    useHubStore.setState({ projectKey: null, game: null });
    hub(TWO);
    expect(screen.getByTestId('game-hub-game-2').getAttribute('aria-pressed')).toBe('true');
  });

  it('each tab follows the chosen game', () => {
    const onWatchRound = vi.fn();
    hub(TWO, { onWatchRound });
    fireEvent.click(screen.getByTestId('game-hub-game-2'));
    // Game: the chosen game's Studio.
    expect(selected()).toBe('demo:tnt_run');
    // Areas: the chosen game's places.
    tab('areas');
    const areas = screen.getByTestId('game-hub-tab-areas-view').textContent ?? '';
    expect(areas).toContain('TNT run');
    // Lobby: the chosen game's own lobby, beside the main lobby.
    tab('lobby');
    expect(screen.getByTestId('game-hub-lobby-part-game').textContent).toBe('TNT run’s own lobby');
    fireEvent.click(screen.getByTestId('game-hub-lobby-part-game'));
    expect(useUiStore.getState().selectedPointer).toBe('/lobby');
    expect(selected()).toBe('demo:tnt_run');
    // Map: its steps read the chosen game.
    tab('map');
    const lobbyAt = (data: unknown) => {
      const spawn = (data as { lobby: { spawn: number[] } }).lobby.spawn;
      return `Players wait in the lobby at x ${spawn[0]}, y ${spawn[1]}, z ${spawn[2]}.`;
    };
    const game = (id: string) => elementsOfProject(TWO).find((one) => one.id === id)?.data;
    expect(screen.getByTestId('game-hub-tab-map-view').textContent).toContain(
      lobbyAt(game('demo:tnt_run')),
    );
    expect(lobbyAt(game('demo:tnt_run'))).not.toBe(lobbyAt(game('demo:spleef')));
    // Test and share: Watch a round plays the chosen game (not the host's first game).
    tab('test-share');
    expect(screen.getByTestId('game-hub-share-watch-round-state').textContent).toBe(
      'Ready to play a round of TNT run.',
    );
    const play = vi.spyOn(useTryItStore.getState(), 'play');
    fireEvent.click(screen.getByTestId('game-hub-share-watch-round-button'));
    expect(play).toHaveBeenCalledWith({ kind: 'round', gameId: 'demo:tnt_run' });
    expect(onWatchRound).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('game-hub-game-1'));
    fireEvent.click(screen.getByTestId('game-hub-share-watch-round-button'));
    expect(onWatchRound).toHaveBeenCalledOnce();
    play.mockRestore();
  });

  it('is in plain words', () => {
    hub(TWO);
    expectPlain(screen.getByTestId('game-hub'));
  });
});

describe('Make this, again (E5)', () => {
  const open = () => {
    fireEvent.click(screen.getByTestId('game-hub-catalogue-toggle'));
    fireEvent.click(screen.getByTestId('catalogue-make-tnt-run'));
  };

  it('Add it to this mod: both games, a main lobby and the Game tab on the new one, in one step', async () => {
    const onMakeGameType = vi.fn();
    const { onApply } = hub(ONE, { onMakeGameType });
    open();
    const dialog = await screen.findByTestId('game-name-dialog');
    expect(within(dialog).getByTestId('game-name-where').textContent).toContain(
      'Your mod has a game already. Where does this one go?',
    );
    expect((within(dialog).getByTestId('game-name-add') as HTMLInputElement).checked).toBe(true);
    // A name the mod has is refused.
    fireEvent.change(within(dialog).getByTestId('game-name-field'), {
      target: { value: 'Spleef' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it' }));
    expect(within(dialog).getByRole('alert').textContent).toContain(
      'A game called Spleef is in this mod already',
    );
    fireEvent.change(within(dialog).getByTestId('game-name-field'), {
      target: { value: 'Lava run' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
    expect(onApply.mock.calls[0]?.[1]).toBe('Make TNT run');
    await waitFor(() => expect(ids()).toContain('demo:main_lobby'));
    expect(ids()).toContain('demo:lava_run');
    expect(ids()).toContain('demo:spleef');
    expect(onMakeGameType).not.toHaveBeenCalled();
    expect(useHubStore.getState().game).toBe('demo:lava_run');
    expect(useHubStore.getState().tab).toBe('game');
    expect(selected()).toBe('demo:lava_run');
    expect(screen.getByTestId('game-hub-message').textContent).toContain('a main lobby');
    expect(within(screen.getByTestId('game-hub-games')).getAllByRole('button')).toHaveLength(2);
  });

  it('Start a new mod: the host makes a new mod for the type', async () => {
    const onMakeGameType = vi.fn();
    const { onApply } = hub(ONE, { onMakeGameType });
    open();
    const dialog = await screen.findByTestId('game-name-dialog');
    fireEvent.click(within(dialog).getByTestId('game-name-new-mod'));
    expect(within(dialog).queryByTestId('game-name-field')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(onMakeGameType).toHaveBeenCalledWith('tnt-run');
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.queryByTestId('game-name-dialog')).toBeNull();
  });
});

describe('Turn this into a game (E6)', () => {
  it('adds an endless game beside a world setup', () => {
    const setup = element('demo:world' as ResourceLocation, 'msm:world_setup', {
      world: { type: 'void' },
    });
    const project: Project = {
      ...ONE,
      namespaces: [{ name: 'demo', elements: [setup as Element], assets: [] }],
    };
    const { onAdd } = hub(project);
    expect(screen.getByTestId('game-hub-turn-into-game').textContent).toContain(
      'Turn this into a game',
    );
    fireEvent.click(screen.getByTestId('game-hub-turn-into-game-button'));
    expect(onAdd).toHaveBeenCalledOnce();
    expect(onAdd.mock.calls[0]?.[0]).toMatchObject({ id: 'demo:world/game', kind: 'msm:game' });
    expect(ids()).toContain('demo:world/game');
    expect(screen.queryByTestId('game-hub-turn-into-game')).toBeNull();
  });

  it('is not offered on an empty mod or a mod with a game', () => {
    const empty: Project = { ...ONE, namespaces: [{ name: 'demo', elements: [], assets: [] }] };
    hub(empty);
    expect(screen.queryByTestId('game-hub-turn-into-game')).toBeNull();
    cleanup();
    hub(ONE);
    expect(screen.queryByTestId('game-hub-turn-into-game')).toBeNull();
  });
});

describe('the Lobby tab with several games', () => {
  it('shows the main lobby first and selects it', () => {
    hub(TWO);
    tab('lobby');
    expect(screen.getByTestId('game-hub-lobby-part-main').getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(selected()).toBe('demo:main_lobby');
    expect(screen.getByTestId('game-hub-main-lobby-studio')).toBeTruthy();
    expectPlain(screen.getByTestId('game-hub-tab-lobby-view'));
  });

  it('makes a main lobby when the mod has none, in one step', async () => {
    const without: Project = {
      ...TWO,
      namespaces: TWO.namespaces.map((one) => ({
        ...one,
        elements: one.elements.filter(
          (each) => each.kind !== 'msm:main_lobby' && !each.id.startsWith('demo:main_lobby/'),
        ),
      })),
    };
    const { onApply } = hub(without);
    tab('lobby');
    expect(screen.getByTestId('game-hub-no-main-lobby').textContent).toContain(
      'Your mod has 2 games.',
    );
    act(() => {
      fireEvent.click(screen.getByTestId('game-hub-make-main-lobby'));
    });
    await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
    expect(onApply.mock.calls[0]?.[1]).toBe('Make a main lobby');
    await waitFor(() => expect(ids()).toContain('demo:main_lobby'));
    expect(ids()).toContain('demo:main_lobby/platform');
    expect(ids()).toContain('demo:main_lobby/pad_spleef');
    expect(ids()).toContain('demo:main_lobby/pad_tnt_run');
  });
});
