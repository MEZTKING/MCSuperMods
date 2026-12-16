/**
 * The mechanics of B884 (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B884): `flag` (Capture the
 * flag, the B880 spike's K35) and `hill` (King of the hill, K36), on every built-in target. Every
 * function line of two sample games through `@msm/schemas/mcfunction` with no error and no
 * warning; the lines the spike measured (the banner with the curse of vanishing on the head, the
 * glow, a marker and an item display for a dropped flag, the clock home, the capture only with the
 * own flag home, the rejoin clean-up by `leave_game`; a hill's teams counted and a contested hill
 * scoring nobody, three hills and a moving one); the generated ids against the files; one case per
 * problem code; and play-throughs in Try it's function engine: a flag taken, dropped at a death,
 * sent home by a teammate and by its clock, captured only with the own flag at home, a carrier who
 * leaves; a hill scoring for the only team on it and for nobody when contested, by players, and
 * moving on.
 */
import type {
  Element,
  Json,
  JsonObject,
  OutputFile,
  Problem,
  ValidationInput,
} from '@msm/plugin-api';
import { validateJson } from '@msm/schemas';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gamesGeneratedIds, gamesKinds, gameValidator } from '../../../src/index';
import { FLAG_LISTED, flagDye, readFlag } from '../../../src/lowering/game/mechanics/flag';
import { HILL_LISTED, hillBarColour, readHill } from '../../../src/lowering/game/mechanics/hill';
import { lowerMechanic, MECHANIC_LISTED } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import { FLAG_PROBLEM_CODES } from '../../../src/validators-mechanics/flag';
import { HILL_PROBLEM_CODES } from '../../../src/validators-mechanics/hill';
import { lowerOn } from '../../on-target';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { BED_STATES, BEDS_TAG, play, warmUp } from './sim-support';

const round = (extra: Record<string, Json> = {}): Json => ({
  kind: 'rounds',
  start: 'command',
  countdown: 0,
  win: [],
  after: 'stay',
  ...extra,
});

const area = (id: string, from: [number, number, number], to: [number, number, number]) =>
  element('msm:area', id, { name: id, dimension: 'minecraft:overworld', from, to });

const RED = element('msm:team', 'demo:red', { name: 'Red', colour: 'red' });
const BLUE = element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' });
const RED_BASE = area('demo:ctf/red_base', [-11, 65, -3], [-6, 68, 3]);
const BLUE_BASE = area('demo:ctf/blue_base', [6, 65, -3], [11, 68, 3]);
const HILL_A = area('demo:koth/hill', [-2, 65, -2], [2, 67, 2]);
const HILL_B = area('demo:koth/east', [6, 65, 6], [8, 67, 8]);
const HILL_C = area('demo:koth/west', [-8, 65, 6], [-6, 67, 8]);
const objective = (id: string, name: string) =>
  element('msm:objective', id, { criterion: 'dummy', name, display: 'none', render: 'integer' });
const CAPTURES = objective('demo:ctf/captures', 'Captures');
const POINTS = objective('demo:koth/points', 'Points');

/** Each team's base: its bed sealed under the base (it never breaks), its spawn inside. */
const TEAM_BASE: JsonObject = {
  type: 'team_base',
  bases: [
    { team: 'demo:red', bed: [-10, 60, 0], spawn: [-10, 65, 2] },
    { team: 'demo:blue', bed: [10, 60, 0], spawn: [10, 65, 2] },
  ],
  respawn_seconds: 3,
};

const FLAG: JsonObject = {
  type: 'flag',
  flags: [
    { team: 'demo:red', at: [-8, 65, 0], base: 'demo:ctf/red_base' },
    { team: 'demo:blue', at: [8, 65, 0], base: 'demo:ctf/blue_base' },
  ],
  worn: true,
  glows: true,
  home_after_seconds: 15,
  teammate_returns: true,
  needs_own_flag_home: true,
  captures: 'demo:ctf/captures',
};

const CTF = element('msm:game', 'demo:ctf', {
  type: 'capture_the_flag',
  name: 'Flags',
  players: { min: 2, max: 8 },
  round: round({
    win: [{ type: 'score_target', objective: 'demo:ctf/captures', target: 3, by: 'teams' }],
  }),
  mechanics: [TEAM_BASE, FLAG],
});

