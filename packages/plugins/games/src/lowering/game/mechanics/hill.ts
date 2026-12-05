/**
 * The mechanic `hill` of `msm:game` (ADR 0132 D12; B884, the B880 spike's K36): hills that score
 * for the team or player standing on them alone. King of the hill.
 *
 * Each second (the round's `second` hook) every hill counts who stands on it: players of the
 * round, alive and not watching, tagged by the hill's `msm:area` (an area's own tick tags the
 * players inside it, `<ns>.area.<path>`). By teams, each of the game's teams is counted on the
 * holder `#<path>.hill.<i>.<j>` and the teams present on `#<path>.hill.<i>.teams` (K36's two
 * counts a hill, one pass over the teams): with `contested: nobody` (E9) only a team alone on the
 * hill scores, with `everyone` every team on it does. A team's point goes to one of its players
 * on the hill, so a `score_target` win by teams, which sums a team's players (B724), counts the
 * team's points. By players, a player alone on the hill (or, with `everyone`, each player on it)
 * scores. Each scores `points_per_second` on the points objective.
 *
 * With `move_seconds`, one hill counts at a time: the first, then the next every `move_seconds`
 * seconds, round to the first again (K36's moving hill, here between the hills of the list, so no
 * macro is needed); everyone is told where it moved.
 *
 * What players see: by teams, a boss bar a team (`<ns>:msm_games/game/<path>/hill/<j>`) filled to
 * the team's points, whose top is the `score_target` win's target on the same objective (else
 * 100); by players, their own points on the action bar (GL40: as each player). Neither changes a
 * display slot. The boss bars are removed when the round ends or is stopped (E11).
 *
 * Functions under `<ns>:msm_games/game/<path>/hill/`:
 *
 * - `start` (hook `started`): the counters to 0 and, by teams, the boss bars made;
 * - `second` (hook `second`): each hill's `count/<i>` (with `move_seconds`, only the hill that
 *   counts, and the move clock), then what players see;
 * - `count/<i>`: hill `<i>` counted and scored;
 * - `move` and `moved/<i>`: the next hill counts, and everyone is told;
 * - `end` (hooks `ended`, `stopped`): the boss bars removed.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import {
  areaTag,
  isRecord,
  num,
  objectiveName,
  splitId,
  textComponent,
  titleOf,
} from '../../shared-functions';
import { readGame, refOrUndefined } from '../names';
import { type FlagDye, flagDye } from './flag';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, mechanicBuild, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `hill` and its lowering is real: `true` since B884. While it was
 * `false`, a game that had it lowered nothing for it and its check reported one info problem.
 */
export const HILL_LISTED = true;

/** The most hills a game has (the schema's bound). */
export const MAX_HILLS = 3;

/** The top of a team's boss bar when no `score_target` win reads the points (E9: first to 100). */
export const HILL_DEFAULT_TARGET = 100;

/** The settings of a `hill` mechanic, with their defaults. */
export interface HillSettings {
  /** The hills' `msm:area` ids, in order, each once. */
  readonly hills: readonly string[];
  /** The points objective's `msm:objective` id, when it is one. */
  readonly points: string | undefined;
  readonly pointsPerSecond: number;
  readonly contested: 'nobody' | 'everyone';
  readonly by: 'teams' | 'players';
  readonly moveSeconds: number | undefined;
}

/** Reads a `hill` mechanic; a hill that is not an id, or named twice, is left out. */
export function readHill(mechanic: JsonObject): HillSettings {
  const list: Json[] = Array.isArray(mechanic.hills) ? mechanic.hills : [];
  const hills: string[] = [];
  for (const one of list) {
    const id = refOrUndefined(one);
    if (id !== undefined && !hills.includes(id) && hills.length < MAX_HILLS) hills.push(id);
  }
  const move =
    typeof mechanic.move_seconds === 'number' && Number.isFinite(mechanic.move_seconds)
      ? Math.min(600, Math.max(5, Math.trunc(mechanic.move_seconds)))
      : undefined;
  return {
    hills,
    points: refOrUndefined(mechanic.points),
    pointsPerSecond: Math.min(100, Math.max(1, Math.trunc(num(mechanic.points_per_second, 1)))),
    contested: mechanic.contested === 'everyone' ? 'everyone' : 'nobody',
    by: mechanic.by === 'players' ? 'players' : 'teams',
    moveSeconds: hills.length > 1 ? move : undefined,
  };
}

