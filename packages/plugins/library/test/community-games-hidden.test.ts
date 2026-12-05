/**
 * Batch 2's game types Hide and seek and Build battle (ADR 0132; plan `docs/PLAN-game-studio.md`
 * B748): listed as data pack starters with the catalogue's kind of game and player counts, asking
 * for a name, each building one `msm:game` with its arena of vanilla blocks and world setup, whose
 * places agree with the arena: the lobby on the arena's floor, the disguise the hedges' block, the
 * plots clear of the lobby and of each other; an example each with its starter's id; and the two
 * cards follow the pixel rules (`checkArtRules`) and equal their golden PNGs in
 * `fixtures/art/community-games-hidden/` (`UPDATE_GOLDENS=1`). Validation and export with the real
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
  COMMUNITY_GAMES_HIDDEN_ART_IDS,
  communityGameHiddenArtPng,
} from '../src/art/recipes/community-games-hidden';
import {
  BUILD_FLOOR_Y,
  buildBattleArena,
  HEDGE,
  HIDE_GREEN_Y,
  hideAndSeekArena,
} from '../src/content/arenas-hidden';
import { BUILD_BATTLE_THEMES, buildBattleBundle } from '../src/starters/games/build-battle';
import { hideAndSeekBundle } from '../src/starters/games/hide-and-seek';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-hidden');
const update = process.env.UPDATE_GOLDENS === '1';

type Build = (context: BundleContext) => ContentBundle;
type Pos = [number, number, number];

const TYPES: readonly [string, Build, string][] = [
  ['hide-and-seek', hideAndSeekBundle, 'hide_and_seek'],
  ['build-battle', buildBattleBundle, 'build_battle'],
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

describe('the game types of B748', () => {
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
        expect(ofKind(bundle, 'minecraft:structure_template')).toHaveLength(1);
        for (const entry of bundle.elements) {
          expect(entry.kind, entry.id).toMatch(
            /^(minecraft:(pack_mcmeta|structure_template)|msm:(game|kit|team|objective|world_setup))$/,
          );
        }
      }
    },
  );
});

describe('Hide and seek', () => {
  it('seeks with one player and a bow, hides the rest with their names off', () => {
    const bundle = run(hideAndSeekBundle);
    const game = only(bundle, 'msm:game');
    expect(game.players).toEqual({ min: 3, max: 20 });
    expect(game.roles).toEqual([
      {
        id: 'seeker',
        name: 'Seekers',
        count: 1,
        team: 'demo:hide_and_seek/seekers',
        kit: 'demo:hide_and_seek/seeker_kit',
      },
      { id: 'hider', name: 'Hiders', count: 'rest', team: 'demo:hide_and_seek/hiders' },
    ]);
    expect(game.round).toMatchObject({
      start: 'enough_players',
      length: 240,
      win: [{ type: 'timer_ends', winner: 'role', role: 'hider' }],
      after: 'lobby',
    });
    expect(find(bundle, 'demo:hide_and_seek/hiders')).toMatchObject({
      name_tags: 'never',
      see_invisible_friends: true,
    });
    expect(only(bundle, 'msm:kit').items).toEqual([
      { item: 'minecraft:bow', count: 1 },
      { item: 'minecraft:arrow', count: 16 },
    ]);
    expect(mechanic(game, 'head_start')).toEqual({
      type: 'head_start',
      held: 'seeker',
      seconds: 30,
      blind: true,
    });
  });

  it('disguises the hiders as the hedges’ leaves, found every way, found hiders seeking', () => {
    const bundle = run(hideAndSeekBundle);
    const disguise = mechanic(only(bundle, 'msm:game'), 'disguise');
    expect(disguise).toEqual({
      type: 'disguise',
      role: 'hider',
      as: 'block',
      block: 'minecraft:oak_leaves',
      block_state: { persistent: 'true' },
      found_by: ['hit', 'use', 'arrow', 'body_hit'],
      when_found: 'seeker',
      seeker_role: 'seeker',
    });
    // The hedges are the disguise's block with its state, so a hider can stand in one.
    expect(HEDGE.startsWith(`${disguise.block}[`)).toBe(true);
    expect(HEDGE).toContain('persistent=true');
    const template = only(bundle, 'minecraft:structure_template');
    expect(template.palette as string[]).toContain(HEDGE);
    const arena = hideAndSeekArena();
    for (const bush of arena.bushes) {
      expect(blockAt(template, arena.corner, bush)).toBe(HEDGE);
    }
    for (const door of arena.doors) {
      expect(blockAt(template, arena.corner, door) ?? 'minecraft:air').toBe('minecraft:air');
      expect(door[1]).toBe(HIDE_GREEN_Y + 1);
    }
    expect(arena.lobby[1]).toBe(HIDE_GREEN_Y + 1);
  });
});

describe('Build battle', () => {
  it('lays sixteen plots clear of the lobby and of each other, with a points objective', () => {
    const bundle = run(buildBattleBundle);
    const game = only(bundle, 'msm:game');
    expect(game.players).toEqual({ min: 2, max: 16 });
    const plots = mechanic(game, 'plots');
    expect(plots).toMatchObject({
      size: 16,
      height: 24,
      count: 16,
      per_row: 4,
      gap: 3,
      rewall_seconds: 5,
      move_back: true,
      reset_between_rounds: true,
    });
    const origin = plots.origin as Pos;
    expect(origin[1]).toBe(BUILD_FLOOR_Y);
    const arena = buildBattleArena();
    const [w, , d] = arena.size;
    // The plots' walls start south of the lobby's railing.
    expect(origin[2] - 1).toBeGreaterThan(arena.corner[2] + d - 1);
    // The grid is centred on the lobby, east to west.
    const across = 4 * (16 + 2 + 3) - 3;
    expect(origin[0] - 1 + across / 2).toBeCloseTo(arena.corner[0] + w / 2, 0);
    expect(only(bundle, 'msm:objective')).toEqual({
      criterion: 'dummy',
      name: 'Points',
      display: 'sidebar',
      render: 'integer',
    });
    expect(game.round).toMatchObject({
      length: 300,
      win: [{ type: 'most_points', objective: 'demo:build_battle/points', by: 'players' }],
    });
  });

  it('picks from twelve weighted themes and votes 1 to 5 on each plot, own left out', () => {
    const game = only(run(buildBattleBundle), 'msm:game');
    const themes = mechanic(game, 'themes');
    expect(themes.themes).toEqual(BUILD_BATTLE_THEMES);
    expect(BUILD_BATTLE_THEMES).toHaveLength(12);
    expect(new Set(BUILD_BATTLE_THEMES.map((theme) => theme.name)).size).toBe(12);
    expect(themes.show_title).toBe(true);
    expect(mechanic(game, 'voting')).toEqual({
      type: 'voting',
      highest: 5,
      seconds_per_plot: 20,
      skip_own: true,
    });
  });
});

describe('the cards of B748', () => {
  it.each(COMMUNITY_GAMES_HIDDEN_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameHiddenArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
