/**
 * The mechanic `grace` of `msm:game` (ADR 0132 D2; batch 2): a time at the start with the `pvp` game rule off. B741 made this file as a
 * stub so that the mechanics' index never changes again; B746 gives it its lowering and sets
 * {@link GRACE_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `grace` and its lowering is real: `false` until B746. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const GRACE_LISTED = false;

/** Lowers the `grace` mechanic: nothing yet (B746). */
export const lowerGrace: MechanicLowering = (): OutputFile[] => [];
