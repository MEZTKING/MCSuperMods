/**
 * The plugin's search data (plugin API 1.23.0, ADR 0124 D5, D13; B655): the words of game modes
 * (skyblock, one block, teams, the scoreboard, countdowns and stopwatches, zones and arenas, the
 * world's start), the plain words of the games kinds and templates, where their titles do not
 * carry them, and extra doors for game modes known by their own names, loaded lazily through
 * `searchData()`. Every line is data; `test/search.test.ts` checks it with
 * `validateSearchContributions` and checks every vanilla id against both targets.
 *
 * Batch 2 (ADR 0132; B741): the words of `msm:story` ({@link STORY_SEARCH}) and of each new
 * mechanic ({@link MECHANIC_SEARCH}) are written now and joined to {@link SEARCH} by
 * {@link searchDataWith} only once the story's kind or the mechanic is listed, so nothing new is
 * found before it can be made and the search's golden queries do not move.
 *
 * Batch 3 (ADR 0132 D10, D12; B881): the words of `msm:main_lobby` ({@link MAIN_LOBBY_SEARCH}) and
 * of its eight mechanics (in {@link MECHANIC_SEARCH}) the same way, joined once listed.
 */

import type { PluginSearchData, SearchWordGroup } from '@msm/plugin-api';
import { MAIN_LOBBY_KIND_LISTED } from './kinds/main-lobby';
import { STORY_KIND_LISTED } from './kinds/story';
import { MECHANIC_LISTED, type MechanicType } from './lowering/game/mechanics/index';

