/**
 * The mechanic `start_spots` of `msm:game` (ADR 0132 D2; batch 2): each player or team starts at a spot of its own, an island placed there by `place template`. B741 made this file as a
 * stub so that the mechanics' index never changes again; B746 gives it its lowering and sets
 * {@link START_SPOTS_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `start_spots` and its lowering is real: `false` until B746. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const START_SPOTS_LISTED = false;

/** Lowers the `start_spots` mechanic: nothing yet (B746). */
export const lowerStartSpots: MechanicLowering = (): OutputFile[] => [];
