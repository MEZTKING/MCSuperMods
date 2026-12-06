/**
 * The main lobby's expander (B886): each listed game's `behind` written on copies, a `behind` no
 * main lobby lists taken away (with the floor's and the mines' corners kept), the games' names copied onto the
 * main lobby's entries, and the same patches each time.
 */
import type { Element, JsonObject } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import plugin, { mainLobbyExpander, mainLobbyPatches } from '../../src/index';
import { floorAreaPatches } from '../../src/lowering/game/mechanics/floor';
import { element } from '../pieces-support';
import {
  applyPatches,
  expanded,
  fixtureElements,
  gameOf,
  mainLobbyElement,
  padAreas,
} from './support';

const raw = (folders: readonly string[], extra = {}) => {
  const each = folders.map(fixtureElements);
  const games = each.map(gameOf);
  const lobby = mainLobbyElement(
    games.map((game) => game.id),
    extra,
  );
  return { elements: [...each.flat(), ...padAreas(folders.length), lobby], games, lobby };
};

const dataOf = (one: Element | undefined): JsonObject => (one?.data ?? {}) as JsonObject;
const byId = (elements: readonly Element[], id: string): Element | undefined =>
  elements.find((one) => one.id === id);

describe('mainLobbyExpander (B886)', () => {
  it("is the plugin's, after the floor's and the mines'", () => {
    expect((plugin.contributes.projectExpanders ?? []).map((one) => one.id)).toEqual([
      'msm.games.floor-area',
      'msm.games.mines-area',
      'msm.games.main-lobby',
      'msm.games.paper-area',
    ]);
    expect(mainLobbyExpander.kinds).toEqual(['msm:main_lobby', 'msm:game']);
  });

  it('writes behind on each listed game and copies their names', () => {
    const { elements, games, lobby } = raw(['spleef', 'tnt-run', 'sky-battles']);
    const out = expanded(elements);
    for (const game of games) expect(dataOf(byId(out, game.id)).behind).toBe(lobby.id);
    const entries = dataOf(byId(out, lobby.id)).games as JsonObject[];
    expect(entries.map((entry) => entry.name)).toEqual(games.map((game) => dataOf(game).name));
    // The patches point at the main lobby's list, where the edit was made.
    const behind = mainLobbyPatches(elements).filter((patch) => patch.path[0] === 'behind');
    expect(behind.map((patch) => patch.origin?.pointer)).toEqual([
      '/games/0/game',
      '/games/1/game',
      '/games/2/game',
    ]);
  });

  it('keeps a name the main lobby gives', () => {
    const { elements, lobby } = raw(['spleef', 'tnt-run']);
    const named = elements.map((one) =>
      one.id === lobby.id
        ? {
            ...one,
            data: {
              ...dataOf(one),
              games: (dataOf(one).games as JsonObject[]).map((entry, i) =>
                i === 0 ? { ...entry, name: 'Snowballs' } : entry,
              ),
            },
          }
        : one,
    );
    const entries = dataOf(byId(expanded(named), lobby.id)).games as JsonObject[];
    expect(entries[0]?.name).toBe('Snowballs');
  });

  it('takes behind away from a game no main lobby lists, keeping the floor corners', () => {
    const { elements, games } = raw(['spleef', 'tnt-run', 'sky-battles']);
    const [spleef, tntRun, sky] = games as [Element, Element, Element];
    const lobby = mainLobbyElement([tntRun.id, sky.id]);
    const stale = elements.map((one) => {
      if (one.kind === 'msm:main_lobby') return lobby;
      if (one.id !== spleef.id) return one;
      // The floor without its corners, so the floor's own expander has some to write.
      const mechanics = (dataOf(one).mechanics as JsonObject[]).map((mechanic) => {
        if (mechanic.type !== 'floor') return mechanic;
        const { from: _from, to: _to, ...rest } = mechanic;
        return rest;
      });
      return { ...one, data: { ...dataOf(one), mechanics, behind: 'night:old' } };
    });
    const patches = mainLobbyPatches(stale);
    const whole = patches.filter((patch) => patch.path.length === 0);
    expect(whole.map((patch) => patch.elementId)).toEqual([spleef.id]);
    const out = expanded(stale);
    const data = dataOf(byId(out, spleef.id));
    expect(data.behind).toBeUndefined();
    // The floor's corners are as its own expander writes them.
    const floored = dataOf(byId(applyPatches(stale, floorAreaPatches(stale)), spleef.id));
    const { behind: _behind, ...rest } = floored;
    expect(data).toEqual(rest);
    expect(floorAreaPatches(stale).some((patch) => patch.elementId === spleef.id)).toBe(true);
  });

  it("takes behind away from a game no main lobby lists, keeping the mines' corners", () => {
    const { elements, games } = raw(['spleef', 'tnt-run']);
    const [spleef, tntRun] = games as [Element, Element];
    const lobby = mainLobbyElement([tntRun.id]);
    const mineArea = element('msm:area', 'night:mines/a', { from: [4, 60, 4], to: [12, 70, 12] });
    // Spleef with a mine whose corners only the mines' own expander writes, behind a stale lobby.
    const stale = [
      ...elements.map((one) => {
        if (one.kind === 'msm:main_lobby') return lobby;
        if (one.id !== spleef.id) return one;
        const mechanics = [
          ...(dataOf(one).mechanics as JsonObject[]),
          { type: 'mines', mines: [{ area: 'night:mines/a', name: 'A' }] },
        ];
        return { ...one, data: { ...dataOf(one), mechanics, behind: 'night:old' } };
      }),
      mineArea,
    ];
    const whole = mainLobbyPatches(stale).filter((patch) => patch.path.length === 0);
    expect(whole.map((patch) => patch.elementId)).toEqual([spleef.id]);
    const data = (whole[0]?.value ?? {}) as JsonObject;
    expect(data.behind).toBeUndefined();
    const mines = (data.mechanics as JsonObject[]).find((one) => one.type === 'mines');
    const mine = ((mines?.mines ?? []) as JsonObject[])[0];
    expect(mine?.from).toEqual([4, 60, 4]);
    expect(mine?.to).toEqual([12, 70, 12]);
    expect(mine?.area).toBe('night:mines/a');
  });

  it('puts a game on two main lobbies behind the first', () => {
    const { elements, games } = raw(['spleef', 'tnt-run']);
    const second = {
      ...mainLobbyElement(games.map((game) => game.id)),
      id: 'night:other',
    } as Element;
    const out = expanded([...elements, second]);
    for (const game of games) expect(dataOf(byId(out, game.id)).behind).toBe('night:lobby');
  });

  it('writes nothing when behind is already right, and nothing without a main lobby', () => {
    const { elements } = raw(['spleef', 'tnt-run']);
    const once = expanded(elements);
    expect(mainLobbyPatches(once)).toEqual([]);
    const without = elements.filter((one) => one.kind !== 'msm:main_lobby');
    expect(mainLobbyPatches(without)).toEqual([]);
  });

  it('is pure and deterministic', () => {
    const { elements } = raw(['spleef', 'tnt-run', 'sky-battles']);
    const before = structuredClone(elements);
    const first = mainLobbyPatches(elements);
    expect(mainLobbyPatches(structuredClone(elements))).toEqual(first);
    expect(elements).toEqual(before);
    const result = mainLobbyExpander.expand({ elements } as never);
    expect(result).toEqual({ patches: first, problems: [] });
  });
});
