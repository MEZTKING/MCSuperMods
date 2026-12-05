/**
 * The mechanic `ranks` of `msm:game` (ADR 0132 D12; batch 3): ranks bought by `/trigger`, shown under the name by a fixed number format (K41). B881 made this file as a
 * stub so that the mechanics' index never changes again; B888 gives it its lowering and sets
 * {@link RANKS_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `ranks` and its lowering is real: `false` until B888. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const RANKS_LISTED = false;

/** Lowers the `ranks` mechanic: nothing yet (B888). */
export const lowerRanks: MechanicLowering = (): OutputFile[] => [];

/** The ids the `ranks` mechanic writes, for `gamesGeneratedIds`: none yet (B888). */
export const ranksGeneratedIds: MechanicIds = () => ({});
