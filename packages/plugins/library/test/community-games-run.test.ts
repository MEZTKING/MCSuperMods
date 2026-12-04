/**
 * Batch 2's game types TNT run, Parkour and Murder mystery (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B747): listed as data pack starters with the catalogue's kind of game
 * and player counts, asking for a name (and TNT run how many floors, Parkour the way it is
 * played), each building one `msm:game` with its arena of vanilla blocks and world setup, whose
 * places agree with the arena: every floor a layer of TNT, every checkpoint and the finish over
 * their pads, the fall box under the course, every room inside the house; the murderer's and the
 * detective's kits give each item into a slot; an example each with its starter's id; and the
 * three cards follow the pixel rules (`checkArtRules`) and equal their golden PNGs in
 * `fixtures/art/community-games-run/` (`UPDATE_GOLDENS=1`). Validation and export with the real
 * plugins on both targets (zero problems above info) live in
 * `packages/exporters/test/library.test.ts`, which also pins the `examples/games/` mirror; the
 * rounds played to a win are the app's round scripts.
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
  COMMUNITY_GAMES_RUN_ART,
  COMMUNITY_GAMES_RUN_ART_IDS,
  communityGameRunArtPixels,
  communityGameRunArtPng,
} from '../src/art/recipes/community-games-run';
import {
  MANSION_FLOOR_Y,
  PARKOUR_BASE_Y,
  TNT_RUN_BOTTOM_Y,
  TNT_RUN_FLOORS,
  TNT_RUN_SIDE,
  tntRunArena,
} from '../src/content/arenas-run';
import { communityGamesRunExamples } from '../src/examples/community-games-run';
import {
  checkArtRules,
  DEFAULT_COLOUR,
  FLOW_EXAMPLE_IDS,
  libraryExamples,
  libraryStarters,
  type Rgb,
} from '../src/index';
import { murderMysteryBundle } from '../src/starters/games/murder-mystery';
import { parkourBundle } from '../src/starters/games/parkour';
import { tntRunBundle } from '../src/starters/games/tnt-run';

const here = dirname(fileURLToPath(import.meta.url));
const goldens = join(here, 'fixtures', 'art', 'community-games-run');
const update = process.env.UPDATE_GOLDENS === '1';

type Build = (context: BundleContext) => ContentBundle;
type Pos = [number, number, number];

const TYPES: readonly [string, Build, string][] = [
  ['tnt-run', tntRunBundle, 'tnt_run'],
  ['parkour', parkourBundle, 'parkour'],
  ['murder-mystery', murderMysteryBundle, 'murder_mystery'],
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

/** Every position of a box, both corners inside. */
function* inBox(box: { from: Json; to: Json }): Generator<Pos> {
  const [a, b] = [box.from as Pos, box.to as Pos];
  for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x += 1)
    for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y += 1)
      for (let z = Math.min(a[2], b[2]); z <= Math.max(a[2], b[2]); z += 1) yield [x, y, z];
}

const STATE = /^minecraft:[a-z_]+(\[[a-z_]+=[a-z0-9_]+(,[a-z_]+=[a-z0-9_]+)*\])?$/;

