/**
 * The mechanic `voting` of `msm:game` (ADR 0132 D2; batch 2): a vote for each plot by a dialog through `/trigger`, one each (K28). B741 made this file as a
 * stub so that the mechanics' index never changes again; B748 gives it its lowering and sets
 * {@link VOTING_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `voting` and its lowering is real: `false` until B748. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const VOTING_LISTED = false;

/** Lowers the `voting` mechanic: nothing yet (B748). */
export const lowerVoting: MechanicLowering = (): OutputFile[] => [];
