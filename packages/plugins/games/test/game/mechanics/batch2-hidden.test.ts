/**
 * The mechanics of B748 (ADR 0132 D2; plan `docs/PLAN-game-studio.md` B748): `disguise`, `plots`,
 * `themes`, `voting` and the win `most_points`, on every built-in target. Every function line of
 * the sample games (Hide and seek with a block look and with a mob look, Build battle with small
 * and with big plots, and a team game won by points) through `@msm/schemas/mcfunction` with no
 * error and no warning; the lines the B740 spike measured (K22 the hider's things and their
 * following, K25 the barrier boxes, moving back and the theme's roll, K28 the vote dialog); the
 * generated ids against the files; one case per problem code; and play-throughs in Try it's
 * function engine: a hider found by a hit on the interaction becomes a seeker, the last found by an
 * arrow and the seekers win; the hiders win when the time is up; a build battle plays from the
 * theme to the votes, and the plot with the most points wins.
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
import { DISGUISE_LISTED } from '../../../src/lowering/game/mechanics/disguise';
import { lowerMechanic } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import {
  boxFaces,
  PLOTS_LISTED,
  plotCentre,
  plotCorner,
  plotWalls,
  readPlots,
} from '../../../src/lowering/game/mechanics/plots';
import {
  THEMES_LISTED,
  themeChances,
  themeRanges,
} from '../../../src/lowering/game/mechanics/themes';
import {
  VOTING_LISTED,
  voteDialog,
  voteDialogData,
} from '../../../src/lowering/game/mechanics/voting';
import { MOST_POINTS_LISTED } from '../../../src/lowering/game/win/most-points';
import { DISGUISE_PROBLEM_CODES } from '../../../src/validators-mechanics/disguise';
import { PLOTS_PROBLEM_CODES } from '../../../src/validators-mechanics/plots';
import { THEMES_PROBLEM_CODES } from '../../../src/validators-mechanics/themes';
import { VOTING_PROBLEM_CODES } from '../../../src/validators-mechanics/voting';
import { MOST_POINTS_PROBLEM_CODES } from '../../../src/validators-wins/most-points';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { type Action, play, warmUp } from './sim-support';

const round = (extra: Record<string, Json> = {}): Json => ({
  kind: 'rounds',
  start: 'command',
  countdown: 0,
  win: [{ type: 'last_standing', by: 'players' }],
  after: 'stay',
  ...extra,
});

const team = (id: string, name: string, extra: Record<string, Json> = {}): Element =>
  element('msm:team', id, {
    name,
    colour: 'white',
    friendly_fire: false,
    see_invisible_friends: false,
    name_tags: 'always',
    collision: 'always',
    ...extra,
  });

const SEEKERS = team('demo:seekers', 'Seekers', { colour: 'red' });
const HIDERS = team('demo:hiders', 'Hiders', {
  colour: 'green',
  see_invisible_friends: true,
  name_tags: 'never',
  collision: 'never',
});
const POINTS = element('msm:objective', 'demo:points', {
  criterion: 'dummy',
  name: 'Points',
  display: 'sidebar',
  render: 'integer',
});
const RED = team('demo:red', 'Red', { colour: 'red' });
const BLUE = team('demo:blue', 'Blue', { colour: 'blue' });

const HIDE_ROLES: Json = [
  { id: 'seeker', name: 'Seekers', count: 1, team: 'demo:seekers' },
  { id: 'hider', name: 'Hiders', count: 'rest', team: 'demo:hiders' },
];

/** Hide and seek as its starter makes it: leaves, found every way, found hiders seek. */
const HIDE = element('msm:game', 'demo:hide', {
  type: 'hide_and_seek',
  name: 'Hide',
  players: { min: 2, max: 8 },
  round: round({ length: 120, win: [{ type: 'timer_ends', winner: 'role', role: 'hider' }] }),
  roles: HIDE_ROLES,
  mechanics: [
    {
      type: 'disguise',
      role: 'hider',
      as: 'block',
      block: 'minecraft:oak_leaves',
      block_state: { persistent: 'true' },
      found_by: ['hit', 'use', 'arrow', 'body_hit'],
      when_found: 'seeker',
      seeker_role: 'seeker',
    },
    { type: 'head_start', held: 'seeker', seconds: 5, blind: true },
  ],
});

