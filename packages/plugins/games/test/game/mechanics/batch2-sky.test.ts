/**
 * The mechanics of B746 (ADR 0132 D2; plan `docs/PLAN-game-studio.md` B746): `start_spots`,
 * `loot_refill`, `grace`, `healing` and the border's damage and warning, on every built-in target.
 * Every function line of three sample games (Sky battles, Survival games and UHC as their starters
 * make them, and a team game with spots a team) through `@msm/schemas/mcfunction` with no error
 * and no warning; the lines the B740 spike measured (K27 refills by `data merge` in a forceloaded
 * arena, K31 `pvp` and `natural_health_regeneration`, K32 the border's damage and warning, K24
 * health under names); the generated ids against the files; one case per problem code; and play-
 * throughs in Try it's function engine: start spots send players, a refill puts a loot table in a
 * chest and fills it again on the timer, the safe start refuses a hit and then allows it, healing
 * is turned off for a round and back on after it.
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
import { graceWords } from '../../../src/lowering/game/mechanics/grace';
import { keptOutWords } from '../../../src/lowering/game/mechanics/hearts';
import { lowerMechanic } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import { chestChunks, refillData } from '../../../src/lowering/game/mechanics/loot-refill';
import { BORDER_PROBLEM_CODES } from '../../../src/validators-mechanics/border';
import { GRACE_PROBLEM_CODES } from '../../../src/validators-mechanics/grace';
import { HEALING_PROBLEM_CODES } from '../../../src/validators-mechanics/healing';
import { LOOT_REFILL_PROBLEM_CODES } from '../../../src/validators-mechanics/loot-refill';
import { START_SPOTS_PROBLEM_CODES } from '../../../src/validators-mechanics/start-spots';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { play, warmUp } from './sim-support';

const round = (extra: Record<string, Json> = {}): Json => ({
  kind: 'rounds',
  start: 'command',
  countdown: 0,
  win: [{ type: 'last_standing', by: 'players' }],
  after: 'stay',
  ...extra,
});

/** Sky battles as its starter makes it (small): islands at each spot, chests, a closing border. */
const SKY = element('msm:game', 'demo:sky', {
  type: 'sky_battles',
  name: 'Sky',
  players: { min: 2, max: 4 },
  round: round(),
  mechanics: [
    {
      type: 'start_spots',
      spots: [
        { at: [14, 101, 0], island: 'demo:sky/island', island_at: [12, 98, -2] },
        { at: [0, 101, 14], island: 'demo:sky/island', island_at: [-2, 98, 12] },
        { at: [-14, 101, 0], island: 'demo:sky/island', island_at: [-16, 98, -2] },
        { at: [0, 101, -14], island: 'demo:sky/island', island_at: [-2, 98, -16] },
      ],
      per: 'player',
    },
    {
      type: 'loot_refill',
      chests: [
        { at: [14, 101, -2], loot_table: 'demo:sky/island_chest' },
        { at: [3, 101, 3], loot_table: 'demo:sky/middle_chest' },
      ],
      keep_loaded: true,
    },
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
    {
      type: 'border',
      size: 38,
      centre: [0, 0],
      shrink: { to: 12, seconds: 120, after_seconds: 120 },
      damage: { amount: 1, buffer: 0 },
      warning: { distance: 3, seconds: 10 },
    },
  ],
});

/** Survival games: pedestals, a 30 second safe start, refills every two minutes. */
const SURVIVAL = element('msm:game', 'demo:field', {
  type: 'survival_games',
  name: 'Field',
  players: { min: 2, max: 3 },
  round: round(),
  mechanics: [
    {
      type: 'start_spots',
      spots: [{ at: [12, 65, 0] }, { at: [-6, 65, 10] }, { at: [-6, 65, -10] }],
      per: 'player',
    },
    { type: 'grace', seconds: 30 },
    {
      type: 'loot_refill',
      chests: [{ at: [2, 65, 2], loot_table: 'demo:field/centre_chest' }],
      every_seconds: 120,
      keep_loaded: true,
    },
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
    {
      type: 'border',
      size: 46,
      centre: [0, 0],
      shrink: { to: 10, seconds: 180, after_seconds: 120 },
      damage: { amount: 1, buffer: 1 },
      warning: { distance: 4, seconds: 10 },
    },
  ],
});

