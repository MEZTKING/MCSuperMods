/**
 * The Game and map Studio's first four game types (ADR 0132; plan `docs/PLAN-game-studio.md`
 * B733): Lifesteal, Manhunt, Bed Wars-style and Spleef are listed as data pack starters with the
 * catalogue's kind of game and player counts, ask for a name (and Spleef and Bed Wars-style for a
 * size), and build one `msm:game` with its teams, areas, kits, arena of vanilla blocks and world
 * setup, whose places agree with the arena; each has an example with its starter's id; and the
 * pictures of the four types follow the pixel rules (`checkArtRules`) and equal their golden PNGs
 * in `fixtures/art/community-games/` (`UPDATE_GOLDENS=1`). Validation and export with the real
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
import { ISLANDS_TOP_Y, SPLEEF_FLOOR_Y } from '../src/content/arenas';
import { COMMUNITY_GAME_ART_IDS, communityGameArtPng } from '../src/index';
import { bedWarsBundle } from '../src/starters/games/bed-wars';
import { lifestealBundle } from '../src/starters/games/lifesteal';
import { manhuntBundle } from '../src/starters/games/manhunt';
import { spleefBundle } from '../src/starters/games/spleef';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games');
const update = process.env.UPDATE_GOLDENS === '1';

type Build = (context: BundleContext) => ContentBundle;

const TYPES: readonly [string, Build, string][] = [
  ['lifesteal', lifestealBundle, 'lifesteal'],
  ['manhunt', manhuntBundle, 'manhunt'],
  ['bed-wars', bedWarsBundle, 'bed_wars'],
  ['spleef', spleefBundle, 'spleef'],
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
type Pos = [number, number, number];

/** The block state name at a world position of a template placed with its corner at `corner`. */
function blockAt(template: JsonObject, corner: Pos, at: Pos): string | undefined {
  const palette = template.palette as string[];
  const blocks = template.blocks as [number, number, number, number][];
  const [x, y, z] = [at[0] - corner[0], at[1] - corner[1], at[2] - corner[2]];
  const cell = blocks.find(([bx, by, bz]) => bx === x && by === y && bz === z);
  return cell === undefined ? undefined : palette[cell[3]];
}

describe('the game types (B733)', () => {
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
        // No kind of the mod: every element lowers to data pack files.
        for (const entry of bundle.elements) {
          expect(entry.kind, entry.id).toMatch(
            /^(minecraft:(pack_mcmeta|structure_template|function|tag\/function)|msm:(game|kit|team|area|world_setup))$/,
          );
        }
      }
    },
  );
});

describe('Lifesteal', () => {
  it('has the mock-up hearts, rounds to a winner and a border', () => {
    const game = only(run(lifestealBundle), 'msm:game');
    expect(game.round).toEqual({
      kind: 'rounds',
      start: 'enough_players',
      countdown: 10,
      win: [{ type: 'last_standing', by: 'players' }],
      after: 'next_round',
    });
    const hearts = mechanic(game, 'hearts');
    expect([hearts.start, hearts.most, hearts.per_kill, hearts.at_zero, hearts.withdraw]).toEqual([
      10,
      20,
      1,
      'spectate',
      true,
    ]);
    expect((hearts.heart_item as JsonObject).name).toBe('Heart');
    expect(((hearts.revive as JsonObject).item as JsonObject).name).toBe('Revive beacon');
    expect((hearts.heart_item as JsonObject).recipe).toEqual({
      pattern: ['DND', 'NTN', 'DND'],
      key: {
        D: 'minecraft:diamond_block',
        N: 'minecraft:netherite_scrap',
        T: 'minecraft:totem_of_undying',
      },
    });
    // The Game Studio's Hearts section's own revive item (B732).
    expect(hearts.revive).toEqual({
      item: { item: 'minecraft:beacon', name: 'Revive beacon' },
      hearts: 3,
    });
    expect(mechanic(game, 'border')).toEqual({ type: 'border', size: 5000 });
    expect(only(run(lifestealBundle), 'msm:world_setup').game_mode).toBe('survival');
  });
});

