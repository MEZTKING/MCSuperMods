/**
 * Skyblock and One block as game types (ADR 0132; plan `docs/PLAN-game-studio.md` B887, E6): both
 * flows keep every question and everything they made, and add one endless `msm:game` (started
 * when the world starts, no lobby, no win, no mechanic by default) that gives the mod a Game tab;
 * the catalogue reads the kind of game and the players from the starters' `game` field; and
 * Skyblock's **Every player gets an island of their own** gives the game the `own_islands`
 * mechanic with the flow's island and leaves the shared start island out of the world setup.
 * Validation and export with the real plugins on both targets live in
 * `packages/exporters/test/library.test.ts`, which also pins the `examples/` mirror.
 */
import type { ContentBundle, ContentBundleElement, Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';
import { GAME_TYPE_KINDS } from '../src/starters/games/common';
import { ONE_BLOCK_GAME_LISTED, oneBlockBundle } from '../src/starters/one-block';
import {
  GAME_KINDS,
  OWN_ISLAND_COLUMNS,
  OWN_ISLAND_STEP,
  SKY_START_AT,
  SKYBLOCK_GAME_LISTED,
  SKYBLOCK_PARAMETERS,
  skyblockBundle,
} from '../src/starters/skyblock';

type Build = typeof skyblockBundle;

const run = (
  build: Build,
  values: Record<string, Json> = {},
  bundle = builtInTargets[0] as (typeof builtInTargets)[number],
): ContentBundle =>
  build({ namespace: 'demo', projectName: 'Demo', target: bundle.target, values });

const games = (bundle: ContentBundle): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind === GAME_TYPE_KINDS.game);
const gameData = (bundle: ContentBundle): JsonObject =>
  (games(bundle)[0]?.data ?? {}) as JsonObject;
const others = (bundle: ContentBundle): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind !== GAME_TYPE_KINDS.game);
const setupOf = (bundle: ContentBundle): JsonObject => {
  const found = bundle.elements.find((entry) => entry.kind === GAME_KINDS.worldSetup);
  if (found === undefined) throw new Error('no world setup');
  return found.data as JsonObject;
};

const ENDLESS = {
  kind: 'endless',
  start: 'world_start',
  countdown: 0,
  win: [],
  after: 'stay',
};

describe('Skyblock and One block as game types (B887)', () => {
  it('lists both as game types of the kind survival for 1 to 8 players', () => {
    expect(SKYBLOCK_GAME_LISTED).toBe(true);
    expect(ONE_BLOCK_GAME_LISTED).toBe(true);
    const starters = new Map(
      (plugin.contributes.projectStarters ?? []).map((starter) => [starter.id, starter]),
    );
    for (const id of ['skyblock', 'one-block']) {
      expect(starters.get(id)?.game, id).toEqual({ category: 'survival', players: [1, 8] });
    }
  });

  it.each([
    ['skyblock', skyblockBundle, 'demo:sky_survival/game', 'skyblock'],
    ['one-block', oneBlockBundle, 'demo:one_block/game', 'one_block'],
  ] as const)('%s adds one endless game with no lobby, win or mechanic', (_id, build, id, type) => {
    for (const bundle of builtInTargets) {
      const built = run(build, {}, bundle);
      const found = games(built);
      expect(found.map((entry) => entry.id)).toEqual([id]);
      const game = found[0]?.data as JsonObject;
      expect(game.type).toBe(type);
      expect(game.round).toEqual(ENDLESS);
      expect(game.mechanics).toEqual([]);
      expect(game.lobby).toBeUndefined();
      expect(game.players).toEqual({ min: 1, max: 8 });
      expect(found[0]?.notes ?? '').toMatch(/never ends/);
    }
  });

  it('keeps every question of both flows', () => {
    expect(SKYBLOCK_PARAMETERS.map((one) => one.id)).toContain('islands');
    const islands = SKYBLOCK_PARAMETERS.find((one) => one.id === 'islands');
    expect(islands?.default).toBe(false);
    expect(islands?.label).toBe('Every player gets an island of their own');
  });

  it('leaves the shared start island in place with the option off', () => {
    const built = run(skyblockBundle);
    expect(setupOf(built).start).toEqual({
      structure: 'demo:sky_survival/island',
      at: [...SKY_START_AT],
      spawn: [5, 3, 3],
    });
  });

  it('gives each player an island and leaves the shared start out with the option on', () => {
    for (const bundle of builtInTargets) {
      const off = run(skyblockBundle, {}, bundle);
      const on = run(skyblockBundle, { islands: true }, bundle);
      const game = gameData(on);
      expect(game.mechanics).toEqual([
        {
          type: 'own_islands',
          island: 'demo:sky_survival/island',
          per: 'player',
          origin: [...SKY_START_AT],
          step: OWN_ISLAND_STEP,
          columns: OWN_ISLAND_COLUMNS,
          spawn: [5, 3, 3],
          home: true,
        },
      ]);
      expect(game.round).toEqual(ENDLESS);
      expect(setupOf(on).start).toBeUndefined();
      // Everything else is the same element for element, the world setup but its start.
      const strip = (list: ContentBundleElement[]) =>
        list.map((entry) =>
          entry.kind === GAME_KINDS.worldSetup
            ? { id: entry.id, kind: entry.kind, data: { ...(entry.data as JsonObject), start: 0 } }
            : { id: entry.id, kind: entry.kind, data: entry.data },
        );
      expect(strip(others(on))).toEqual(strip(others(off)));
      expect(on.assets).toEqual(off.assets);
    }
  });

  it('adds no island each with my own building as the start', () => {
    const built = run(skyblockBundle, { islands: true, island: 'own' });
    expect(gameData(built).mechanics).toEqual([]);
  });

  it('keeps the magic block one shared block on a One block game', () => {
    const built = run(oneBlockBundle);
    expect(built.elements.filter((entry) => entry.kind === GAME_KINDS.oneBlock)).toHaveLength(1);
    expect(gameData(built).mechanics).toEqual([]);
  });
});
