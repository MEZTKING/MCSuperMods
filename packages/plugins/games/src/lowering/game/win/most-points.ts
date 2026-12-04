/**
 * The win condition `most_points` (ADR 0132 D2; batch 2): when the round ends, the highest score of an objective wins; a tie keeps the first found. B741 made this file as a stub so that
 * the wins' index never changes again; B748 gives it its lowering and sets {@link MOST_POINTS_LISTED}.
 * Until then it adds nothing to the round and its check says the part is not ready.
 */
import type { WinConditionLowering } from './index';
import { NO_WIN } from './shared';

/**
 * Whether the Game Studio offers `most_points` and its lowering is real: `false` until B748.
 */
export const MOST_POINTS_LISTED = false;

/** Lowers a `most_points` win: nothing yet (B748). */
export const lowerMostPointsWin: WinConditionLowering = () => NO_WIN;
