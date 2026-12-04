/**
 * The mechanic `loot_refill` of `msm:game` (ADR 0132 D2; batch 2): chests emptied and filled again from loot tables by `data merge block` in a forceloaded arena (K27). B741 made this file as a
 * stub so that the mechanics' index never changes again; B746 gives it its lowering and sets
 * {@link LOOT_REFILL_LISTED}. Until then it lowers to nothing and its check says the part is not ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';

/**
 * Whether the Game Studio offers `loot_refill` and its lowering is real: `false` until B746. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const LOOT_REFILL_LISTED = false;

/** Lowers the `loot_refill` mechanic: nothing yet (B746). */
export const lowerLootRefill: MechanicLowering = (): OutputFile[] => [];