describe('the game types of B747', () => {
  it('are listed in the catalogue order among the game types, as data pack starters', () => {
    const ids = libraryStarters.map((starter) => starter.id);
    const types = ids.slice(ids.indexOf('lifesteal'), ids.indexOf('skyblock'));
    expect(types.filter((id) => TYPES.some(([one]) => one === id))).toEqual([
      'tnt-run',
      'murder-mystery',
      'parkour',
    ]);
    const games = TYPES.map(([id]) => libraryStarters.find((starter) => starter.id === id));
    expect(games.map((starter) => [starter?.title, starter?.game])).toEqual([
      ['TNT run', { category: 'minigame', players: [2, 16] }],
      ['Parkour', { category: 'course', players: [1, 50] }],
      ['Murder mystery', { category: 'party', players: [4, 16] }],
    ]);
    for (const starter of games) {
      // "Plays without mods": data pack layers only, nothing that needs the mod jar.
      expect(starter?.layers, starter?.id).toEqual(['datapack']);
      expect(starter?.supports, starter?.id).toBeUndefined();
      expect(starter?.creator, starter?.id).toBeUndefined();
    }
    expect(games.map((starter) => starter?.parameters?.map((parameter) => parameter.id))).toEqual([
      ['game_name', 'floors'],
      ['game_name', 'way'],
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
            /^(minecraft:(pack_mcmeta|structure_template|function|tag\/function)|msm:(game|kit|world_setup|area|objective))$/,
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
    for (const [, build] of TYPES) {
      for (const template of ofKind(run(build), 'minecraft:structure_template')) {
        for (const state of (template.data as JsonObject).palette as string[]) {
          expect(state).toMatch(STATE);
        }
        const [w, h, d] = (template.data as JsonObject).size as Pos;
        expect(Math.max(w, d), template.id).toBeLessThanOrEqual(48);
        // The headless round's area is 32 tall.
        expect(h, template.id).toBeLessThanOrEqual(32);
      }
    }
  });
});

describe('TNT run', () => {
  it.each(TNT_RUN_FLOORS.map((one) => [one.value, one.floors] as const))(
    'the %s-floor arena has %i floors of TNT, each an area, all rebuilt by the game’s floor',
    (value, count) => {
      const bundle = run(tntRunBundle, { floors: value });
      const game = only(bundle, 'msm:game');
      const vanishing = mechanic(game, 'vanishing_floor');
      expect(vanishing).toEqual({
        type: 'vanishing_floor',
        floors: Array.from({ length: count }, (_unused, k) => `demo:tnt_run/floor_${k + 1}`),
        block: 'minecraft:tnt',
        delay_ticks: 6,
        falling: false,
      });
      const arena = find(bundle, 'demo:tnt_run/arena');
      const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
      const tops: number[] = [];
      for (const id of vanishing.floors as string[]) {
        const area = find(bundle, id);
        expect(area.from).not.toEqual(area.to);
        for (const at of inBox(area as { from: Json; to: Json })) {
          expect(blockAt(arena, corner, at), `${id} ${at}`).toBe('minecraft:tnt');
        }
        tops.push((area.from as Pos)[1]);
        const [x0, , z0] = area.from as Pos;
        const [x1, , z1] = area.to as Pos;
        expect([x1 - x0 + 1, z1 - z0 + 1]).toEqual([TNT_RUN_SIDE, TNT_RUN_SIDE]);
      }
      // Top to bottom, five apart, the lowest at the bottom height.
      expect(tops).toEqual([...tops].sort((a, b) => b - a));
      expect(tops.at(-1)).toBe(TNT_RUN_BOTTOM_Y);
      // The game's one floor rebuilds them all: its box takes in every floor, and its building
      // holds a layer of TNT where each floor is.
      const floor = mechanic(game, 'floor');
      const all = find(bundle, floor.area as string);
      expect(floor.from).toEqual(all.from);
      expect(floor.to).toEqual(all.to);
      expect(floor.structure).toBe('demo:tnt_run/floors');
      const floors = find(bundle, 'demo:tnt_run/floors');
      for (const id of vanishing.floors as string[]) {
        for (const at of inBox(find(bundle, id) as { from: Json; to: Json })) {
          expect(blockAt(floors, all.from as Pos, at), `${id} ${at}`).toBe('minecraft:tnt');
        }
      }
      expect(((floors.blocks as Json[]) ?? []).length).toBe(count * TNT_RUN_SIDE * TNT_RUN_SIDE);
      // Out below the lowest floor, in the water.
      const fall = mechanic(game, 'fall_out');
      expect(fall).toEqual({ type: 'fall_out', below_y: TNT_RUN_BOTTOM_Y - 1, action: 'out' });
      expect(tntRunArena(count).fallOutBelow).toBeLessThan(TNT_RUN_BOTTOM_Y);
      // The lobby stands on the balcony.
      const lobby = (game.lobby as JsonObject).spawn as Pos;
      expect(blockAt(arena, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
        'minecraft:polished_andesite',
      );
      expect(game.round).toMatchObject({ start: 'enough_players', after: 'lobby' });
    },
  );
});

describe('Parkour', () => {
  it('stands each checkpoint and the finish over their pads, the fall box under the course', () => {
    const bundle = run(parkourBundle);
    const game = only(bundle, 'msm:game');
    const course = find(bundle, 'demo:parkour/course');
    const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
    const checkpoints = mechanic(game, 'checkpoints');
    const list = checkpoints.checkpoints as JsonObject[];
    expect(list).toHaveLength(3);
    for (const one of list) {
      const spawn = one.spawn as Pos;
      expect(blockAt(course, corner, [spawn[0], spawn[1] - 1, spawn[2]])).toBe(
        'minecraft:lime_concrete',
      );
      expect(blockAt(course, corner, spawn)).toBeUndefined();
      const from = one.from as Pos;
      expect(from[1]).toBe(spawn[1]);
    }
    const finish = checkpoints.finish as JsonObject;
    const [fx, fy, fz] = finish.from as Pos;
    expect(blockAt(course, corner, [fx + 1, fy - 1, fz + 1])).toBe('minecraft:emerald_block');
    // The fall box is under every block of the course.
    const fall = checkpoints.fall as JsonObject;
    const lowest = Math.min(
      ...(course.blocks as [number, number, number, number][]).map(([, y]) => y + corner[1]),
    );
    expect((fall.to as Pos)[1]).toBeLessThan(lowest);
    expect(((list[0] as JsonObject).spawn as Pos)[1]).toBe(PARKOUR_BASE_Y + 1);
    expect(checkpoints.back).toEqual(['fall', 'death', 'item', 'trigger']);
    expect(checkpoints.keep_best).toBe(true);
    // The best times: an objective of the game's own, on the lobby's board, cleared by a function.
    expect(find(bundle, 'demo:parkour/best')).toMatchObject({ criterion: 'dummy' });
    expect(game.lobby).toMatchObject({
      board: { objective: 'demo:parkour/best', shows: 'time', slot: 'sidebar' },
    });
    expect(find(bundle, 'demo:parkour/clear_best').lines).toContain(
      'scoreboard players reset * demo.parkour.best',
    );
    // The lobby stands on the waiting pad.
    const lobby = (game.lobby as JsonObject).spawn as Pos;
    expect(blockAt(course, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toBe(
      'minecraft:stone_bricks',
    );
  });

  it('is a race in rounds, or a course open from the world’s start', () => {
    const race = only(run(parkourBundle), 'msm:game');
    expect(race.round).toMatchObject({ kind: 'rounds', win: [{ type: 'first_to_finish' }] });
    const free = only(run(parkourBundle, { way: 'free' }), 'msm:game');
    expect(free.round).toEqual({
      kind: 'endless',
      start: 'world_start',
      countdown: 0,
      win: [],
      after: 'stay',
    });
  });
});

describe('Murder mystery', () => {
  it('deals a secret murderer and a detective, each kit into slots, quietly', () => {
    const bundle = run(murderMysteryBundle);
    const game = only(bundle, 'msm:game');
    expect((game.roles as JsonObject[]).map((role) => [role.id, role.count, role.kit])).toEqual([
      ['murderer', 1, 'demo:murder_mystery/knife'],
      ['detective', 1, 'demo:murder_mystery/bow'],
      ['innocent', 'rest', undefined],
    ]);
    expect(find(bundle, 'demo:murder_mystery/knife').items).toEqual([
      {
        item: 'minecraft:iron_sword',
        count: 1,
        slot: 'hotbar.1',
        components: { 'minecraft:custom_name': 'Knife' },
      },
    ]);
    for (const kit of ofKind(bundle, 'msm:kit')) {
      for (const item of (kit.data as JsonObject).items as JsonObject[]) {
        expect(item.slot, kit.id).toMatch(/^hotbar\.\d$/);
      }
    }
    expect(mechanic(game, 'secret_roles')).toMatchObject({
      roles: ['murderer'],
      quiet: true,
      at_death: 'keep',
    });
    expect((mechanic(game, 'secret_roles').titles as JsonObject[]).map((one) => one.role)).toEqual([
      'murderer',
      'detective',
      'innocent',
    ]);
    expect((game.round as JsonObject).win).toEqual([
      { type: 'role_dies', role: 'murderer', winner: 'innocent' },
      { type: 'last_standing', by: 'players' },
      { type: 'timer_ends', winner: 'role', role: 'innocent' },
    ]);
    expect(game.players).toEqual({ min: 4, max: 16 });
  });

  it('puts each player in a room of their own, every room inside the house', () => {
    const bundle = run(murderMysteryBundle);
    const house = find(bundle, 'demo:murder_mystery/house');
    const corner = (only(bundle, 'msm:world_setup').start as JsonObject).at as Pos;
    const lines = find(bundle, 'demo:murder_mystery/into_rooms').lines as string[];
    const spots = lines
      .filter((line) => line.startsWith('tp '))
      .map((line) => line.split(' ').slice(2).map(Number) as Pos);
    expect(spots).toHaveLength(16);
    for (const [x, y, z] of spots) {
      const at: Pos = [Math.floor(x), y, Math.floor(z)];
      expect(y).toBe(MANSION_FLOOR_Y + 1);
      expect(blockAt(house, corner, [at[0], at[1] - 1, at[2]])).toBe('minecraft:oak_planks');
      expect(blockAt(house, corner, at)).toBeUndefined();
      expect(blockAt(house, corner, [at[0], at[1] + 1, at[2]])).toBeUndefined();
    }
    expect(find(bundle, 'demo:msm_games/game/murder_mystery/started')).toEqual({
      values: ['demo:murder_mystery/into_rooms'],
    });
  });
});

describe('the examples of B747', () => {
  it('are one per type, with the starter ids, in the gallery and named in the flow examples', () => {
    expect(communityGamesRunExamples.map((example) => example.id)).toEqual(TYPES.map(([id]) => id));
    for (const example of communityGamesRunExamples) {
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

describe('the cards of B747', () => {
  const GOLD: Rgb = [232, 176, 40];
  const SKY: Rgb = [90, 150, 220];
  const RED: Rgb = [196, 40, 40];
  const NIGHT: Rgb = [40, 40, 90];

  it('are the three cards', () => {
    expect(COMMUNITY_GAMES_RUN_ART.map((info) => info.id)).toEqual([
      ...COMMUNITY_GAMES_RUN_ART_IDS,
    ]);
    expect(COMMUNITY_GAMES_RUN_ART_IDS).toEqual([
      'card_tnt_run',
      'card_parkour',
      'card_murder_mystery',
    ]);
  });

  it('follow the pixel rules as items at their own and other colours, seeds and details', () => {
    for (const info of COMMUNITY_GAMES_RUN_ART) {
      // `checkArtRules` reads the id only for the portal's see-through levels.
      const rules = { ...info, id: 'gem' as const };
      for (const colour of [undefined, DEFAULT_COLOUR, GOLD, SKY, RED, NIGHT]) {
        for (const seed of [0, 1, 7]) {
          for (const detail of ['smooth', 'normal', 'rough'] as const) {
            const pixels = communityGameRunArtPixels(info.id, { colour, seed, detail });
            expect(checkArtRules(pixels, rules), `${info.id} ${colour} ${seed} ${detail}`).toEqual(
              [],
            );
          }
        }
      }
    }
  });

  it('are the same bytes for the same look and change with the seed and the colour', () => {
    for (const info of COMMUNITY_GAMES_RUN_ART) {
      const once = communityGameRunArtPng(info.id, { seed: 2 });
      expect(
        Buffer.from(communityGameRunArtPng(info.id, { seed: 2 })).equals(Buffer.from(once)),
      ).toBe(true);
      expect(communityGameRunArtPixels(info.id, { colour: SKY }).data).not.toEqual(
        communityGameRunArtPixels(info.id, { colour: GOLD }).data,
      );
    }
  });

  it.each(COMMUNITY_GAMES_RUN_ART_IDS.map((id) => [id]))('%s equals its golden PNG', (id) => {
    const png = communityGameRunArtPng(id);
    const file = join(goldens, `${id}.png`);
    if (update) {
      mkdirSync(goldens, { recursive: true });
      writeFileSync(file, png);
    }
    expect(Buffer.from(readFileSync(file)).equals(Buffer.from(png))).toBe(true);
  });
});
