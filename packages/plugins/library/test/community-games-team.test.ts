/**
 * Batch 3's team game types Capture the flag and King of the hill (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B884): listed as data pack starters with the catalogue's kind of game
 * and player counts, asking for a name (and Capture the flag for the number of teams), each
 * building one `msm:game` with its teams, areas, objective, kit, field of vanilla blocks and world
 * setup, whose places agree with the field: every flag a banner of its team's colour in its base,
 * every spawn on its base's concrete with room above, every bed sealed in bedrock, the hill on its
 * andesite; an example each with its starter's id; and the two cards follow the pixel rules
 * (`checkArtRules`) and equal their golden PNGs in `fixtures/art/community-games-team/`
 * (`UPDATE_GOLDENS=1`). The lowered lines and the play-throughs are the games plugin's
 * `batch3-team.test.ts` and the app's round scripts; validation and export with the real plugins
 * on both targets live in `packages/exporters/test/library.test.ts`.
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
  COMMUNITY_GAMES_TEAM_ART,
  COMMUNITY_GAMES_TEAM_ART_IDS,
  communityGameTeamArtPixels,
  communityGameTeamArtPng,
} from '../src/art/recipes/community-games-team';
import { flagArena, hillArena, TEAM_ARENA_TEAMS } from '../src/content/arenas-team';
import { communityGamesTeamExamples } from '../src/examples/community-games-team';
import {
  checkArtRules,
  DEFAULT_COLOUR,
  FLOW_EXAMPLE_IDS,
  libraryExamples,
  libraryStarters,
  type Rgb,
} from '../src/index';
import { captureTheFlagBundle } from '../src/starters/games/capture-the-flag';
import { kingOfTheHillBundle } from '../src/starters/games/king-of-the-hill';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-team');
const update = process.env.UPDATE_GOLDENS === '1';

type Build = (context: BundleContext) => ContentBundle;
type Pos = [number, number, number];

const TYPES: readonly [string, Build, string][] = [
  ['capture-the-flag', captureTheFlagBundle, 'capture_the_flag'],
  ['king-of-the-hill', kingOfTheHillBundle, 'king_of_the_hill'],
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

const inside = (at: Pos, from: Pos, to: Pos): boolean =>
  at.every((value, k) => value >= (from[k] as number) && value <= (to[k] as number));

const STATE = /^minecraft:[a-z_]+(\[[a-z_]+=[a-z0-9_]+(,[a-z_]+=[a-z0-9_]+)*\])?$/;

/** The template and its corner in a bundle. */
function field(bundle: ContentBundle): { template: JsonObject; corner: Pos } {
  const template = only(bundle, 'minecraft:structure_template');
  const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
  return { template, corner };
}

/** Checks each base: its spawn on its concrete with room, its bed sealed in bedrock. */
function basesAgree(bundle: ContentBundle): void {
  const { template, corner } = field(bundle);
  const game = only(bundle, 'msm:game');
  const bases = mechanic(game, 'team_base').bases as JsonObject[];
  for (const base of bases) {
    const team = find(bundle, base.team as string);
    const word = (base.team as string).split('_').pop() as string;
    const arenaTeam = TEAM_ARENA_TEAMS.find((one) =>
      (base.team as string).endsWith(`/${one.word}`),
    );
    expect(arenaTeam, word).toBeDefined();
    expect(team.colour).toBe(arenaTeam?.colour);
    const spawn = base.spawn as Pos;
    // The spawn pad: the bedrock over the bed's head, at the back of the base.
    expect(blockAt(template, corner, [spawn[0], spawn[1] - 1, spawn[2]])).toBe('minecraft:bedrock');
    expect(blockAt(template, corner, spawn)).toBeUndefined();
    expect(blockAt(template, corner, [spawn[0], spawn[1] + 1, spawn[2]])).toBeUndefined();
    // The bed: both halves, and nothing but bedrock and the other half round them.
    const foot = base.bed as Pos;
    expect(blockAt(template, corner, foot)).toMatch(/^minecraft:[a-z]+_bed\[.*part=foot/);
    const cells: Pos[] = [foot];
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const at: Pos = [foot[0] + dx, foot[1], foot[2] + dz];
      if (blockAt(template, corner, at)?.includes('part=head')) cells.push(at);
    }
    expect(cells).toHaveLength(2);
    for (const cell of cells) {
      for (const [dx, dy, dz] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ] as const) {
        const at: Pos = [cell[0] + dx, cell[1] + dy, cell[2] + dz];
        if (cells.some((one) => one.join() === at.join())) continue;
        expect(blockAt(template, corner, at), at.join()).toBe('minecraft:bedrock');
      }
    }
  }
}

