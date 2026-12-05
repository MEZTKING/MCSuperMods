/**
 * The mechanic `flag` of `msm:game` (ADR 0132 D12; B884, the B880 spike's K35 and limits GL39 and
 * GL41): each team has a flag, a banner standing at home in its base; a player of another team
 * takes it by walking into that base, carries it (the banner on the head, glowing) and captures it
 * by walking into their own base, while their own flag is at home. Capture the flag.
 *
 * A flag's state is a holder on the game's objective, `#<path>.flag.<j>` (the flags numbered `<j>`
 * in order): 0 at home, 1 carried, 2 dropped. Its carrier carries the tags `flag.carrier` and
 * `flag.carry.<j>`. The bases are `msm:area`s: an area's own tick tags the players inside it
 * (`<ns>.area.<path>`), so taking and capturing read that tag. The banner is
 * `minecraft:<dye>_banner`, the dye named in the team's id (`ctf:red` is red; a team whose id names
 * no dye has a white flag, and the check says so when the team's colour differs: Try it finds a
 * carrier by the banner of the team's chat colour, B882).
 *
 * - **Taking** (K35): a player in the round, alive and of another team, in the base of a flag at
 *   home: the banner block goes, the taker wears the banner with the curse of vanishing on the head
 *   (`worn`, by the target's fragment `flag_banner`, so it is not dropped at a death) and glows
 *   (`glows`, `effect give ... infinite`), and everyone is told.
 * - **Dropping:** the carrier dies (the round's `player_died` hook): the flag lies where they died
 *   as a marker and an `item_display` of the banner; the marker counts ticks on `<ns>.msm_flag`.
 * - **Going home:** a dropped flag touched by a teammate of its team (`teammate_returns`, within
 *   1.5 blocks) goes home at once, touched by a player of another team is taken again, and else
 *   goes home after `home_after_seconds` (15 by default, E8; K35 measured 300 ticks). A carried flag
 *   whose carrier left the game, or was put out of the round, goes home the next tick.
 * - **Capturing:** a carrier in their own team's base, while their own flag is at home
 *   (`needs_own_flag_home`, E8): the capturer scores 1 on the captures objective (a `score_target`
 *   win by teams sums a team's players, B724), the flag goes home, and everyone is told.
 * - **A carrier who leaves** (GL39): saved with the banner, the tags and the glow; at the rejoin
 *   the statistic `leave_game` (`<ns>.msm_left`) is above 0, so the plugin's tick cleans them.
 * - **Handing back** (E11): when a round ends or is stopped every marker and display goes, every
 *   carrier is cleaned (tags, glow, the banner off the head) and every banner stands at home again.
 *
 * Where a team's players start and come back is not this mechanic's: the type gives each team a
 * base with `team_base` (its bed out of reach under the base, so it never breaks).
 *
 * Functions under `<ns>:msm_games/game/<path>/flag/`:
 *
 * - `load` (every load): the clock's and the leaving's objectives;
 * - `rejoin` (the plugin's tick, always): a player whose `leave_game` rose is `rejoined`;
 * - `start` (hook `starting`) and `end` (hooks `ended`, `stopped`): `reset`, every flag at home;
 * - `tick` (hook `tick`): taking, capturing, the dropped flags' clocks, a carrier gone;
 * - `died` (hook `player_died`, as the player) and `out` (hook `player_out`, as the player);
 * - `take/<j>`, `drop/<j>`, `dropped/<j>`, `retake/<j>`, `home/<j>`, `capture/<j>`: one flag's
 *   steps; `clean` (as a carrier) and `rejoined` (as a rejoining player).
 */
