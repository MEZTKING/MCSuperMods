/**
 * The mechanic `checkpoints` of `msm:game` (ADR 0132 D2; batch 2): checkpoints in order that set the spawn point, a clock score, ways back and best times (K26). B741 made this file as a
 * stub so that the mechanics' index never changes again; B747 gives it its lowering and sets
 * {@link CHECKPOINTS_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `checkpoints` and its lowering is real: `false` until B747. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const CHECKPOINTS_LISTED = false;

/** Lowers the `checkpoints` mechanic: nothing yet (B747). */
export const lowerCheckpoints: MechanicLowering = (): OutputFile[] => [];
