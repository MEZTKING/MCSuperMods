/**
 * The mechanics of B885 (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B885, the B880 spike's K37
 * and K38): `series`, a match of several rounds, and `kit_choice`, a kit from a menu, on every
 * built-in target. Every function line of a duel (players, the winner staying on) and of a team
 * match through `@msm/schemas/mcfunction` with no error and no warning; their generated ids
 * against the files; one case per problem code (`games.series.needs-rounds` on an endless game
 * among them); and play-throughs in Try it's function engine: a match of three rounds won 2 to 1,
 * each player given the kit they chose, a player who chose nothing the default one.
 */
import type {
  Element,
  Json,
  JsonObject,
  OutputFile,
  Problem,
  ValidationInput,
} from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gamesGeneratedIds, gamesKinds, gameValidator } from '../../../src/index';
import { lowerMechanic, MECHANIC_LISTED } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import {
  KIT_CHOICE_LISTED,
  kitKeptObjective,
  readKitChoice,
} from '../../../src/lowering/game/mechanics/kit-choice';
import {
  readSeries,
  SERIES_LISTED,
  seriesWinsObjective,
  winsNeeded,
} from '../../../src/lowering/game/mechanics/series';
import { KIT_CHOICE_PROBLEM_CODES } from '../../../src/validators-mechanics/kit-choice';
import { SERIES_PROBLEM_CODES } from '../../../src/validators-mechanics/series';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { play, warmUp } from './sim-support';

const KITS = [
  element('msm:kit', 'demo:sword', {
    name: 'Sword',
    items: [{ item: 'minecraft:iron_sword', count: 1 }],
    clear_first: true,
  }),
  element('msm:kit', 'demo:bow', {
    name: 'Bow',
    items: [
      { item: 'minecraft:bow', count: 1 },
      { item: 'minecraft:arrow', count: 16 },
    ],
    clear_first: true,
  }),
  element('msm:kit', 'demo:axe', {
    name: 'Axe',
    items: [{ item: 'minecraft:iron_axe', count: 1 }],
    clear_first: true,
  }),
];

const round = (extra: Record<string, Json> = {}): JsonObject => ({
  kind: 'rounds',
  start: 'command',
  countdown: 3,
  win: [{ type: 'last_standing', by: 'players' }],
  after: 'next_round',
  ...extra,
});

const kitChoice = (extra: Record<string, Json> = {}): JsonObject => ({
  type: 'kit_choice',
  kits: [
    { kit: 'demo:sword', name: 'Sword', icon: 'minecraft:iron_sword' },
    { kit: 'demo:bow', name: 'Bow', icon: 'minecraft:bow' },
    { kit: 'demo:axe', name: 'Axe', icon: 'minecraft:iron_axe' },
  ],
  when: 'each_round',
  default_kit: 'demo:sword',
  choose_seconds: 5,
  ...extra,
});

const series = (extra: Record<string, Json> = {}): JsonObject => ({
  type: 'series',
  best_of: 3,
  by: 'players',
  seconds_between: 2,
  winner_stays: false,
  ...extra,
});

/** Duels as its starter makes it (small): a kit each round, best of three, one life. */
const DUEL = element('msm:game', 'demo:duels', {
  type: 'duels',
  name: 'Duels',
  players: { min: 2, max: 2 },
  round: round(),
  mechanics: [
    kitChoice(),
    series(),
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
  ],
});

/** A king of the arena: the winner stays, the next in line comes in; the menu in the lobby. */
const STAYS = element('msm:game', 'demo:king', {
  type: 'duels',
  name: 'King',
  players: { min: 2, max: 2 },
  round: round({ countdown: 10 }),
  mechanics: [
    kitChoice({ when: 'lobby' }),
    series({ winner_stays: true, best_of: 5, seconds_between: 0 }),
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
  ],
});

const RED = element('msm:team', 'demo:red', { name: 'Red', colour: 'red' });
const BLUE = element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' });

