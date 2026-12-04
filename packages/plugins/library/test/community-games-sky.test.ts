/**
 * Batch 2's game types Sky battles, Survival games and UHC (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B746): listed as data pack starters with the catalogue's kind of game
 * and player counts, asking for a name (and Sky battles and Survival games for a size), each
 * building one `msm:game` with its kit, loot tables and (but UHC) arena of vanilla blocks and world
 * setup, whose places agree with the arena: every start spot on its island or pedestal, every
 * chest a chest of the arena; an example each with its starter's id; and the three cards follow
 * the pixel rules (`checkArtRules`) and equal their golden PNGs in
 * `fixtures/art/community-games-sky/` (`UPDATE_GOLDENS=1`). Validation and export with the real
 * plugins on both targets (zero problems) live in `packages/exporters/test/library.test.ts`, which
 * also pins the `examples/games/` mirror; the rounds played to a win are the app's round scripts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_GAMES_SKY_ART,
  COMMUNITY_GAMES_SKY_ART_IDS,
  communityGameSkyArtPixels,
  communityGameSkyArtPng,
} from '../src/art/recipes/community-games-sky';
import {
  FIELD_Y,
  SKY_BATTLES_SIZES,
  SKY_TOP_Y,
  SURVIVAL_GAMES_SIZES,
  skyBattlesArena,
  survivalGamesArena,
} from '../src/content/arenas-sky';
import { communityGamesSkyExamples } from '../src/examples/community-games-sky';
import {
  checkArtRules,
  DEFAULT_COLOUR,
  FLOW_EXAMPLE_IDS,
  libraryExamples,
  libraryStarters,
  type Rgb,
} from '../src/index';
import { skyBattlesBundle } from '../src/starters/games/sky-battles';
import { survivalGamesBundle } from '../src/starters/games/survival-games';
import { uhcBundle } from '../src/starters/games/uhc';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-sky');
const update = process.env.UPDATE_GOLDENS === '1';

type Build = (context: BundleContext) => ContentBundle;
type Pos = [number, number, number];

const TYPES: readonly [string, Build, string][] = [
  ['sky-battles', skyBattlesBundle, 'sky_battles'],
  ['survival-games', survivalGamesBundle, 'survival_games'],
  ['uhc', uhcBundle, 'uhc'],
];

const run = (
  build: Build,
  values: Record<string, Json> = {},
  bundle = builtInTargets[0] as (typeof builtInTargets)[number],
): ContentBundle =>
  build({ namespace: 'demo', projectName: 'Demo', target: bundle.target, values });

const ofKind = (bundle: ContentBundle, kind: string): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind === kind);
const only = (bundle: ContentBundle, kind: string): JsonObject => {
  const list = ofKind(bundle, kind);
  expect(list, kind).toHaveLength(1);
  return (list[0] as ContentBundleElement).data as JsonObject;
};
const find = (bundle: ContentBundle, id: string): JsonObject => {
  const found = bundle.elements.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no ${id}`);
  return found.data as JsonObject;
};
const mechanic = (game: JsonObject, type: string): JsonObject => {
  const found = (game.mechanics as JsonObject[]).find((entry) => entry.type === type);
  if (found === undefined) throw new Error(`no mechanic ${type}`);
  return found;
};

/** The block state name at a world position of a template placed with its corner at `corner`. */
function blockAt(template: JsonObject, corner: Pos, at: Pos): string | undefined {
  const palette = template.palette as string[];
  const blocks = template.blocks as [number, number, number, number][];
  const [x, y, z] = [at[0] - corner[0], at[1] - corner[1], at[2] - corner[2]];
  const cell = blocks.find(([bx, by, bz]) => bx === x && by === y && bz === z);
  return cell === undefined ? undefined : palette[cell[3]];
}

const STATE = /^minecraft:[a-z_]+(\[[a-z_]+=[a-z0-9_]+(,[a-z_]+=[a-z0-9_]+)*\])?$/;