/** A hill's name in words: the last part of its area's id, as a title ("Hill"). */
export const hillWords = (areaId: string): string => titleOf(splitId(areaId).path);

/** The boss bar colours, by the dye a team's id names. */
const BAR_COLOURS: Readonly<Record<FlagDye, string>> = Object.freeze({
  red: 'red',
  orange: 'yellow',
  yellow: 'yellow',
  lime: 'green',
  green: 'green',
  cyan: 'blue',
  light_blue: 'blue',
  blue: 'blue',
  purple: 'purple',
  magenta: 'purple',
  pink: 'pink',
  white: 'white',
  light_gray: 'white',
  gray: 'white',
  black: 'white',
  brown: 'white',
});

/** The colour of a team's boss bar: the colour its id names, else white. */
export const hillBarColour = (teamId: string): string => BAR_COLOURS[flagDye(teamId)];

/** The `score_target` win's target on the points objective `points`, else 100. */
export function hillTarget(wins: readonly JsonObject[], points: string | undefined): number {
  const win = wins.find(
    (one) => isRecord(one) && one.type === 'score_target' && one.objective === points,
  );
  return typeof win?.target === 'number' && win.target > 0
    ? Math.trunc(win.target)
    : HILL_DEFAULT_TARGET;
}

/** Lowers the `hill` mechanic. */
export const lowerHill: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { game, names } = build;
  const settings = readHill(mechanic);
  const { hills } = settings;
  if (hills.length === 0 || settings.points === undefined) return [];
  const points = objectiveName(settings.points);
  const objective = names.objective;
  const byTeams = settings.by === 'teams' && game.teams.length > 0;
  const nobody = settings.contested === 'nobody';
  const pps = settings.pointsPerSecond;
  const playing = `tag=${names.tag('in')},tag=!${names.tag('dead')},gamemode=!spectator`;
  const on = (i: number, extra = ''): string =>
    `@a[${playing},tag=${areaTag(hills[i] as string)}${extra}]`;
  const bar = (j: number): string => names.fn(`hill/${j}`);
  const run = (name: string): string => build.run(`hill/${name}`);

  const files: OutputFile[] = [];
  hills.forEach((_hill, i) => {
    const count: string[] = [];
    if (byTeams) {
      const present = `hill.${i}.teams`;
      count.push(build.setHolder(present, 0));
      game.teams.forEach((team, j) => {
        count.push(
          ...build.count(`hill.${i}.${j}`, on(i, `,team=${names.team(team)}`)),
          build.ifHolder(
            `hill.${i}.${j}`,
            '1..',
            build.form('score_add', { holders: names.holder(present), objective, score: 1 }),
          ),
        );
      });
      game.teams.forEach((team, j) => {
        const award = build.form('score_add', {
          holders: on(i, `,team=${names.team(team)},limit=1`),
          objective: points,
          score: pps,
        });
        count.push(
          nobody
            ? build.form('if_score_if_score_run', {
                holder: names.holder(`hill.${i}.${j}`),
                objective,
                range: '1..',
                holder_2: names.holder(present),
                objective_2: objective,
                range_2: '1',
                command: award,
              })
            : build.ifHolder(`hill.${i}.${j}`, '1..', award),
        );
      });
    } else {
      const award = build.form('score_add', { holders: on(i), objective: points, score: pps });
      count.push(
        ...(nobody
          ? [...build.count(`hill.${i}.on`, on(i)), build.ifHolder(`hill.${i}.on`, '1', award)]
          : [award]),
      );
    }
    files.push(build.file(`hill/count/${i}`, count));
  });

  const start: string[] = [];
  const second: string[] = [];
  const end: string[] = [];
  if (settings.moveSeconds !== undefined) {
    start.push(build.setHolder('hill.at', 0), build.setHolder('hill.clock', 0));
    hills.forEach((_hill, i) => {
      second.push(build.ifHolder('hill.at', String(i), run(`count/${i}`)));
    });
    second.push(
      build.form('score_add', { holders: names.holder('hill.clock'), objective, score: 1 }),
      build.ifHolder('hill.clock', `${settings.moveSeconds}..`, run('move')),
    );
    const move = [
      build.setHolder('hill.clock', 0),
      build.form('score_add', { holders: names.holder('hill.at'), objective, score: 1 }),
      build.ifHolder('hill.at', `${hills.length}..`, build.setHolder('hill.at', 0)),
      ...hills.map((_hill, i) => build.ifHolder('hill.at', String(i), run(`moved/${i}`))),
    ];
    files.push(build.file('hill/move', move));
    hills.forEach((hill, i) => {
      files.push(
        build.file(`hill/moved/${i}`, [build.say('@a', `The hill moved to ${hillWords(hill)}.`)]),
      );
    });
  } else {
    hills.forEach((_hill, i) => {
      second.push(run(`count/${i}`));
    });
  }

  if (byTeams) {
    const target = hillTarget(game.wins, settings.points);
    const player = names.tag('player');
    game.teams.forEach((team, j) => {
      const sum = `hill.sum.${j}`;
      start.push(
        build.form('bossbar_remove', { bossbar: bar(j) }),
        build.form('bossbar_add', {
          bossbar: bar(j),
          text: textComponent(titleOf(splitId(team).path)),
        }),
        build.form('bossbar_max', { bossbar: bar(j), max: target }),
        build.form('bossbar_colour', { bossbar: bar(j), bossbar_colour: hillBarColour(team) }),
        build.form('bossbar_value', { bossbar: bar(j), value: 0 }),
      );
      second.push(
        build.setHolder(sum, 0),
        build.form('as_run', {
          entities: `@a[tag=${player},team=${names.team(team)}]`,
          command: build.form('score_operation', {
            holders: names.holder(sum),
            objective,
            score_operation: '+=',
            holder_2: '@s',
            objective_2: points,
          }),
        }),
        build.form('bossbar_store_value', {
          bossbar: bar(j),
          command: build.form('score_get', { holder: names.holder(sum), objective }),
        }),
        build.form('bossbar_players', { bossbar: bar(j), players: '@a' }),
      );
      end.push(build.form('bossbar_remove', { bossbar: bar(j) }));
    });
  } else {
    second.push(
      build.form('as_run', {
        entities: `@a[tag=${names.tag('in')}]`,
        command: build.form('actionbar', {
          players: '@s',
          text: JSON.stringify([
            { text: 'Your points: ' },
            { score: { name: '@s', objective: points } },
          ]),
        }),
      }),
    );
  }

  files.push(build.file('hill/second', second), build.onHook('second', 'hill/second'));
  if (start.length > 0) {
    files.push(build.file('hill/start', start), build.onHook('started', 'hill/start'));
  }
  if (end.length > 0) {
    files.push(
      build.file('hill/end', end),
      build.onHook('ended', 'hill/end'),
      build.onHook('stopped', 'hill/end'),
    );
  }
  return files;
};

/** The ids the `hill` mechanic writes, for `gamesGeneratedIds`. */
export const hillGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const settings = readHill(mechanic);
  if (settings.hills.length === 0 || settings.points === undefined) return {};
  const game = readGame(element);
  const byTeams = settings.by === 'teams' && game.teams.length > 0;
  const moves = settings.moveSeconds !== undefined;
  const functions = [
    'second',
    ...settings.hills.map((_hill, i) => `count/${i}`),
    ...(moves ? ['move', ...settings.hills.map((_hill, i) => `moved/${i}`)] : []),
    ...(moves || byTeams ? ['start'] : []),
    ...(byTeams ? ['end'] : []),
  ];
  const hooks = [
    'second',
    ...(moves || byTeams ? ['started'] : []),
    ...(byTeams ? ['ended', 'stopped'] : []),
  ];
  const list = addGameIds(
    new IdList(),
    names,
    functions.map((name) => `hill/${name}`),
    hooks,
  );
  if (byTeams) list.add('bossbar', ...game.teams.map((_team, j) => names.fn(`hill/${j}`)));
  return list.done();
};
