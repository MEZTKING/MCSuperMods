/**
 * The mechanic `flag` of `msm:game` (ADR 0132 D12; batch 3): each team has a flag at home; a player of another team takes it in its base and carries it to their own (K35). B881 made this file as a
 * stub so that the mechanics' index never changes again; B884 gives it its lowering and sets
 * {@link FLAG_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `flag` and its lowering is real: `false` until B884. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const FLAG_LISTED = false;

/** Lowers the `flag` mechanic: nothing yet (B884). */
export const lowerFlag: MechanicLowering = (): OutputFile[] => [];

/** The ids the `flag` mechanic writes, for `gamesGeneratedIds`: none yet (B884). */
export const flagGeneratedIds: MechanicIds = () => ({});
