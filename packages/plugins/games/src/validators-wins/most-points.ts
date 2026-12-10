/**
 * The checks of a `most_points` win (ADR 0132 D2; B748), called by the game's validator
 * (`../validators-game.ts`). Codes:
 *
 * - `games.most-points.no-objective` (error): the objective is not one of the project's.
 * - `games.most-points.no-end` (warning): nothing ends the round: it has no length and no
 *   mechanic that ends it (`voting`), so nobody is ever named.
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import { readGame, refOrUndefined } from '../lowering/game/names';

/** Every code the most-points check reports. */
export const MOST_POINTS_PROBLEM_CODES = Object.freeze([
  'games.most-points.no-objective',
  'games.most-points.no-end',
] as const);

/**
 * Checks one `most_points` win of `game`, at `path` (such as `/round/win/0`).
 *
 * @param win The win condition's data.
 * @param game The game it belongs to.
 * @param path Its pointer in the game's data.
 * @param input The project's elements, the target and the registry ids.
 */
export function checkMostPointsWin(
  win: JsonObject,
  game: Element,
  path: string,
  input: ValidationInput,
): Problem[] {
  const problems: Problem[] = [];
  const ref = refOrUndefined(win.objective);
  if (
    ref === undefined ||
    !input.elements.some((one) => one.kind === 'msm:objective' && one.id === ref)
  ) {
    problems.push({
      severity: 'error',
      code: 'games.most-points.no-objective',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/objective`,
      message: `The objective ${JSON.stringify(win.objective ?? '')} is not one of your project's objectives. Pick the one whose score counts.`,
    });
  }
  const model = readGame(game);
  if (model.length === undefined && !model.mechanics.some((one) => one.type === 'voting')) {
    problems.push({
      severity: 'warning',
      code: 'games.most-points.no-end',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message: 'Nothing ends the round, so nobody is named: give the round a length.',
    });
  }
  return problems;
}