/** The search data of batch 1, the plugin's words before batch 2's are joined. */
const BASE_SEARCH: PluginSearchData = {
  vocabulary: {
    words: [
      {
        idea: 'skyblock',
        same: ['sky block', 'skyblocks', 'void island'],
        near: ['island in the sky', 'survival island'],
        slang: ['sb'],
        misspellings: ['skyblok', 'skybock', 'skyblcok'],
      },
      {
        idea: 'one block',
        same: ['oneblock', 'one-block', 'single block', 'lucky one block'],
        near: ['block that refills', 'phases'],
        misspellings: ['oneblok', 'one blok'],
      },
      {
        idea: 'minigame',
        same: ['minigames', 'mini game', 'mini games', 'party game', 'map game'],
        near: ['challenge', 'map', 'adventure map', 'arena game'],
      },
      {
        idea: 'team',
        same: ['teams', 'side', 'squad', 'faction', 'clan', 'party'],
        near: ['red team', 'blue team', 'friendly fire'],
      },
      {
        idea: 'scoreboard',
        same: ['score board', 'objective', 'objectives', 'sidebar', 'leaderboard'],
        misspellings: ['scorebord', 'scoreborad'],
      },
      {
        idea: 'score',
        same: ['scores', 'points', 'point'],
      },
      {
        idea: 'timer',
        same: ['timers', 'countdown', 'count down', 'stopwatch', 'clock'],
        near: ['time limit', 'race', 'round'],
        misspellings: ['timmer', 'countdwon'],
      },
      {
        idea: 'area',
        same: ['areas', 'zone', 'zones', 'region', 'arena', 'box', 'region of the world'],
        near: ['boundary', 'spawn area', 'safe zone'],
      },
      {
        idea: 'spawn point',
        same: ['spawnpoint', 'world spawn', 'respawn point', 'start point'],
        near: ['start island', 'where players start'],
      },
      {
        idea: 'kit',
        same: ['starter kit', 'starting items', 'starter items', 'kit items'],
        near: ['what you start with'],
      },
      // The community game types (ADR 0132; B733, words by B735): the phrases players say for
      // them, so a phrase reaches the type's starter before single words of it.
      {
        idea: 'lifesteal',
        same: ['life steal'],
        phrases: ['lose hearts', 'steal hearts', 'take hearts', 'kill for hearts'],
      },
      {
        idea: 'manhunt',
        same: ['man hunt'],
        phrases: ['hunters and runner', 'speedrunner versus hunters'],
      },
      {
        idea: 'bed wars',
        same: ['bedwars', 'bed war'],
        phrases: ['protect the bed', 'break the beds'],
      },
      {
        idea: 'spleef',
        same: [],
        phrases: ['break the floor', 'snow floor', 'last one up'],
      },
      {
        idea: 'world border',
        same: ['border', 'worldborder', 'world edge', 'map edge'],
        vanillaIds: ['minecraft:barrier'],
      },
    ],
  },
  entries: [
    {
      id: 'skyblock-world',
      title: 'Skyblock world',
      sentence: 'An empty sky with a start island, the classic skyblock game.',
      words: ['skyblock', 'sky block', 'void world', 'island in the sky'],
      opens: { type: 'template', id: 'world_setup_empty_sky' },
    },
    {
      id: 'one-block-game',
      title: 'One block game',
      sentence: 'One block that refills when it is broken, phase by phase.',
      words: ['one block', 'oneblock', 'lucky block game'],
      opens: { type: 'template', id: 'msm_games_one_block_classic' },
    },
    {
      id: 'scoreboard-sidebar',
      title: 'Scoreboard',
      sentence: 'Points shown on the sidebar, as an objective.',
      words: ['scoreboard', 'leaderboard', 'sidebar', 'points'],
      opens: { type: 'template', id: 'msm_games_objective_points' },
    },
    {
      id: 'countdown-timer',
      title: 'Countdown timer',
      sentence: 'A timer that counts down on a boss bar and ends the round.',
      words: ['countdown', 'time limit', 'timer'],
      opens: { type: 'template', id: 'msm_games_timer_countdown' },
    },
    {
      id: 'kit',
      title: 'Kit',
      sentence: 'The items, armour and off hand a player starts a round with.',
      words: ['kit', 'starter kit', 'loadout', 'game kit'],
      opens: { type: 'kind', id: 'msm:kit' },
    },
  ],
  keywords: {
    // Kinds.
    'msm:world_setup': [
      'world setup',
      'game setup',
      'skyblock',
      'void world',
      'start',
      'kit',
      'game mode',
      'spawn',
    ],
    'msm:one_block': ['one block', 'oneblock', 'phases', 'refills', 'lucky block', 'skyblock'],
    'msm:team': ['team', 'teams', 'side', 'faction', 'colour', 'friendly fire', 'name tag'],
    'msm:objective': [
      'scoreboard',
      'objective',
      'score',
      'points',
      'sidebar',
      'kills',
      'leaderboard',
    ],
    'msm:timer': ['timer', 'countdown', 'stopwatch', 'clock', 'time limit', 'boss bar', 'seconds'],
    'msm:area': ['area', 'zone', 'region', 'arena', 'box', 'enter', 'leave', 'reset'],
    // The Game and map Studio's kinds (ADR 0132; B724), with the words of their Studios (B732,
    // words by B735): the Game Studio's sections and the Kit Studio's slots.
    'msm:game': [
      'game',
      'game mode',
      'minigame',
      'round',
      'lobby',
      'roles',
      'win',
      'last one standing',
      'game studio',
      'players and rounds',
      'how a round is won',
    ],
    'msm:kit': [
      'kit',
      'starter kit',
      'loadout',
      'gear',
      'items',
      'armour',
      'class',
      'kit studio',
      'hotbar',
      'off hand',
    ],
    // Templates.
    msm_games_one_block_classic: ['oneblock', 'one block', 'skyblock', 'phases', 'refills'],
    msm_games_team_red: ['red', 'team', 'side', 'faction'],
    msm_games_team_blue: ['blue', 'team', 'side', 'faction'],
    msm_games_objective_points: ['scoreboard', 'sidebar', 'leaderboard', 'score'],
    msm_games_objective_kills: ['kills', 'pvp', 'scoreboard', 'tab list', 'kill count'],
    msm_games_timer_countdown: ['countdown', 'time limit', 'timer', 'round', 'boss bar'],
    msm_games_timer_stopwatch: ['stopwatch', 'race', 'time trial', 'speedrun', 'timer'],
    msm_games_area_arena: ['arena', 'zone', 'pvp', 'battle', 'reset', 'area'],
    msm_games_game_empty: ['game', 'empty game', 'minigame', 'round', 'lobby', 'game mode'],
    msm_games_kit_empty: ['kit', 'loadout', 'starter kit', 'gear', 'class'],
    world_setup_empty_sky: ['skyblock', 'void', 'empty', 'sky island', 'start island', 'nothing'],
    world_setup_flat_build: ['flat', 'superflat', 'creative', 'build', 'flat world'],
    world_setup_sky_islands: ['floating islands', 'sky islands', 'islands in the sky', 'skylands'],
    world_setup_adventure: ['adventure', 'normal world', 'vanilla world', 'adventure map', 'kit'],
  },
};

