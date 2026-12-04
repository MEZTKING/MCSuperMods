/**
 * The checks of a `most_points` win (ADR 0132 D2; batch 2), called by the game's validator
 * (`../validators-game.ts`). B741 made this file as a stub; B748 fills it. While
 * {@link MOST_POINTS_LISTED} is `false`, the check reports one info problem, `games.not-ready`.
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import { MOST_POINTS_LISTED } from '../lowering/game/win/most-points';
import { notReady } from '../validators-mechanics/not-ready';

/**
 * Checks one `most_points` win of `game`, at `path` (such as `/round/win/0`).
 *
 * @param _win The win condition's data.
 * @param game The game it belongs to.
 * @param path Its pointer in the game's data.
 * @param _input The project's elements, the target and the registry ids.
 */
export function checkMostPointsWin(
  _win: JsonObject,
  game: Element,
  path: string,
  _input: ValidationInput,
): Problem[] {
  return MOST_POINTS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'The most points')];
}
