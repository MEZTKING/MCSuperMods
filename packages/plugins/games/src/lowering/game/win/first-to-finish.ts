/**
 * The win condition `first_to_finish` (ADR 0132 D2; batch 2): the first player in the finish box of the game's `checkpoints` mechanic wins. B741 made this file as a stub so that
 * the wins' index never changes again; B747 gives it its lowering and sets {@link FIRST_TO_FINISH_LISTED}.
 * Until then it adds nothing to the round and its check says the part is not ready.
 */
import type { WinConditionLowering } from './index';
import { NO_WIN } from './shared';

/**
 * Whether the Game Studio offers `first_to_finish` and its lowering is real: `false` until B747.
 */
export const FIRST_TO_FINISH_LISTED = false;

/** Lowers a `first_to_finish` win: nothing yet (B747). */
export const lowerFirstToFinishWin: WinConditionLowering = () => NO_WIN;
