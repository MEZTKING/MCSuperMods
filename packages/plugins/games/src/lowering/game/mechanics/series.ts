/**
 * The mechanic `series` of `msm:game` (ADR 0132 D12; batch 3): a match of several rounds, best of three, five or seven, over the round engine's `between_rounds` hook and queue tag (K37, B883). B881 made this file as a
 * stub so that the mechanics' index never changes again; B885 gives it its lowering and sets
 * {@link SERIES_LISTED}. Until then it lowers to nothing and its check says the part is not
 * ready.
 */
import type { OutputFile } from '@msm/plugin-api';
import type { MechanicLowering } from './index';
import type { MechanicIds } from './kill-pair';

/**
 * Whether the Game Studio offers `series` and its lowering is real: `false` until B885. While it
 * is `false`, a game that has it lowers nothing for it and its check reports one info problem.
 */
export const SERIES_LISTED = false;

/** Lowers the `series` mechanic: nothing yet (B885). */
export const lowerSeries: MechanicLowering = (): OutputFile[] => [];

/** The ids the `series` mechanic writes, for `gamesGeneratedIds`: none yet (B885). */
export const seriesGeneratedIds: MechanicIds = () => ({});
