/**
 * The checks of the `hill` mechanic of `msm:game` (ADR 0132 D12; B884). Codes:
 *
 * - `games.hill.unknown-area` (error): a hill that is not one of the project's areas.
 * - `games.hill.duplicate-area` (warning): a hill named twice; it counts once.
 * - `games.hill.unknown-objective` (error): the points objective is not one of the project's.
 * - `games.hill.no-teams` (warning): the hills are held by teams, but the game puts nobody into a
 *   team, so nobody scores.
 * - `games.hill.moves-nowhere` (info): a hill that moves with only one hill stays where it is.
 * - `games.hill.no-win` (info): no win reads the points, so holding the hill wins nothing.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the hill check reports. */
export const HILL_PROBLEM_CODES = Object.freeze([
  'games.hill.unknown-area',
  'games.hill.duplicate-area',
  'games.hill.unknown-objective',
  'games.hill.no-teams',
  'games.hill.moves-nowhere',
  'games.hill.no-win',
] as const);

type Code = (typeof HILL_PROBLEM_CODES)[number];

/** Checks one `hill` mechanic. */
export const checkHill: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const has = (kind: string, id: unknown): boolean =>
    input.elements.some((one) => one.kind === kind && one.id === id);
  const hills = Array.isArray(mechanic.hills) ? mechanic.hills : [];
  const seen = new Set<unknown>();
  hills.forEach((id, i) => {
    if (!has('msm:area', id)) {
      report(
        'error',
        'games.hill.unknown-area',
        `/hills/${i}`,
        `The area ${JSON.stringify(id)} is not one of your project's areas. Pick the hill's area, or make it first.`,
      );
    } else if (seen.has(id)) {
      report(
        'warning',
        'games.hill.duplicate-area',
        `/hills/${i}`,
        `${String(id)} is named twice; it counts as one hill. Take one out.`,
      );
    }
    seen.add(id);
  });
  if (!has('msm:objective', mechanic.points)) {
    report(
      'error',
      'games.hill.unknown-objective',
      '/points',
      `The objective ${JSON.stringify(mechanic.points)} is not one of your project's objectives. Pick the one points are counted on, or make it first.`,
    );
  }
  const model = readGame(game);
  if (mechanic.by !== 'players' && model.teams.length === 0) {
    report(
      'warning',
      'games.hill.no-teams',
      '/by',
      'The hill is held by teams, but this game puts nobody into a team, so nobody scores. Give the game its teams (Team bases), or let players hold it.',
    );
  }
  if (typeof mechanic.move_seconds === 'number' && seen.size < 2) {
    report(
      'info',
      'games.hill.moves-nowhere',
      '/move_seconds',
      'There is only one hill, so it never moves. Add another hill for it to move to.',
    );
  }
  const read = model.wins.some(
    (win) =>
      (win.type === 'score_target' || win.type === 'timer_ends' || win.type === 'most_points') &&
      (win.objective === mechanic.points || win.type === 'most_points'),
  );
  if (!read) {
    report(
      'info',
      'games.hill.no-win',
      '/points',
      'No way to win reads the points, so holding the hill wins nothing. Add "First to a score" with this objective.',
    );
  }
  return problems;
};
