/**
 * The mechanic `plots` of `msm:game` (ADR 0132 D2; batch 2): a barrier box for each builder rebuilt now and then, builders moved back (K25, GL19). B741 made this file as a
 * stub so that the mechanics' index never changes again; B748 gives it its lowering and sets
 * {@link PLOTS_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `plots` and its lowering is real: `false` until B748. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const PLOTS_LISTED = false;

/** Lowers the `plots` mechanic: nothing yet (B748). */
export const lowerPlots: MechanicLowering = (): OutputFile[] => [];