describe('the game types of B746', () => {
  it('are listed in the catalogue order among the game types, as data pack starters', () => {
    const ids = libraryStarters.map((starter) => starter.id);
    const types = ids.slice(ids.indexOf('lifesteal'), ids.indexOf('skyblock'));
    expect(types.filter((id) => TYPES.some(([one]) => one === id))).toEqual([
      'sky-battles',
      'survival-games',
      'uhc',
    ]);
    const games = TYPES.map(([id]) => libraryStarters.find((starter) => starter.id === id));
    expect(games.map((starter) => [starter?.title, starter?.game])).toEqual([
      ['Sky battles', { category: 'battle', players: [2, 12] }],
      ['Survival games', { category: 'battle', players: [4, 24] }],
      ['UHC', { category: 'survival', players: [2, 50] }],
    ]);
    for (const starter of games) {
      // "Plays without mods": data pack layers only, nothing that needs the mod jar.
      expect(starter?.layers, starter?.id).toEqual(['datapack']);
      expect(starter?.supports, starter?.id).toBeUndefined();
      expect(starter?.creator, starter?.id).toBeUndefined();
    }
    expect(games.map((starter) => starter?.parameters?.map((parameter) => parameter.id))).toEqual([
      ['game_name', 'size'],
      ['game_name', 'size'],
      ['game_name'],
    ]);
  });

  it.each(TYPES)(
    '%s builds one game of its type, with unique ids, on both targets',
    (_id, build, type) => {
      for (const target of builtInTargets) {
        const bundle = run(build, {}, target);
        const ids = bundle.elements.map((entry) => entry.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(bundle.assets).toEqual([]);
        expect(only(bundle, 'msm:game').type).toBe(type);
        expect(ofKind(bundle, 'minecraft:pack_mcmeta')).toHaveLength(1);
        expect(ofKind(bundle, 'msm:world_setup')).toHaveLength(1);
        for (const entry of bundle.elements) {
          expect(entry.kind, entry.id).toMatch(
            /^(minecraft:(pack_mcmeta|structure_template|function|tag\/function|loot_table)|msm:(game|kit|world_setup))$/,
          );
        }
      }
    },
  );

  it('takes the game name for every id and the name players see', () => {
    for (const [, build] of TYPES) {
      const bundle = run(build, { game_name: 'Big Night' });
      expect(only(bundle, 'msm:game').name).toBe('Big Night');
      expect(ofKind(bundle, 'msm:game')[0]?.id).toBe('demo:big_night');
      for (const entry of bundle.elements) {
        if (entry.kind === 'minecraft:pack_mcmeta') continue;
        expect(entry.id, entry.id).toMatch(/^demo:(big_night(\/|$)|msm_games\/game\/big_night\/)/);
      }
    }
  });

  it('draws the arenas from vanilla blocks named by id, each start no wider than 48', () => {
    for (const size of SKY_BATTLES_SIZES) {
      const bundle = run(skyBattlesBundle, { size: size.value });
      for (const template of ofKind(bundle, 'minecraft:structure_template')) {
        for (const state of (template.data as JsonObject).palette as string[]) {
          expect(state).toMatch(STATE);
        }
        const [w, , d] = (template.data as JsonObject).size as Pos;
        expect(Math.max(w, d)).toBeLessThanOrEqual(48);
      }
    }
    for (const size of SURVIVAL_GAMES_SIZES) {
      const template = only(
        run(survivalGamesBundle, { size: size.value }),
        'minecraft:structure_template',
      );
      for (const state of template.palette as string[]) expect(state).toMatch(STATE);
      expect(template.size).toEqual([47, 6, 47]);
    }
  });

  it('gives the loot tables pools of items named by id, with counts in the library’s form', () => {
    for (const [, build] of TYPES.slice(0, 2)) {
      for (const table of ofKind(run(build), 'minecraft:loot_table')) {
        const data = table.data as JsonObject;
        expect(data.type).toBe('minecraft:chest');
        for (const pool of data.pools as JsonObject[]) {
          for (const entry of pool.entries as JsonObject[]) {
            expect(entry.type).toBe('minecraft:item');
            expect(entry.name).toMatch(/^minecraft:[a-z_]+$/);
            if (entry.modifier !== undefined) {
              expect((entry.modifier as JsonObject).type).toBe('minecraft:set_count');
            }
          }
        }
      }
    }
  });
});

describe('Sky battles', () => {
  it.each(SKY_BATTLES_SIZES.map((size) => [size.value, size.spots] as const))(
    'the %s arena has %i islands round the middle, each with its spot and chest',
    (value, count) => {
      const bundle = run(skyBattlesBundle, { size: value });
      const game = only(bundle, 'msm:game');
      expect(game.players).toEqual({ min: 2, max: count });
      const spots = mechanic(game, 'start_spots');
      expect(spots.per).toBe('player');
      const list = spots.spots as JsonObject[];
      expect(list).toHaveLength(count);
      const island = find(bundle, 'demo:sky_battles/island');
      const arena = skyBattlesArena(count);
      const chests = mechanic(game, 'loot_refill').chests as JsonObject[];
      expect(chests).toHaveLength(count + 4);
      for (const [k, spot] of list.entries()) {
        expect(spot.island).toBe('demo:sky_battles/island');
        const corner = spot.island_at as Pos;
        const at = spot.at as Pos;
        expect(at[1]).toBe(SKY_TOP_Y + 1);
        // The spot stands on its island's grass, with room above.
        expect(blockAt(island, corner, [at[0], at[1] - 1, at[2]])).toMatch(
          /^minecraft:grass_block/,
        );
        expect(blockAt(island, corner, at)).toBe('minecraft:air');
        // The island's chest is a chest of the template, filled from the island table.
        const chest = chests[k] as JsonObject;
        expect(chest.loot_table).toBe('demo:sky_battles/island_chest');
        expect(blockAt(island, corner, chest.at as Pos)).toMatch(/^minecraft:chest\[/);
        expect(arena.islands[k]?.chest).toEqual(chest.at);
      }
      // The islands do not overlap, and all lie within the border.
      const corners = list.map((spot) => spot.island_at as Pos);
      for (const [i, a] of corners.entries()) {
        for (const b of corners.slice(i + 1)) {
          expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]))).toBeGreaterThanOrEqual(5);
        }
      }
      const border = mechanic(game, 'border');
      for (const spot of list) {
        const at = spot.at as Pos;
        expect(Math.abs(at[0]) * 2).toBeLessThan(border.size as number);
        expect(Math.abs(at[2]) * 2).toBeLessThan(border.size as number);
      }
      // The middle's four chests are chests of the middle template.
      const middle = find(bundle, 'demo:sky_battles/middle');
      const setup = only(bundle, 'msm:world_setup');
      const middleCorner = (setup.start as JsonObject).at as Pos;
      for (const chest of chests.slice(count)) {
        expect(chest.loot_table).toBe('demo:sky_battles/middle_chest');
        expect(blockAt(middle, middleCorner, chest.at as Pos)).toMatch(/^minecraft:chest\[/);
      }
      // The lobby stands on the middle's grass.
      const lobby = (game.lobby as JsonObject).spawn as Pos;
      expect(blockAt(middle, middleCorner, [lobby[0], lobby[1] - 1, lobby[2]])).toMatch(
        /^minecraft:grass_block/,
      );
    },
  );

  it('refills at the start in a loaded arena, shrinks the border with damage, and clears between rounds', () => {
    const bundle = run(skyBattlesBundle, { size: 'small' });
    const game = only(bundle, 'msm:game');
    const refill = mechanic(game, 'loot_refill');
    expect(refill.keep_loaded).toBe(true);
    expect(refill.every_seconds).toBeUndefined();
    expect(mechanic(game, 'border')).toEqual({
      type: 'border',
      size: 38,
      centre: [0, 0],
      shrink: { to: 12, seconds: 120, after_seconds: 120 },
      damage: { amount: 1, buffer: 0 },
      warning: { distance: 3, seconds: 10 },
    });
    expect(mechanic(game, 'elimination')).toMatchObject({ lives: 1, out: 'spectate' });
    expect(mechanic(game, 'fall_out')).toEqual({ type: 'fall_out', below_y: 80, action: 'die' });
    expect(game.round).toMatchObject({ start: 'enough_players', after: 'lobby' });
    expect(find(bundle, 'demo:msm_games/game/sky_battles/lobby')).toEqual({
      values: ['demo:sky_battles/rebuild'],
    });
    const rebuild = find(bundle, 'demo:sky_battles/rebuild').lines as string[];
    expect(rebuild.slice(1, 3)).toEqual([
      'fill -17 98 -17 17 108 17 minecraft:air',
      'place template demo:sky_battles/middle -5 98 -5',
    ]);
    // One fill: at most 32,768 blocks, for the largest arena too.
    const large = skyBattlesArena(12);
    const volume =
      (large.clearTo[0] - large.clearFrom[0] + 1) *
      (large.clearTo[1] - large.clearFrom[1] + 1) *
      (large.clearTo[2] - large.clearFrom[2] + 1);
    expect(volume).toBeLessThanOrEqual(32_768);
  });
});

