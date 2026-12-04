/**
 * The mechanic `healing` of `msm:game` (ADR 0132 D2; batch 2): natural regeneration on or off, health shown under names and in the list (K24). B741 made this file as a
 * stub so that the mechanics' index never changes again; B746 gives it its lowering and sets
 * {@link HEALING_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `healing` and its lowering is real: `false` until B746. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const HEALING_LISTED = false;

/** Lowers the `healing` mechanic: nothing yet (B746). */
export const lowerHealing: MechanicLowering = (): OutputFile[] => [];
