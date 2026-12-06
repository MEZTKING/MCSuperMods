/**
 * The main lobby's checks (B886): `games.main-lobby.*` on the main lobby and `games.too-many-games`
 * as it reads once the main lobby is listed (two or more games and no main lobby, or a game no
 * main lobby lists), over the built games moved into one namespace.
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { gameValidator, mainLobbyValidator } from '../../src/index';
import { MAIN_LOBBY_PROBLEM_CODES } from '../../src/validators-main-lobby';
import { element } from '../pieces-support';
import { fixtureElements, gameOf, mainLobbyElement, NS, nightOf, padAreas } from './support';

const [bundle] = builtInTargets;
const input = (elements: readonly Element[]): ValidationInput =>
  ({ elements, target: bundle?.target, registry: {} }) as unknown as ValidationInput;

const lobbyProblems = (elements: readonly Element[]): Problem[] =>
  mainLobbyValidator.validate(input(elements)) as Problem[];
const tooMany = (elements: readonly Element[]): Problem[] =>
  (gameValidator.validate(input(elements)) as Problem[]).filter(
    (one) => one.code === 'games.too-many-games',
  );
const codes = (problems: readonly Problem[]): string[] => problems.map((one) => one.code);

const THREE = ['spleef', 'tnt-run', 'sky-battles'] as const;

/** The three games' night with the main lobby's data changed by `change`. */
function nightWith(change: (data: JsonObject) => JsonObject, folders = THREE): Element[] {
  const { elements } = nightOf(folders);
  return elements.map((one) =>
    one.kind === 'msm:main_lobby' ? { ...one, data: change(one.data as JsonObject) } : one,
  );
}

const entries = (data: JsonObject): JsonObject[] => data.games as JsonObject[];

describe('games.main-lobby.* (B886)', () => {
  it('a night of three games with pads has no problem', () => {
    const { elements } = nightOf(THREE);
    expect(lobbyProblems(elements)).toEqual([]);
    expect(tooMany(elements)).toEqual([]);
    for (const way of ['menu', 'vote', 'in_order']) {
      expect(lobbyProblems(nightOf(THREE, { choose: way }).elements)).toEqual([]);
    }
  });

  it('two main lobbies', () => {
    const { elements, games } = nightOf(THREE);
    const second = { ...mainLobbyElement([]), id: `${NS}:second` } as Element;
    const problems = lobbyProblems([...elements, second]);
    const two = problems.filter((one) => one.code === 'games.main-lobby.two-lobbies');
    expect(two).toHaveLength(1);
    expect(two[0]?.elementId).toBe(`${NS}:second`);
    expect(two[0]?.message).toContain('A mod has one main lobby');
    expect(games).toHaveLength(3);
  });

  it('fewer than two games', () => {
    const problems = lobbyProblems(
      nightWith((data) => ({ ...data, games: entries(data).slice(0, 1) })),
    );
    expect(codes(problems)).toEqual(['games.main-lobby.too-few-games']);
    expect(problems[0]?.severity).toBe('error');
  });

  it('an unknown game and a game listed twice', () => {
    const problems = lobbyProblems(
      nightWith((data) => {
        const list = entries(data);
        return {
          ...data,
          games: [
            ...list,
            { ...list[0], pad: undefined, game: `${NS}:nothing` },
            { ...list[1], pad: undefined },
          ].map((entry) => JSON.parse(JSON.stringify(entry)) as JsonObject),
          choose: 'menu',
        };
      }),
    );
    expect(codes(problems)).toEqual([
      'games.main-lobby.unknown-game',
      'games.main-lobby.game-twice',
    ]);
    expect(problems.map((one) => one.path)).toEqual(['/games/3/game', '/games/4/game']);
  });

  it('a pad that is not an area, pads that overlap and a missing pad', () => {
    const notArea = lobbyProblems(
      nightWith((data) => ({
        ...data,
        games: entries(data).map((entry, i) =>
          i === 2 ? { ...entry, pad: `${NS}:nowhere` } : entry,
        ),
      })),
    );
    expect(codes(notArea)).toEqual(['games.main-lobby.pad-not-area']);
    const overlap = lobbyProblems(
      nightWith((data) => ({
        ...data,
        games: entries(data).map((entry, i) =>
          i === 2 ? { ...entry, pad: `${NS}:pads/1` } : entry,
        ),
      })),
    );
    expect(codes(overlap)).toEqual(['games.main-lobby.pads-overlap']);
    expect(overlap[0]?.path).toBe('/games/2/pad');
    // Two areas that share blocks.
    const { elements } = nightOf(THREE);
    const shifted = elements.map((one) =>
      one.id === `${NS}:pads/2`
        ? { ...one, data: { ...(one.data as JsonObject), from: [-8, 110, 10], to: [-4, 110, 12] } }
        : one,
    );
    expect(codes(lobbyProblems(shifted))).toEqual(['games.main-lobby.pads-overlap']);
    const missing = nightWith((data) => ({
      ...data,
      games: entries(data).map((entry, i) => {
        if (i !== 1) return entry;
        const { pad: _pad, ...rest } = entry;
        return rest;
      }),
    }));
    expect(codes(lobbyProblems(missing))).toEqual(['games.main-lobby.pad-missing']);
    // Pads are only needed to walk.
    expect(
      lobbyProblems(
        missing.map((one) =>
          one.kind === 'msm:main_lobby'
            ? { ...one, data: { ...(one.data as JsonObject), choose: 'vote' } }
            : one,
        ),
      ),
    ).toEqual([]);
  });

  it('an endless game beside others is a warning', () => {
    const { elements, games } = nightOf(THREE);
    const [first] = games as [Element];
    const endless = elements.map((one) =>
      one.id === first.id
        ? { ...one, data: { ...(one.data as JsonObject), round: { kind: 'endless' } } }
        : one,
    );
    const problems = lobbyProblems(endless);
    expect(codes(problems)).toEqual(['games.main-lobby.endless-game']);
    expect(problems[0]?.severity).toBe('warning');
  });

  it("the main lobby's area and the board's reserved name", () => {
    const problems = lobbyProblems([
      ...nightWith((data) => ({ ...data, area: `${NS}:nowhere` })),
      element('msm:objective', `${NS}:msm_board.lobby`, { criterion: 'dummy' }),
    ]);
    expect(codes(problems)).toEqual([
      'games.main-lobby.unknown-area',
      'games.main-lobby.reserved-name',
    ]);
  });

  it('the ten codes', () => {
    expect(MAIN_LOBBY_PROBLEM_CODES).toHaveLength(10);
  });
});

