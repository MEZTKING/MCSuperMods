/**
 * What the twelve community game types (ADR 0132; plan `docs/PLAN-game-studio.md` B733, B746,
 * B747, B748, B885) share, as one table with a row per batch (B757): each type is a data pack starter
 * with the catalogue's kind of game and player counts that asks for a name first; it takes the
 * game name for every id; its arenas are vanilla blocks named by id (with each batch's own size
 * and place checks); each batch's examples are one per type with the starters' ids; and each
 * batch's cards follow the pixel rules (`checkArtRules`) and are byte-stable. The types' place in
 * the catalogue is pinned by the starter snapshot of `content.test.ts`; the per-type mechanics,
 * the builds on both targets and the golden PNGs stay in `community-games*.test.ts`.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  ExampleProject,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_GAMES_DUEL_ART,
  COMMUNITY_GAMES_DUEL_ART_IDS,
  type CommunityGameDuelArtId,
  communityGameDuelArtPixels,
  communityGameDuelArtPng,
} from '../src/art/recipes/community-games-duel';
import {
  COMMUNITY_GAMES_HIDDEN_ART,
  COMMUNITY_GAMES_HIDDEN_ART_IDS,
  type CommunityGameHiddenArtId,
  communityGameHiddenArtPixels,
  communityGameHiddenArtPng,
} from '../src/art/recipes/community-games-hidden';
import {
  COMMUNITY_GAMES_RUN_ART,
  COMMUNITY_GAMES_RUN_ART_IDS,
  type CommunityGameRunArtId,
  communityGameRunArtPixels,
  communityGameRunArtPng,
} from '../src/art/recipes/community-games-run';
import {
  COMMUNITY_GAMES_SKY_ART,
  COMMUNITY_GAMES_SKY_ART_IDS,
  type CommunityGameSkyArtId,
  communityGameSkyArtPixels,
  communityGameSkyArtPng,
} from '../src/art/recipes/community-games-sky';
import { TNT_RUN_FLOORS } from '../src/content/arenas-run';
import { SKY_BATTLES_SIZES, SURVIVAL_GAMES_SIZES } from '../src/content/arenas-sky';
import { communityGamesDuelExamples } from '../src/examples/community-games-duel';
import { communityGamesHiddenExamples } from '../src/examples/community-games-hidden';
import { communityGamesRunExamples } from '../src/examples/community-games-run';
import { communityGamesSkyExamples } from '../src/examples/community-games-sky';
import {
  COMMUNITY_GAME_ART,
  COMMUNITY_GAME_ART_IDS,
  type CommunityGameArtId,
  type CommunityGameArtLook,
  checkArtRules,
  communityGameArtPixels,
  communityGameArtPng,
  communityGameExamples,
  DEFAULT_COLOUR,
  FLOW_EXAMPLE_IDS,
  libraryExamples,
  libraryStarters,
  type Rgb,
} from '../src/index';
import { bedWarsBundle } from '../src/starters/games/bed-wars';
import { buildBattleBundle } from '../src/starters/games/build-battle';
import { duelsBundle } from '../src/starters/games/duels';
import { hideAndSeekBundle } from '../src/starters/games/hide-and-seek';
import { lifestealBundle } from '../src/starters/games/lifesteal';
import { manhuntBundle } from '../src/starters/games/manhunt';
import { murderMysteryBundle } from '../src/starters/games/murder-mystery';
import { parkourBundle } from '../src/starters/games/parkour';
import { skyBattlesBundle } from '../src/starters/games/sky-battles';
import { spleefBundle } from '../src/starters/games/spleef';
import { survivalGamesBundle } from '../src/starters/games/survival-games';
import { tntRunBundle } from '../src/starters/games/tnt-run';
import { uhcBundle } from '../src/starters/games/uhc';

type Build = (context: BundleContext) => ContentBundle;
type Pos = [number, number, number];

const run = (build: Build, values: Record<string, Json> = {}): ContentBundle =>
  build({
    namespace: 'demo',
    projectName: 'Demo',
    target: (builtInTargets[0] as (typeof builtInTargets)[number]).target,
    values,
  });

const ofKind = (bundle: ContentBundle, kind: string): ContentBundleElement[] =>
  bundle.elements.filter((entry) => entry.kind === kind);
const only = (bundle: ContentBundle, kind: string): JsonObject => {
  const list = ofKind(bundle, kind);
  expect(list, kind).toHaveLength(1);
  return (list[0] as ContentBundleElement).data as JsonObject;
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

/** One game type: its starter, what the catalogue shows and which arenas are checked. */
interface GameType {
  id: string;
  build: Build;
  title: string;
  game: { category: string; players: [number, number] };
  /** The starter's questions, in order. */
  questions: string[];
  /** The answers whose arenas are checked (every template's palette, then {@link arena}). */
  arenas: Record<string, Json>[];
  /** The batch's own checks on the arena built from `values`. */
  arena?: (bundle: ContentBundle, values: Record<string, Json>) => void;
}

