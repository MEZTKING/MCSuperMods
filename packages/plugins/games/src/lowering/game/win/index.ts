/**
 * The win conditions of a round (ADR 0132 D2; B724), one file each: `last_standing`,
 * `role_dies`, `advancement`, `score_target` and `timer_ends`. A condition is the game's
 * `round.win[i]`; its lowering gives the lines of `win/<i>` (checked every tick while a round is
 * played, in the game's order, each only while the round is still being played, so the first
 * condition met ends it), its `win/<i>/won` (tags the winners `winner` and runs the round's
 * `end`), and what it needs at the round's start and end. A condition the game cannot lower (a
 * role or objective it does not have, an id that is not one) gives nothing; the game's validator
 * reports it. B741 added batch 2's `first_to_finish` (B747) and `most_points` (B748) as stubs that
 * add nothing while their `*_LISTED` flag is `false`; {@link WIN_LISTED} gathers the flags.
 */
import type { JsonObject } from '@msm/plugin-api';
import type { GameBuild } from '../build';
import { lowerAdvancementWin } from './advancement';
import { FIRST_TO_FINISH_LISTED, lowerFirstToFinishWin } from './first-to-finish';
import { lowerLastStandingWin } from './last-standing';
import { lowerMostPointsWin, MOST_POINTS_LISTED } from './most-points';
import { lowerRoleDiesWin } from './role-dies';
import { lowerScoreTargetWin } from './score-target';
import { NO_WIN, type WinLowering } from './shared';
import { lowerTimerEndsWin } from './timer-ends';

export { NO_WIN, teamWonFiles, type WinLowering } from './shared';

/** Lowers one win condition of a game. */
export type WinConditionLowering = (
  build: GameBuild,
  win: JsonObject,
  index: number,
) => WinLowering;

const WIN_LOWERINGS: Readonly<Record<string, WinConditionLowering>> = Object.freeze({
  last_standing: lowerLastStandingWin,
  role_dies: lowerRoleDiesWin,
  advancement: lowerAdvancementWin,
  score_target: lowerScoreTargetWin,
  timer_ends: lowerTimerEndsWin,
  first_to_finish: lowerFirstToFinishWin,
  most_points: lowerMostPointsWin,
});

/**
 * Whether each win condition is offered and lowers for real: batch 1's always, batch 2's once
 * its brief sets the flag in its file (B741 made both `false`).
 */
export const WIN_LISTED: Readonly<Record<string, boolean>> = Object.freeze({
  last_standing: true,
  role_dies: true,
  advancement: true,
  score_target: true,
  timer_ends: true,
  first_to_finish: FIRST_TO_FINISH_LISTED,
  most_points: MOST_POINTS_LISTED,
});

/** Lowers the game's `round.win[index]`. */
export function lowerWin(build: GameBuild, win: JsonObject, index: number): WinLowering {
  const type = win.type;
  return typeof type === 'string' && Object.hasOwn(WIN_LOWERINGS, type)
    ? (WIN_LOWERINGS[type] as WinConditionLowering)(build, win, index)
    : NO_WIN;
}
