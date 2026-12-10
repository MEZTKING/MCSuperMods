/**
 * The checks of the `series` mechanic of `msm:game` (ADR 0132 D12; B885, the B880 spike's K37).
 * Codes:
 *
 * - `games.series.needs-rounds` (error): the game is one endless game; a match needs rounds.
 * - `games.series.needs-next-round` (error): a round's end does not start the next round
 *   (`round.after` is not `next_round`), so the match never gets past its first round.
 * - `games.series.even` (error): an even number of rounds can end level; a match is best of three,
 *   five or seven.
 * - `games.series.no-teams` (warning): rounds are counted by teams, but the game puts nobody on a
 *   team.
 * - `games.series.stays-teams` (warning): the winner stays on only when rounds are counted by
 *   players; with teams everyone plays every match.
 * - `games.series.no-pause` (info): the game has no countdown, so the next round starts at once
 *   whatever the pause between rounds says.
 */
import type { Problem } from '@msm/plugin-api';
import { readSeries, SERIES_LISTED } from '../lowering/game/mechanics/series';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Every code the series check reports. */
export const SERIES_PROBLEM_CODES = Object.freeze([
  'games.series.needs-rounds',
  'games.series.needs-next-round',
  'games.series.even',
  'games.series.no-teams',
  'games.series.stays-teams',
  'games.series.no-pause',
] as const);

type SeriesCode = (typeof SERIES_PROBLEM_CODES)[number];

/** Checks one `series` mechanic. */
export const checkSeries: MechanicCheck = (mechanic, { game, path }): Problem[] => {
  if (!SERIES_LISTED) return [notReady(game.id, `${path}/type`, 'A match of several rounds')];
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: SeriesCode,
    at: string,
    message: string,
  ): void => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: at,
      message,
    });
  };
  const model = readGame(game);
  const settings = readSeries(mechanic);
  if (model.endless) {
    report(
      'error',
      'games.series.needs-rounds',
      '/round/kind',
      'A match of several rounds needs a game played in rounds, not one game with no end. Play it in rounds, or take the match out.',
    );
  } else if (model.after !== 'next_round') {
    report(
      'error',
      'games.series.needs-next-round',
      '/round/after',
      'A match goes on from one round to the next: set "When a round ends" to "The next round starts at once". The match sends everyone to the lobby when it is over.',
    );
  }
  if (typeof mechanic.best_of === 'number' && mechanic.best_of % 2 === 0) {
    report(
      'error',
      'games.series.even',
      `${path}/best_of`,
      `A match of ${mechanic.best_of} rounds can end level. Make it best of 3, 5 or 7.`,
    );
  }
  if (settings.by === 'teams' && model.teams.length === 0) {
    report(
      'warning',
      'games.series.no-teams',
      `${path}/by`,
      'Rounds are counted by teams, but this game puts nobody on a team. Count them by players, or give the game teams.',
    );
  }
  if (settings.by === 'teams' && settings.winnerStays) {
    report(
      'warning',
      'games.series.stays-teams',
      `${path}/winner_stays`,
      'The winner stays on only when rounds are counted by players: with teams everyone plays every match.',
    );
  }
  if (settings.secondsBetween > 0 && model.countdown === 0) {
    report(
      'info',
      'games.series.no-pause',
      `${path}/seconds_between`,
      `The game has no countdown, so the next round starts at once and the ${settings.secondsBetween} seconds between rounds are not waited. Give the round a countdown to have a pause.`,
    );
  }
  return problems;
};