describe('Survival games', () => {
  it.each(SURVIVAL_GAMES_SIZES.map((size) => [size.value, size.spots] as const))(
    'the %s field has %i pedestals round a centre of chests',
    (value, count) => {
      const bundle = run(survivalGamesBundle, { size: value });
      const game = only(bundle, 'msm:game');
      expect(game.players).toEqual({ min: 2, max: count });
      const template = only(bundle, 'minecraft:structure_template');
      const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
      const spots = (mechanic(game, 'start_spots').spots as JsonObject[]).map(
        (spot) => spot.at as Pos,
      );
      expect(spots).toHaveLength(count);
      expect(new Set(spots.map((at) => at.join(','))).size).toBe(count);
      for (const at of spots) {
        expect(at[1]).toBe(FIELD_Y + 1);
        expect(blockAt(template, corner, [at[0], at[1] - 1, at[2]])).toBe(
          'minecraft:polished_andesite',
        );
        expect(blockAt(template, corner, at)).toBe('minecraft:air');
      }
      const chests = mechanic(game, 'loot_refill').chests as JsonObject[];
      expect(chests).toHaveLength(12);
      for (const chest of chests) {
        expect(blockAt(template, corner, chest.at as Pos)).toMatch(/^minecraft:chest\[/);
      }
      expect(
        chests
          .slice(0, 8)
          .every((chest) => chest.loot_table === 'demo:survival_games/centre_chest'),
      ).toBe(true);
      expect(
        chests.slice(8).every((chest) => chest.loot_table === 'demo:survival_games/field_chest'),
      ).toBe(true);
      const lobby = (game.lobby as JsonObject).spawn as Pos;
      expect(blockAt(template, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
        'minecraft:stone_bricks',
      );
      expect(survivalGamesArena(count).spots).toEqual(spots);
    },
  );

  it('has the safe start, the refills on a timer and a closing border with damage', () => {
    const game = only(run(survivalGamesBundle), 'msm:game');
    expect(mechanic(game, 'grace')).toEqual({ type: 'grace', seconds: 30 });
    expect(mechanic(game, 'loot_refill')).toMatchObject({ every_seconds: 120, keep_loaded: true });
    expect(mechanic(game, 'border')).toEqual({
      type: 'border',
      size: 46,
      centre: [0, 0],
      shrink: { to: 10, seconds: 180, after_seconds: 120 },
      damage: { amount: 1, buffer: 1 },
      warning: { distance: 4, seconds: 10 },
    });
  });
});

describe('UHC', () => {
  it('turns healing off with health under names, golden apples in the kit and a large border', () => {
    const bundle = run(uhcBundle);
    const game = only(bundle, 'msm:game');
    expect(mechanic(game, 'healing')).toEqual({
      type: 'healing',
      natural: false,
      under_names: true,
      in_list: true,
    });
    expect(only(bundle, 'msm:kit').items).toEqual([{ item: 'minecraft:golden_apple', count: 2 }]);
    expect(mechanic(game, 'border')).toMatchObject({
      size: 1000,
      shrink: { to: 50, seconds: 3000, after_seconds: 600 },
    });
    expect(game.lobby).toBeUndefined();
    expect(ofKind(bundle, 'minecraft:structure_template')).toEqual([]);
    expect(only(bundle, 'msm:world_setup').game_mode).toBe('survival');
  });
});

describe('the examples of B746', () => {
  it('are one per type, with the starter ids, in the gallery and named in the flow examples', () => {
    expect(communityGamesSkyExamples.map((example) => example.id)).toEqual(TYPES.map(([id]) => id));
    for (const example of communityGamesSkyExamples) {
      expect(FLOW_EXAMPLE_IDS[example.id]).toBe(example.id);
      expect(libraryExamples).toContain(example);
      expect(example.kind).toBe('msm:game');
      const bundle = example.build({
        namespace: 'demo',
        projectName: 'Demo',
        target: (builtInTargets[0] as (typeof builtInTargets)[number]).target,
        values: {},
      }) as ContentBundle;
      expect(ofKind(bundle, 'minecraft:pack_mcmeta')).toEqual([]);
      expect(ofKind(bundle, 'msm:game')).toHaveLength(1);
    }
  });
});

describe('the cards of B746', () => {
  const GOLD: Rgb = [232, 176, 40];
  const SKY: Rgb = [90, 150, 220];
  const RED: Rgb = [196, 40, 40];
  const NIGHT: Rgb = [40, 40, 90];

  it('are the three cards', () => {
    expect(COMMUNITY_GAMES_SKY_ART.map((info) => info.id)).toEqual([
      ...COMMUNITY_GAMES_SKY_ART_IDS,
    ]);
    expect(COMMUNITY_GAMES_SKY_ART_IDS).toEqual([
      'card_sky_battles',
      'card_survival_games',
      'card_uhc',
    ]);
  });

  it('follow the pixel rules as items at their own and other colours, seeds and details', () => {
    for (const info of COMMUNITY_GAMES_SKY_ART) {
      // `checkArtRules` reads the id only for the portal's see-through levels.
      const rules = { ...info, id: 'gem' as const };
      for (const colour of [undefined, DEFAULT_COLOUR, GOLD, SKY, RED, NIGHT]) {
        for (const seed of [0, 1, 7]) {
          for (const detail of ['smooth', 'normal', 'rough'] as const) {
            const pixels = communityGameSkyArtPixels(info.id, { colour, seed, detail });
            expect(checkArtRules(pixels, rules), `${info.id} ${colour} ${seed} ${detail}`).toEqual(
              [],
            );
          }
        }
      }
    }
  });

  it('are the same bytes for the same look and change with the seed and the colour', () => {
    for (const info of COMMUNITY_GAMES_SKY_ART) {
      const once = communityGameSkyArtPng(info.id, { seed: 2 });
      expect(
        Buffer.from(communityGameSkyArtPng(info.id, { seed: 2 })).equals(Buffer.from(once)),
      ).toBe(true);
      expect(communityGameSkyArtPixels(info.id, { colour: SKY }).data).not.toEqual(
        communityGameSkyArtPixels(info.id, { colour: GOLD }).data,
      );
    }
  });

  it.each(COMMUNITY_GAMES_SKY_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameSkyArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
