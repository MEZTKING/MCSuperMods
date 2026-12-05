/**
 * The mechanic `series` of `msm:game` (ADR 0132 D12; B885, the B880 spike's K37 and E7): a match
 * of several rounds, best of three, five or seven, over the round engine's `between_rounds` hook
 * and queue tag (B883). The game plays its rounds with `after: next_round` (the check says so);
 * the match is won by whoever first wins more than half of `best_of` rounds.
 *
 * - **Who plays.** At a match's first round the round engine picks its players as it always does;
 *   the series then gives them the queue tag `<ns>.game.<path>.next`, so every later round of the
 *   match takes the same players (`begin` reads the tag when any player carries it). Anyone else
 *   watches. A match whose queue has fewer players than the game's fewest (a player left) stops
 *   before the next round, and the next round starts a new match.
 * - **Wins.** Round wins are kept on the objective `<ns>.msm_wins`: each player's own score
 *   (`by: players`), or, for `by: teams`, the team's scoreboard name as a holder. A match's first
 *   round sets them to 0. When a round is won (the round's `won` hook, the winners tagged
 *   `winner`) the winners get a win and everyone is told the standing ("Ann has won 1 of the 2
 *   rounds needed."); the round that brings a player or team to the wins needed names the match's
 *   winner ("Ann won the match of Duels!").
 * - **Between rounds.** The `between_rounds` hook (run after a round's `reset`, before the next
 *   countdown) ends the match once it is won, or once `best_of` rounds were played with nobody at
 *   the wins needed (a draw: rounds that ran out of time with no winner); ending it sets
 *   `#<path>.match_over`, so the round engine sends everyone to the lobby instead of starting the
 *   next round. Otherwise the next round's countdown is `seconds_between` longer than the game's
 *   own (the `countdown` hook adds them to `#<path>.time`; a game with no countdown has no pause:
 *   the check says so).
 * - **The arena** is put back by the game's `starting` hook as K37 found it (a floor's rebuild, or
 *   the type's own function on that hook, as the Duels starter's); the series does not know the
 *   arena.
 * - **The winner stays on** (`winner_stays`, players only): when a match ends the winner keeps the
 *   queue tag, the others lose it, and the next players in line get it, in join order, each player
 *   once a turn (the tag `<ns>.game.<path>.series.played` marks who had a turn; when everyone had
 *   one a new turn starts). When the queue cannot be filled it is cleared, and the round engine
 *   picks the players at random again.
 * - A round stopped by `stop` ends the match (the `stopped` hook).
 *
 * Holders on the game's objective `<ns>.msm_game`: `#<path>.series.match` (1 while a match is on),
 * `#<path>.series.round` (the round of the match), `#<path>.series.over` (1 once it is won or
 * drawn) and `#<path>.series.queued`.
 *
 * Functions under `<ns>:msm_games/game/<path>/series/`: `load` (every load: the wins objective),
 * `check` (hook `starting`), `started` (hook `started`), `match`, `won` (hook `won`), `won_match`
 * or `team/<k>/won`, `between` (hook `between_rounds`), `draw`, `end`, `pause` (hook `countdown`,
 * with `seconds_between`), `stop` (hook `stopped`) and, with `winner_stays`, `line` and
 * `line/one`.
 */
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { bool, num, splitId, titleOf } from '../../shared-functions';
import { GAME_MATCH_OVER_HOLDER, GAME_QUEUE_TAG, readGame } from '../names';
import type { MechanicLowering } from './index';
import {
  addGameIds,
  IdList,
  type MechanicBuild,
  type MechanicIds,
  mechanicBuild,
  mechanicObjective,
  namesOf,
} from './kill-pair';

/**
 * Whether the Game Studio offers `series` and its lowering is real (B885). While it was `false`,
 * a game that had it lowered nothing for it and its check reported one info problem.
 */
export const SERIES_LISTED = true;

/** The match lengths the schema allows (an odd number of rounds). */
export const SERIES_BEST_OF = Object.freeze([3, 5, 7] as const);