describe('Manhunt', () => {
  it('deals one runner and the rest hunters on two teams, with a tracker and a head start', () => {
    const bundle = run(manhuntBundle);
    const game = only(bundle, 'msm:game');
    expect(game.roles).toEqual([
      { id: 'runner', name: 'Runner', count: 1, team: 'demo:manhunt/runner' },
      { id: 'hunter', name: 'Hunters', count: 'rest', team: 'demo:manhunt/hunters' },
    ]);
    expect(ofKind(bundle, 'msm:team').map((entry) => entry.id)).toEqual([
      'demo:manhunt/runner',
      'demo:manhunt/hunters',
    ]);
    expect(mechanic(game, 'tracker')).toMatchObject({ holder: 'hunter', target: 'runner' });
    expect(mechanic(game, 'head_start')).toMatchObject({ held: 'hunter', seconds: 30 });
    expect((game.round as JsonObject).start).toBe('command');
    // The welcome names the start function the game writes.
    const welcome = (only(bundle, 'msm:world_setup').new_player as JsonObject).message;
    expect(welcome).toContain('/function demo:msm_games/game/manhunt/start');
  });
});

describe('Bed Wars-style', () => {
  it.each([2, 3, 4])(
    'builds %i islands with a team, a bed, a spawn, generators and a trader each',
    (count) => {
      const bundle = run(bedWarsBundle, { teams: String(count) });
      const game = only(bundle, 'msm:game');
      const teams = ofKind(bundle, 'msm:team').map((entry) => entry.id);
      expect(teams).toEqual(
        ['red', 'blue', 'green', 'yellow'].slice(0, count).map((word) => `demo:bed_wars/${word}`),
      );
      expect(game.players).toEqual({ min: 2, max: count * 4 });
      const base = mechanic(game, 'team_base');
      const bases = base.bases as JsonObject[];
      expect(bases.map((entry) => entry.team)).toEqual(teams);
      const template = only(bundle, 'minecraft:structure_template');
      const setup = only(bundle, 'msm:world_setup');
      const corner = (setup.start as JsonObject).at as Pos;
      expect((setup.start as JsonObject).structure).toBe('demo:bed_wars/arena');
      for (const [j, entry] of bases.entries()) {
        const colour = ['red', 'blue', 'green', 'yellow'][j];
        const bed = entry.bed as Pos;
        const spawn = entry.spawn as Pos;
        expect(bed[1]).toBe(ISLANDS_TOP_Y + 1);
        expect(blockAt(template, corner, bed)).toMatch(
          new RegExp(`^minecraft:${colour}_bed\\[.*part=foot`),
        );
        // The spawn stands on the team's island, with room above.
        expect(blockAt(template, corner, [spawn[0], spawn[1] - 1, spawn[2]])).toBe(
          `minecraft:${colour}_concrete`,
        );
        expect(blockAt(template, corner, spawn) ?? 'minecraft:air').toBe('minecraft:air');
      }
      const generators = mechanic(game, 'generators').generators as JsonObject[];
      expect(generators).toHaveLength(count * 2 + 3);
      for (const generator of generators) {
        const at = generator.at as Pos;
        // Each generator stands on its block in the island's top.
        expect(blockAt(template, corner, [at[0], at[1] - 1, at[2]])).toMatch(
          /^minecraft:(iron|gold|diamond|emerald)_block$/,
        );
      }
      const shops = mechanic(game, 'shop').shops as JsonObject[];
      expect(shops).toHaveLength(count);
      for (const [j, shop] of shops.entries()) {
        const at = shop.at as Pos;
        expect(shop.way).toBe('trader');
        expect(blockAt(template, corner, [at[0], at[1] - 1, at[2]])).toMatch(/_concrete$/);
        const [first] = shop.offers as JsonObject[];
        expect((first?.gives as JsonObject | undefined)?.item).toBe(
          `minecraft:${['red', 'blue', 'green', 'yellow'][j]}_wool`,
        );
      }
      expect(mechanic(game, 'kit_on')).toEqual({
        type: 'kit_on',
        start: 'demo:bed_wars/starter_kit',
        respawn: 'demo:bed_wars/starter_kit',
      });
      expect(mechanic(game, 'fall_out')).toEqual({ type: 'fall_out', below_y: 80, action: 'die' });
      expect(game.lobby).toEqual({ spawn: [0, ISLANDS_TOP_Y + 1, 0], teams: 'auto' });
      // The lobby is on the middle island.
      expect(blockAt(template, corner, [0, ISLANDS_TOP_Y, 0])).toBe('minecraft:smooth_stone');
    },
  );

  it('sends the teams to their islands and places the islands again for every round', () => {
    const bundle = run(bedWarsBundle, { teams: '2' });
    expect(find(bundle, 'demo:msm_games/game/bed_wars/started')).toEqual({
      values: ['demo:bed_wars/to_bases'],
    });
    expect(find(bundle, 'demo:msm_games/game/bed_wars/lobby')).toEqual({
      values: ['demo:bed_wars/rebuild'],
    });
    expect(find(bundle, 'demo:bed_wars/to_bases').lines).toEqual([
      "# Sends each team of a round of Bed Wars to its island (the game's started hook).",
      'tp @a[tag=demo.game.bed_wars.in,team=demo.bed_wars.red] 18.5 101 0.5',
      'tp @a[tag=demo.game.bed_wars.in,team=demo.bed_wars.blue] -17.5 101 0.5',
    ]);
    const rebuild = find(bundle, 'demo:bed_wars/rebuild').lines as string[];
    expect(rebuild.slice(1, 3)).toEqual([
      'fill -23 98 -23 23 109 23 minecraft:air',
      'place template demo:bed_wars/arena -23 98 -23',
    ]);
    // One fill (at most 32,768 blocks), and a start the world setup places whole (48 by 48).
    expect(47 * 12 * 47).toBeLessThanOrEqual(32_768);
    const template = only(bundle, 'minecraft:structure_template');
    expect(template.size).toEqual([47, 4, 47]);
  });
});