/** The words of `msm:story` (ADR 0132 D4), joined once B742 lists the kind. */
export const STORY_SEARCH: {
  readonly words: readonly SearchWordGroup[];
  readonly keywords: readonly string[];
} = {
  words: [
    {
      idea: 'story',
      same: ['stories', 'quest', 'quests', 'questline', 'quest line', 'storyline'],
      near: ['adventure map', 'npc', 'dialogue', 'quest log', 'chapter'],
      phrases: ['talk to someone then', 'go there then', 'step by step'],
      misspellings: ['stroy', 'qeust'],
    },
  ],
  keywords: [
    'story',
    'quest',
    'quest log',
    'steps',
    'people',
    'talk to',
    'npc',
    'advancements tab',
    'story studio',
  ],
};

/** The words of `msm:main_lobby` (ADR 0132 D10), joined once B889 lists the kind. */
export const MAIN_LOBBY_SEARCH: {
  readonly words: readonly SearchWordGroup[];
  readonly keywords: readonly string[];
} = {
  words: [
    {
      idea: 'main lobby',
      same: ['hub', 'game hub', 'server hub', 'lobby of games', 'game selector'],
      near: ['several games', 'more than one game', 'choose a game', 'game menu'],
      phrases: ['pick a game', 'vote for the next game', 'walk onto a pad'],
      misspellings: ['main loby', 'mainlobby'],
    },
  ],
  keywords: [
    'main lobby',
    'hub',
    'several games',
    'choose a game',
    'game menu',
    'vote',
    'pads',
    'game selector',
  ],
};

/**
 * The words of batch 2's and batch 3's mechanics (ADR 0132 D2, D12), each group joined once its
 * mechanic is listed (B746 to B748, B884 to B888). Batch 1's mechanics have no words of their own:
 * their games' words carry them.
 */
