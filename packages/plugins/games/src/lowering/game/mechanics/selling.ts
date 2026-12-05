/**
 * The mechanic `selling` of `msm:game` (ADR 0132 D12; batch 3): items sold for money by `clear` counts, by `/trigger`, an area or a trader (K40). B881 made this file as a
 * stub so that the mechanics' index never changes again; B888 gives it its lowering and sets
 * {@link SELLING_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `selling` and its lowering is real: `false` until B888. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const SELLING_LISTED = false;

/** Lowers the `selling` mechanic: nothing yet (B888). */
export const lowerSelling: MechanicLowering = (): OutputFile[] => [];

/** The ids the `selling` mechanic writes, for `gamesGeneratedIds`: none yet (B888). */
export const sellingGeneratedIds: MechanicIds = () => ({});