/** UHC: no natural healing, health under names and in the list. */
const UHC = element('msm:game', 'demo:uhc', {
  type: 'uhc',
  name: 'UHC',
  players: { min: 2, max: 50 },
  round: round(),
  mechanics: [
    { type: 'healing', natural: false, under_names: true, in_list: true },
    { type: 'elimination', lives: 1, out: 'spectate', announce: true },
    {
      type: 'border',
      size: 1000,
      centre: [0, 0],
      shrink: { to: 50, seconds: 3000, after_seconds: 600 },
      damage: { amount: 0.5, buffer: 2 },
      warning: { distance: 20, seconds: 60 },
    },
  ],
});

const RED = element('msm:team', 'demo:red', { name: 'Red', colour: 'red' });
const BLUE = element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' });

/** A team game: a spot for each of its roles' teams. */
const TEAMS = element('msm:game', 'demo:duel', {
  type: 'custom',
  name: 'Duel',
  players: { min: 2, max: 8 },
  round: round({ win: [{ type: 'last_standing', by: 'teams' }] }),
  roles: [
    { id: 'red', name: 'Red', count: 1, team: 'demo:red' },
    { id: 'blue', name: 'Blue', count: 'rest', team: 'demo:blue' },
  ],
  mechanics: [
    {
      type: 'start_spots',
      spots: [{ at: [10, 65, 0] }, { at: [-10, 65, 0] }],
      per: 'team',
    },
    { type: 'healing', natural: true, under_names: true, in_list: false },
  ],
});

const GAMES = [SKY, SURVIVAL, UHC, TEAMS];
const PIECES = [RED, BLUE];

/** The ids the samples name that no sample lowers. */
const EXTRA_IDS: Readonly<Record<string, readonly string[]>> = {
  structure: ['demo:sky/island'],
  loot_table: ['demo:sky/island_chest', 'demo:sky/middle_chest', 'demo:field/centre_chest'],
};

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

