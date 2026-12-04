/**
 * The mechanic `vanishing_floor` of `msm:game` (ADR 0132 D2; batch 2): the stepped block marked at once and removed a few ticks later by a marker (K23's four-corner check). B741 made this file as a
 * stub so that the mechanics' index never changes again; B747 gives it its lowering and sets
 * {@link VANISHING_FLOOR_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `vanishing_floor` and its lowering is real: `false` until B747. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const VANISHING_FLOOR_LISTED = false;

/** Lowers the `vanishing_floor` mechanic: nothing yet (B747). */
export const lowerVanishingFloor: MechanicLowering = (): OutputFile[] => [];
