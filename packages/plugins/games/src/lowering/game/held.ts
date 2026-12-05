/**
 * A held game (ADR 0132 D10, E3; B883, the B880 spike's K44): a game listed on a main lobby
 * (`Game.behind`, written by the main lobby's expander) starts held and plays only once chosen,
 * so one game plays at a time in a world. While held its `tick` (the only function a game adds to
 * the shared tick tag: the lobby, the seconds, the triggers and every mechanic's tick hang on it)
 * returns at once, and `start` does nothing: its lobby counts nobody and no round starts.
 *
 * - `choose` (`<ns>:msm_games/game/<path>/choose`): the game plays; every player's round score on
 *   the game's own objective is forgotten, so its waiting lobby brings everyone in (its `arrive`).
 * - `release` (`<ns>:msm_games/game/<path>/release`): the game is held again, after stopping a
 *   countdown or round still running (`stop`); run it once the round is over (the `lobby` hook, or
 *   after `ended` or `stopped`). The main lobby (B886) runs both.
 *
 * The holder `#<path>.chosen` of `<ns>.msm_game` is 1 while chosen; it is set to 0 the first time
 * the world loads the game (its `first_load`), so the game starts held. A game with no `behind`
 * has none of this.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { GameBuild } from './build';

/** The holder of a held game that is 1 while it is chosen: `#<path>.chosen`. */
export const GAME_CHOSEN_HOLDER = 'chosen';

/** The function that chooses a held game. */
export const CHOOSE_FUNCTION = 'choose';

/** The function that holds a game again. */
export const RELEASE_FUNCTION = 'release';

/** Whether the game is held until chosen (it is listed on a main lobby). */
export const isHeld = (build: GameBuild): boolean => build.behind !== undefined;

/** The first line of a held game's `tick` and `start`: nothing more runs while it is held. */
export const heldGuard = (build: GameBuild): string =>
  build.form('unless_score_run', {
    holder: build.names.holder(GAME_CHOSEN_HOLDER),
    objective: build.names.objective,
    range: '1',
    command: build.form('return_value', { value: 0 }),
  });

/** The files `choose` and `release` of a held game; none for a game with no `behind`. */
export function heldFiles(build: GameBuild): OutputFile[] {
  if (!isHeld(build)) return [];
  return [
    build.file(CHOOSE_FUNCTION, [
      build.setHolder(GAME_CHOSEN_HOLDER, 1),
      build.form('score_reset', { holders: '@a', objective: build.players }),
    ]),
    build.file(RELEASE_FUNCTION, [build.run('stop'), build.setHolder(GAME_CHOSEN_HOLDER, 0)]),
  ];
}
