/**
 * The win condition `most_points` (ADR 0132 D2; B748): when the round ends, the player (or team)
 * with the highest score of a project objective wins; a tie keeps the first found (the first
 * player in the round's order, or the first team in the game's). The objective is set to 0 for
 * every player of the round when it starts. A team's score is the sum of its players' in this
 * round.
 *
 * It ends no round itself: the round ends when its `length` is up, or when a mechanic ends it
 * (the `voting` mechanic, once every plot is judged). With `voting`, the round's time-up starts
 * the judging instead of ending the round (`timeUp`). The winners are named as the round ends
 * (`end`, run from `ending` while no one has won yet: in state 3, so a round that is stopped
 * names nobody).
 *
 * Under `<ns>:msm_games/game/<path>/win/<i>/`: `top` (the highest found and tagged), `one` (as a
 * player: the first with the highest wins) or `team/<j>` (the first team with the highest).
 */
import type { JsonObject } from '@msm/plugin-api';
import { objectiveName } from '../../shared-functions';
import type { GameBuild } from '../build';
import { VOTING_TIME_UP, votingLowers } from '../mechanics/voting';
import { GAME_STATES, refOrUndefined } from '../names';
import type { WinConditionLowering } from './index';
import { NO_WIN, teamWonFunction, type WinLowering } from './shared';

/**
 * Whether the Game Studio offers `most_points` and its lowering is real (B748).
 */
export const MOST_POINTS_LISTED = true;

/** The lowest score an objective holds: where the search for the highest score starts. */
const LOWEST_SCORE = -2_147_483_648;

/** The lines of `win/<i>/top` for players. */
function playerTop(build: GameBuild, scored: string, index: number): string[] {
  const { names } = build;
  const player = `@a[tag=${names.tag('player')}]`;
  const best = names.holder('best');
  return [
    build.setHolder('best', LOWEST_SCORE),
    build.form('as_run', {
      entities: player,
      command: build.form('score_operation', {
        holders: best,
        objective: names.objective,
        score_operation: '>',
        holder_2: '@s',
        objective_2: scored,
      }),
    }),
    build.setHolder('found', 0),
    build.form('as_if_score_compare_run', {
      entities: player,
      holder: '@s',
      objective: scored,
      comparison: '=',
      holder_2: best,
      objective_2: names.objective,
      command: build.run(`win/${index}/one`),
    }),
  ];
}

/** The lines of `win/<i>/top` for teams. */
function teamTop(build: GameBuild, scored: string, index: number): string[] {
  const { game, names } = build;
  const objective = names.objective;
  const sum = (j: number): string => names.holder(`team_sum_${j}`);
  const lines: string[] = [];
  game.teams.forEach((team, j) => {
    lines.push(
      build.setHolder(`team_sum_${j}`, 0),
      build.form('as_run', {
        entities: `@a[tag=${names.tag('player')},team=${names.team(team)}]`,
        command: build.form('score_operation', {
          holders: sum(j),
          objective,
          score_operation: '+=',
          holder_2: '@s',
          objective_2: scored,
        }),
      }),
    );
  });
  lines.push(build.setHolder('best', LOWEST_SCORE));
  game.teams.forEach((_team, j) => {
    lines.push(
      build.form('score_operation', {
        holders: names.holder('best'),
        objective,
        score_operation: '>',
        holder_2: sum(j),
        objective_2: objective,
      }),
    );
  });
  lines.push(build.setHolder('found', 0));
  game.teams.forEach((_team, j) => {
    lines.push(
      build.form('if_score_compare_run', {
        holder: sum(j),
        objective,
        comparison: '=',
        holder_2: names.holder('best'),
        objective_2: objective,
        command: build.run(`win/${index}/team/${j}`),
      }),
    );
  });
  return lines;
}

/** Lowers a `most_points` win; nothing when its objective is not an id. */
export const lowerMostPointsWin: WinConditionLowering = (
  build: GameBuild,
  win: JsonObject,
  index: number,
): WinLowering => {
  const { game, names } = build;
  const ref = refOrUndefined(win.objective);
  if (ref === undefined) return NO_WIN;
  const scored = objectiveName(ref);
  const byTeams = win.by === 'teams' && game.teams.length > 0;
  const winners = `@a[tag=${names.tag('winner')}]`;
  const files = [
    build.file(
      `win/${index}/top`,
      byTeams ? teamTop(build, scored, index) : playerTop(build, scored, index),
    ),
  ];
  if (byTeams) {
    game.teams.forEach((_team, j) => {
      files.push(
        build.file(`win/${index}/team/${j}`, [
          build.form('if_score_run', {
            holder: names.holder('found'),
            objective: names.objective,
            range: '0',
            command: build.run(teamWonFunction(j)),
          }),
          build.setHolder('found', 1),
        ]),
      );
    });
  } else {
    files.push(
      build.file(`win/${index}/one`, [
        build.form('if_score_run', {
          holder: names.holder('found'),
          objective: names.objective,
          range: '0',
          command: build.form('tag_add', { entities: '@s', tag: names.tag('winner') }),
        }),
        build.setHolder('found', 1),
      ]),
    );
  }
  return {
    check: [],
    files,
    begin: [
      build.form('score_set', {
        holders: `@a[tag=${names.tag('player')}]`,
        objective: scored,
        score: 0,
      }),
    ],
    end: [
      ...build.count('top_won', winners),
      build.form('if_score_if_score_run', {
        holder: names.holder('state'),
        objective: names.objective,
        range: String(GAME_STATES.ending),
        holder_2: names.holder('top_won'),
        objective_2: names.objective,
        range_2: '0',
        command: build.run(`win/${index}/top`),
      }),
    ],
    ...(votingLowers(game.mechanics) ? { timeUp: VOTING_TIME_UP } : {}),
    teamWins: byTeams,
  };
};