/** A mob look: pigs, found by a hit or a use, found hiders out. */
const PIGS = element('msm:game', 'demo:pigs', {
  type: 'hide_and_seek',
  name: 'Pigs',
  players: { min: 2, max: 8 },
  round: round({ length: 120, win: [{ type: 'timer_ends', winner: 'role', role: 'hider' }] }),
  roles: HIDE_ROLES,
  mechanics: [
    {
      type: 'disguise',
      role: 'hider',
      as: 'mob',
      mob: 'minecraft:pig',
      found_by: ['hit', 'use'],
      when_found: 'out',
    },
  ],
});

const MOST_POINTS: Json = [{ type: 'most_points', objective: 'demo:points', by: 'players' }];

/** Build battle as its starter makes it, small: four 8 x 8 plots in rows of two. */
const BUILD = element('msm:game', 'demo:build', {
  type: 'build_battle',
  name: 'Build',
  players: { min: 2, max: 4 },
  round: round({ length: 60, win: MOST_POINTS }),
  mechanics: [
    {
      type: 'plots',
      origin: [-10, 64, -10],
      size: 8,
      height: 8,
      count: 4,
      per_row: 2,
      gap: 2,
      rewall_seconds: 5,
      move_back: true,
      reset_between_rounds: true,
    },
    {
      type: 'themes',
      themes: [
        { name: 'A castle', weight: 2 },
        { name: 'A ship', weight: 1 },
      ],
      show_title: true,
    },
    { type: 'voting', highest: 5, seconds_per_plot: 10, skip_own: true },
  ],
});

/** Big plots: a barrier box bigger than one fill, plots kept where they are. */
const BIG = element('msm:game', 'demo:big', {
  type: 'build_battle',
  name: 'Big',
  players: { min: 2, max: 2 },
  round: round({ length: 600, win: MOST_POINTS }),
  mechanics: [
    {
      type: 'plots',
      origin: [0, 64, 0],
      size: 64,
      height: 128,
      count: 2,
      per_row: 2,
      gap: 0,
      rewall_seconds: 30,
      move_back: false,
      reset_between_rounds: false,
    },
    { type: 'voting', highest: 10, seconds_per_plot: 30, skip_own: false },
  ],
});

/** A team game won by the team with the most points. */
const TEAMS = element('msm:game', 'demo:teams', {
  type: 'custom',
  name: 'Teams',
  players: { min: 2, max: 8 },
  round: round({
    length: 300,
    win: [{ type: 'most_points', objective: 'demo:points', by: 'teams' }],
  }),
  roles: [
    { id: 'red', name: 'Red', count: 1, team: 'demo:red' },
    { id: 'blue', name: 'Blue', count: 'rest', team: 'demo:blue' },
  ],
  mechanics: [],
});

const GAMES = [HIDE, PIGS, BUILD, BIG, TEAMS];
const PIECES = [SEEKERS, HIDERS, POINTS, RED, BLUE];
const MINE = ['disguise', 'plots', 'themes', 'voting'];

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

/** The function files of `element`'s mechanics of `type`, by their path in the game's folder. */
function filesOf(one: Element, type: string, bundle: TargetBundle): Map<string, string[]> {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  const prefix = `data/demo/function/msm_games/game/${one.id.split(':')[1]}/`;
  return new Map(
    mechanicsOf(one)
      .filter((mechanic) => mechanic.type === type)
      .flatMap((mechanic) => lowerMechanic(mechanic, context))
      .filter((file) => file.language === 'mcfunction')
      .map((file) => [
        file.path.slice(prefix.length, -'.mcfunction'.length),
        textOf(file).trimEnd().split('\n'),
      ]),
  );
}

/** Every function line of a game, round and mechanics, in one list. */
async function gameLines(one: Element, bundle: TargetBundle): Promise<string[]> {
  const kind = gamesKinds.find((entry) => entry.id === one.kind);
  return ((await kind?.lower(one, bundle.target)) ?? [])
    .filter((file) => file.language === 'mcfunction')
    .flatMap((file) => textOf(file).split('\n'));
}

