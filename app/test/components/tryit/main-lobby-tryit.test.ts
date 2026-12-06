/**
 * B892 (found by `e2e/main-lobby-path.spec.ts`): the Main lobby Studio's **Watch a round** plays
 * the main lobby's visit in Try it (`play-request.ts` `watchMainLobby`), which reads the main lobby
 * from Try it's games side (`gamesProjectOf`). Without `msm:main_lobby` among Try it's games kinds
 * the visit found no main lobby and said "This main lobby cannot be played here yet.".
 */
import type { Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { mainLobbyOf } from '../../../src/renderer/src/gamehub/rounds';
import { gamesProjectOf, projectHasGames } from '../../../src/renderer/src/tryit/grounds';

const project = {
  name: 'Game night',
  namespaces: [
    {
      namespace: 'night',
      elements: [
        { id: 'night:spleef', kind: 'msm:game', data: { name: 'Spleef' } },
        { id: 'night:duels', kind: 'msm:game', data: { name: 'Duels' } },
        {
          id: 'night:main_lobby/pad_spleef',
          kind: 'msm:area',
          data: { from: [2, 100, 2], to: [4, 100, 4] },
        },
        {
          id: 'night:main_lobby',
          kind: 'msm:main_lobby',
          data: {
            spawn: [0, 100, 0],
            choose: 'walk',
            games: [
              { game: 'night:spleef', pad: 'night:main_lobby/pad_spleef' },
              { game: 'night:duels' },
            ],
          },
        },
      ],
    },
  ],
} as unknown as Project;

describe('a main lobby in Try it', () => {
  it('is on Try it’s games side, so its visit can be watched', () => {
    const games = gamesProjectOf(project);
    expect(games.elements.map((one) => one.kind)).toContain('msm:main_lobby');
    const lobby = mainLobbyOf(games.elements);
    expect(lobby?.id).toBe('night:main_lobby');
    expect(lobby?.games.map((one) => one.name)).toEqual(['Spleef', 'Duels']);
    expect(lobby?.games[0]?.pad).toEqual({ from: [2, 100, 2], to: [4, 100, 4] });
  });

  it('makes a mod with only a main lobby a games mod', () => {
    const only = {
      name: 'Lobby',
      namespaces: [
        {
          namespace: 'night',
          elements: [{ id: 'night:main_lobby', kind: 'msm:main_lobby', data: { games: [] } }],
        },
      ],
    } as unknown as Project;
    expect(projectHasGames(only)).toBe(true);
  });
});
