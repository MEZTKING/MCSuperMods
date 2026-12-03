// @vitest-environment happy-dom
/**
 * The Game and map Studio's Map tab and Test and share tab (B734), in the hub: the checklist's
 * steps and their states, each button opening what exists (a Studio beside the list, the
 * new-thing dialog, the Story tab or the host's handler), buttons hidden without their handler,
 * the share rows with their states, and every default view in plain words.
 */
import type { Project } from '@msm/core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameHub from '../../../src/renderer/src/gamehub/GameHub';
import { useHubStore } from '../../../src/renderer/src/gamehub/hub-store';
import type { HubActions } from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { exampleProject, expectPlain } from '../plain-sweep';
import { BED_BATTLE, EMPTY, HUNT, SPLEEF } from './hub-fixtures';

const reset = (): void => {
  cleanup();
  localStorage.clear();
  useHubStore.setState({
    open: false,
    projectKey: null,
    tab: 'game',
    catalogue: false,
    chosen: {},
  });
  useUiStore.setState({ selectedId: null, selectedPointer: null, selectedRange: null });
};

beforeEach(reset);
afterEach(reset);

const SKYBLOCK = exampleProject('starters/skyblock');
const ADVENTURE = exampleProject('starters/adventure-map');

const STUDIO = <p data-testid="fake-studio">The Studio of the chosen thing</p>;

const allActions = () =>
  ({
    onTryIt: vi.fn(),
    onWatchRound: vi.fn(),
    onPlayMyGame: vi.fn(),
    onPlayWithFriends: vi.fn(),
    onExportDataPack: vi.fn(),
    onExportMap: vi.fn(),
    onAddToModpack: vi.fn(),
    onExportPaperPlugin: vi.fn(),
    onBringBuilds: vi.fn(),
    onChests: vi.fn(),
  }) satisfies HubActions;

function hub(project: Project, tab: 'map' | 'test-share', actions: HubActions = {}) {
  const onMakeNew = vi.fn();
  const utils = render(
    <GameHub
      project={project}
      root="/mods/test"
      studio={STUDIO}
      onMakeNew={onMakeNew}
      actions={actions}
    />,
  );
  fireEvent.mouseDown(screen.getByTestId(`game-hub-tab-${tab}`));
  return { ...utils, onMakeNew };
}

const selection = () => {
  const state = useUiStore.getState();
  return [state.selectedId, state.selectedPointer];
};