/** Every function line of `element`'s mechanics of `type`, in one list. */
function linesOf(one: Element, type: string, bundle: TargetBundle): string[] {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  return mechanicsOf(one)
    .filter((mechanic) => mechanic.type === type)
    .flatMap((mechanic) => lowerMechanic(mechanic, context))
    .filter((file) => file.language === 'mcfunction')
    .flatMap((file) => textOf(file).split('\n'));
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the mechanics of B746 lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    it('every function line passes the mcfunction checker with no error and no warning', async () => {
      const tools = await toolsFor(bundle);
      const all = await allFiles(bundle);
      const folders = bundle.target.folders.data;
      const extra: Record<string, string[]> = Object.fromEntries(
        Object.entries(EXTRA_IDS).map(([category, ids]) => [category, [...ids]]),
      );
      for (const one of GAMES) {
        for (const [category, ids] of Object.entries(gamesGeneratedIds(one))) {
          extra[category] = [...(extra[category] ?? []), ...ids];
        }
      }
      const projectIds = projectIdsOf(all, folders, extra);
      const found: string[] = [];
      let lines = 0;
      for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
        const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
        const [, namespace, path] = match as unknown as [string, string, string];
        const text = textOf(file);
        lines += text.split('\n').filter((line) => line.trim() !== '').length;
        const problems = await tools.mcfunction.check(text, {
          uri: defaultFunctionUri(namespace, path, folders.function),
          projectIds,
        });
        for (const problem of problems) {
          if (problem.severity !== 'error' && problem.severity !== 'warning') continue;
          found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
        }
      }
      expect(found).toEqual([]);
      expect(lines).toBeGreaterThan(300);
    }, 240_000);

    it('each mechanic’s generated ids are its files', () => {
      for (const one of GAMES) {
        const context = { element: one, namespace: 'demo', target: bundle.target };
        for (const mechanic of mechanicsOf(one)) {
          if (!['start_spots', 'loot_refill', 'grace', 'healing'].includes(String(mechanic.type))) {
            continue;
          }
          const files = lowerMechanic(mechanic, context);
          const ids = gamesGeneratedIds(one);
          for (const [category, list] of Object.entries(generatedIdsOf(files, bundle.target))) {
            for (const id of list)
              expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
          }
        }
      }
    });

    it('K27: chests filled by data merge where loaded, the arena forceloaded, refills scheduled', () => {
      const lines = linesOf(SURVIVAL, 'loot_refill', bundle);
      expect(lines).toContain(
        `execute in minecraft:overworld run execute if loaded 2 65 2 run data merge block 2 65 2 ${refillData('demo:field/centre_chest')}`,
      );
      expect(lines).toContain(
        'schedule function demo:msm_games/game/field/loot_refill/again 2400t',
      );
      expect(lines).toContain('execute in minecraft:overworld run forceload add 0 0 0 0');
      expect(refillData('demo:x')).toBe('{Items:[],LootTable:"demo:x"}');
      expect(chestChunks([{ at: [14, 101, -2] }, { at: [3, 101, 3] }] as never)).toEqual([
        [0, -16],
        [0, 0],
      ]);
      // Sky battles fills only at the start: no timer.
      expect(linesOf(SKY, 'loot_refill', bundle).some((line) => line.startsWith('schedule'))).toBe(
        false,
      );
    });

    it('K31: the safe start and healing turn their game rules off for a round and back on', () => {
      const grace = linesOf(SURVIVAL, 'grace', bundle);
      expect(grace).toContain('gamerule pvp false');
      expect(grace).toContain('gamerule pvp true');
      // B883: the rule as the round found it is recorded, and put back when it ends.
      expect(grace).toContain(
        'execute store result score #field.found_pvp demo.msm_game run gamerule pvp',
      );
      expect(grace).toContain(
        'execute unless score #field.found_pvp demo.msm_game matches 0 run gamerule pvp true',
      );
      const healing = linesOf(UHC, 'healing', bundle);
      const found = '#uhc.found_natural_health_regeneration demo.msm_game';
      expect(healing).toContain('gamerule natural_health_regeneration false');
      expect(healing).toContain(
        `execute store result score ${found} run gamerule natural_health_regeneration`,
      );
      expect(healing).toContain(
        `execute if score ${found} matches 0 run gamerule natural_health_regeneration false`,
      );
      expect(healing).toContain(
        `execute unless score ${found} matches 0 run gamerule natural_health_regeneration true`,
      );
      expect(graceWords(30)).toBe('30 seconds');
      expect(graceWords(90)).toBe('1 minute 30 seconds');
    });

    it('K24: health under names and in the list, drawn as hearts', () => {
      const context = { element: UHC, namespace: 'demo', target: bundle.target };
      const healing = mechanicsOf(UHC)[0] as JsonObject;
      const all = lowerMechanic(healing, context)
        .filter((file) => file.language === 'mcfunction')
        .flatMap((file) => textOf(file).split('\n'));
      expect(
        all.some((line) => /scoreboard objectives add demo\.msm_health health /.test(line)),
      ).toBe(true);
      expect(all).toContain('scoreboard objectives modify demo.msm_health rendertype hearts');
      expect(all).toContain('scoreboard objectives setdisplay below_name demo.msm_health');
      expect(all).toContain('scoreboard objectives setdisplay list demo.msm_health');
    });

    it('K32: the border’s damage and warning, the warning time in seconds', () => {
      const lines = linesOf(UHC, 'border', bundle);
      for (const line of [
        'worldborder damage amount 0.5',
        'worldborder damage buffer 2',
        'worldborder warning distance 20',
        'worldborder warning time 60s',
      ]) {
        expect(
          lines.some((one) => one.endsWith(line)),
          line,
        ).toBe(true);
      }
    });

    it('start spots: a player at a time in order, a team at a time, islands placed at the start', () => {
      const sky = linesOf(SKY, 'start_spots', bundle);
      expect(sky).toContain(
        'execute in minecraft:overworld run place template demo:sky/island 12 98 -2',
      );
      expect(sky).toContain('execute in minecraft:overworld run tp @s 14.5 101 0.5');
      const teams = linesOf(TEAMS, 'start_spots', bundle);
      expect(teams).toContain(
        'execute if entity @s[team=demo.red] run function demo:msm_games/game/duel/start_spots/to/0',
      );
      expect(teams).toContain(
        'execute if entity @s[team=demo.blue] run function demo:msm_games/game/duel/start_spots/to/1',
      );
    });
  },
);