const HILL: JsonObject = {
  type: 'hill',
  hills: ['demo:koth/hill'],
  points: 'demo:koth/points',
  points_per_second: 1,
  contested: 'nobody',
  by: 'teams',
};

const KOTH = element('msm:game', 'demo:koth', {
  type: 'king_of_the_hill',
  name: 'Hill',
  players: { min: 2, max: 8 },
  round: round({
    win: [{ type: 'score_target', objective: 'demo:koth/points', target: 100, by: 'teams' }],
  }),
  mechanics: [TEAM_BASE, HILL],
});

/** Three hills, one counting at a time, moving every 5 seconds; by players, everyone scores. */
const MOVING = element('msm:game', 'demo:moving', {
  type: 'king_of_the_hill',
  name: 'Moving hill',
  players: { min: 1, max: 8 },
  round: round({
    win: [{ type: 'score_target', objective: 'demo:koth/points', target: 50, by: 'players' }],
  }),
  mechanics: [
    {
      ...HILL,
      hills: ['demo:koth/hill', 'demo:koth/east', 'demo:koth/west'],
      by: 'players',
      contested: 'everyone',
      move_seconds: 5,
    },
  ],
});

const GAMES = [CTF, KOTH, MOVING];
const PIECES = [RED, BLUE, RED_BASE, BLUE_BASE, HILL_A, HILL_B, HILL_C, CAPTURES, POINTS];
const OWN = ['flag', 'hill'];

async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [...GAMES, ...PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await lowerOn(bundle.target, kind.lower(one, bundle.target))));
  }
  return out;
}

const mechanicsOf = (one: Element): JsonObject[] =>
  ((one.data as JsonObject).mechanics as JsonObject[]) ?? [];

/** Every function file of `one`'s mechanics of `type`, by its path in the game's folder. */
function filesOf(one: Element, type: string, bundle: TargetBundle): Map<string, string[]> {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  const path = one.id.split(':')[1] as string;
  const prefix = `data/demo/function/msm_games/game/${path}/`;
  return new Map(
    mechanicsOf(one)
      .filter((mechanic) => mechanic.type === type)
      .flatMap((mechanic) => lowerMechanic(mechanic, context))
      .filter((file) => file.language === 'mcfunction' && file.path.startsWith(prefix))
      .map((file) => [
        file.path.slice(prefix.length, -'.mcfunction'.length),
        textOf(file).trimEnd().split('\n'),
      ]),
  );
}