import type { Json, JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import {
  areaTag,
  bool,
  GamesLoweringError,
  isRecord,
  num,
  objectiveName,
  sharedFunctionFiles,
  splitId,
  titleOf,
} from '../../shared-functions';
import { refOrUndefined } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';
import { fillFragment } from './tracker';

/**
 * Whether the Game Studio offers `flag` and its lowering is real: `true` since B884. While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const FLAG_LISTED = true;

/** How long a dropped flag lies before it goes home by itself, by default (E8). */
export const FLAG_HOME_SECONDS = 15;

/** The sixteen dyes, longest names first so `light_blue` is found before `blue`. */
export const FLAG_DYES = Object.freeze([
  'light_blue',
  'light_gray',
  'magenta',
  'orange',
  'yellow',
  'purple',
  'brown',
  'black',
  'white',
  'green',
  'lime',
  'pink',
  'gray',
  'cyan',
  'blue',
  'red',
] as const);

/** A dye of a banner. */
export type FlagDye = (typeof FLAG_DYES)[number];

/**
 * The dye of a team's flag: the dye its id names (the last part of the path, as words: `ctf/red`,
 * `light_blue_team`), else white.
 */
export function flagDye(teamId: string): FlagDye {
  const last = splitId(teamId).path.split('/').pop() ?? '';
  const words = `_${last.replaceAll('-', '_')}_`;
  return FLAG_DYES.find((dye) => words.includes(`_${dye}_`)) ?? 'white';
}

/** One team's flag, read. */
export interface FlagSettings {
  /** The team's element id. */
  readonly team: string;
  readonly at: readonly [number, number, number];
  /** The base's `msm:area` id. */
  readonly base: string;
  readonly dye: FlagDye;
}

/** The settings of a `flag` mechanic, with their defaults. */
export interface FlagMechanicSettings {
  readonly flags: readonly FlagSettings[];
  readonly worn: boolean;
  readonly glows: boolean;
  readonly homeAfterSeconds: number;
  readonly teammateReturns: boolean;
  readonly needsOwnFlagHome: boolean;
  /** The captures objective's `msm:objective` id, when it is one. */
  readonly captures: string | undefined;
}

const isPos = (value: Json | undefined): value is [number, number, number] =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n));

/**
 * Reads a `flag` mechanic. A flag whose team or base is not an id, whose place is not a position,
 * or whose team already has a flag is left out (the check reports each).
 */
export function readFlag(mechanic: JsonObject): FlagMechanicSettings {
  const list: Json[] = Array.isArray(mechanic.flags) ? mechanic.flags : [];
  const seen = new Set<string>();
  const flags: FlagSettings[] = [];
  for (const entry of list.filter(isRecord)) {
    const team = refOrUndefined(entry.team);
    const base = refOrUndefined(entry.base);
    if (team === undefined || base === undefined || !isPos(entry.at) || seen.has(team)) continue;
    seen.add(team);
    const [x, y, z] = entry.at.map((n) => Math.trunc(n)) as [number, number, number];
    flags.push({ team, at: [x, y, z], base, dye: flagDye(team) });
  }
  return {
    flags,
    worn: bool(mechanic.worn, true),
    glows: bool(mechanic.glows, true),
    homeAfterSeconds: Math.min(
      300,
      Math.max(1, Math.trunc(num(mechanic.home_after_seconds, FLAG_HOME_SECONDS))),
    ),
    teammateReturns: bool(mechanic.teammate_returns, true),
    needsOwnFlagHome: bool(mechanic.needs_own_flag_home, true),
    captures: refOrUndefined(mechanic.captures),
  };
}

/** A flag's team in words: the last part of its id, as a title ("Red"). */
export const flagTeamWords = (teamId: string): string => titleOf(splitId(teamId).path);

/** The objective a dropped flag's marker counts its ticks on: `<ns>.msm_flag`. */
export const flagClockObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'flag');

/** The objective a player's leavings are counted on: `<ns>.msm_left` (K35, GL39). */
export const flagLeftObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'left');

/** The tag every carrier wears, and the tag of the carrier of flag `j`. */
const CARRIER = 'flag.carrier';
const carryTag = (j: number): string => `flag.carry.${j}`;
/** The tags of a dropped flag's marker and display, and of every one of them. */
const dropTag = (j: number): string => `flag.drop.${j}`;
const lookTag = (j: number): string => `flag.look.${j}`;
const THING = 'flag.thing';