describe('the problems of B746’s mechanics', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function codesOf(
    mechanics: readonly JsonObject[],
    data: Record<string, Json> = {},
    target: unknown = bundle?.target,
  ): string[] {
    const game = element('msm:game', 'demo:g', {
      type: 'custom',
      name: 'G',
      players: { min: 2, max: 8 },
      round: round(),
      mechanics: [...mechanics],
      ...data,
    });
    const input = {
      elements: [game, ...PIECES],
      target,
      registry: {},
    } as unknown as ValidationInput;
    return (gameValidator.validate(input) as Problem[]).map((problem) => problem.code);
  }
  const noRules = {
    ...bundle.target,
    gameRules: { ...bundle.target.gameRules, forGames: [] },
  };

  it('the three types and the team game have none', () => {
    for (const one of GAMES) {
      const input = {
        elements: [one, ...PIECES],
        target: bundle.target,
        registry: {},
      } as unknown as ValidationInput;
      const problems = (gameValidator.validate(input) as Problem[]).filter(
        (problem) => problem.severity !== 'info',
      );
      expect(
        problems.map((problem) => problem.code),
        one.id,
      ).toEqual([]);
    }
  });

  it.each<[string, readonly JsonObject[], Record<string, Json>, unknown]>([
    [
      'games.start-spots.too-few',
      [{ type: 'start_spots', spots: [{ at: [0, 64, 0] }], per: 'player' }],
      {},
      undefined,
    ],
    [
      'games.start-spots.no-teams',
      [{ type: 'start_spots', spots: [{ at: [0, 64, 0] }, { at: [9, 64, 0] }], per: 'team' }],
      { players: { min: 2, max: 2 } },
      undefined,
    ],
    [
      'games.start-spots.same-place',
      [{ type: 'start_spots', spots: [{ at: [0, 64, 0] }, { at: [0, 64, 0] }], per: 'player' }],
      { players: { min: 2, max: 2 } },
      undefined,
    ],
    ['games.loot-refill.no-chests', [{ type: 'loot_refill', keep_loaded: false }], {}, undefined],
    [
      'games.loot-refill.too-spread',
      [
        {
          type: 'loot_refill',
          chests: Array.from({ length: 300 }, (_, k) => ({
            at: [k * 16, 64, 0],
            loot_table: 'minecraft:chests/simple_dungeon',
          })),
          keep_loaded: true,
        },
      ],
      {},
      undefined,
    ],
    [
      'games.loot-refill.after-round',
      [
        {
          type: 'loot_refill',
          chests: [{ at: [0, 64, 0], loot_table: 'minecraft:chests/simple_dungeon' }],
          every_seconds: 600,
          keep_loaded: false,
        },
      ],
      { round: round({ length: 300 }) },
      undefined,
    ],
    [
      'games.grace.whole-round',
      [{ type: 'grace', seconds: 600 }],
      { round: round({ length: 300 }) },
      undefined,
    ],
    ['games.grace.no-rule', [{ type: 'grace', seconds: 30 }], {}, 'no-rules'],
    [
      'games.healing.does-nothing',
      [{ type: 'healing', natural: true, under_names: false, in_list: false }],
      {},
      undefined,
    ],
    [
      'games.healing.no-rule',
      [{ type: 'healing', natural: false, under_names: false, in_list: false }],
      {},
      'no-rules',
    ],
    [
      'games.border.harmless',
      [{ type: 'border', size: 100, damage: { amount: 0, buffer: 5 } }],
      {},
      undefined,
    ],
    [
      'games.border.warning-unused',
      [{ type: 'border', size: 100, warning: { seconds: 30 } }],
      {},
      undefined,
    ],
  ])('%s', (code, mechanics, data, target) => {
    expect(codesOf(mechanics, data, target === 'no-rules' ? noRules : undefined)).toContain(code);
  });

  it('lists every code it reports, and filling areas as not ready yet', () => {
    expect([
      ...START_SPOTS_PROBLEM_CODES,
      ...LOOT_REFILL_PROBLEM_CODES,
      ...GRACE_PROBLEM_CODES,
      ...HEALING_PROBLEM_CODES,
    ]).toHaveLength(10);
    expect(BORDER_PROBLEM_CODES).toEqual(
      expect.arrayContaining(['games.border.harmless', 'games.border.warning-unused']),
    );
    expect(
      codesOf([
        {
          type: 'loot_refill',
          chests: [{ at: [0, 64, 0], loot_table: 'minecraft:chests/simple_dungeon' }],
          areas: [{ area: 'demo:a', loot_table: 'minecraft:chests/simple_dungeon' }],
          keep_loaded: false,
        },
      ]),
    ).toContain('games.not-ready');
  });

  it('Lifesteal’s kept-out time in seconds under a minute', () => {
    expect(keptOutWords(5)).toBe('5 seconds');
    expect(keptOutWords(1)).toBe('a second');
    expect(keptOutWords(60)).toBe('a minute');
    expect(keptOutWords(3600)).toBe('60 minutes');
  });
});