export const MECHANIC_SEARCH: Readonly<Partial<Record<MechanicType, readonly SearchWordGroup[]>>> =
  {
    start_spots: [
      {
        idea: 'start spots',
        same: ['start spot', 'spawn islands', 'starting islands', 'own island'],
        near: ['cages', 'spawn cages', 'pedestals'],
      },
    ],
    loot_refill: [
      {
        idea: 'chest refill',
        same: ['refill chests', 'chests that refill', 'loot refill', 'restock chests'],
        near: ['loot chests', 'middle chests'],
      },
    ],
    grace: [
      {
        idea: 'grace period',
        same: ['grace', 'no pvp at the start', 'safe start', 'peace time'],
        near: ['pvp off'],
      },
    ],
    healing: [
      {
        idea: 'natural regeneration',
        same: ['no regen', 'no natural regen', 'healing off', 'health under names'],
        near: ['golden apples only', 'health shown'],
      },
    ],
    vanishing_floor: [
      {
        idea: 'vanishing floor',
        same: ['disappearing floor', 'floor that falls', 'blocks vanish under you'],
        near: ['tnt run', 'layers'],
      },
    ],
    checkpoints: [
      {
        idea: 'checkpoint',
        same: ['checkpoints', 'save point', 'respawn checkpoint'],
        near: ['finish line', 'best time', 'parkour'],
        misspellings: ['checkpiont', 'check point'],
      },
    ],
    secret_roles: [
      {
        idea: 'secret roles',
        same: ['hidden roles', 'secret role', 'murderer', 'detective', 'innocent'],
        near: ['who is the killer'],
      },
    ],
    disguise: [
      {
        idea: 'disguise',
        same: ['disguises', 'prop hunt', 'turn into a block', 'hide as a block'],
        near: ['hiders', 'seekers'],
      },
    ],
    plots: [
      {
        idea: 'build plots',
        same: ['plots', 'plot', 'building plots', 'build area'],
        near: ['build battle', 'build contest'],
      },
    ],
    themes: [
      {
        idea: 'build theme',
        same: ['themes', 'theme', 'build themes', 'random theme'],
        near: ['what to build'],
      },
    ],
    voting: [
      {
        idea: 'voting',
        same: ['vote', 'votes', 'rate builds', 'score builds'],
        near: ['best build wins'],
      },
    ],
    // Batch 3 (B881).
    flag: [
      {
        idea: 'team flag',
        same: ['flags', 'steal the flag', 'banner flag', 'flag carrier', 'carry the flag'],
        near: ['capture the flag', 'ctf', 'captures'],
      },
    ],
    hill: [
      {
        idea: 'hill to hold',
        same: ['hold the hill', 'control point', 'capture point', 'hold the zone'],
        near: ['king of the hill', 'koth', 'zone control'],
      },
    ],
    series: [
      {
        idea: 'best of three',
        same: ['best of 3', 'best of five', 'match', 'series', 'rounds in a match'],
        near: ['winner stays on', 'rematch'],
      },
    ],
    kit_choice: [
      {
        idea: 'choose a kit',
        same: ['kit selector', 'kit menu', 'pick a kit', 'choose your kit', 'classes'],
        near: ['loadout choice'],
      },
    ],
    mines: [
      {
        idea: 'mine that refills',
        same: ['mines', 'prison mine', 'refilling mine', 'mine reset', 'resetting mine'],
        near: ['ore mix', 'mine a', 'mine b'],
      },
    ],
    selling: [
      {
        idea: 'sell items',
        same: ['sell', 'selling', 'sell shop', 'sell for money', 'sell area'],
        near: ['money', 'economy', 'coins'],
      },
    ],
    ranks: [
      {
        idea: 'rank up',
        same: ['rankup', 'ranks', 'rank', 'prison ranks', 'buy a rank'],
        near: ['rank a', 'free rank'],
        misspellings: ['rank upp'],
      },
    ],
    own_islands: [
      {
        idea: 'island each',
        same: ['own island', 'island for each player', 'personal island', 'private island'],
        near: ['island home', 'island per team'],
      },
    ],
  };

/**
 * What {@link searchDataWith} joins: whether the story, the main lobby (absent means not) and
 * each mechanic are listed.
 */
export interface SearchListed {
  readonly story: boolean;
  readonly mainLobby?: boolean;
  readonly mechanic: (type: MechanicType) => boolean;
}

/** The plugin's search data with batch 2's words joined for the parts `listed` says. */
export function searchDataWith(listed: SearchListed): PluginSearchData {
  const mainLobby = listed.mainLobby === true;
  const groups: SearchWordGroup[] = [
    ...(listed.story ? STORY_SEARCH.words : []),
    ...(mainLobby ? MAIN_LOBBY_SEARCH.words : []),
    ...(Object.entries(MECHANIC_SEARCH) as [MechanicType, readonly SearchWordGroup[]][])
      .filter(([type]) => listed.mechanic(type))
      .flatMap(([, words]) => words),
  ];
  if (groups.length === 0 && !listed.story && !mainLobby) return BASE_SEARCH;
  return {
    ...BASE_SEARCH,
    vocabulary: {
      ...BASE_SEARCH.vocabulary,
      words: [...(BASE_SEARCH.vocabulary?.words ?? []), ...groups],
    },
    keywords: {
      ...BASE_SEARCH.keywords,
      ...(listed.story ? { 'msm:story': [...STORY_SEARCH.keywords] } : {}),
      ...(mainLobby
        ? {
            'msm:main_lobby': [...MAIN_LOBBY_SEARCH.keywords],
            msm_games_main_lobby: ['main lobby', 'hub', 'several games', 'game selector'],
          }
        : {}),
    },
  };
}

/** The plugin's search data, with the words of the batch 2 parts listed today. */
export const SEARCH: PluginSearchData = searchDataWith({
  story: STORY_KIND_LISTED,
  mainLobby: MAIN_LOBBY_KIND_LISTED,
  mechanic: (type) => MECHANIC_LISTED[type],
});