/** One batch of game types with its examples and cards. */
interface Batch {
  name: string;
  types: GameType[];
  /** What every id but the pack's must look like with the game name `Big Night`. */
  ids: RegExp;
  examples: readonly ExampleProject[];
  cards: {
    ids: readonly string[];
    expected: string[];
    infos: readonly (Omit<Parameters<typeof checkArtRules>[1], 'id'> & { id: string })[];
    pixels(id: string, look?: CommunityGameArtLook): ReturnType<typeof communityGameArtPixels>;
    png(id: string, look?: CommunityGameArtLook): Uint8Array;
  };
}

const NAME_IDS = /^demo:(big_night(\/|$)|msm_games\/game\/big_night\/)/;

/** No arena start wider than 48 (the headless round's area). */
const startsFit = (bundle: ContentBundle): void => {
  for (const template of ofKind(bundle, 'minecraft:structure_template')) {
    const [w, , d] = (template.data as JsonObject).size as Pos;
    expect(Math.max(w, d), template.id).toBeLessThanOrEqual(48);
  }
};

/** No wider than 48 and no taller than the headless round's 32. */
const startsFitTall = (bundle: ContentBundle): void => {
  startsFit(bundle);
  for (const template of ofKind(bundle, 'minecraft:structure_template')) {
    const [, h] = (template.data as JsonObject).size as Pos;
    expect(h, template.id).toBeLessThanOrEqual(32);
  }
};

/** One arena no wider than 48, its lobby the world's spawn, standing on its floor with room. */
const lobbyOnFloor = (bundle: ContentBundle): void => {
  const template = only(bundle, 'minecraft:structure_template');
  startsFit(bundle);
  const start = only(bundle, 'msm:world_setup').start as JsonObject;
  const corner = start.at as Pos;
  const lobby = (only(bundle, 'msm:game').lobby as JsonObject).spawn as Pos;
  // The spawn is the lobby, relative to the corner; the lobby stands on a block with room.
  expect((start.spawn as Pos).map((n, i) => n + (corner[i] as number))).toEqual(lobby);
  expect(blockAt(template, corner, [lobby[0], lobby[1] - 1, lobby[2]])).toMatch(
    /^minecraft:(cobblestone|smooth_quartz)$/,
  );
  // Room above: nothing placed there (left as the sky's air) or air.
  expect(blockAt(template, corner, lobby) ?? 'minecraft:air').toBe('minecraft:air');
  expect(blockAt(template, corner, [lobby[0], lobby[1] + 1, lobby[2]]) ?? 'minecraft:air').toBe(
    'minecraft:air',
  );
};