describe('B748’s parts are listed', () => {
  it('sets every flag', () => {
    expect([
      DISGUISE_LISTED,
      PLOTS_LISTED,
      THEMES_LISTED,
      VOTING_LISTED,
      MOST_POINTS_LISTED,
    ]).toEqual([true, true, true, true, true]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the mechanics of B748 lowered for %s',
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
        expect(lines).toBeGreaterThan(400);
      },
      240_000,
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'the hurt advancement is the target’s data form, the seekers’ team as its source',
      async () => {
        const all = await allFiles(bundle);
        const hurt = all.find((file) =>
          /^data\/demo\/[^/]+\/msm_games\/game\/hide\/disguise\/hurt\.json$/.test(file.path),
        );
        expect(hurt?.contents).toEqual({
          criteria: {
            hurt: {
              trigger: 'minecraft:entity_hurt_player',
              conditions: { damage: { source_entity: { 'minecraft:team': 'demo.seekers' } } },
            },
          },
          rewards: { function: 'demo:msm_games/game/hide/disguise/hurt' },
        });
        // The mob look found only by a hit or a use has no advancement.
        expect(all.some((file) => file.path.includes('/game/pigs/disguise/hurt'))).toBe(false);
      },
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'each mechanic’s generated ids are its files',
      () => {
        for (const one of GAMES) {
          const context = { element: one, namespace: 'demo', target: bundle.target };
          for (const mechanic of mechanicsOf(one)) {
            if (!MINE.includes(String(mechanic.type))) continue;
            const files = lowerMechanic(mechanic, context);
            const ids = gamesGeneratedIds(one);
            for (const [category, list] of Object.entries(generatedIdsOf(files, bundle.target))) {
              for (const id of list) {
                expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
              }
            }
          }
        }
      },
    );

    // Lowers a game whose kill pairs or menus need the target's data forms (ADR 0132).
    it.runIf(bundle.target.dataForms !== undefined)(
      'K22: the hider emptied and invisible, a block display and an interaction kept on them',
      () => {
        const lines = linesOf(HIDE, 'disguise', bundle);
        expect(lines).toContain('clear @s * 2147483647');
        expect(lines).toContain('effect give @s minecraft:invisibility infinite 0 true');
        expect(lines).toContain(
          'summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["demo.game.hide.disguise.look","demo.game.hide.disguise.new"],block_state:{id:"minecraft:oak_leaves",properties:{persistent:"true"}},teleport_duration:1}',
        );
        expect(lines).toContain(
          'summon minecraft:interaction ~ ~ ~ {Tags:["demo.game.hide.disguise.catch","demo.game.hide.disguise.new"],width:1.0f,height:1.0f,response:1b}',
        );
        expect(lines).toContain(
          'execute as @e[type=minecraft:block_display,tag=demo.game.hide.disguise.look] if score @s demo.msm_disguise = #hide.disguise_current demo.msm_disguise run tp @s ~-0.5 ~ ~-0.5',
        );
        // B753: a hider numbered within the pool (the game's most players, 8) finds their things by
        // halving the range on their number, then moves them by the number's tag.
        const files = filesOf(HIDE, 'disguise', bundle);
        const fnOf = (name: string) => `demo:msm_games/game/hide/disguise/${name}`;
        expect(files.get('disguise/tick')?.slice(0, 2)).toEqual([
          `execute as @a[tag=demo.game.hide.disguised] at @s run execute if score @s demo.msm_disguise matches 1..8 run function ${fnOf('to/1_8')}`,
          `execute as @a[tag=demo.game.hide.disguised] at @s run execute unless score @s demo.msm_disguise matches 1..8 run function ${fnOf('follow')}`,
        ]);
        expect(files.get('disguise/to/1_8')).toEqual([
          `execute if score @s demo.msm_disguise matches 1..4 run function ${fnOf('to/1_4')}`,
          `execute if score @s demo.msm_disguise matches 5..8 run function ${fnOf('to/5_8')}`,
        ]);
        expect(files.get('disguise/to/3_4')).toEqual([
          'execute if score @s demo.msm_disguise matches 3 run tp @e[type=minecraft:block_display,tag=demo.game.hide.disguise.n3,limit=1] ~-0.5 ~ ~-0.5',
          'execute if score @s demo.msm_disguise matches 3 run tp @e[type=minecraft:interaction,tag=demo.game.hide.disguise.n3,limit=1] ~ ~ ~',
          'execute if score @s demo.msm_disguise matches 4 run tp @e[type=minecraft:block_display,tag=demo.game.hide.disguise.n4,limit=1] ~-0.5 ~ ~-0.5',
          'execute if score @s demo.msm_disguise matches 4 run tp @e[type=minecraft:interaction,tag=demo.game.hide.disguise.n4,limit=1] ~ ~ ~',
        ]);
        expect([...files.keys()].filter((name) => name.startsWith('disguise/to/')).sort()).toEqual(
          ['1_2', '1_4', '1_8', '3_4', '5_6', '5_8', '7_8'].map((name) => `disguise/to/${name}`),
        );
        // The things are tagged with the number when they are made; past the pool, the score's way.
        expect(files.get('disguise/pool')).toContain(
          'execute if score @s demo.msm_disguise matches 3 run tag @e[tag=demo.game.hide.disguise.new] add demo.game.hide.disguise.n3',
        );
        expect(files.get('disguise/pool')).toHaveLength(8);
        // A mob look stays hittable: never Invulnerable.
        const pigs = linesOf(PIGS, 'disguise', bundle);
        expect(pigs).toContain(
          'summon minecraft:pig ~ ~ ~ {Tags:["demo.game.pigs.disguise.look","demo.game.pigs.disguise.new"],NoAI:1b,Silent:1b,PersistenceRequired:1b}',
        );
        expect(pigs.join('\n')).not.toContain('Invulnerable');
      },
    );

    it('K25: barrier boxes, moving back, faces for a box too big for one fill', () => {
      const lines = linesOf(BUILD, 'plots', bundle);
      expect(lines).toContain(
        'execute in minecraft:overworld run fill -11 63 -11 -2 73 -2 minecraft:barrier outline',
      );
      expect(lines).toContain(
        'execute in minecraft:overworld run execute as @a[tag=demo.game.build.in,scores={demo.msm_plot=1}] unless entity @s[x=-10,y=64,z=-10,dx=7,dy=8,dz=7] run tp @s -6 65 -6',
      );
      expect(lines).toContain('gamemode creative @s');
      const big = linesOf(BIG, 'plots', bundle);
      expect(big.some((line) => line.endsWith('outline'))).toBe(false);
      expect(big.filter((line) => line.includes('minecraft:barrier')).length).toBeGreaterThan(6);
      // Kept plots: no reset, no moving back.
      expect(big.some((line) => line.includes('minecraft:air'))).toBe(false);
      expect(big.some((line) => line.includes('unless entity'))).toBe(false);
    });

    it('K25: the theme rolled by weight and shown as a title', () => {
      const lines = linesOf(BUILD, 'themes', bundle);
      expect(lines).toContain(
        'execute store result score #build.theme_roll demo.msm_game run random value 1..3',
      );
      expect(lines).toContain(
        'execute if score #build.theme_roll demo.msm_game matches 1..2 run function demo:msm_games/game/build/themes/0',
      );
      expect(lines).toContain('title @a[tag=demo.game.build.in] title {"text":"A castle"}');
    });

    it('K28: the vote by trigger from a dialog that does not pause, the numbers by a macro', () => {
      const lines = linesOf(BUILD, 'voting', bundle);
      const show = lines.find((line) => line.startsWith('$dialog show'));
      expect(show).toBeDefined();
      expect(show).toContain('template:"trigger demo.msm_vote set $(choice)"');
      expect(show).toContain('pause:false');
      expect(show).toContain('title:{text:"Plot $(plot) of $(count)"}');
      expect(show).toContain('@a[tag=demo.game.build.in,tag=!demo.game.build.judged]');
      expect(lines).toContain(
        'data modify storage demo:msm_games/game/build/voting choice set value "$(choice)"',
      );
      expect(lines).toContain(
        'function demo:msm_games/game/build/voting/show with storage demo:msm_games/game/build/voting',
      );
      // Out-of-range votes are left out of the tally.
      expect(
        lines.some((line) =>
          line.startsWith(
            'execute as @a[tag=demo.game.build.in,tag=!demo.game.build.judged,scores={demo.msm_vote=1..5}] run scoreboard players operation #build.vote_sum',
          ),
        ),
      ).toBe(true);
    });

    it('most points: the round’s time-up hands over to the judging, the winner found at the end', async () => {
      const lines = await gameLines(BUILD, bundle);
      expect(lines).toContain('function demo:msm_games/game/build/voting/time_up');
      expect(lines).toContain(
        'scoreboard players set @a[tag=demo.game.build.player] demo.points 0',
      );
      expect(lines).toContain(
        'execute if score #build.state demo.msm_game matches 3 if score #build.top_won demo.msm_game matches 0 run function demo:msm_games/game/build/win/0/top',
      );
      const teams = await gameLines(TEAMS, bundle);
      expect(teams).toContain(
        'execute if score #teams.team_sum_1 demo.msm_game = #teams.best demo.msm_game run function demo:msm_games/game/teams/win/0/team/1',
      );
    });
  },
);

describe('the plots’ places', () => {
  const settings = readPlots(mechanicsOf(BUILD)[0] as JsonObject);
  it('lays plots in rows, a pitch of the size, two walls and the gap apart', () => {
    expect(plotCorner(settings, 1)).toEqual([-10, 64, -10]);
    expect(plotCorner(settings, 2)).toEqual([2, 64, -10]);
    expect(plotCorner(settings, 3)).toEqual([-10, 64, 2]);
    expect(plotCentre(settings, 4)).toEqual([6, 65, 6]);
    expect(plotWalls(settings, 1)).toEqual({ min: [-11, 63, -11], max: [-2, 73, -2] });
  });
  it('splits a box into six faces that cover its shell once', () => {
    const faces = boxFaces({ min: [0, 0, 0], max: [3, 3, 3] });
    const cells = new Set<string>();
    let count = 0;
    for (const { min, max } of faces) {
      for (let x = min[0]; x <= max[0]; x += 1)
        for (let y = min[1]; y <= max[1]; y += 1)
          for (let z = min[2]; z <= max[2]; z += 1) {
            cells.add(`${x},${y},${z}`);
            count += 1;
          }
    }
    expect(cells.size).toBe(4 * 4 * 4 - 2 * 2 * 2);
    expect(count).toBe(cells.size);
  });
  it('gives each theme its range and chance', () => {
    const themes = [
      { name: 'a', weight: 2 },
      { name: 'b', weight: 1 },
      { name: 'c', weight: 1 },
    ];
    expect(themeRanges(themes)).toEqual([
      [1, 2],
      [3, 3],
      [4, 4],
    ]);
    expect(themeChances(themes)).toEqual([50, 25, 25]);
  });
  it('writes a vote dialog with one option a score', () => {
    const dialog = voteDialog('demo', { highest: 3, secondsPerPlot: 10, skipOwn: true });
    expect(dialog).toContain('options:[{id:"1",display:{text:"1"},initial:true}');
    expect(dialog).toContain('{id:"3",display:{text:"3"}}]');
  });
});

describe('the problems of B748’s parts', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function codesOf(data: Record<string, Json>, pieces: readonly Element[] = PIECES): string[] {
    const game = element('msm:game', 'demo:g', {
      type: 'custom',
      name: 'G',
      players: { min: 2, max: 8 },
      round: round(),
      mechanics: [],
      ...data,
    });
    const input = {
      elements: [game, ...pieces],
      target: bundle?.target,
      registry: {},
    } as unknown as ValidationInput;
    return (gameValidator.validate(input) as Problem[]).map((problem) => problem.code);
  }

  it('the sample games have none above info', () => {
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
        problems.map((problem) => `${problem.code} ${problem.message}`),
        one.id,
      ).toEqual([]);
    }
  });

  const disguise = (extra: Record<string, Json>): Json => ({
    type: 'disguise',
    role: 'hider',
    as: 'block',
    block: 'minecraft:oak_leaves',
    found_by: ['hit'],
    when_found: 'out',
    ...extra,
  });
  const plots = (extra: Record<string, Json> = {}): Json => ({
    type: 'plots',
    origin: [0, 64, 0],
    size: 8,
    height: 8,
    count: 8,
    per_row: 4,
    gap: 2,
    rewall_seconds: 5,
    move_back: true,
    reset_between_rounds: true,
    ...extra,
  });
  const voting: Json = { type: 'voting', highest: 5, seconds_per_plot: 10, skip_own: true };

  it.each<[string, Record<string, Json>]>([
    [
      'games.disguise.unknown-role',
      { roles: HIDE_ROLES, mechanics: [disguise({ role: 'nobody' })] },
    ],
    ['games.disguise.no-look', { roles: HIDE_ROLES, mechanics: [disguise({ as: 'mob' })] }],
    [
      'games.disguise.no-seekers',
      { roles: HIDE_ROLES, mechanics: [disguise({ when_found: 'seeker' })] },
    ],
    [
      'games.disguise.no-team',
      {
        roles: [
          { id: 'seeker', name: 'Seekers', count: 1 },
          { id: 'hider', name: 'Hiders', count: 'rest', team: 'demo:hiders' },
        ],
        mechanics: [disguise({ found_by: ['arrow'], seeker_role: 'seeker' })],
      },
    ],
    [
      'games.disguise.name-tags',
      {
        roles: [
          { id: 'seeker', name: 'Seekers', count: 1, team: 'demo:seekers' },
          { id: 'hider', name: 'Hiders', count: 'rest', team: 'demo:red' },
        ],
        mechanics: [disguise({})],
      },
    ],
    [
      'games.disguise.hider-kit',
      {
        roles: [
          { id: 'seeker', name: 'Seekers', count: 1, team: 'demo:seekers' },
          { id: 'hider', name: 'Hiders', count: 'rest', team: 'demo:hiders', kit: 'demo:kit' },
        ],
        mechanics: [disguise({})],
      },
    ],
    ['games.plots.too-few', { mechanics: [plots({ count: 2 })] }],
    ['games.plots.out-of-world', { mechanics: [plots({ origin: [0, 300, 0], height: 64 })] }],
    [
      'games.themes.same-name',
      {
        mechanics: [
          {
            type: 'themes',
            themes: [
              { name: 'A ship', weight: 1 },
              { name: 'a ship', weight: 1 },
            ],
            show_title: true,
          },
        ],
      },
    ],
    [
      'games.themes.no-plots',
      { mechanics: [{ type: 'themes', themes: [{ name: 'A', weight: 1 }], show_title: false }] },
    ],
    ['games.voting.no-plots', { mechanics: [voting] }],
    ['games.voting.no-points', { mechanics: [plots(), voting] }],
    ['games.voting.no-length', { mechanics: [plots(), voting] }],
    [
      'games.most-points.no-objective',
      {
        round: round({ win: [{ type: 'most_points', objective: 'demo:nothing', by: 'players' }] }),
      },
    ],
    [
      'games.most-points.no-end',
      { round: round({ win: [{ type: 'most_points', objective: 'demo:points', by: 'players' }] }) },
    ],
  ])('%s', (code, data) => {
    expect(codesOf(data)).toContain(code);
  });

  it('lists every code it reports, and none is “not ready” any more', () => {
    expect([
      ...DISGUISE_PROBLEM_CODES,
      ...PLOTS_PROBLEM_CODES,
      ...THEMES_PROBLEM_CODES,
      ...VOTING_PROBLEM_CODES,
      ...MOST_POINTS_PROBLEM_CODES,
    ]).toHaveLength(15);
    for (const one of GAMES) {
      const input = {
        elements: [one, ...PIECES],
        target: bundle.target,
        registry: {},
      } as unknown as ValidationInput;
      expect(
        (gameValidator.validate(input) as Problem[]).map((problem) => problem.code),
      ).not.toContain('games.not-ready');
    }
  });
});