/** A `series` mechanic read, with its defaults and the schema's limits. */
export interface SeriesSettings {
  /** The most rounds a match lasts: 3, 5 or 7. */
  readonly bestOf: number;
  readonly by: 'players' | 'teams';
  /** The pause between rounds, in seconds (0 to 60). */
  readonly secondsBetween: number;
  readonly winnerStays: boolean;
}

/** Reads a `series` mechanic. An even `best_of` is read as the odd number above it. */
export function readSeries(mechanic: JsonObject): SeriesSettings {
  const asked = Math.min(7, Math.max(3, Math.trunc(num(mechanic.best_of, 3))));
  return {
    bestOf: asked % 2 === 0 ? asked + 1 : asked,
    by: mechanic.by === 'teams' ? 'teams' : 'players',
    secondsBetween: Math.min(60, Math.max(0, Math.trunc(num(mechanic.seconds_between, 5)))),
    winnerStays: bool(mechanic.winner_stays, false),
  };
}

/** The round wins a match needs: more than half of `bestOf`. */
export const winsNeeded = (bestOf: number): number => Math.floor(bestOf / 2) + 1;

/** The objective of the round wins: `<ns>.msm_wins`. */
export const seriesWinsObjective = (namespace: string): string =>
  mechanicObjective(namespace, 'wins');

/** The holders of a series on the game's objective (each `#<path>.<name>`). */
export const SERIES_HOLDERS = Object.freeze({
  match: 'series.match',
  round: 'series.round',
  over: 'series.over',
  queued: 'series.queued',
});

/** The tag of a player who had a turn in this turn of the line (`winner_stays`). */
export const SERIES_PLAYED_TAG = 'series.played';

/**
 * The words a round's standing is told in after a player's or team's name ("Ann has won 1 of
 * the 2 rounds needed."), for the live views that read who has how many wins.
 */
export const SERIES_STANDING = Object.freeze({ before: ' has won ', after: ' rounds needed.' });

/** The words after the match's winner ("Ann won the match of Duels!"). */
export const SERIES_MATCH_WON = ' won the match of ';

const fn = (name: string): string => `series/${name}`;

/** The teams a `by: teams` series counts: the game's teams, in order. */
const teamsOf = (build: MechanicBuild): readonly string[] => build.game.teams;

/** A team's name in words, from its id (`demo:red_team` gives "Red Team"). */
const teamWords = (teamId: string): string => titleOf(splitId(teamId).path);