const BATCHES: Batch[] = [
  {
    name: 'B733',
    ids: NAME_IDS,
    types: [
      {
        id: 'lifesteal',
        build: lifestealBundle,
        title: 'Lifesteal',
        game: { category: 'survival', players: [2, 100] },
        questions: ['game_name'],
        arenas: [{}],
      },
      {
        id: 'manhunt',
        build: manhuntBundle,
        title: 'Manhunt',
        game: { category: 'chase', players: [2, 10] },
        questions: ['game_name'],
        arenas: [{}],
      },
      {
        id: 'bed-wars',
        build: bedWarsBundle,
        title: 'Bed Wars-style',
        game: { category: 'team', players: [4, 16] },
        questions: ['game_name', 'teams'],
        arenas: [{ teams: '2' }, { teams: '3' }, { teams: '4' }],
        arena: (bundle) => {
          only(bundle, 'minecraft:structure_template');
        },
      },
      {
        id: 'spleef',
        build: spleefBundle,
        title: 'Spleef',
        game: { category: 'minigame', players: [2, 16] },
        questions: ['game_name', 'size'],
        arenas: [{ size: 'small' }, { size: 'medium' }, { size: 'large' }],
        arena: (bundle) => {
          expect(only(bundle, 'minecraft:structure_template').palette).toEqual(
            expect.arrayContaining(['minecraft:snow_block', 'minecraft:water[level=0]']),
          );
        },
      },
    ],
    examples: communityGameExamples,
    cards: {
      ids: COMMUNITY_GAME_ART_IDS,
      expected: [
        'heart',
        'revive_beacon',
        'generator_mark',
        'card_lifesteal',
        'card_manhunt',
        'card_bed_wars',
        'card_spleef',
      ],
      infos: COMMUNITY_GAME_ART,
      pixels: (id, look) => communityGameArtPixels(id as CommunityGameArtId, look),
      png: (id, look) => communityGameArtPng(id as CommunityGameArtId, look),
    },
  },
  {
    name: 'B746',
    ids: NAME_IDS,
    types: [
      {
        id: 'sky-battles',
        build: skyBattlesBundle,
        title: 'Sky battles',
        game: { category: 'battle', players: [2, 12] },
        questions: ['game_name', 'size'],
        arenas: SKY_BATTLES_SIZES.map((size) => ({ size: size.value })),
        arena: startsFit,
      },
      {
        id: 'survival-games',
        build: survivalGamesBundle,
        title: 'Survival games',
        game: { category: 'battle', players: [4, 24] },
        questions: ['game_name', 'size'],
        arenas: SURVIVAL_GAMES_SIZES.map((size) => ({ size: size.value })),
        arena: (bundle) => {
          expect(only(bundle, 'minecraft:structure_template').size).toEqual([47, 6, 47]);
        },
      },
      {
        id: 'uhc',
        build: uhcBundle,
        title: 'UHC',
        game: { category: 'survival', players: [2, 50] },
        questions: ['game_name'],
        arenas: [{}],
      },
    ],
    examples: communityGamesSkyExamples,
    cards: {
      ids: COMMUNITY_GAMES_SKY_ART_IDS,
      expected: ['card_sky_battles', 'card_survival_games', 'card_uhc'],
      infos: COMMUNITY_GAMES_SKY_ART,
      pixels: (id, look) => communityGameSkyArtPixels(id as CommunityGameSkyArtId, look),
      png: (id, look) => communityGameSkyArtPng(id as CommunityGameSkyArtId, look),
    },
  },
  {
    name: 'B747',
    ids: NAME_IDS,
    types: [
      {
        id: 'tnt-run',
        build: tntRunBundle,
        title: 'TNT run',
        game: { category: 'minigame', players: [2, 16] },
        questions: ['game_name', 'floors'],
        arenas: [{}, ...TNT_RUN_FLOORS.map((one) => ({ floors: one.value }))],
        arena: startsFitTall,
      },
      {
        id: 'parkour',
        build: parkourBundle,
        title: 'Parkour',
        game: { category: 'course', players: [1, 50] },
        questions: ['game_name', 'way'],
        arenas: [{}],
        arena: startsFitTall,
      },
      {
        id: 'murder-mystery',
        build: murderMysteryBundle,
        title: 'Murder mystery',
        game: { category: 'party', players: [4, 16] },
        questions: ['game_name'],
        arenas: [{}],
        arena: startsFitTall,
      },
    ],
    examples: communityGamesRunExamples,
    cards: {
      ids: COMMUNITY_GAMES_RUN_ART_IDS,
      expected: ['card_tnt_run', 'card_parkour', 'card_murder_mystery'],
      infos: COMMUNITY_GAMES_RUN_ART,
      pixels: (id, look) => communityGameRunArtPixels(id as CommunityGameRunArtId, look),
      png: (id, look) => communityGameRunArtPng(id as CommunityGameRunArtId, look),
    },
  },
  {
    name: 'B748',
    // These two games name nothing under `msm_games`.
    ids: /^demo:big_night(\/|$)/,
    types: [
      {
        id: 'hide-and-seek',
        build: hideAndSeekBundle,
        title: 'Hide and seek',
        game: { category: 'party', players: [3, 20] },
        questions: ['game_name'],
        arenas: [{}],
        arena: lobbyOnFloor,
      },
      {
        id: 'build-battle',
        build: buildBattleBundle,
        title: 'Build battle',
        game: { category: 'creative', players: [2, 16] },
        questions: ['game_name'],
        arenas: [{}],
        arena: lobbyOnFloor,
      },
    ],
    examples: communityGamesHiddenExamples,
    cards: {
      ids: COMMUNITY_GAMES_HIDDEN_ART_IDS,
      expected: ['card_hide_and_seek', 'card_build_battle'],
      infos: COMMUNITY_GAMES_HIDDEN_ART,
      pixels: (id, look) => communityGameHiddenArtPixels(id as CommunityGameHiddenArtId, look),
      png: (id, look) => communityGameHiddenArtPng(id as CommunityGameHiddenArtId, look),
    },
  },
  {
    name: 'B885',
    ids: NAME_IDS,
    types: [
      {
        id: 'duels',
        build: duelsBundle,
        title: 'Duels',
        game: { category: 'battle', players: [2, 2] },
        questions: ['game_name'],
        arenas: [{}],
        arena: startsFit,
      },
    ],
    examples: communityGamesDuelExamples,
    cards: {
      ids: COMMUNITY_GAMES_DUEL_ART_IDS,
      expected: ['card_duels'],
      infos: COMMUNITY_GAMES_DUEL_ART,
      pixels: (id, look) => communityGameDuelArtPixels(id as CommunityGameDuelArtId, look),
      png: (id, look) => communityGameDuelArtPng(id as CommunityGameDuelArtId, look),
    },
  },
];