describe('the game types of B884', () => {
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
            /^(minecraft:(pack_mcmeta|structure_template|function|tag\/function)|msm:(game|kit|team|area|objective|world_setup))$/,
          );
        }
      }
    },
  );

  it('are data pack starters of the team kind that ask for a name, and Capture the flag the teams', () => {
    const found = TYPES.map(([id]) => libraryStarters.find((starter) => starter.id === id));
    expect(found.map((starter) => [starter?.title, starter?.game])).toEqual([
      ['Capture the flag', { category: 'team', players: [4, 20] }],
      ['King of the hill', { category: 'team', players: [2, 20] }],
    ]);
    for (const starter of found) {
      // "Plays without mods": data pack layers only, nothing that needs the mod jar.
      expect(starter?.layers, starter?.id).toEqual(['datapack']);
      expect(starter?.supports, starter?.id).toBeUndefined();
    }
    expect(found.map((starter) => starter?.parameters?.map((one) => one.id))).toEqual([
      ['game_name', 'teams'],
      ['game_name'],
    ]);
  });

  it('take the game name for every id and the name players see', () => {
    for (const [, build] of TYPES) {
      const bundle = run(build, { game_name: 'Big Night' });
      expect(only(bundle, 'msm:game').name).toBe('Big Night');
      expect(ofKind(bundle, 'msm:game')[0]?.id).toBe('demo:big_night');
      for (const entry of bundle.elements) {
        if (entry.kind === 'minecraft:pack_mcmeta') continue;
        expect(entry.id, entry.id).toMatch(
          /^demo:(big_night(\/.*)?|msm_games\/game\/big_night\/.*)$/,
        );
      }
    }
  });

  it('draw the fields from vanilla blocks named by id, small enough to clear with one fill', () => {
    for (const bundle of [
      ...['2', '3', '4'].map((teams) => run(captureTheFlagBundle, { teams })),
      run(kingOfTheHillBundle),
    ]) {
      const template = only(bundle, 'minecraft:structure_template');
      for (const state of template.palette as string[]) expect(state).toMatch(STATE);
      const [w, h, d] = template.size as Pos;
      expect(Math.max(w, d)).toBeLessThanOrEqual(48);
      expect(w * h * d).toBeLessThanOrEqual(32_768);
    }
    for (const arena of [flagArena(4), hillArena()]) {
      const volume = arena.clearTo
        .map((to, k) => to - (arena.clearFrom[k] as number) + 1)
        .reduce((a, b) => a * b, 1);
      expect(volume).toBeLessThanOrEqual(32_768);
    }
  });
});

describe('Capture the flag', () => {
  it.each([2, 3, 4])('the field for %i teams has a base, a flag and a sealed bed each', (count) => {
    const bundle = run(captureTheFlagBundle, { teams: String(count) });
    const game = only(bundle, 'msm:game');
    expect(game.players).toEqual({ min: 2, max: count * 5 });
    const flag = mechanic(game, 'flag');
    const flags = flag.flags as JsonObject[];
    expect(flags).toHaveLength(count);
    expect(ofKind(bundle, 'msm:team')).toHaveLength(count);
    const { template, corner } = field(bundle);
    for (const one of flags) {
      const at = one.at as Pos;
      const word = (one.team as string).split('/').pop() as string;
      const team = TEAM_ARENA_TEAMS.find((entry) => entry.word === word);
      // The banner stands at the flag's place, the dye its team's, on its base's concrete.
      expect(blockAt(template, corner, at)).toBe(`minecraft:${team?.dye}_banner[rotation=0]`);
      expect(blockAt(template, corner, [at[0], at[1] - 1, at[2]])).toBe(
        `minecraft:${team?.dye}_concrete`,
      );
      const base = find(bundle, one.base as string);
      expect(inside(at, base.from as Pos, base.to as Pos)).toBe(true);
    }
    // The bases do not overlap.
    const boxes = flags.map((one) => find(bundle, one.base as string));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart =
          (a.to as Pos)[0] < (b.from as Pos)[0] ||
          (b.to as Pos)[0] < (a.from as Pos)[0] ||
          (a.to as Pos)[2] < (b.from as Pos)[2] ||
          (b.to as Pos)[2] < (a.from as Pos)[2];
        expect(apart).toBe(true);
      }
    }
    basesAgree(bundle);
    expect(game.round).toMatchObject({
      start: 'enough_players',
      after: 'lobby',
      win: [
        {
          type: 'score_target',
          objective: 'demo:capture_the_flag/captures',
          target: 3,
          by: 'teams',
        },
      ],
    });
    expect(flag).toMatchObject({
      worn: true,
      glows: true,
      home_after_seconds: 15,
      teammate_returns: true,
      needs_own_flag_home: true,
      captures: 'demo:capture_the_flag/captures',
    });
  });

  it('sends each team to its base, places the field again in the lobby, and kills a fall', () => {
    const bundle = run(captureTheFlagBundle);
    const game = only(bundle, 'msm:game');
    expect(mechanic(game, 'fall_out')).toEqual({ type: 'fall_out', below_y: 90, action: 'die' });
    expect(find(bundle, 'demo:msm_games/game/capture_the_flag/started')).toEqual({
      values: ['demo:capture_the_flag/to_bases'],
    });
    expect(find(bundle, 'demo:msm_games/game/capture_the_flag/lobby')).toEqual({
      values: ['demo:capture_the_flag/rebuild'],
    });
    expect((find(bundle, 'demo:capture_the_flag/rebuild').lines as string[]).slice(1, 3)).toEqual([
      'fill -20 98 -20 20 105 20 minecraft:air',
      'place template demo:capture_the_flag/field -20 98 -20',
    ]);
    // The lobby stands on the middle's grass.
    const { template, corner } = field(bundle);
    const lobby = (game.lobby as JsonObject).spawn as Pos;
    expect(blockAt(template, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toMatch(
      /^minecraft:grass_block/,
    );
  });
});

