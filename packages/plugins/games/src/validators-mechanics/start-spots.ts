/**
 * The checks of the `start_spots` mechanic of `msm:game` (ADR 0132 D2; B746). Codes:
 *
 * - `games.start-spots.too-few` (warning): fewer spots than the game's most players (or teams),
 *   so some share a spot (players: the spots are given out again from the first).
 * - `games.start-spots.no-teams` (warning): spots by team, but the game names no team, so nobody
 *   is sent to one.
 * - `games.start-spots.same-place` (warning): two spots at one place.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readStartSpots, startSpotTeams } from '../lowering/game/mechanics/start-spots';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the start spots check reports. */
export const START_SPOTS_PROBLEM_CODES = Object.freeze([
  'games.start-spots.too-few',
  'games.start-spots.no-teams',
  'games.start-spots.same-place',
] as const);

type StartSpotsCode = (typeof START_SPOTS_PROBLEM_CODES)[number];

/** Checks one `start_spots` mechanic. */
export const checkStartSpots: MechanicCheck = (mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const report = (code: StartSpotsCode, at: string, message: string): void => {
    problems.push({
      severity: 'warning',
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const { spots, per } = readStartSpots(mechanic);
  if (spots.length === 0) return problems;
  if (per === 'team') {
    const teams = startSpotTeams(game);
    if (teams.length === 0) {
      report(
        'games.start-spots.no-teams',
        '/per',
        'The spots are one a team, but the game puts nobody on a team. Add teams to the game, or give each player a spot.',
      );
    } else if (teams.length > spots.length) {
      report(
        'games.start-spots.too-few',
        '/spots',
        `The game has ${teams.length} teams and ${spots.length} spots: the teams past the last spot start where the round puts them. Add a spot for each team.`,
      );
    }
  } else {
    const most = readGame(game).max;
    if (most > spots.length) {
      report(
        'games.start-spots.too-few',
        '/spots',
        `Up to ${most} players play and there are ${spots.length} spots, so some players share a spot. Add spots, or lower the most players.`,
      );
    }
  }
  const seen = new Map<string, number>();
  spots.forEach((spot, k) => {
    const key = spot.at.join(',');
    const first = seen.get(key);
    if (first !== undefined) {
      report(
        'games.start-spots.same-place',
        `/spots/${k}/at`,
        `Spot ${k + 1} is at the same place as spot ${first + 1}. Move one of them.`,
      );
    } else {
      seen.set(key, k);
    }
  });
  return problems;
};
