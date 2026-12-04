/**
 * The mechanic `disguise` of `msm:game` (ADR 0132 D2; batch 2): hiders as a block display and an interaction kept on them, found by a hit, a use, an arrow or a body hit (K22, GL15). B741 made this file as a
 * stub so that the mechanics' index never changes again; B748 gives it its lowering and sets
 * {@link DISGUISE_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `disguise` and its lowering is real: `false` until B748. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const DISGUISE_LISTED = false;

/** Lowers the `disguise` mechanic: nothing yet (B748). */
export const lowerDisguise: MechanicLowering = (): OutputFile[] => [];
