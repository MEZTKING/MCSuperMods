/**
 * The mechanic `themes` of `msm:game` (ADR 0132 D2; batch 2): a theme by weighted `random value`, shown by a title (K25). B741 made this file as a
 * stub so that the mechanics' index never changes again; B748 gives it its lowering and sets
 * {@link THEMES_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `themes` and its lowering is real: `false` until B748. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const THEMES_LISTED = false;

/** Lowers the `themes` mechanic: nothing yet (B748). */
export const lowerThemes: MechanicLowering = (): OutputFile[] => [];
