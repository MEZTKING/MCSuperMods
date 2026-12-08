// @vitest-environment happy-dom
/**
 * The Game and map Studio's shell (B730): the nine tabs by keyboard, each list tab's things with
 * the chosen thing's Studio beside them, Make a new one, the empty states of an empty mod (the
 * Game tab then shows the catalogue), the two tabs still to come, the tab kept per mod, and every
 * tab's default view in plain words.
 */
import type { Project } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameHub, { type GameHubProps } from '../../../src/renderer/src/gamehub/GameHub';
import { HUB_TABS } from '../../../src/renderer/src/gamehub/hub-model';
import { storedHubTab, useHubStore } from '../../../src/renderer/src/gamehub/hub-store';
import { HUB_NEW_HERE_KEY } from '../../../src/renderer/src/gamehub/tabs/shared/TabIntro';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { expectPlain } from '../plain-sweep';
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

const STUDIO = <p data-testid="fake-studio">The Studio of the chosen thing</p>;

function hub(project: Project | null, extra: Partial<GameHubProps> = {}) {
  const onMakeNew = vi.fn();
  const utils = render(
    <GameHub
      project={project}
      root="/mods/test"
      studio={STUDIO}
      onMakeNew={onMakeNew}
      {...extra}
    />,
  );
  return { ...utils, onMakeNew };
}

const tabButton = (id: string) => screen.getByTestId(`game-hub-tab-${id}`);
const selection = () => {
  const state = useUiStore.getState();
  return [state.selectedId, state.selectedPointer];
};
const itemNamed = (list: HTMLElement, name: string): HTMLElement => {
  const found = within(list)
    .getAllByTestId('game-hub-item')
    .find((item) => item.textContent?.startsWith(name));
  if (found === undefined) throw new Error(`no item ${name}`);
  return found;
};