/** The `leave_game` criterion the target measured (plugin API 1.27.0, K35). */
export function leaveGameCriterion(target: TargetFacts): string {
  const criterion = target.scoreboard?.customStatCriteria?.find((one) =>
    one.endsWith(':minecraft.leave_game'),
  );
  if (criterion === undefined) {
    throw new GamesLoweringError(
      `The target ${target.id} has no leave_game statistic (plugin API 1.27.0), so a flag game cannot be lowered for it.`,
    );
  }
  return criterion;
}

/** The functions of one flag's steps, by name. */
const STEPS = ['take', 'drop', 'dropped', 'retake', 'home', 'capture'] as const;

/** Lowers the `flag` mechanic. */
export const lowerFlag: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names, target } = build;
  const settings = readFlag(mechanic);
  const { flags } = settings;
  if (flags.length === 0) return [];
  const objective = names.objective;
  const clock = flagClockObjective(game.namespace);
  const left = flagLeftObjective(game.namespace);
  const captures = settings.captures === undefined ? undefined : objectiveName(settings.captures);
  const homeTicks = settings.homeAfterSeconds * 20;
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const run = (name: string): string => build.run(`flag/${name}`);
  const team = (j: number): string => names.team((flags[j] as FlagSettings).team);
  const words = (j: number): string => `the ${flagTeamWords((flags[j] as FlagSettings).team)} flag`;
  const playing = `tag=${names.tag('in')},tag=!${names.tag('dead')},gamemode=!spectator`;
  const banner = (flag: FlagSettings): string => `minecraft:${flag.dye}_banner`;
  const bannerHome = (flag: FlagSettings): string =>
    inGame(
      build.form('setblock', { x: flag.at[0], y: flag.at[1], z: flag.at[2], block: banner(flag) }),
    );
  const headOff = build.form('item_replace_entity', {
    entities: '@s',
    item_slot: 'armor.head',
    item: 'minecraft:air',
    count: 1,
  });
  const glowOff = build.form('effect_clear', { entities: '@s', effect: 'minecraft:glowing' });
  const aboutSelf = (text: string): Json => [{ selector: '@s' }, { text }];

  const files: OutputFile[] = [];
  const tick: string[] = [];
  const reset: string[] = [
    build.form('kill', { entities: `@e[tag=${names.tag(THING)}]` }),
    build.form('as_run', { entities: `@a[tag=${names.tag(CARRIER)}]`, command: run('clean') }),
  ];
  const died: string[] = [];

  flags.forEach((flag, j) => {
    const carry = names.tag(carryTag(j));
    const drops = `@e[tag=${names.tag(dropTag(j))}]`;
    const looks = `@e[tag=${names.tag(lookTag(j))}]`;
    reset.push(build.setHolder(`flag.${j}`, 0), bannerHome(flag));

    // Taking: a player of another team in this flag's base while it is at home.
    tick.push(
      build.ifHolder(
        `flag.${j}`,
        '0',
        build.form('as_run', {
          entities: `@a[${playing},team=!${team(j)},tag=!${names.tag(CARRIER)},tag=${areaTag(flag.base)},limit=1]`,
          command: run(`take/${j}`),
        }),
      ),
    );
    // Capturing: the carrier in their own team's base, with their own flag at home.
    flags.forEach((own, k) => {
      if (k === j) return;
      const capturer = `@a[tag=${carry},team=${team(k)},tag=${areaTag(own.base)}]`;
      const capture = build.form('as_run', { entities: capturer, command: run(`capture/${j}`) });
      tick.push(
        settings.needsOwnFlagHome
          ? build.form('if_score_if_score_run', {
              holder: names.holder(`flag.${j}`),
              objective,
              range: '1',
              holder_2: names.holder(`flag.${k}`),
              objective_2: objective,
              range_2: '0',
              command: capture,
            })
          : build.ifHolder(`flag.${j}`, '1', capture),
      );
    });
    // A dropped flag's clock and touches; a carried flag whose carrier is gone goes home.
    tick.push(
      build.form('as_at_run', {
        entities: `@e[type=minecraft:marker,tag=${names.tag(dropTag(j))}]`,
        anchor: '@s',
        command: run(`dropped/${j}`),
      }),
      ...build.count(`flag.${j}.carriers`, `@a[tag=${carry}]`),
      build.form('if_score_if_score_run', {
        holder: names.holder(`flag.${j}`),
        objective,
        range: '1',
        holder_2: names.holder(`flag.${j}.carriers`),
        objective_2: objective,
        range_2: '0',
        command: run(`home/${j}`),
      }),
    );
    died.push(
      build.form('if_entity_run', { entities: `@s[tag=${carry}]`, command: run(`drop/${j}`) }),
    );

    const take = [
      inGame(
        build.form('setblock', {
          x: flag.at[0],
          y: flag.at[1],
          z: flag.at[2],
          block: 'minecraft:air',
        }),
      ),
      build.setHolder(`flag.${j}`, 1),
      build.form('tag_add', { entities: '@s', tag: names.tag(CARRIER) }),
      build.form('tag_add', { entities: '@s', tag: carry }),
      ...(settings.worn
        ? [
            build.form('item_replace_entity', {
              entities: '@s',
              item_slot: 'armor.head',
              item: fillFragment(target, 'flag_banner', { colour: flag.dye }),
              count: 1,
            }),
          ]
        : []),
      ...(settings.glows
        ? [
            build.form('effect_give_infinite', {
              entities: '@s',
              effect: 'minecraft:glowing',
              amplifier: 0,
              hide_particles: true,
            }),
          ]
        : []),
      build.tell('@a', aboutSelf(` took ${words(j)}.`)),
    ];
    const drop = [
      build.form('tag_remove', { entities: '@s', tag: names.tag(CARRIER) }),
      build.form('tag_remove', { entities: '@s', tag: carry }),
      ...(settings.worn ? [headOff] : []),
      ...(settings.glows ? [glowOff] : []),
      build.setHolder(`flag.${j}`, 2),
      build.form('at_run', {
        entities: '@s',
        command: build.form('summon_with_data', {
          entity_type: 'minecraft:marker',
          x: '~',
          y: '~',
          z: '~',
          entity_data: `{Tags:${JSON.stringify([names.tag(THING), names.tag(dropTag(j))])}}`,
        }),
      }),
      build.form('at_run', {
        entities: '@s',
        command: build.form('summon_with_data', {
          entity_type: 'minecraft:item_display',
          x: '~',
          y: '~1',
          z: '~',
          entity_data: `{Tags:${JSON.stringify([names.tag(THING), names.tag(lookTag(j))])},item:{id:${JSON.stringify(banner(flag))},count:1},billboard:"vertical"}`,
        }),
      }),
      build.form('score_set', { holders: drops, objective: clock, score: 0 }),
      build.tell('@a', aboutSelf(` dropped ${words(j)}.`)),
    ];
    const dropped = [
      build.form('score_add', { holders: '@s', objective: clock, score: 1 }),
      ...(settings.teammateReturns
        ? [
            build.form('if_entity_run', {
              entities: `@a[${playing},team=${team(j)},distance=..1.5]`,
              command: build.form('return_run', { command: run(`home/${j}`) }),
            }),
          ]
        : []),
      build.form('as_run', {
        entities: `@a[${playing},team=!${team(j)},tag=!${names.tag(CARRIER)},distance=..1.5,limit=1]`,
        command: build.form('return_run', { command: run(`retake/${j}`) }),
      }),
      build.form('if_score_run', {
        holder: '@s',
        objective: clock,
        range: `${homeTicks}..`,
        command: run(`home/${j}`),
      }),
    ];
    const retake = [
      build.form('kill', { entities: drops }),
      build.form('kill', { entities: looks }),
      run(`take/${j}`),
    ];
    const home = [
      build.form('kill', { entities: drops }),
      build.form('kill', { entities: looks }),
      bannerHome(flag),
      build.setHolder(`flag.${j}`, 0),
      build.say('@a', `${capital(words(j))} is back at its base.`),
    ];
    const capture = [
      build.form('tag_remove', { entities: '@s', tag: names.tag(CARRIER) }),
      build.form('tag_remove', { entities: '@s', tag: carry }),
      ...(settings.worn ? [headOff] : []),
      ...(settings.glows ? [glowOff] : []),
      ...(captures === undefined
        ? []
        : [build.form('score_add', { holders: '@s', objective: captures, score: 1 })]),
      bannerHome(flag),
      build.setHolder(`flag.${j}`, 0),
      build.tell('@a', aboutSelf(` captured ${words(j)}.`)),
    ];
    const steps: Record<(typeof STEPS)[number], string[]> = {
      take,
      drop,
      dropped,
      retake,
      home,
      capture,
    };
    for (const step of STEPS) files.push(build.file(`flag/${step}/${j}`, steps[step]));
  });

  const clean = [
    ...(settings.worn ? [headOff] : []),
    ...(settings.glows ? [glowOff] : []),
    build.form('tag_remove', { entities: '@s', tag: names.tag(CARRIER) }),
    ...flags.map((_flag, j) =>
      build.form('tag_remove', { entities: '@s', tag: names.tag(carryTag(j)) }),
    ),
  ];
  const rejoined = [
    build.form('score_set', { holders: '@s', objective: left, score: 0 }),
    build.form('if_entity_run', {
      entities: `@s[tag=${names.tag(CARRIER)}]`,
      command: run('clean'),
    }),
  ];
  files.push(
    ...build.loadFiles('flag/load', [
      build.form('objective_add', { objective: clock, criterion: 'dummy' }),
      build.form('objective_add', { objective: left, criterion: leaveGameCriterion(target) }),
    ]),
    ...sharedFunctionFiles(target, game.namespace, [
      {
        phase: 'tick',
        path: names.path('flag/rejoin'),
        lines: [
          build.form('as_run', { entities: `@a[scores={${left}=1..}]`, command: run('rejoined') }),
        ],
      },
    ]),
    build.file('flag/reset', reset),
    build.file('flag/tick', tick),
    build.file('flag/died', died),
    build.file('flag/clean', clean),
    build.file('flag/rejoined', rejoined),
    // A carrier put out of the round is cleaned; their flag goes home on the next tick.
    build.file('flag/out', [
      build.form('if_entity_run', {
        entities: `@s[tag=${names.tag(CARRIER)}]`,
        command: run('clean'),
      }),
    ]),
    build.onHook('starting', 'flag/reset'),
    build.onHook('tick', 'flag/tick'),
    build.onHook('player_died', 'flag/died'),
    build.onHook('player_out', 'flag/out'),
    build.onHook('ended', 'flag/reset'),
    build.onHook('stopped', 'flag/reset'),
  );
  return files;
};

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** The ids the `flag` mechanic writes, for `gamesGeneratedIds`. */
export const flagGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const { flags } = readFlag(mechanic);
  if (flags.length === 0) return {};
  const functions = [
    'load',
    'rejoin',
    'reset',
    'tick',
    'died',
    'clean',
    'rejoined',
    'out',
    ...flags.flatMap((_flag, j) => STEPS.map((step) => `${step}/${j}`)),
  ];
  return addGameIds(
    new IdList(),
    names,
    functions.map((name) => `flag/${name}`),
    ['starting', 'tick', 'player_died', 'player_out', 'ended', 'stopped'],
    true,
  )
    .add('tag/function', `${names.namespace}:msm_games/tick`, 'minecraft:tick')
    .add('objective', flagClockObjective(names.namespace), flagLeftObjective(names.namespace))
    .add(
      'tag',
      names.tag(CARRIER),
      names.tag(THING),
      ...flags.flatMap((_flag, j) => [
        names.tag(carryTag(j)),
        names.tag(dropTag(j)),
        names.tag(lookTag(j)),
      ]),
    )
    .done();
};
