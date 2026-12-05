/**
 * The mechanic `kit_choice` of `msm:game` (ADR 0132 D12; batch 3): players choose their kit from a dialog whose buttons run `/trigger` (K38). B881 made this file as a
 * stub so that the mechanics' index never changes again; B885 gives it its lowering and sets
 * {@link KIT_CHOICE_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `kit_choice` and its lowering is real: `false` until B885. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const KIT_CHOICE_LISTED = false;

/** Lowers the `kit_choice` mechanic: nothing yet (B885). */
export const lowerKitChoice: MechanicLowering = (): OutputFile[] => [];

/** The ids the `kit_choice` mechanic writes, for `gamesGeneratedIds`: none yet (B885). */
export const kitChoiceGeneratedIds: MechanicIds = () => ({});