describe('Spleef', () => {
  it.each([
    ['small', 16],
    ['medium', 24],
    ['large', 32],
  ])(
    'builds the %s floor over a pit, with the area, the lobby and the fall agreeing',
    (size, side) => {
      const bundle = run(spleefBundle, { size });
      const game = only(bundle, 'msm:game');
      const area = only(bundle, 'msm:area');
      const from = area.from as Pos;
      const to = area.to as Pos;
      expect([to[0] - from[0] + 1, to[2] - from[2] + 1, from[1], to[1]]).toEqual([
        side,
        side,
        SPLEEF_FLOOR_Y,
        SPLEEF_FLOOR_Y,
      ]);
      const template = only(bundle, 'minecraft:structure_template');
      const setup = only(bundle, 'msm:world_setup');
      const corner = (setup.start as JsonObject).at as Pos;
      for (const at of [from, to])
        expect(blockAt(template, corner, at)).toBe('minecraft:snow_block');
      // The pit under the floor: air, then water at the bottom.
      expect(blockAt(template, corner, [from[0], from[1] - 1, from[2]])).toBe('minecraft:air');
      expect(blockAt(template, corner, [from[0], from[1] - 4, from[2]])).toBe(
        'minecraft:water[level=0]',
      );
      const floor = mechanic(game, 'floor');
      expect(floor).toEqual({
        type: 'floor',
        area: 'demo:spleef/floor',
        block: 'minecraft:snow_block',
        tool: 'minecraft:diamond_shovel',
        drops: false,
        from,
        to,
      });
      const fall = mechanic(game, 'fall_out');
      expect(fall.below_y).toBeLessThan(SPLEEF_FLOOR_Y);
      expect(fall.below_y).toBeGreaterThan(SPLEEF_FLOOR_Y - 4);
      // The lobby stands on the balcony, above the wall tops.
      const lobby = (game.lobby as JsonObject).spawn as Pos;
      expect(blockAt(template, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
        'minecraft:polished_andesite',
      );
      expect(lobby[1]).toBeGreaterThan(SPLEEF_FLOOR_Y + 2);
      // Players are spread over the floor when the round starts.
      const spread = find(bundle, 'demo:spleef/onto_floor').lines as string[];
      expect(spread[1]).toMatch(
        /^spreadplayers -?\d+ -?\d+ 3 \d+ under 102 false @a\[tag=demo\.game\.spleef\.in\]$/,
      );
      expect(find(bundle, 'demo:msm_games/game/spleef/started')).toEqual({
        values: ['demo:spleef/onto_floor'],
      });
    },
  );
});

describe('the game type pictures (B733)', () => {
  it.each(COMMUNITY_GAME_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