describe('B884’s flags', () => {
  it('are listed, and read with their defaults', () => {
    expect(FLAG_LISTED).toBe(true);
    expect(HILL_LISTED).toBe(true);
    expect(MECHANIC_LISTED.flag).toBe(true);
    expect(MECHANIC_LISTED.hill).toBe(true);
    expect(readFlag({ type: 'flag', flags: [] })).toMatchObject({
      worn: true,
      glows: true,
      homeAfterSeconds: 15,
      teammateReturns: true,
      needsOwnFlagHome: true,
    });
    expect(readHill({ type: 'hill', hills: ['demo:a', 'demo:a', 'demo:b'] }).hills).toEqual([
      'demo:a',
      'demo:b',
    ]);
    expect(flagDye('demo:ctf/red')).toBe('red');
    expect(flagDye('demo:light_blue_team')).toBe('light_blue');
    expect(flagDye('demo:green')).toBe('green');
    expect(flagDye('demo:raiders')).toBe('white');
    expect(hillBarColour('demo:lime')).toBe('green');
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the mechanics of B884 lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    it('every function line passes the mcfunction checker with no error and no warning', async () => {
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
      expect(lines).toBeGreaterThan(200);
    }, 240_000);

    it('every JSON file passes its schema with no error and no unknown id', async () => {
      const tools = await toolsFor(bundle);
      for (const file of (await allFiles(bundle)).filter((entry) => entry.language === undefined)) {
        expect(file.schema, file.path).toBeDefined();
        const problems = validateJson(
          file.contents as Json,
          tools.schemas.resolveSchemaRef(file.schema as string),
          { registries: tools.registries },
        ).filter((problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id');
        expect(problems, file.path).toEqual([]);
      }
    });

    it('each mechanic’s generated ids are its files', () => {
      for (const one of GAMES) {
        const context = { element: one, namespace: 'demo', target: bundle.target };
        const ids = gamesGeneratedIds(one);
        for (const mechanic of mechanicsOf(one)) {
          if (!OWN.includes(String(mechanic.type))) continue;
          const files = lowerMechanic(mechanic, context);
          for (const [category, list] of Object.entries(generatedIdsOf(files, bundle.target))) {
            for (const id of list)
              expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
          }
        }
      }
    });

    it('K35: the banner with the curse on the head, the glow, the drop, the clock, the capture', () => {
      const files = filesOf(CTF, 'flag', bundle);
      const take = files.get('flag/take/0') ?? [];
      expect(take).toContain('execute in minecraft:overworld run setblock -8 65 0 minecraft:air');
      expect(take).toContain(
        'item replace entity @s armor.head with minecraft:red_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}] 1',
      );
      expect(take).toContain('effect give @s minecraft:glowing infinite 0 true');
      const tick = files.get('flag/tick') ?? [];
      // Taken by a player of another team in the red base, while the red flag is home.
      expect(tick[0]).toBe(
        'execute if score #ctf.flag.0 demo.msm_game matches 0 run execute as @a[tag=demo.game.ctf.in,tag=!demo.game.ctf.dead,gamemode=!spectator,team=!demo.red,tag=!demo.game.ctf.flag.carrier,tag=demo.area.ctf.red_base,limit=1] run function demo:msm_games/game/ctf/flag/take/0',
      );
      // Captured by blue in the blue base only while the blue flag is home.
      expect(tick).toContain(
        'execute if score #ctf.flag.0 demo.msm_game matches 1 if score #ctf.flag.1 demo.msm_game matches 0 run execute as @a[tag=demo.game.ctf.flag.carry.0,team=demo.blue,tag=demo.area.ctf.blue_base] run function demo:msm_games/game/ctf/flag/capture/0',
      );
      const drop = files.get('flag/drop/0') ?? [];
      expect(drop.some((line) => line.includes('summon minecraft:marker ~ ~ ~'))).toBe(true);
      expect(drop.some((line) => line.includes('summon minecraft:item_display ~ ~1 ~'))).toBe(true);
      // Home after 15 seconds, counted in ticks on the marker.
      expect(files.get('flag/dropped/0')).toContain(
        'execute if score @s demo.msm_flag matches 300.. run function demo:msm_games/game/ctf/flag/home/0',
      );
      expect(files.get('flag/capture/0')).toContain(
        'scoreboard players add @s demo.ctf.captures 1',
      );
      // The rejoin clean-up by the leave_game statistic (GL39).
      expect(files.get('flag/load')).toContain(
        'scoreboard objectives add demo.msm_left minecraft.custom:minecraft.leave_game',
      );
      expect(files.get('flag/rejoin')).toEqual([
        'execute as @a[scores={demo.msm_left=1..}] run function demo:msm_games/game/ctf/flag/rejoined',
      ]);
      // Hands back what it made when a round ends (E11).
      const reset = files.get('flag/reset') ?? [];
      expect(reset[0]).toBe('kill @e[tag=demo.game.ctf.flag.thing]');
      expect(reset).toContain(
        'execute in minecraft:overworld run setblock 8 65 0 minecraft:blue_banner',
      );
    });

    it('K36: teams counted on the hill, a contested hill scores nobody, boss bars for the teams', () => {
      const files = filesOf(KOTH, 'hill', bundle);
      const count = files.get('hill/count/0') ?? [];
      expect(count).toContain(
        'execute store result score #koth.hill.0.0 demo.msm_game if entity @a[tag=demo.game.koth.in,tag=!demo.game.koth.dead,gamemode=!spectator,tag=demo.area.koth.hill,team=demo.red]',
      );
      expect(count).toContain(
        'execute if score #koth.hill.0.1 demo.msm_game matches 1.. if score #koth.hill.0.teams demo.msm_game matches 1 run scoreboard players add @a[tag=demo.game.koth.in,tag=!demo.game.koth.dead,gamemode=!spectator,tag=demo.area.koth.hill,team=demo.blue,limit=1] demo.koth.points 1',
      );
      const start = files.get('hill/start') ?? [];
      expect(start).toContain('bossbar set demo:msm_games/game/koth/hill/0 max 100');
      expect(start).toContain('bossbar set demo:msm_games/game/koth/hill/1 color blue');
      expect(files.get('hill/end')).toContain('bossbar remove demo:msm_games/game/koth/hill/0');
      // A moving hill counts one hill at a time.
      const moving = filesOf(MOVING, 'hill', bundle);
      expect(moving.get('hill/second')?.slice(0, 3)).toEqual([
        'execute if score #moving.hill.at demo.msm_game matches 0 run function demo:msm_games/game/moving/hill/count/0',
        'execute if score #moving.hill.at demo.msm_game matches 1 run function demo:msm_games/game/moving/hill/count/1',
        'execute if score #moving.hill.at demo.msm_game matches 2 run function demo:msm_games/game/moving/hill/count/2',
      ]);
      expect(moving.get('hill/count/1')).toEqual([
        'scoreboard players add @a[tag=demo.game.moving.in,tag=!demo.game.moving.dead,gamemode=!spectator,tag=demo.area.koth.east] demo.koth.points 1',
      ]);
    });
  },
);

describe('the problems of B884’s mechanics', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function problemsOf(game: Element, pieces: readonly Element[] = PIECES): Problem[] {
    const input = {
      elements: [game, ...pieces],
      target: bundle?.target,
      registry: {},
    } as unknown as ValidationInput;
    return gameValidator.validate(input) as Problem[];
  }

  const codesOf = (game: Element, pieces?: readonly Element[]): string[] =>
    problemsOf(game, pieces).map((problem) => problem.code);

  const withMechanics = (game: Element, mechanics: Json[], data: Record<string, Json> = {}) =>
    element('msm:game', game.id, { ...(game.data as JsonObject), mechanics, ...data });

  const flagWith = (patch: Record<string, Json>, data: Record<string, Json> = {}) =>
    withMechanics(CTF, [TEAM_BASE, { ...FLAG, ...patch }], data);
  const hillWith = (patch: Record<string, Json>, data: Record<string, Json> = {}) =>
    withMechanics(KOTH, [TEAM_BASE, { ...HILL, ...patch }], data);
  const flags = FLAG.flags as JsonObject[];

  it('the three games have nothing above info', () => {
    for (const one of GAMES) {
      expect(
        problemsOf(one)
          .filter((problem) => problem.severity !== 'info')
          .map((problem) => `${problem.code} ${problem.path}`),
        one.id,
      ).toEqual([]);
    }
  });

  it.each<[string, () => string[]]>([
    [
      'games.flag.unknown-team',
      () => codesOf(flagWith({ flags: [flags[0] as Json, { ...flags[1], team: 'demo:green' }] })),
    ],
    [
      'games.flag.duplicate-team',
      () => codesOf(flagWith({ flags: [flags[0] as Json, { ...flags[1], team: 'demo:red' }] })),
    ],
    [
      'games.flag.unknown-area',
      () => codesOf(flagWith({ flags: [flags[0] as Json, { ...flags[1], base: 'demo:nowhere' }] })),
    ],
    ['games.flag.unknown-objective', () => codesOf(flagWith({ captures: 'demo:nothing' }))],
    [
      'games.flag.not-played',
      () =>
        codesOf(
          flagWith({
            flags: [
              flags[0] as Json,
              flags[1] as Json,
              { team: 'demo:yellow', at: [0, 65, 8], base: 'demo:koth/east' },
            ],
          }),
          [...PIECES, element('msm:team', 'demo:yellow', { name: 'Yellow', colour: 'yellow' })],
        ),
    ],
    [
      'games.flag.outside-base',
      () => codesOf(flagWith({ flags: [flags[0] as Json, { ...flags[1], at: [0, 65, 0] }] })),
    ],
    [
      'games.flag.shared-base',
      () =>
        codesOf(
          flagWith({ flags: [flags[0] as Json, { ...flags[1], base: 'demo:ctf/red_base' }] }),
        ),
    ],
    [
      'games.flag.colour',
      () =>
        codesOf(CTF, [
          ...PIECES.filter((one) => one.id !== 'demo:blue'),
          element('msm:team', 'demo:blue', { name: 'Blue', colour: 'gold' }),
        ]),
    ],
    ['games.hill.unknown-area', () => codesOf(hillWith({ hills: ['demo:nowhere'] }))],
    [
      'games.hill.duplicate-area',
      () => codesOf(hillWith({ hills: ['demo:koth/hill', 'demo:koth/hill'] })),
    ],
    ['games.hill.unknown-objective', () => codesOf(hillWith({ points: 'demo:nothing' }))],
    ['games.hill.no-teams', () => codesOf(withMechanics(KOTH, [HILL]))],
    ['games.hill.moves-nowhere', () => codesOf(hillWith({ move_seconds: 10 }))],
    ['games.hill.no-win', () => codesOf(hillWith({}, { round: round() }))],
  ])('%s', (code, codes) => {
    expect(codes()).toContain(code);
  });

  it('names every code', () => {
    expect(FLAG_PROBLEM_CODES).toHaveLength(8);
    expect(HILL_PROBLEM_CODES).toHaveLength(6);
  });
});

describe('B884’s mechanics in Try it', () => {
  beforeAll(warmUp, 60_000);

  /** The area's corner so the samples' places (y 60 to 68, within 11 of the middle) land in it. */
  const CORNER = { x: -24, y: 53, z: -24 };

  /** A floor, the sealed beds and a round started with Alex on red and Sam on blue. */
  async function started(game: Element) {
    const run = await play([game, ...PIECES], CORNER, [BEDS_TAG]);
    const { source, act, ticks } = run;
    source.practice.setUserAway(true);
    source.chat('/fill -16 64 -16 16 64 16 minecraft:stone');
    source.chat('/setblock -10 60 0 minecraft:red_bed[facing=north,part=foot]');
    source.chat('/setblock 10 60 0 minecraft:blue_bed[facing=north,part=foot]');
    act({ do: 'join', who: 'Alex', at: { pos: [-9.5, 65, 2.5] } });
    act({ do: 'join', who: 'Sam', at: { pos: [9.5, 65, 2.5] } });
    const path = game.id.split(':')[1] as string;
    source.chat(`/function demo:msm_games/game/${path}/start`);
    ticks(2);
    source.chat('/team join demo.red Alex');
    source.chat('/team join demo.blue Sam');
    return run;
  }

  const head = (run: Awaited<ReturnType<typeof started>>, name: string): string | undefined =>
    (
      run.source.functions.state.games as unknown as {
        slots: ReadonlyMap<string, ReadonlyMap<string, { id: string }>>;
      }
    ).slots
      .get(name)
      ?.get('armor.head')
      ?.id.replace(/^minecraft:air$/, '') || undefined;

  const block = (run: Awaited<ReturnType<typeof started>>, at: string, id: string) =>
    run.source.chat(`/execute if block ${at} ${id}`).result;

  it('flag: taken in its base, dropped at a death, sent home by a teammate, then captured', async () => {
    const run = await started(CTF);
    const { act, ticks, said, tags, score } = run;
    expect(BED_STATES.size).toBeGreaterThan(0);
    // Sam walks into the red base: the red flag is taken, worn and glowing.
    act({ do: 'walk', who: 'Sam', to: { pos: [-8.5, 65, 1.5] } });
    ticks(100);
    expect(said()).toContain('Sam took the Red flag.');
    expect(head(run, 'Sam')).toBe('minecraft:red_banner');
    expect(tags('Sam').has('demo.game.ctf.flag.carry.0')).toBe(true);
    expect(score('#ctf.flag.0', 'demo.msm_game')).toBe(1);
    // Alex knocks Sam out: the flag lies where Sam fell.
    act({ do: 'walk', who: 'Alex', to: { near: 'Sam' } } as never);
    ticks(10);
    act({ do: 'knock_out', who: 'Sam', by: 'Alex' });
    ticks(3);
    expect(said()).toContain('Sam dropped the Red flag.');
    expect(tags('Sam').has('demo.game.ctf.flag.carry.0')).toBe(false);
    // Alex, of the flag's team, stands by it: it goes home at once.
    expect(said()).toContain('The Red flag is back at its base.');
    expect(score('#ctf.flag.0', 'demo.msm_game')).toBe(0);
    // Sam comes back at the blue base, takes the red flag again and captures it at home.
    ticks(4 * 20);
    act({ do: 'walk', who: 'Sam', to: { pos: [-8.5, 65, 1.5] } });
    ticks(100);
    act({ do: 'walk', who: 'Sam', to: { pos: [8.5, 65, 1.5] } });
    ticks(100);
    expect(said()).toContain('Sam captured the Red flag.');
    expect(score('Sam', 'demo.ctf.captures')).toBe(1);
    expect(head(run, 'Sam')).toBeUndefined();
    expect(block(run, '-8 65 0', 'minecraft:red_banner')).toBe('ran');
  }, 60_000);

  it('flag: a capture waits while the own flag is away; a dropped flag goes home on its clock', async () => {
    const run = await started(CTF);
    const { act, ticks, said, score, source } = run;
    // Each takes the other's flag.
    act({ do: 'walk', who: 'Sam', to: { pos: [-8.5, 65, 1.5] } });
    act({ do: 'walk', who: 'Alex', to: { pos: [8.5, 65, 1.5] } });
    ticks(60);
    expect(score('#ctf.flag.0', 'demo.msm_game')).toBe(1);
    expect(score('#ctf.flag.1', 'demo.msm_game')).toBe(1);
    // Sam back in the blue base with the red flag: no capture, the blue flag is away.
    act({ do: 'walk', who: 'Sam', to: { pos: [8.5, 65, -1.5] } });
    ticks(60);
    expect(said()).not.toContain('Sam captured the Red flag.');
    expect(score('Sam', 'demo.ctf.captures') ?? 0).toBe(0);
    // Alex dies far from the blue base: the blue flag lies until its clock sends it home.
    act({ do: 'walk', who: 'Alex', to: { pos: [0.5, 65, 10.5] } });
    ticks(40);
    source.chat('/kill Alex');
    ticks(3);
    expect(score('#ctf.flag.1', 'demo.msm_game')).toBe(2);
    ticks(15 * 20 + 5);
    expect(said()).toContain('The Blue flag is back at its base.');
    // Now Sam, still in the blue base with the red flag, captures it.
    ticks(2);
    expect(said()).toContain('Sam captured the Red flag.');
  }, 60_000);

  it('flag: a carrier who leaves sends the flag home and is cleaned at the rejoin', async () => {
    const run = await started(CTF);
    const { act, ticks, said, tags, source } = run;
    act({ do: 'walk', who: 'Sam', to: { pos: [-8.5, 65, 1.5] } });
    ticks(100);
    expect(tags('Sam').has('demo.game.ctf.flag.carrier')).toBe(true);
    act({ do: 'leave', who: 'Sam' });
    ticks(2);
    expect(said()).toContain('The Red flag is back at its base.');
    act({ do: 'join', who: 'Sam', at: { pos: [9.5, 65, 2.5] } });
    ticks(2);
    expect(tags('Sam').has('demo.game.ctf.flag.carrier')).toBe(false);
    expect(head(run, 'Sam')).toBeUndefined();
    expect(
      source.chat('/execute if entity @a[name=Sam,nbt={active_effects:[{id:"minecraft:glowing"}]}]')
        .result,
    ).not.toBe('ran');
  }, 60_000);

  it('hill: a point a second for the only team on it, none while contested', async () => {
    const run = await started(KOTH);
    const { act, ticks, score } = run;
    const red = () => score('Alex', 'demo.koth.points') ?? 0;
    const blue = () => score('Sam', 'demo.koth.points') ?? 0;
    act({ do: 'walk', who: 'Alex', to: { pos: [0.5, 65, 0.5] } });
    ticks(30);
    const before = red();
    ticks(100);
    expect(red() - before).toBe(5);
    // Sam joins Alex on the hill: nobody scores.
    act({ do: 'walk', who: 'Sam', to: { pos: [1.5, 65, 0.5] } });
    ticks(60);
    const [r, b] = [red(), blue()];
    ticks(100);
    expect([red() - r, blue() - b]).toEqual([0, 0]);
  }, 60_000);

  it('hill: a moving hill counts one hill at a time and says where it went', async () => {
    const run = await started(MOVING);
    const { act, ticks, score, said } = run;
    act({ do: 'walk', who: 'Alex', to: { pos: [0.5, 65, 0.5] } });
    act({ do: 'walk', who: 'Sam', to: { pos: [7.5, 65, 7.5] } });
    ticks(70);
    const [a, s] = [score('Alex', 'demo.koth.points') ?? 0, score('Sam', 'demo.koth.points') ?? 0];
    expect(a).toBeGreaterThan(0);
    expect(s).toBe(0);
    ticks(5 * 20);
    expect(said()).toContain('The hill moved to East.');
    ticks(3 * 20);
    expect(score('Sam', 'demo.koth.points') ?? 0).toBeGreaterThan(0);
  }, 60_000);
});