/** Lowers the `series` mechanic. */
export const lowerSeries: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, game, form } = build;
  const settings = readSeries(mechanic);
  const needed = winsNeeded(settings.bestOf);
  const wins = seriesWinsObjective(game.namespace);
  const objective = names.objective;
  const holder = (name: string): string => names.holder(name);
  const queue = names.tag(GAME_QUEUE_TAG);
  const played = names.tag(SERIES_PLAYED_TAG);
  const inRound = names.tag('in');
  const winner = names.tag('winner');
  const run = (name: string): string => build.run(fn(name));
  const teams = settings.by === 'teams' ? teamsOf(build) : [];
  const ifBoth = (
    first: string,
    firstRange: string,
    second: string,
    secondRange: string,
    command: string,
  ): string =>
    form('if_score_if_score_run', {
      holder: holder(first),
      objective,
      range: firstRange,
      holder_2: holder(second),
      objective_2: objective,
      range_2: secondRange,
      command,
    });
  const standing = (who: Json, score: string): Json => [
    who,
    { text: SERIES_STANDING.before },
    { score: { name: score, objective: wins } },
    { text: ` of the ${needed}${SERIES_STANDING.after}` },
  ];

  const files: OutputFile[] = [
    ...build.loadFiles(fn('load'), [
      form('objective_add', { objective: wins, criterion: 'dummy' }),
    ]),
  ];

  // Before a round's players are picked: a match whose queue lost players stops.
  files.push(
    build.file(fn('check'), [
      ...build.count(SERIES_HOLDERS.queued, `@a[tag=${queue}]`),
      ifBoth(
        SERIES_HOLDERS.match,
        '1',
        SERIES_HOLDERS.queued,
        `..${Math.max(0, game.min - 1)}`,
        run('stop'),
      ),
    ]),
    build.onHook('starting', fn('check')),
  );

  // The round started: a new match at its first round, then the round's number in the match.
  const roundText: Json = [
    { text: 'Round ' },
    { score: { name: holder(SERIES_HOLDERS.round), objective } },
    {
      text: ` of ${settings.bestOf} of the match: the first to win ${needed} rounds wins it.`,
    },
  ];
  files.push(
    build.file(fn('started'), [
      form('unless_score_run', {
        holder: holder(SERIES_HOLDERS.match),
        objective,
        range: '1',
        command: run('match'),
      }),
      form('score_add', { holders: holder(SERIES_HOLDERS.round), objective, score: 1 }),
      build.tell('@a', roundText),
    ]),
    build.onHook('started', fn('started')),
  );
  const match = [
    build.setHolder(SERIES_HOLDERS.match, 1),
    build.setHolder(SERIES_HOLDERS.round, 0),
    build.setHolder(SERIES_HOLDERS.over, 0),
    form('score_reset', { holders: '*', objective: wins }),
    ...(settings.by === 'teams'
      ? teams.map((team) =>
          form('score_set', { holders: names.team(team), objective: wins, score: 0 }),
        )
      : [form('score_set', { holders: `@a[tag=${inRound}]`, objective: wins, score: 0 })]),
    form('tag_add', { entities: `@a[tag=${inRound}]`, tag: queue }),
    ...(settings.winnerStays && settings.by === 'players'
      ? [form('tag_add', { entities: `@a[tag=${inRound}]`, tag: played })]
      : []),
  ];
  files.push(build.file(fn('match'), match));

  // A round was won: a win each, the standing, and the match's winner once one has enough.
  const won: string[] = [];
  if (settings.by === 'teams') {
    teams.forEach((team, k) => {
      const name = names.team(team);
      won.push(
        form('if_entity_run', {
          entities: `@a[tag=${winner},team=${name}]`,
          command: form('score_add', { holders: name, objective: wins, score: 1 }),
        }),
      );
      won.push(build.tell('@a', standing({ text: teamWords(team) }, name)));
      won.push(
        form('if_score_run', {
          holder: name,
          objective: wins,
          range: `${needed}..`,
          command: run(`team/${k}/won`),
        }),
      );
      files.push(
        build.file(fn(`team/${k}/won`), [
          build.tell('@a', [{ text: `${teamWords(team)}${SERIES_MATCH_WON}${game.name}!` }]),
          build.setHolder(SERIES_HOLDERS.over, 1),
        ]),
      );
    });
  } else {
    won.push(
      form('score_add', { holders: `@a[tag=${winner}]`, objective: wins, score: 1 }),
      form('as_run', {
        entities: `@a[tag=${queue}]`,
        command: build.tell('@a', standing({ selector: '@s' }, '@s')),
      }),
      form('as_run', {
        entities: `@a[tag=${winner},scores={${wins}=${needed}..}]`,
        command: run('won_match'),
      }),
    );
    files.push(
      build.file(fn('won_match'), [
        build.tell('@a', [{ selector: '@s' }, { text: `${SERIES_MATCH_WON}${game.name}!` }]),
        build.setHolder(SERIES_HOLDERS.over, 1),
      ]),
    );
  }
  files.push(build.file(fn('won'), won), build.onHook('won', fn('won')));

  // Between two rounds: the match ends once won, or after its last round with nobody at the wins.
  files.push(
    build.file(fn('between'), [
      ifBoth(SERIES_HOLDERS.round, `${settings.bestOf}..`, SERIES_HOLDERS.over, '0', run('draw')),
      build.ifHolder(SERIES_HOLDERS.over, '1', run('end')),
    ]),
    build.onHook('between_rounds', fn('between')),
    build.file(fn('draw'), [
      build.say(
        '@a',
        `Nobody won ${needed} rounds in ${settings.bestOf}: the match of ${game.name} is a draw.`,
      ),
      build.setHolder(SERIES_HOLDERS.over, 1),
    ]),
  );
  const end = [
    build.setHolder(GAME_MATCH_OVER_HOLDER, 1),
    build.setHolder(SERIES_HOLDERS.match, 0),
    build.setHolder(SERIES_HOLDERS.over, 0),
  ];
  if (settings.winnerStays && settings.by === 'players') {
    end.push(
      form('tag_remove', { entities: `@a[tag=${queue},tag=!${winner}]`, tag: queue }),
      ...build.count(SERIES_HOLDERS.queued, `@a[tag=${queue}]`),
      // Nobody stays (a draw with no winner): the next match picks its players at random.
      build.ifHolder(SERIES_HOLDERS.queued, '1..', run('line')),
    );
    // One more player from the line, as many times as the game has places.
    const line: string[] = [];
    for (let k = 1; k < game.max; k += 1) {
      line.push(build.ifHolder(SERIES_HOLDERS.queued, `..${game.max - 1}`, run('line/one')));
    }
    line.push(
      build.ifHolder(
        SERIES_HOLDERS.queued,
        `..${game.max - 1}`,
        form('tag_remove', { entities: '@a', tag: queue }),
      ),
    );
    files.push(
      build.file(fn('line'), line),
      build.file(fn('line/one'), [
        ...build.count('series.waiting', `@a[tag=!${queue},tag=!${played}]`),
        build.ifHolder(
          'series.waiting',
          '0',
          form('tag_remove', { entities: `@a[tag=!${queue}]`, tag: played }),
        ),
        form('tag_add', {
          entities: `@a[tag=!${queue},tag=!${played},sort=arbitrary,limit=1]`,
          tag: queue,
        }),
        form('tag_add', { entities: `@a[tag=${queue}]`, tag: played }),
        ...build.count(SERIES_HOLDERS.queued, `@a[tag=${queue}]`),
      ]),
    );
  } else {
    end.push(form('tag_remove', { entities: '@a', tag: queue }));
  }
  files.push(build.file(fn('end'), end));

  // The pause between rounds: the next countdown is longer.
  if (settings.secondsBetween > 0) {
    files.push(
      build.file(fn('pause'), [
        form('score_add', { holders: holder('time'), objective, score: settings.secondsBetween }),
        build.tell('@a', [
          { text: 'The next round starts in ' },
          { score: { name: holder('time'), objective } },
          { text: ' seconds.' },
        ]),
      ]),
      build.file(fn('countdown'), [
        ifBoth(SERIES_HOLDERS.match, '1', SERIES_HOLDERS.round, '1..', run('pause')),
      ]),
      build.onHook('countdown', fn('countdown')),
    );
  }

  // A round stopped by `stop` ends the match.
  files.push(
    build.file(fn('stop'), [
      build.setHolder(SERIES_HOLDERS.match, 0),
      build.setHolder(SERIES_HOLDERS.over, 0),
      form('tag_remove', { entities: '@a', tag: queue }),
      ...(settings.winnerStays && settings.by === 'players'
        ? [form('tag_remove', { entities: '@a', tag: played })]
        : []),
    ]),
    build.onHook('stopped', fn('stop')),
  );
  return files;
};

/** The ids the `series` mechanic writes, for `gamesGeneratedIds`. */
export const seriesGeneratedIds: MechanicIds = (mechanic, element) => {
  const names = namesOf(element);
  const settings = readSeries(mechanic);
  const stays = settings.winnerStays && settings.by === 'players';
  const functions = ['load', 'check', 'started', 'match', 'won', 'between', 'draw', 'end', 'stop'];
  if (settings.by === 'teams') {
    functions.push(...readGame(element).teams.map((_team, k) => `team/${k}/won`));
  } else functions.push('won_match');
  if (stays) functions.push('line', 'line/one');
  const hooks = ['starting', 'started', 'won', 'between_rounds', 'stopped'];
  if (settings.secondsBetween > 0) {
    functions.push('pause', 'countdown');
    hooks.push('countdown');
  }
  const list = addGameIds(
    new IdList(),
    names,
    functions.map((name) => fn(name)),
    hooks,
    true,
  )
    .add('objective', seriesWinsObjective(names.namespace))
    .add('tag', names.tag(GAME_QUEUE_TAG));
  if (stays) list.add('tag', names.tag(SERIES_PLAYED_TAG));
  return list.done();
};
