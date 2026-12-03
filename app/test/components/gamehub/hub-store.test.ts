// @vitest-environment happy-dom
/**
 * The hub's store (B730): the tab kept per mod in local storage, Make this opening the Game tab,
 * the most mods kept, and storage that cannot be read.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  HUB_VIEW_STORAGE_KEY,
  hubProjectKey,
  MAX_HUB_PROJECTS,
  storedHubTab,
  useHubStore,
} from '../../../src/renderer/src/gamehub/hub-store';

const reset = (): void => {
  localStorage.clear();
  useHubStore.setState({
    open: false,
    projectKey: null,
    tab: 'game',
    catalogue: false,
    chosen: {},
  });
};

beforeEach(reset);
afterEach(reset);

describe('the hub store', () => {
  it('keeps the tab per mod', () => {
    const store = useHubStore.getState();
    store.show('/mods/a');
    expect(useHubStore.getState()).toMatchObject({
      open: true,
      projectKey: '/mods/a',
      tab: 'game',
    });
    useHubStore.getState().setTab('areas');
    useHubStore.getState().show('/mods/b');
    expect(useHubStore.getState().tab).toBe('game');
    useHubStore.getState().setTab('timers');
    useHubStore.getState().hide();
    expect(useHubStore.getState().open).toBe(false);
    useHubStore.getState().show('/mods/a');
    expect(useHubStore.getState().tab).toBe('areas');
    useHubStore.getState().show('/mods/b');
    expect(useHubStore.getState().tab).toBe('timers');
    expect(storedHubTab('/mods/a')).toBe('areas');
  });

  it('opens on the tab asked for and keeps it (Make this opens the Game tab)', () => {
    useHubStore.getState().show('/mods/a');
    useHubStore.getState().setTab('story');
    useHubStore.getState().show('/mods/a', 'game');
    expect(useHubStore.getState().tab).toBe('game');
    expect(storedHubTab('/mods/a')).toBe('game');
  });

  it('forgets the chosen things and the catalogue for another mod', () => {
    useHubStore.getState().show('/mods/a');
    useHubStore.getState().choose('teams', 'demo:red');
    useHubStore.getState().setCatalogue(true);
    useHubStore.getState().show('/mods/a');
    expect(useHubStore.getState().chosen).toEqual({ teams: 'demo:red' });
    expect(useHubStore.getState().catalogue).toBe(false);
    useHubStore.getState().show('/mods/b');
    expect(useHubStore.getState().chosen).toEqual({});
    useHubStore.getState().choose('areas', 'demo:arena');
    useHubStore.getState().choose('areas', null);
    expect(useHubStore.getState().chosen).toEqual({});
  });

  it('keeps the last mods only', () => {
    for (let i = 0; i <= MAX_HUB_PROJECTS; i += 1) {
      useHubStore.getState().show(`/mods/${i}`);
      useHubStore.getState().setTab('map');
    }
    expect(storedHubTab('/mods/0')).toBeUndefined();
    expect(storedHubTab('/mods/1')).toBe('map');
    expect(storedHubTab(`/mods/${MAX_HUB_PROJECTS}`)).toBe('map');
  });

  it('ignores storage it cannot read, and tabs it does not know', () => {
    localStorage.setItem(HUB_VIEW_STORAGE_KEY, '{not json');
    useHubStore.getState().show('/mods/a');
    expect(useHubStore.getState().tab).toBe('game');
    localStorage.setItem(
      HUB_VIEW_STORAGE_KEY,
      JSON.stringify({
        projects: [
          ['/mods/c', { tab: 'shop' }],
          ['/mods/d', { tab: 'lobby' }],
        ],
      }),
    );
    expect(storedHubTab('/mods/c')).toBeUndefined();
    expect(storedHubTab('/mods/d')).toBe('lobby');
  });

  it('names an unsaved mod by its name', () => {
    expect(hubProjectKey('/mods/a', 'A')).toBe('/mods/a');
    expect(hubProjectKey(null, 'A')).toBe('unsaved:A');
  });
});