/** A team match: rounds won by teams. */
const TEAMS = element('msm:game', 'demo:clash', {
  type: 'custom',
  name: 'Clash',
  players: { min: 2, max: 8 },
  round: round({ win: [{ type: 'last_standing', by: 'teams' }] }),
  roles: [
    { id: 'red', name: 'Red', count: 1, team: 'demo:red' },
    { id: 'blue', name: 'Blue', count: 'rest', team: 'demo:blue' },
  ],
  mechanics: [series({ by: 'teams', best_of: 5 })],
});

const GAMES = [DUEL, STAYS, TEAMS];
const PIECES = [RED, BLUE, ...KITS];

async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [...GAMES, ...PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await kind.lower(one, bundle.target)));
  }
  return out;
}

const mechanicsOf = (one: Element): JsonObject[] =>
  ((one.data as JsonObject).mechanics as JsonObject[]) ?? [];

/** Every function line of `one`'s mechanics of `type`. */
function linesOf(one: Element, type: string, bundle: TargetBundle): string[] {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  return mechanicsOf(one)
    .filter((mechanic) => mechanic.type === type)
    .flatMap((mechanic) => lowerMechanic(mechanic, context))
    .filter((file) => file.language === 'mcfunction')
    .flatMap((file) => textOf(file).split('\n'));
}

describe('series and kit_choice are listed (B885)', () => {
  it('sets their flags', () => {
    expect([SERIES_LISTED, KIT_CHOICE_LISTED]).toEqual([true, true]);
    expect(MECHANIC_LISTED.series).toBe(true);
    expect(MECHANIC_LISTED.kit_choice).toBe(true);
  });

  it('reads them with the schema limits', () => {
    expect([3, 5, 7].map(winsNeeded)).toEqual([2, 3, 4]);
    const loose = readSeries({ type: 'series', best_of: 4, seconds_between: -3 });
    expect([loose.bestOf, loose.by, loose.secondsBetween, loose.winnerStays]).toEqual([
      5,
      'players',
      0,
      false,
    ]);
    const kits = readKitChoice(kitChoice({ choose_seconds: 500 }));
    expect(kits.kits.map((one) => one.name)).toEqual(['Sword', 'Bow', 'Axe']);
    expect([kits.chooseSeconds, kits.defaultName, kits.when]).toEqual([120, 'Sword', 'each_round']);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'series and kit_choice lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'every function line passes the mcfunction checker with no error and no warning',
      async () => {
        const tools = await toolsFor(bundle);
        const all = await allFiles(bundle);
        const folders = bundle.target.folders.data;
        const extra: Record<string, string[]> = {};
        for (const one of GAMES) {
          for (const [category, ids] of Object.entries(gamesGeneratedIds(one))) {
            extra[category] = [...(extra[category] ?? []), ...ids];
          }
        }
        const projectIds = projectIdsOf(all, folders, extra);
        const found: string[] = [];
        for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
          const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
          const [, namespace, path] = match as unknown as [string, string, string];
          const problems = await tools.mcfunction.check(textOf(file), {
            uri: defaultFunctionUri(namespace, path, folders.function),
            projectIds,
          });
          for (const problem of problems) {
            if (problem.severity !== 'error' && problem.severity !== 'warning') continue;
            found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
          }
        }
        expect(found).toEqual([]);
      },
      240_000,
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)('their generated ids are their files', () => {
      for (const one of GAMES) {
        const all = mechanicsOf(one).flatMap((mechanic) =>
          lowerMechanic(mechanic, { element: one, namespace: 'demo', target: bundle.target }),
        );
        const ids = gamesGeneratedIds(one);
        for (const [category, list] of Object.entries(generatedIdsOf(all, bundle.target))) {
          for (const id of list) expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
        }
      }
    });

    it('K37: wins on their own objective, the match winner named, the pause between rounds', () => {
      const lines = linesOf(DUEL, 'series', bundle);
      const wins = seriesWinsObjective('demo');
      expect(lines).toContain(`scoreboard objectives add ${wins} dummy`);
      expect(lines).toContain(`scoreboard players add @a[tag=demo.game.duels.winner] ${wins} 1`);
      expect(lines.some((line) => line.includes(`scores={${wins}=2..}`))).toBe(true);
      expect(lines.some((line) => line.includes(' won the match of Duels!'))).toBe(true);
      expect(lines.some((line) => line.includes('The next round starts in '))).toBe(true);
      // The winner stays: the line of players who wait.
      const stays = linesOf(STAYS, 'series', bundle);
      expect(stays.some((line) => line.includes('demo.game.king.series.played'))).toBe(true);
      expect(stays.some((line) => line.includes('The next round starts in '))).toBe(false);
      // Teams: a score a team.
      const teams = linesOf(TEAMS, 'series', bundle);
      expect(teams).toContain(
        `execute if entity @a[tag=demo.game.clash.winner,team=demo.red] run scoreboard players add demo.red ${wins} 1`,
      );
    });

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'K38: the menu, the kept choice and the default kit',
      () => {
        const lines = linesOf(DUEL, 'kit_choice', bundle);
        expect(lines).toContain('scoreboard objectives add demo.msm_kit trigger');
        expect(lines).toContain(`scoreboard objectives add ${kitKeptObjective('demo')} dummy`);
        expect(lines.some((line) => line.startsWith('dialog show @s '))).toBe(true);
        expect(lines.some((line) => line.includes('trigger demo.msm_kit set 3'))).toBe(true);
        expect(lines).toContain('function demo:msm_games/kit/sword/give');
        // The lobby menu opens for whoever has not chosen.
        const lobby = linesOf(STAYS, 'kit_choice', bundle);
        expect(lobby.some((line) => line.includes(`scores={${kitKeptObjective('demo')}=0}`))).toBe(
          true,
        );
      },
    );

    it('lowers no kit menu without kits or a default', () => {
      const context = { element: DUEL, namespace: 'demo', target: bundle.target };
      expect(lowerMechanic(kitChoice({ kits: [] }), context)).toEqual([]);
      expect(
        lowerMechanic(kitChoice({ default_kit: undefined as unknown as Json }), context),
      ).toEqual([]);
    });
  },
);

