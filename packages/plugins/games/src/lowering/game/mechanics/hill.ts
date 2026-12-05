/**
 * The mechanic `hill` of `msm:game` (ADR 0132 D12; batch 3): hills that score for the team or player standing on them alone (K36). B881 made this file as a
 * stub so that the mechanics' index never changes again; B884 gives it its lowering and sets
 * {@link HILL_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `hill` and its lowering is real: `false` until B884. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const HILL_LISTED = false;

/** Lowers the `hill` mechanic: nothing yet (B884). */
export const lowerHill: MechanicLowering = (): OutputFile[] => [];

/** The ids the `hill` mechanic writes, for `gamesGeneratedIds`: none yet (B884). */
export const hillGeneratedIds: MechanicIds = () => ({});
