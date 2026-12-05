/**
 * The checks of the `ranks` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B888 fills it. While {@link RANKS_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { RANKS_LISTED } from '../lowering/game/mechanics/ranks';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `ranks` mechanic. */
export const checkRanks: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  RANKS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Ranks')];