describe('B746’s mechanics in Try it', () => {
  beforeAll(warmUp, 60_000);

  /** The area's corner so the samples' places (y 65, within 14 of the middle) land in it. */
  const CORNER = { x: -24, y: 53, z: -24 };
  const SKY_CORNER = { x: -24, y: 89, z: -24 };

  it('start spots: each player is sent to a spot of their own, in order', async () => {
    const { source, act, ticks } = await play([SURVIVAL, ...PIECES], CORNER);
    source.practice.setUserAway(true);
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 65, 0.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [1.5, 65, 0.5] } });
    source.chat('/function demo:msm_games/game/field/start');
    ticks(2);
    // Positions in the area, its corner added back.
    const at = (name: string) => source.practice.all().find((one) => one.name === name)?.pos;
    expect(
      [at('Alex'), at('Sam')].map((pos) => [(pos?.x ?? 0) + CORNER.x, (pos?.z ?? 0) + CORNER.z]),
    ).toEqual([
      [12.5, 0.5],
      [-5.5, 10.5],
    ]);
  });

  it('loot refill: a chest gets its loot table at the start and again on the timer', async () => {
    const { source, ticks } = await play([SURVIVAL, ...PIECES], CORNER);
    source.chat('/setblock 2 65 2 minecraft:chest');
    source.chat('/function demo:msm_games/game/field/start');
    ticks(2);
    const table = () => source.chat('/data get block 2 65 2 LootTable').answer.join(' ');
    expect(table()).toContain('demo:field/centre_chest');
    source.chat('/data merge block 2 65 2 {LootTable:""}');
    ticks(120 * 20 + 2);
    expect(table()).toContain('demo:field/centre_chest');
    expect(
      source.lines
        .map((line) => line.text)
        .filter((line) => line === 'The chests are filled again.'),
    ).toHaveLength(1);
  });

  it('grace: a hit in the safe start is refused, and allowed once it is over', async () => {
    const { source, act, ticks, said } = await play([SURVIVAL, ...PIECES], CORNER);
    source.practice.setUserAway(true);
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 65, 0.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [1.5, 65, 0.5] } });
    source.chat('/function demo:msm_games/game/field/start');
    ticks(2);
    expect(act({ do: 'hit', who: 'Alex', target: 'Sam' }).ok).toBe(false);
    expect(said()).toContain('Safe start: nobody can hurt another player for 30 seconds.');
    ticks(31 * 20);
    expect(said()).toContain('The safe start is over: players can hurt each other now.');
    expect(act({ do: 'hit', who: 'Alex', target: 'Sam' }).ok).toBe(true);
  });

  it('healing: off while a round is played, back on when it ends', async () => {
    const { source, act, ticks, said } = await play([UHC, ...PIECES], SKY_CORNER);
    source.practice.setUserAway(true);
    act({ do: 'join', who: 'Alex', at: { pos: [0.5, 101, 0.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [1.5, 101, 0.5] } });
    const rule = () =>
      (source.functions.state.games as unknown as { rule(name: string): unknown }).rule(
        'natural_health_regeneration',
      );
    // The world's rule as a world has it (Try it's `gamerule <rule>` fails until a command set it).
    source.chat('/gamerule natural_health_regeneration true');
    source.chat('/function demo:msm_games/game/uhc/start');
    ticks(2);
    expect(rule()).toBe(false);
    act({ do: 'knock_out', who: 'Sam', by: 'Alex' });
    ticks(5);
    expect(said()).toContain('Alex won the round of UHC!');
    expect(rule()).toBe(true);
  });
});