describe('the problems of series and kit_choice', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function problemsOf(mechanic: JsonObject, data: Record<string, Json> = {}): Problem[] {
    const game = element('msm:game', 'demo:g', {
      type: 'duels',
      name: 'G',
      players: { min: 2, max: 2 },
      round: round(),
      mechanics: [mechanic as Json],
      ...data,
    });
    const input = {
      elements: [game, ...PIECES],
      target: bundle?.target,
      registry: { has: () => false },
    } as unknown as ValidationInput;
    return (gameValidator.validate(input) as Problem[]).filter(
      (one) => one.code.startsWith('games.series.') || one.code.startsWith('games.kit-choice.'),
    );
  }
  const codesOf = (...args: Parameters<typeof problemsOf>): string[] =>
    problemsOf(...args).map((one) => one.code);

  it('the samples have none', () => {
    expect(codesOf(series())).toEqual([]);
    expect(codesOf(kitChoice())).toEqual([]);
  });

  const endless: Json = {
    kind: 'endless',
    start: 'world_start',
    countdown: 0,
    win: [],
    after: 'stay',
  };
  const roles: Json = (TEAMS.data as JsonObject).roles as Json;

  it.each<[string, JsonObject, Record<string, Json>, Problem['severity']]>([
    ['games.series.needs-rounds', series(), { round: endless }, 'error'],
    ['games.series.needs-next-round', series(), { round: round({ after: 'lobby' }) }, 'error'],
    ['games.series.even', series({ best_of: 4 }), {}, 'error'],
    ['games.series.no-teams', series({ by: 'teams' }), {}, 'warning'],
    ['games.series.stays-teams', series({ by: 'teams', winner_stays: true }), { roles }, 'warning'],
    ['games.series.no-pause', series(), { round: round({ countdown: 0 }) }, 'info'],
    ['games.kit-choice.unknown-kit', kitChoice({ default_kit: 'demo:nowhere' }), {}, 'error'],
    [
      'games.kit-choice.repeated',
      kitChoice({
        kits: [
          { kit: 'demo:sword', name: 'Sword' },
          { kit: 'demo:sword', name: 'Sword again' },
        ],
      }),
      {},
      'warning',
    ],
    [
      'games.kit-choice.two-kits',
      kitChoice(),
      {
        mechanics: [kitChoice(), { type: 'kit_on', start: 'demo:bow' }],
      },
      'warning',
    ],
    ['games.kit-choice.no-countdown', kitChoice(), { round: round({ countdown: 0 }) }, 'info'],
    [
      'games.kit-choice.roles-have-kits',
      kitChoice(),
      {
        roles: [
          { id: 'a', name: 'A', count: 1, kit: 'demo:bow' },
          { id: 'b', name: 'B', count: 'rest', kit: 'demo:axe' },
        ],
      },
      'info',
    ],
  ])('%s', (code, mechanic, data, severity) => {
    const found = problemsOf(mechanic, data).filter((one) => one.code === code);
    expect(found.map((one) => one.severity)).toEqual([severity]);
    expect(found[0]?.message).not.toMatch(/series|kit_choice|msm:/);
  });

  it('every code has a case', () => {
    expect(SERIES_PROBLEM_CODES).toHaveLength(6);
    expect(KIT_CHOICE_PROBLEM_CODES).toHaveLength(5);
  });
});