describe('King of the hill', () => {
  it('has one hill on its andesite, two sealed bases and the points to 100', () => {
    const bundle = run(kingOfTheHillBundle);
    const game = only(bundle, 'msm:game');
    const hill = mechanic(game, 'hill');
    expect(hill).toEqual({
      type: 'hill',
      hills: ['demo:king_of_the_hill/hill'],
      points: 'demo:king_of_the_hill/points',
      points_per_second: 1,
      contested: 'nobody',
      by: 'teams',
    });
    const area = find(bundle, 'demo:king_of_the_hill/hill');
    const { template, corner } = field(bundle);
    const from = area.from as Pos;
    const to = area.to as Pos;
    for (let x = from[0]; x <= to[0]; x += 1) {
      for (let z = from[2]; z <= to[2]; z += 1) {
        expect(blockAt(template, corner, [x, from[1] - 1, z])).toMatch(
          /^minecraft:(polished_andesite|gold_block)$/,
        );
      }
    }
    const lobby = (game.lobby as JsonObject).spawn as Pos;
    expect(blockAt(template, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
      'minecraft:gold_block',
    );
    expect(ofKind(bundle, 'msm:team')).toHaveLength(2);
    basesAgree(bundle);
    expect(game.round).toMatchObject({
      win: [
        {
          type: 'score_target',
          objective: 'demo:king_of_the_hill/points',
          target: 100,
          by: 'teams',
        },
      ],
    });
  });
});

describe('the examples of B884', () => {
  it('have one example per type with the starter ids, in the gallery and named in the flow examples', () => {
    expect(communityGamesTeamExamples.map((example) => [example.id, example.title])).toEqual([
      ['capture-the-flag', 'Banner Dash'],
      ['king-of-the-hill', 'High Ground'],
    ]);
    for (const example of communityGamesTeamExamples) {
      expect(FLOW_EXAMPLE_IDS[example.id]).toBe(example.id);
      expect(libraryExamples).toContain(example);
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

const GOLD: Rgb = [236, 192, 56];
const SKY: Rgb = [96, 160, 230];
const RED: Rgb = [200, 40, 40];
const NIGHT: Rgb = [30, 30, 60];

describe('the cards of B884', () => {
  it('are the two cards', () => {
    expect([...COMMUNITY_GAMES_TEAM_ART_IDS]).toEqual([
      'card_capture_the_flag',
      'card_king_of_the_hill',
    ]);
    expect(COMMUNITY_GAMES_TEAM_ART.map((info) => info.id)).toEqual([
      ...COMMUNITY_GAMES_TEAM_ART_IDS,
    ]);
  });

  it('follow the pixel rules as items at their own and other colours, seeds and details', () => {
    for (const info of COMMUNITY_GAMES_TEAM_ART) {
      // `checkArtRules` reads the id only for the portal's see-through levels.
      const rules = { ...info, id: 'gem' as const };
      for (const colour of [undefined, DEFAULT_COLOUR, GOLD, SKY, RED, NIGHT]) {
        for (const seed of [0, 1, 7]) {
          for (const detail of ['smooth', 'normal', 'rough'] as const) {
            const pixels = communityGameTeamArtPixels(info.id, { colour, seed, detail });
            expect(checkArtRules(pixels, rules), `${info.id} ${colour} ${seed} ${detail}`).toEqual(
              [],
            );
          }
        }
      }
    }
  });

  it('are the same bytes for the same look and change with the colour', () => {
    for (const info of COMMUNITY_GAMES_TEAM_ART) {
      const once = communityGameTeamArtPng(info.id, { seed: 2 });
      expect(
        Buffer.from(communityGameTeamArtPng(info.id, { seed: 2 })).equals(Buffer.from(once)),
      ).toBe(true);
      expect(communityGameTeamArtPixels(info.id, { colour: SKY }).data).not.toEqual(
        communityGameTeamArtPixels(info.id, { colour: GOLD }).data,
      );
    }
  });

  it.each(COMMUNITY_GAMES_TEAM_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameTeamArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