describe('the tabs', () => {
  it('shows the nine tabs in the mock-up’s order, the Game tab first', () => {
    hub(BED_BATTLE);
    const tabs = within(screen.getByTestId('game-hub-tabs')).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(HUB_TABS.map((tab) => tab.label));
    expect(tabButton('game').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('game-hub-game-name').textContent).toBe('Your game: Bed battle');
  });

  it('moves through the tabs with the arrow keys, Home and End', async () => {
    hub(BED_BATTLE);
    const user = userEvent.setup();
    act(() => tabButton('game').focus());
    for (const id of HUB_TABS.slice(1).map((tab) => tab.id)) {
      await user.keyboard('{ArrowRight}');
      expect(document.activeElement).toBe(tabButton(id));
      expect(tabButton(id).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByTestId(`game-hub-panel-${id}`)).toBeTruthy();
    }
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(tabButton('game'));
    await user.keyboard('{End}');
    expect(tabButton('test-share').getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowLeft}');
    expect(tabButton('lobby').getAttribute('aria-selected')).toBe('true');
  });

  it('keeps the tab per mod', () => {
    const first = hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('areas'));
    expect(useHubStore.getState().tab).toBe('areas');
    expect(storedHubTab('/mods/test')).toBe('areas');
    first.unmount();
    useHubStore.setState({ projectKey: null, tab: 'game' });
    hub(BED_BATTLE);
    expect(tabButton('areas').getAttribute('aria-selected')).toBe('true');
  });

  it('selects the game on the Game and Lobby tabs', () => {
    hub(BED_BATTLE);
    expect(selection()).toEqual(['demo:beds', null]);
    useUiStore.setState({ selectedId: null });
    fireEvent.mouseDown(tabButton('lobby'));
    expect(selection()).toEqual(['demo:beds', null]);
  });

  it('closes', () => {
    useHubStore.getState().show('/mods/test');
    hub(BED_BATTLE);
    fireEvent.click(screen.getByTestId('game-hub-close'));
    expect(useHubStore.getState().open).toBe(false);
    const onClose = vi.fn();
    cleanup();
    hub(BED_BATTLE, { onClose });
    fireEvent.click(screen.getByTestId('game-hub-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows all game types and goes back to the game', () => {
    hub(BED_BATTLE);
    fireEvent.click(screen.getByTestId('game-hub-catalogue-toggle'));
    expect(screen.getByTestId('game-hub-catalogue')).toBeTruthy();
    expect(screen.queryByTestId('game-hub-tabs')).toBeNull();
    fireEvent.click(screen.getByTestId('game-hub-catalogue-toggle'));
    expect(screen.getByTestId('game-hub-tabs')).toBeTruthy();
  });
});

describe('the lists', () => {
  it('shows a team’s Studio beside the list, and a role’s inside the game', () => {
    hub(HUNT);
    fireEvent.mouseDown(tabButton('teams'));
    const list = screen.getByTestId('game-hub-list-teams');
    expect(screen.getByTestId('game-hub-studio-empty').textContent).toBe(
      'Pick a team, role or kit on the left to change it here.',
    );
    fireEvent.click(itemNamed(list, 'Hunters'));
    expect(selection()).toEqual(['demo:hunt', '/roles/1']);
    expect(screen.getByTestId('fake-studio')).toBeTruthy();
    expect(itemNamed(list, 'Hunters').getAttribute('aria-current')).toBe('true');
    // The form clears the pointer once it has focused the field: the role stays shown.
    act(() => useUiStore.getState().selectPointer(null));
    expect(itemNamed(list, 'Hunters').getAttribute('aria-current')).toBe('true');
    expect(itemNamed(list, 'Runner').getAttribute('aria-current')).toBeNull();
  });

  it('shows again the thing a tab last showed', () => {
    hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('areas'));
    fireEvent.click(itemNamed(screen.getByTestId('game-hub-list-areas'), 'Red shop'));
    expect(selection()).toEqual(['demo:beds', '/mechanics/2/shops/0/at']);
    fireEvent.mouseDown(tabButton('teams'));
    fireEvent.click(itemNamed(screen.getByTestId('game-hub-list-teams'), 'Red'));
    expect(selection()).toEqual(['demo:red', null]);
    fireEvent.mouseDown(tabButton('areas'));
    expect(selection()).toEqual(['demo:beds', '/mechanics/2/shops/0/at']);
    expect(
      itemNamed(screen.getByTestId('game-hub-list-areas'), 'Red shop').getAttribute('aria-current'),
    ).toBe('true');
  });

  it('moves between things with the arrow keys', () => {
    hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('teams'));
    const list = screen.getByTestId('game-hub-list-teams');
    const blue = itemNamed(list, 'Blue');
    act(() => blue.focus());
    fireEvent.keyDown(blue, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(itemNamed(list, 'Red'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(itemNamed(list, 'Base kit'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(itemNamed(list, 'Red'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'Enter' });
  });

  it('keeps the list of things to one Tab stop that follows the focus (B1056)', () => {
    hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('teams'));
    const list = screen.getByTestId('game-hub-list-teams');
    const inOrder = () =>
      within(list)
        .getAllByTestId('game-hub-item')
        .filter((item) => item.tabIndex === 0);
    expect(inOrder()).toEqual([itemNamed(list, 'Blue')]);
    act(() => itemNamed(list, 'Blue').focus());
    fireEvent.keyDown(itemNamed(list, 'Blue'), { key: 'End' });
    expect(document.activeElement).toBe(itemNamed(list, 'Base kit'));
    expect(inOrder()).toEqual([itemNamed(list, 'Base kit')]);
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });
    expect(document.activeElement).toBe(itemNamed(list, 'Blue'));
  });

  it('makes a new one of each kind, and adds a role in the game', () => {
    const { onMakeNew } = hub(SPLEEF);
    fireEvent.mouseDown(tabButton('teams'));
    fireEvent.click(screen.getByTestId('game-hub-make-teams'));
    fireEvent.click(screen.getByTestId('game-hub-make-kits'));
    fireEvent.click(screen.getByTestId('game-hub-make-roles'));
    expect(selection()).toEqual(['demo:spleef', '/roles']);
    fireEvent.mouseDown(tabButton('timers'));
    fireEvent.click(screen.getByTestId('game-hub-make-timers'));
    fireEvent.click(screen.getByTestId('game-hub-make-scores'));
    fireEvent.mouseDown(tabButton('areas'));
    fireEvent.click(screen.getByTestId('game-hub-make-areas'));
    expect(screen.queryByTestId('game-hub-make-places')).toBeNull();
    expect(onMakeNew.mock.calls.map((call) => call[0])).toEqual([
      'msm:team',
      'msm:kit',
      'msm:timer',
      'msm:objective',
      'msm:area',
    ]);
  });

  it('uses the app’s own handler to open a thing when given', () => {
    const onOpen = vi.fn();
    hub(SPLEEF, { onOpen });
    expect(onOpen).toHaveBeenCalledWith('demo:spleef', null);
    fireEvent.mouseDown(tabButton('areas'));
    fireEvent.click(itemNamed(screen.getByTestId('game-hub-list-areas'), 'Floor'));
    expect(onOpen).toHaveBeenLastCalledWith('demo:floor', null);
  });
});

describe('an empty mod', () => {
  it('shows the catalogue on the Game tab and plain empty states elsewhere', () => {
    const { onMakeNew } = hub(EMPTY);
    expect(screen.getByTestId('game-hub-game-name').textContent).toBe('Your mod has no game yet.');
    expect(screen.queryByTestId('game-hub-catalogue-toggle')).toBeNull();
    expect(
      within(screen.getByTestId('game-hub-panel-game')).getByTestId('game-hub-catalogue'),
    ).toBeTruthy();
    expect(selection()).toEqual([null, null]);
    fireEvent.mouseDown(tabButton('teams'));
    expect(screen.getByTestId('game-hub-group-teams-empty').textContent).toBe(
      'No teams yet. Players then play each for themselves.',
    );
    expect(screen.getByTestId('game-hub-group-roles-empty').textContent).toBe(
      'Roles belong to a game. Pick a game type on the Game tab first.',
    );
    expect(screen.queryByTestId('game-hub-make-roles')).toBeNull();
    fireEvent.mouseDown(tabButton('lobby'));
    expect(screen.getByTestId('game-hub-lobby-no-game').textContent).toMatch(
      /^A lobby belongs to a game\./,
    );
    fireEvent.mouseDown(tabButton('areas'));
    fireEvent.click(screen.getByTestId('game-hub-make-areas'));
    expect(onMakeNew).toHaveBeenCalledWith('msm:area');
  });

  it('works with no mod open', () => {
    hub(null);
    fireEvent.mouseDown(tabButton('timers'));
    expect(screen.getByTestId('game-hub-group-timers-empty')).toBeTruthy();
  });
});

describe('the tabs still to come', () => {
  it('say what is coming and list what works today', () => {
    const { onMakeNew } = hub(HUNT);
    // B743: the Command blocks tab is built; it recommends functions and lists them.
    fireEvent.mouseDown(tabButton('command-blocks'));
    expect(screen.queryByTestId('game-hub-tab-command-blocks-coming')).toBeNull();
    expect(screen.getByTestId('command-blocks-functions-first').textContent).toMatch(
      /Functions are easier to change and run the same way\./,
    );
    fireEvent.click(itemNamed(screen.getByTestId('game-hub-list-command-blocks'), 'Announce'));
    expect(selection()).toEqual(['more:announce', null]);
    // The story is listed since B742: its tab lists the stories first, nothing is coming.
    fireEvent.mouseDown(tabButton('story'));
    expect(screen.queryByTestId('game-hub-tab-story-coming')).toBeNull();
    expect(screen.getByTestId('game-hub-group-stories-empty').textContent).toBe('No stories yet.');
    fireEvent.click(screen.getByTestId('game-hub-make-stories'));
    fireEvent.click(screen.getByTestId('game-hub-make-goals'));
    fireEvent.click(screen.getByTestId('game-hub-make-dialogs'));
    expect(onMakeNew.mock.calls.map((call) => call[0])).toEqual([
      'msm:story',
      'minecraft:advancement',
      'minecraft:dialog',
    ]);
  });
});

describe('New here?', () => {
  it('shows once per tab until Got it', () => {
    hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('teams'));
    expect(screen.getByTestId('game-hub-new-here-teams')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-hub-new-here-teams-dismiss'));
    expect(screen.queryByTestId('game-hub-new-here-teams')).toBeNull();
    expect(JSON.parse(localStorage.getItem(HUB_NEW_HERE_KEY) ?? '[]')).toEqual(['teams']);
    fireEvent.mouseDown(tabButton('timers'));
    expect(screen.getByTestId('game-hub-new-here-timers')).toBeTruthy();
    fireEvent.mouseDown(tabButton('teams'));
    expect(screen.queryByTestId('game-hub-new-here-teams')).toBeNull();
  });
});

describe('plain words', () => {
  it('every tab’s default view, for each example mod and an empty one', () => {
    for (const project of [BED_BATTLE, HUNT, SPLEEF, EMPTY]) {
      reset();
      hub(project);
      for (const tab of HUB_TABS) {
        fireEvent.mouseDown(tabButton(tab.id));
        expectPlain(screen.getByTestId('game-hub'));
      }
    }
  });

  it('with the things chosen', () => {
    hub(BED_BATTLE);
    fireEvent.mouseDown(tabButton('areas'));
    for (const item of within(screen.getByTestId('game-hub-list-areas')).getAllByTestId(
      'game-hub-item',
    )) {
      fireEvent.click(item);
      expectPlain(screen.getByTestId('game-hub'));
    }
  });
});