const GOLD: Rgb = [232, 176, 40];
const SKY: Rgb = [90, 150, 220];
const RED: Rgb = [196, 40, 40];
const NIGHT: Rgb = [40, 40, 90];

describe.each(BATCHES.map((batch) => [batch.name, batch] as const))(
  'the game types of %s',
  (_name, batch) => {
    it('are data pack starters with their kind of game, players and questions (their place: the starter snapshot)', () => {
      const games = batch.types.map((type) =>
        libraryStarters.find((starter) => starter.id === type.id),
      );
      expect(games.map((starter) => [starter?.title, starter?.game])).toEqual(
        batch.types.map((type) => [type.title, type.game]),
      );
      for (const starter of games) {
        // "Plays without mods": data pack layers only, nothing that needs the mod jar.
        expect(starter?.layers, starter?.id).toEqual(['datapack']);
        expect(starter?.supports, starter?.id).toBeUndefined();
        expect(starter?.creator, starter?.id).toBeUndefined();
      }
      expect(games.map((starter) => starter?.parameters?.map((parameter) => parameter.id))).toEqual(
        batch.types.map((type) => type.questions),
      );
    });

    it('take the game name for every id and the name players see', () => {
      for (const type of batch.types) {
        const bundle = run(type.build, { game_name: 'Big Night' });
        expect(only(bundle, 'msm:game').name).toBe('Big Night');
        expect(ofKind(bundle, 'msm:game')[0]?.id).toBe('demo:big_night');
        for (const entry of bundle.elements) {
          if (entry.kind === 'minecraft:pack_mcmeta') continue;
          expect(entry.id, entry.id).toMatch(batch.ids);
        }
      }
    });

    it('draw the arenas from vanilla blocks named by id', () => {
      for (const type of batch.types) {
        for (const values of type.arenas) {
          const bundle = run(type.build, values);
          for (const template of ofKind(bundle, 'minecraft:structure_template')) {
            for (const state of (template.data as JsonObject).palette as string[]) {
              expect(state, `${type.id} ${JSON.stringify(values)}`).toMatch(STATE);
            }
          }
          type.arena?.(bundle, values);
        }
      }
    });

    it('have one example per type, with the starter ids, in the gallery and named in the flow examples', () => {
      expect(batch.examples.map((example) => example.id)).toEqual(
        batch.types.map((type) => type.id),
      );
      for (const example of batch.examples) {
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

    it('have their cards', () => {
      expect(batch.cards.infos.map((info) => info.id)).toEqual([...batch.cards.ids]);
      expect(batch.cards.ids).toEqual(batch.cards.expected);
    });

    it('have cards that follow the pixel rules as items at their own and other colours, seeds and details', () => {
      for (const info of batch.cards.infos) {
        // `checkArtRules` reads the id only for the portal's see-through levels.
        const rules = { ...info, id: 'gem' as const };
        for (const colour of [undefined, DEFAULT_COLOUR, GOLD, SKY, RED, NIGHT]) {
          for (const seed of [0, 1, 7]) {
            for (const detail of ['smooth', 'normal', 'rough'] as const) {
              const pixels = batch.cards.pixels(info.id, { colour, seed, detail });
              expect(
                checkArtRules(pixels, rules),
                `${info.id} ${colour} ${seed} ${detail}`,
              ).toEqual([]);
            }
          }
        }
      }
    });

    it('have cards that are the same bytes for the same look and change with the seed and the colour', () => {
      for (const info of batch.cards.infos) {
        const once = batch.cards.png(info.id, { seed: 2 });
        expect(Buffer.from(batch.cards.png(info.id, { seed: 2 })).equals(Buffer.from(once))).toBe(
          true,
        );
        expect(batch.cards.pixels(info.id, { colour: SKY }).data).not.toEqual(
          batch.cards.pixels(info.id, { colour: GOLD }).data,
        );
      }
    });
  },
);
