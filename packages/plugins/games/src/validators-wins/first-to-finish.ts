/**
 * The checks of a `first_to_finish` win (ADR 0132 D2; B747), called by the game's validator
 * (`../validators-game.ts`). Codes:
 *
 * - `games.first-to-finish.no-checkpoints` (error): the game has no `checkpoints` mechanic, so
 *   there is no finish to reach.
 * - `games.first-to-finish.no-finish` (error): its checkpoints have no finish box.
 * - `games.first-to-finish.endless` (warning): an endless game never ends a round, so nobody wins.
 */
import type { Element, JsonObject, Problem, ValidationInput } from '@msm/plugin-api';
import { readCheckpoints } from '../lowering/game/mechanics/checkpoints';
import { readGame } from '../lowering/game/names';

/** Every code the first to finish check reports. */
export const FIRST_TO_FINISH_PROBLEM_CODES = Object.freeze([
  'games.first-to-finish.no-checkpoints',
  'games.first-to-finish.no-finish',
  'games.first-to-finish.endless',
] as const);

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
  const model = readGame(game);
  const at = (code: string, severity: Problem['severity'], message: string): Problem => ({
    severity,
    code,
    elementId: game.id,
    elementKind: game.kind,
    path: `${path}/type`,
    message,
  });
  const course = model.mechanics.find((one) => one.type === 'checkpoints');
  if (course === undefined) {
    return [
      at(
        'games.first-to-finish.no-checkpoints',
        'error',
        'There is no finish to reach: add "Checkpoints" with a finish to this game.',
      ),
    ];
  }
  const problems: Problem[] = [];
  if (readCheckpoints(course).finish === undefined) {
    problems.push(
      at(
        'games.first-to-finish.no-finish',
        'error',
        'The checkpoints have no finish: draw the finish box in "Checkpoints".',
      ),
    );
  }
  if (model.endless) {
    problems.push(
      at(
        'games.first-to-finish.endless',
        'warning',
        'An endless game never ends a round, so nobody wins by finishing first: play it in rounds.',
      ),
    );
  }
  return problems;
}
