// @vitest-environment happy-dom
/**
 * From my game (B1245; ADR 0151 D1) over a stand-in `gameSources`: grouped by instance, data packs
 * by world, the filter, the empty and failed states, and a choice handed to the dialog.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GameSource,
  groupGameSources,
  NO_GAME_SOURCES,
} from '../../../src/renderer/src/components/bring-in/GameSource';
import type { BringInGameSource, BringInGameSources } from '../../../src/shared/bring-in';

afterEach(cleanup);

const PRISM = { id: 'prism:survival', name: 'Survival with friends' };
const OFFICIAL = { id: 'official', name: 'Minecraft Launcher' };

const SOURCES: BringInGameSource[] = [
  {
    id: 'g1',
    type: 'resourcepack',
    name: 'Made-up Look.zip',
    isFolder: false,
    size: 3 * 1024 * 1024,
    gameFolder: OFFICIAL,
    world: null,
  },
  {
    id: 'g2',
    type: 'datapack',
    name: 'made-up-rules',
    isFolder: true,
    size: null,
    gameFolder: PRISM,
    world: { folder: 'island', name: 'Island Home' },
  },
  {
    id: 'g3',
    type: 'mod',
    name: 'made-up-mod.jar',
    isFolder: false,
    size: 40 * 1024,
    gameFolder: PRISM,
    world: null,
  },
];

function show(answer: Promise<BringInGameSources>) {
  const onChosen = vi.fn();
  const gameSources = vi.fn(() => answer);
  render(<GameSource platform={{ gameSources }} onChosen={onChosen} />);
  return { onChosen, gameSources };
}

describe('From my game', () => {
  it('groups by instance, then type, with data packs named by world', async () => {
    show(Promise.resolve({ sources: SOURCES, cut: false }));
    const folders = await screen.findAllByTestId('bring-in-game-folder');
    expect(folders.map((folder) => folder.getAttribute('aria-label'))).toEqual([
      'Minecraft Launcher',
      'Survival with friends',
    ]);
    expect(folders[1]?.textContent).toContain('Data packs');
    expect(folders[1]?.textContent).toContain('in Island Home · a folder');
    expect(folders[1]?.textContent).toContain('Mods');
    expect(folders[0]?.textContent).toContain('3.0 MB');
  });

  it('filters by name, world or instance', async () => {
    show(Promise.resolve({ sources: SOURCES, cut: false }));
    const user = userEvent.setup();
    await user.type(await screen.findByTestId('bring-in-game-filter'), 'island');
    expect(screen.getAllByTestId('bring-in-game-source').map((row) => row.dataset.source)).toEqual([
      'g2',
    ]);
    await user.clear(screen.getByTestId('bring-in-game-filter'));
    await user.type(screen.getByTestId('bring-in-game-filter'), 'nothing like it');
    expect(screen.getByTestId('bring-in-game-no-match')).toBeTruthy();
  });

  it('hands the dialog the chosen source to open', async () => {
    const { onChosen } = show(Promise.resolve({ sources: SOURCES, cut: false }));
    const rows = await screen.findAllByTestId('bring-in-game-source');
    const mod = rows.find((row) => row.dataset.source === 'g3');
    if (mod === undefined) throw new Error('no mod');
    await userEvent.setup().click(mod);
    expect(onChosen).toHaveBeenCalledWith({ type: 'game', id: 'g3' }, SOURCES[2]);
  });

  it('says when nothing is found, and when the list was cut', async () => {
    show(Promise.resolve({ sources: [], cut: false }));
    expect((await screen.findByTestId('bring-in-game-none')).textContent).toBe(NO_GAME_SOURCES);
    cleanup();
    show(Promise.resolve({ sources: SOURCES, cut: true }));
    expect(await screen.findByTestId('bring-in-game-cut')).toBeTruthy();
  });

  it('says so in one sentence when the game folders cannot be read', async () => {
    show(Promise.reject(new Error('gone')));
    await waitFor(() => expect(screen.getByTestId('bring-in-game-failed')).toBeTruthy());
  });

  it('sorts data packs by world, then name', () => {
    const more: BringInGameSource[] = [
      {
        ...SOURCES[1],
        id: 'a',
        name: 'zeta',
        world: { folder: 'b', name: 'B world' },
      } as BringInGameSource,
      {
        ...SOURCES[1],
        id: 'b',
        name: 'alpha',
        world: { folder: 'b', name: 'B world' },
      } as BringInGameSource,
      {
        ...SOURCES[1],
        id: 'c',
        name: 'mid',
        world: { folder: 'a', name: 'A world' },
      } as BringInGameSource,
    ];
    const [group] = groupGameSources(more, '');
    expect(group?.byType[0]?.sources.map((source) => source.id)).toEqual(['c', 'b', 'a']);
  });
});