describe('games.too-many-games once the main lobby is listed (B886)', () => {
  it('two or more games and no main lobby: Add a main lobby', () => {
    const elements = THREE.flatMap(fixtureElements);
    const problems = tooMany(elements);
    expect(problems).toHaveLength(2);
    for (const one of problems) {
      expect(one.severity).toBe('error');
      expect(one.message).toContain('no main lobby');
      expect(one.message).toContain('Add a main lobby');
    }
    // One game is fine.
    expect(tooMany(fixtureElements('spleef'))).toEqual([]);
  });

  it('a game no main lobby lists', () => {
    const extra = fixtureElements('parkour');
    const { elements } = nightOf(THREE);
    const problems = tooMany([...elements, ...extra]);
    expect(problems.map((one) => one.elementId)).toEqual([gameOf(extra).id]);
    expect(problems[0]?.message).toContain('No main lobby lists this game');
    expect(problems[0]?.message).toContain(`${NS}:lobby`);
    expect(padAreas(1)).toHaveLength(1);
  });
});

describe('games.round.never-back (B903)', () => {
  const neverBack = (elements: readonly Element[]): Problem[] =>
    (gameValidator.validate(input(elements)) as Problem[]).filter(
      (one) => one.code === 'games.round.never-back',
    );
  /** The night with the first game's round changed by `change` (and its mechanics by `mechanics`). */
  function firstGameWith(
    change: (round: JsonObject) => JsonObject,
    mechanics?: (list: JsonObject[]) => JsonObject[],
  ): { elements: Element[]; first: Element } {
    const { elements, games } = nightOf(THREE);
    const [first] = games as [Element];
    const changed = elements.map((one) => {
      if (one.id !== first.id) return one;
      const data = one.data as JsonObject;
      const list = Array.isArray(data.mechanics) ? (data.mechanics as JsonObject[]) : [];
      return {
        ...one,
        data: {
          ...data,
          round: change(data.round as JsonObject),
          mechanics: mechanics === undefined ? list : mechanics(list),
        },
      };
    });
    return { elements: changed, first };
  }

  it('a game behind a main lobby whose next round starts at once is a warning', () => {
    const { elements, first } = firstGameWith((round) => ({ ...round, after: 'next_round' }));
    const problems = neverBack(elements);
    expect(problems.map((one) => one.elementId)).toEqual([first.id]);
    expect(problems[0]?.severity).toBe('warning');
    expect(problems[0]?.path).toBe('/round/after');
    expect(problems[0]?.message).toContain('never come back to the main lobby');
  });

  it('quiet for the night as made, a match of several rounds and a game no main lobby lists', () => {
    expect(neverBack(nightOf(THREE).elements)).toEqual([]);
    const { elements } = firstGameWith(
      (round) => ({ ...round, after: 'next_round' }),
      (list) => [...list, { type: 'series', best_of: 3 }],
    );
    expect(neverBack(elements)).toEqual([]);
    const alone = fixtureElements('spleef').map((one) =>
      one.kind === 'msm:game'
        ? {
            ...one,
            data: {
              ...(one.data as JsonObject),
              round: { ...((one.data as JsonObject).round as JsonObject), after: 'next_round' },
            },
          }
        : one,
    );
    expect(neverBack(alone)).toEqual([]);
  });
});
