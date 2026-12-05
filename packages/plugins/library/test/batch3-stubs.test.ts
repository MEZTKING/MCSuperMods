/**
 * B881's stubs of batch 3 in the library (plan `docs/PLAN-game-studio.md` B881): the four new game
 * type starters are unlisted and build nothing, their examples, arenas and pictures are empty,
 * Skyblock and One block are not game types yet, and the search words and name hints of the four
 * are joined only once a type is listed, and pass the plugin API's check when all are.
 */
import {
  BUILT_IN_SEARCH_LIMITS,
  type PluginSearchData,
  type ProjectStarter,
  searchOwnThingsOf,
  validateSearchContributions,
} from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_GAMES_DUEL_ART,
  COMMUNITY_GAMES_DUEL_ART_IDS,
} from '../src/art/recipes/community-games-duel';
import {
  COMMUNITY_GAMES_PRISON_ART,
  COMMUNITY_GAMES_PRISON_ART_IDS,
} from '../src/art/recipes/community-games-prison';
import {
  COMMUNITY_GAMES_TEAM_ART,
  COMMUNITY_GAMES_TEAM_ART_IDS,
} from '../src/art/recipes/community-games-team';
import {
  communityGamesDuelExamples,
  communityGamesNightExamples,
  communityGamesPrisonExamples,
  communityGamesTeamExamples,
} from '../src/examples/index';
import plugin from '../src/index';
import { BATCH_3_GAME_TYPE_IDS, batch3TypeListed } from '../src/search/game-types-3';
import { GAME_TYPE_KEYWORDS_3 } from '../src/search/keywords';
import { GAME_TYPE_QUESTIONS_3 } from '../src/search/questions';
import { captureTheFlagStarter } from '../src/starters/games/capture-the-flag';
import { duelsStarter } from '../src/starters/games/duels';
import { kingOfTheHillStarter } from '../src/starters/games/king-of-the-hill';
import { prisonStarter } from '../src/starters/games/prison';
import { ONE_BLOCK_GAME_LISTED } from '../src/starters/one-block';
import { SKYBLOCK_GAME_LISTED } from '../src/starters/skyblock';

const starters = new Map<string, ProjectStarter>(
  (plugin.contributes.projectStarters ?? []).map((starter) => [starter.id, starter]),
);

describe("batch 3's library stubs (B881)", () => {
  it('names the four new game types in the catalogue order, unlisted and empty until filled', () => {
    expect(BATCH_3_GAME_TYPE_IDS).toEqual([
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'prison',
    ]);
    const specs = [captureTheFlagStarter, kingOfTheHillStarter, duelsStarter, prisonStarter];
    // A type leaves this test once its brief lists it (B884: Capture the flag, King of the hill;
    // B888: Prison).
    for (const spec of specs.filter((one) => !one.listed)) {
      expect(starters.has(spec.id), spec.id).toBe(false);
      expect(spec.build({ namespace: 'demo', projectName: 'Demo', values: {} } as never)).toEqual({
        elements: [],
        assets: [],
      });
      expect(spec.parameters?.map((parameter) => parameter.id)).toEqual(['game_name']);
    }
    expect(captureTheFlagStarter.extra?.game).toEqual({ category: 'team', players: [4, 20] });
    expect(kingOfTheHillStarter.extra?.game).toEqual({ category: 'team', players: [2, 20] });
    expect(duelsStarter.extra?.game).toEqual({ category: 'battle', players: [2, 2] });
    expect(prisonStarter.extra?.game).toEqual({ category: 'economy', players: [1, 50] });
  });

  it('makes Skyblock and One block flows game types with B887 (games-as-types.test.ts)', () => {
    expect(SKYBLOCK_GAME_LISTED).toBe(true);
    expect(ONE_BLOCK_GAME_LISTED).toBe(true);
    expect(starters.get('skyblock')?.game).toEqual({ category: 'survival', players: [1, 8] });
    expect(starters.get('one-block')?.game).toEqual({ category: 'survival', players: [1, 8] });
  });

  it('has no examples or pictures yet but those of the filled types', () => {
    // B884 filled the team examples and pictures (`community-games-team.test.ts`).
    expect(communityGamesTeamExamples.map((example) => example.id)).toEqual([
      'capture-the-flag',
      'king-of-the-hill',
    ]);
    expect(communityGamesDuelExamples.map((example) => example.id)).toEqual(['duels']);
    expect(communityGamesNightExamples).toEqual([]);
    expect(COMMUNITY_GAMES_TEAM_ART_IDS).toEqual([
      'card_capture_the_flag',
      'card_king_of_the_hill',
    ]);
    expect(COMMUNITY_GAMES_TEAM_ART).toHaveLength(2);
    // B885 filled Duels' (`community-games-duel.test.ts`).
    expect(COMMUNITY_GAMES_DUEL_ART_IDS).toEqual(['card_duels']);
    expect(COMMUNITY_GAMES_DUEL_ART).toHaveLength(1);
    // Prison's are filled by B888 (`community-games-prison.test.ts`).
    expect(prisonStarter.listed || communityGamesPrisonExamples.length === 0).toBe(true);
    expect(
      prisonStarter.listed || (COMMUNITY_GAMES_PRISON_ART_IDS as readonly string[]).length === 0,
    ).toBe(true);
    expect(prisonStarter.listed || COMMUNITY_GAMES_PRISON_ART.length === 0).toBe(true);
  });

  it('joins the search words and name hints only once a type is listed', async () => {
    const search: PluginSearchData = (await plugin.contributes.searchData?.()) ?? {};
    expect(Object.keys(GAME_TYPE_KEYWORDS_3).sort()).toEqual([...BATCH_3_GAME_TYPE_IDS].sort());
    expect(Object.keys(GAME_TYPE_QUESTIONS_3).sort()).toEqual([...BATCH_3_GAME_TYPE_IDS].sort());
    for (const id of BATCH_3_GAME_TYPE_IDS) {
      const listed = batch3TypeListed(id);
      expect(starters.has(id), id).toBe(listed);
      expect(search.keywords?.[id] !== undefined, id).toBe(listed);
      expect(search.questions?.[id] !== undefined, id).toBe(listed);
    }
    // Every type listed at once: the words and hints pass the plugin API's check.
    const own = searchOwnThingsOf(plugin.contributes);
    const all: PluginSearchData = {
      ...search,
      keywords: { ...search.keywords, ...GAME_TYPE_KEYWORDS_3 },
      questions: { ...search.questions, ...GAME_TYPE_QUESTIONS_3 },
    };
    const { problems } = validateSearchContributions(
      all,
      {
        ...own,
        starters: [...own.starters, ...BATCH_3_GAME_TYPE_IDS],
        questions: {
          ...own.questions,
          ...Object.fromEntries(BATCH_3_GAME_TYPE_IDS.map((id) => [id, { game_name: [] }])),
        },
      },
      BUILT_IN_SEARCH_LIMITS,
    );
    expect(problems).toEqual([]);
  });
});
