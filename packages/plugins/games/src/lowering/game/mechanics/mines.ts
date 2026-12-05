/**
 * The mechanic `mines` of `msm:game` (ADR 0132 D12; batch 3): mines that fill up again by `place template` with an integrity, one seed an ore (K39). B881 made this file as a
 * stub so that the mechanics' index never changes again; B888 gives it its lowering and sets
 * {@link MINES_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `mines` and its lowering is real: `false` until B888. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const MINES_LISTED = false;

/** Lowers the `mines` mechanic: nothing yet (B888). */
export const lowerMines: MechanicLowering = (): OutputFile[] => [];

/** The ids the `mines` mechanic writes, for `gamesGeneratedIds`: none yet (B888). */
export const minesGeneratedIds: MechanicIds = () => ({});
