/**
 * The mechanic `own_islands` of `msm:game` (ADR 0132 D12; batch 3): an island of their own for each player or team, placed on a grid with one chunk forceloaded for the tick (K43). B881 made this file as a
 * stub so that the mechanics' index never changes again; B887 gives it its lowering and sets
 * {@link OWN_ISLANDS_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `own_islands` and its lowering is real: `false` until B887. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const OWN_ISLANDS_LISTED = false;

/** Lowers the `own_islands` mechanic: nothing yet (B887). */
export const lowerOwnIslands: MechanicLowering = (): OutputFile[] => [];

/** The ids the `own_islands` mechanic writes, for `gamesGeneratedIds`: none yet (B887). */
export const ownIslandsGeneratedIds: MechanicIds = () => ({});