describe('the Map tab', () => {
  it('lists the six steps with their states and the progress', () => {
    hub(SKYBLOCK, 'map');
    expect(screen.getByTestId('game-hub-map-progress').textContent).toBe('4 of 4 steps done');
    const steps = within(screen.getByRole('list', { name: 'Steps of making a map' }))
      .getAllByRole('listitem')
      .filter((item) => item.dataset.testid?.startsWith('game-hub-map-step-'));
    expect(steps.map((item) => item.dataset.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'ready',
      'ready',
    ]);
    expect(screen.getByTestId('game-hub-map-step-world-badge').textContent).toBe('Done');
    expect(screen.getByTestId('game-hub-new-here-map')).toBeTruthy();
  });

  it('opens the world setup’s Studio beside the list', () => {
    hub(SKYBLOCK, 'map');
    expect(screen.getByTestId('game-hub-studio-empty')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-hub-map-open-world'));
    expect(selection()).toEqual(['msm_starter:sky_survival', null]);
    expect(screen.getByTestId('fake-studio')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-hub-map-chests'));
    expect(selection()).toEqual(['msm_starter:sky_survival/island', null]);
    expect(screen.getByTestId('fake-studio')).toBeTruthy();
  });

  it('opens the game at its lobby spawn', () => {
    hub(BED_BATTLE, 'map');
    expect(screen.getByTestId('game-hub-map-progress').textContent).toBe('1 of 4 steps done');
    fireEvent.click(screen.getByTestId('game-hub-map-open-start'));
    expect(selection()).toEqual(['demo:beds', '/lobby/spawn']);
  });

  it('makes what is missing and goes to the Story tab', () => {
    const { onMakeNew } = hub(EMPTY, 'map');
    fireEvent.click(screen.getByTestId('game-hub-map-make-world'));
    fireEvent.click(screen.getByTestId('game-hub-map-make-kit'));
    fireEvent.click(screen.getByTestId('game-hub-map-make-goal'));
    fireEvent.click(screen.getByTestId('game-hub-map-make-dialog'));
    expect(onMakeNew.mock.calls.map((call) => call[0])).toEqual([
      'msm:world_setup',
      'msm:kit',
      'minecraft:advancement',
      'minecraft:dialog',
    ]);
    fireEvent.click(screen.getByTestId('game-hub-map-story-tab'));
    expect(useHubStore.getState().tab).toBe('story');
    expect(screen.getByTestId('game-hub-tab-story-view')).toBeTruthy();
  });

  it('calls the host’s handlers and hides the buttons it lacks', () => {
    const actions = allActions();
    hub(BED_BATTLE, 'map', actions);
    fireEvent.click(screen.getByTestId('game-hub-map-bring-builds'));
    fireEvent.click(screen.getByTestId('game-hub-map-chests'));
    fireEvent.click(screen.getByTestId('game-hub-map-try-it'));
    fireEvent.click(screen.getByTestId('game-hub-map-play-my-game'));
    fireEvent.click(screen.getByTestId('game-hub-map-export-map'));
    for (const name of [
      'onBringBuilds',
      'onChests',
      'onTryIt',
      'onPlayMyGame',
      'onExportMap',
    ] as const) {
      expect(actions[name]).toHaveBeenCalledTimes(1);
    }
    cleanup();
    hub(BED_BATTLE, 'map');
    for (const id of ['bring-builds', 'chests', 'try-it', 'play-my-game', 'export-map']) {
      expect(screen.queryByTestId(`game-hub-map-${id}`)).toBeNull();
    }
  });
});

describe('the Test and share tab', () => {
  it('shows a row per handler, in order, each with its sentence and state', () => {
    const actions = allActions();
    hub(HUNT, 'test-share', actions);
    const rows = screen
      .getAllByRole('listitem')
      .filter((item) => item.dataset.testid?.startsWith('game-hub-share-'));
    expect(rows.map((row) => row.querySelector('button')?.textContent)).toEqual([
      'Try it',
      'Watch a round',
      'Play my game',
      'Play with friends',
      'Export as a data pack',
      'Export as a map',
      'Add to a modpack',
      'Export as a Paper plugin',
    ]);
    expect(screen.getByTestId('game-hub-share-watch-round-state').textContent).toBe(
      'Ready to play a round of The hunt.',
    );
    for (const [id, name] of [
      ['try-it', 'onTryIt'],
      ['watch-round', 'onWatchRound'],
      ['play-my-game', 'onPlayMyGame'],
      ['play-with-friends', 'onPlayWithFriends'],
      ['export-data-pack', 'onExportDataPack'],
      ['export-map', 'onExportMap'],
      ['add-to-modpack', 'onAddToModpack'],
      ['export-paper-plugin', 'onExportPaperPlugin'],
    ] as const) {
      fireEvent.click(screen.getByTestId(`game-hub-share-${id}-button`));
      expect(actions[name]).toHaveBeenCalledTimes(1);
    }
  });

  it('leaves out Play with friends and the Paper plugin until the host has them', () => {
    const { onPlayWithFriends: _, onExportPaperPlugin: __, ...rest } = allActions();
    hub(BED_BATTLE, 'test-share', rest);
    expect(screen.queryByTestId('game-hub-share-play-with-friends')).toBeNull();
    expect(screen.queryByTestId('game-hub-share-export-paper-plugin')).toBeNull();
    expect(screen.getByTestId('game-hub-share-try-it')).toBeTruthy();
  });

  it('turns off Watch a round in a mod with no game', () => {
    hub(ADVENTURE, 'test-share', allActions());
    const button = screen.getByTestId('game-hub-share-watch-round-button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByTestId('game-hub-share-watch-round-state').textContent).toBe(
      'Needs a game: pick a game type on the Game tab.',
    );
  });

  it('says so when the host gives no handler', () => {
    hub(BED_BATTLE, 'test-share');
    expect(screen.getByTestId('game-hub-share-none')).toBeTruthy();
  });
});

describe('plain words', () => {
  it('both tabs’ default views, with and without handlers', () => {
    for (const project of [SKYBLOCK, ADVENTURE, BED_BATTLE, SPLEEF, HUNT, EMPTY]) {
      for (const actions of [{}, allActions()]) {
        for (const tab of ['map', 'test-share'] as const) {
          reset();
          hub(project, tab, actions);
          expectPlain(screen.getByTestId('game-hub'));
        }
      }
    }
  });
});
