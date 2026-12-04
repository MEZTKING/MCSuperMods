/**
 * The checks of a `first_to_finish` win (ADR 0132 D2; batch 2), called by the game's validator
 * (`../validators-game.ts`). B741 made this file as a stub; B747 fills it. While
 * {@link FIRST_TO_FINISH_LISTED} is `false`, the check reports one info problem, `games.not-ready`.
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import { FIRST_TO_FINISH_LISTED } from '../lowering/game/win/first-to-finish';
import { notReady } from '../validators-mechanics/not-ready';

/**
 * Checks one `first_to_finish` win of `game`, at `path` (such as `/round/win/0`).
 *
 * @param _win The win condition's data.
 * @param game The game it belongs to.
 * @param path Its pointer in the game's data.
 * @param _input The project's elements, the target and the registry ids.
 */
export function checkFirstToFinishWin(
  _win: JsonObject,
  game: Element,
  path: string,
  _input: ValidationInput,
): Problem[] {
  return FIRST_TO_FINISH_LISTED ? [] : [notReady(game.id, `${path}/type`, 'First to the finish')];
}