describe('B748’s parts in Try it', () => {
  beforeAll(warmUp, 60_000);

  /** The area's corner so the samples' places (y 64 or 65, within 20 of the middle) land in it. */
  const CORNER = { x: -24, y: 52, z: -24 };
  /** The practice actions B745 added, which `Action` leaves out. */
  type More =
    | Action
    | { do: 'shoot'; who: string; target: string }
    | { do: 'use_thing'; who: string; type: string }
    | { do: 'trigger'; who: string; objective: string; value?: number }
    | { do: 'pick'; who: string; choice?: string | number; dialog?: JsonObject }
    | { do: 'place'; who: string; at: [number, number, number]; block: string };

  /** The players of a role, in join order. */
  const roleOf = (tags: (name: string) => ReadonlySet<string>, names: string[], role: string) =>
    names.filter((name) => tags(name).has(`demo.game.hide.role.${role}`));

  it('Hide and seek: a hit finds a hider, who seeks; an arrow finds the last; the seekers win', async () => {
    const { source, ticks, tags, said } = await play([HIDE, ...PIECES], CORNER);
    const act = (action: More) => source.practice.act(action as Action);
    source.practice.setUserAway(true);
    const names = ['Alex', 'Sam', 'Kim'];
    names.forEach((who, i) => {
      act({ do: 'join', who, at: { pos: [i * 6.5, 65, 0.5] } });
    });
    source.chat('/function demo:msm_games/game/hide/start');
    ticks(2);
    const [seeker] = roleOf(tags, names, 'seeker');
    const hiders = roleOf(tags, names, 'hider');
    expect(seeker).toBeDefined();
    expect(hiders).toHaveLength(2);
    for (const one of hiders) expect(tags(one).has('demo.game.hide.disguised')).toBe(true);
    // A block display and an interaction for each hider, on them.
    const things = () =>
      [
        ...(
          source.functions.state.games as unknown as { things: Map<string, { type: string }> }
        ).things.values(),
      ].map((one) => one.type);
    expect(things().filter((type) => type === 'minecraft:block_display')).toHaveLength(2);
    expect(things().filter((type) => type === 'minecraft:interaction')).toHaveLength(2);
    ticks(6 * 20);
    expect(said()).toContain('Go! Seekers can move.');
    // The seeker hits the nearest interaction: that hider is found and seeks.
    expect(act({ do: 'hit_thing', who: seeker as string, type: 'minecraft:interaction' }).ok).toBe(
      true,
    );
    ticks(2);
    const first = hiders.find((one) => !tags(one).has('demo.game.hide.disguised'));
    expect(first).toBeDefined();
    expect(tags(first as string).has('demo.game.hide.role.seeker')).toBe(true);
    expect(said()).toContain(`${first} was found!`);
    expect(things().filter((type) => type === 'minecraft:block_display')).toHaveLength(1);
    // The new seeker shoots the last hider: found by the advancement, and the seekers win.
    const last = hiders.find((one) => one !== first) as string;
    expect(act({ do: 'shoot', who: first as string, target: last }).ok).toBe(true);
    ticks(2);
    expect(said()).toContain('Every hider was found.');
    expect(said().some((line) => line.endsWith('won the round of Hide!'))).toBe(true);
    for (const one of names) expect(tags(one).has('demo.game.hide.winner')).toBe(true);
    // The things are gone at the end.
    expect(things().filter((type) => type === 'minecraft:interaction')).toHaveLength(0);
  });

  it('Hide and seek: the look and the catch box keep up with a walk, a teleport and a shared spot (B753)', async () => {
    const id = 'hide';
    const { source, ticks, tags } = await play([HIDE, ...PIECES], CORNER);
    const act = (action: More) => source.practice.act(action as Action);
    source.practice.setUserAway(true);
    const names = ['Alex', 'Sam', 'Kim'];
    source.chat('/fill -4 64 -4 28 64 28 minecraft:stone');
    names.forEach((who, i) => {
      act({ do: 'join', who, at: { pos: [i * 6.5, 65, 0.5] } });
    });
    source.chat(`/function demo:msm_games/game/${id}/start`);
    ticks(2);
    const hiders = names.filter((name) => tags(name).has(`demo.game.${id}.role.hider`)) as [
      string,
      string,
    ];
    expect(hiders).toHaveLength(2);
    const things = () => [
      ...(
        source.functions.state.games as unknown as {
          things: Map<string, { type: string; pos: { x: number; y: number; z: number } }>;
        }
      ).things.values(),
    ];
    const at = (who: string) =>
      source.practice.all().find((one) => one.name === who)?.pos as {
        x: number;
        y: number;
        z: number;
      };
    const count = (type: string, pos: { x: number; y: number; z: number }, dx: number) =>
      things().filter(
        (one) =>
          one.type === type &&
          Math.abs(one.pos.x - (pos.x + dx)) < 1e-6 &&
          Math.abs(one.pos.y - pos.y) < 1e-6 &&
          Math.abs(one.pos.z - (pos.z + dx)) < 1e-6,
      ).length;
    // Each hider has a look at the block's corner and a catch box at the feet, wherever they are.
    const onEach = () => {
      for (const who of hiders) {
        const pos = at(who);
        const there = hiders.filter((other) => {
          const p = at(other);
          return p.x === pos.x && p.y === pos.y && p.z === pos.z;
        }).length;
        expect(count('minecraft:block_display', pos, -0.5), `${who}'s look`).toBe(there);
        expect(count('minecraft:interaction', pos, 0), `${who}'s catch box`).toBe(there);
      }
    };
    onEach();
    ticks(5);
    onEach();
    act({ do: 'walk', who: hiders[0], to: { pos: [3.5, 65, 4.5] } });
    ticks(30);
    onEach();
    source.chat(`/tp ${hiders[1]} 20.5 65 20.5`);
    ticks(1);
    onEach();
    // Both on one spot: the one who came second still brings their own things.
    source.chat(`/tp ${hiders[0]} 20.5 65 20.5`);
    ticks(1);
    onEach();
    source.chat(`/tp ${hiders[1]} 10.5 65 10.5`);
    source.chat(`/tp ${hiders[0]} 10.5 65 10.5`);
    ticks(1);
    onEach();
    // A hider numbered past the pool of 8 (the game's most) finds their things by the score:
    // the second hider dressed again as number 9, their old things gone first.
    source.chat(`/tp ${hiders[1]} 2.5 65 12.5`);
    ticks(1);
    source.chat(`/execute at ${hiders[1]} run kill @e[type=!minecraft:player,distance=..1]`);
    source.chat('/scoreboard players set #hide.disguise_next demo.msm_disguise 8');
    source.chat(
      `/execute as ${hiders[1]} at @s run function demo:msm_games/game/hide/disguise/wear`,
    );
    ticks(1);
    onEach();
    source.chat(`/tp ${hiders[1]} 6.5 65 12.5`);
    ticks(1);
    onEach();
  });

  it('Hide and seek: a hider who pokes another’s disguise finds nobody; the hiders win on time', async () => {
    const { source, ticks, tags, said } = await play([HIDE, ...PIECES], CORNER);
    const act = (action: More) => source.practice.act(action as Action);
    source.practice.setUserAway(true);
    const names = ['Alex', 'Sam', 'Kim'];
    names.forEach((who, i) => {
      act({ do: 'join', who, at: { pos: [i * 6.5, 65, 0.5] } });
    });
    source.chat('/function demo:msm_games/game/hide/start');
    ticks(2);
    const hiders = roleOf(tags, names, 'hider');
    expect(
      act({ do: 'use_thing', who: hiders[0] as string, type: 'minecraft:interaction' }).ok,
    ).toBe(true);
    ticks(2);
    for (const one of hiders) expect(tags(one).has('demo.game.hide.disguised')).toBe(true);
    ticks(121 * 20);
    expect(said().some((line) => line.endsWith('won the round of Hide!'))).toBe(true);
    for (const one of hiders) expect(tags(one).has('demo.game.hide.winner')).toBe(true);
  });

  it('Build battle: plots, a theme, builds, votes, and the most points win', async () => {
    const { source, ticks, tags, said, score } = await play([BUILD, ...PIECES], CORNER);
    const act = (action: More) => source.practice.act(action as Action);
    source.practice.setUserAway(true);
    const names = ['Alex', 'Sam', 'Kim'];
    names.forEach((who, i) => {
      act({ do: 'join', who, at: { pos: [i * 2.5, 65, 0.5] } });
    });
    source.chat('/function demo:msm_games/game/build/start');
    ticks(2);
    // The theme picked (its words are said in the chat with the round's start).
    expect([1, 2]).toContain(score('#build.theme', 'demo.msm_game'));
    const plotOf = (who: string) => score(who, 'demo.msm_plot');
    expect(names.map(plotOf).sort()).toEqual([1, 2, 3]);
    expect(source.functions.state.games.gameMode('Alex')).toBe('creative');
    // A builder who walks out is moved back.
    const settings = readPlots(mechanicsOf(BUILD)[0] as JsonObject);
    for (const who of names) {
      const [x, y, z] = plotCorner(settings, plotOf(who) as number);
      expect(
        act({ do: 'place', who, at: [x + 2, y + 1, z + 2], block: 'minecraft:stone' }).ok,
      ).toBe(true);
      expect(act({ do: 'trigger', who, objective: 'demo.msm_built', value: 1 }).ok).toBe(true);
    }
    ticks(21);
    expect(said()).toContain('Building is over: now everyone judges each plot in turn.');
    // Each plot in turn: the others vote; plot 1's builder gets the most. A practice player's
    // screen is not Try it's, so the pick names the dialog (its template is what counts).
    const dialog = voteDialogData('demo', { highest: 5, secondsPerPlot: 10, skipOwn: true });
    const builderOf = (k: number) => names.find((who) => plotOf(who) === k) as string;
    for (let k = 1; k <= 3; k += 1) {
      for (const who of names) {
        if (who === builderOf(k)) continue;
        const picked = act({ do: 'pick', who, choice: k === 1 ? 5 : 2, dialog });
        expect(picked.ok, `${who} on ${k}: ${picked.said}`).toBe(true);
      }
      ticks(21);
    }
    expect(score(builderOf(1), 'demo.points')).toBe(10);
    expect(score(builderOf(2), 'demo.points')).toBe(4);
    expect(said()).toContain(`${builderOf(1)} won the round of Build!`);
    expect(tags(builderOf(1)).has('demo.game.build.winner')).toBe(true);
    expect(tags(builderOf(2)).has('demo.game.build.winner')).toBe(false);
  });
});