// --- Try it -------------------------------------------------------------------------------------

const CORNER = { x: 0, y: 40, z: 0 };

describe('a duel in Try it', () => {
  beforeAll(warmUp, 60_000);

  it('a match of three rounds won 2 to 1, each with their kit, a player with none the default', async () => {
    const { source, act, ticks, said, score } = await play([DUEL, ...PIECES], CORNER);
    source.practice.setUserAway(true);
    act({ do: 'join', who: 'Ann', at: { pos: [10.5, 40, 10.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [14.5, 40, 10.5] } });
    ticks(2);
    const start = () => {
      source.chat('/function demo:msm_games/game/duels/start');
      ticks(2);
    };
    const holdsBow = (who: string) =>
      (source.practice
        .all()
        .find((one) => one.name === who)
        ?.inventory.count('minecraft:bow') ?? 0) > 0;
    const holdsSword = (who: string) =>
      (source.practice
        .all()
        .find((one) => one.name === who)
        ?.inventory.count('minecraft:iron_sword') ?? 0) > 0;

    // Round 1: Ann picks the bow, Sam picks nothing. The countdown waits for the choice.
    start();
    act({ do: 'type', who: 'Ann', line: '/trigger demo.msm_kit set 2' });
    ticks(6 * 20);
    expect(said()).toContain('To Ann: You will play with the Bow kit.');
    expect(said()).toContain('To Sam: You chose no kit: you play with the Sword kit.');
    expect(holdsBow('Ann')).toBe(true);
    expect(holdsSword('Sam')).toBe(true);
    expect(said()).toContain('Round 1 of 3 of the match: the first to win 2 rounds wins it.');
    act({ do: 'knock_out', who: 'Sam', by: 'Ann' });
    ticks(5);
    expect(said()).toContain('Ann won the round of Duels!');
    expect(score('Ann', 'demo.msm_wins')).toBe(1);

    // Round 2 starts by itself after the pause; Sam wins it.
    ticks(12 * 20);
    expect(said()).toContain('Round 2 of 3 of the match: the first to win 2 rounds wins it.');
    expect(holdsBow('Ann')).toBe(true);
    act({ do: 'knock_out', who: 'Ann', by: 'Sam' });
    ticks(5);
    expect(score('Sam', 'demo.msm_wins')).toBe(1);

    // Round 3: Ann wins it and the match.
    ticks(12 * 20);
    expect(said()).toContain('Round 3 of 3 of the match: the first to win 2 rounds wins it.');
    act({ do: 'knock_out', who: 'Sam', by: 'Ann' });
    ticks(10);
    expect(said()).toContain('Ann won the match of Duels!');
    expect([score('Ann', 'demo.msm_wins'), score('Sam', 'demo.msm_wins')]).toEqual([2, 1]);
    // No fourth round.
    ticks(15 * 20);
    expect(said().some((line) => line.startsWith('Round 4'))).toBe(false);
  });
});
