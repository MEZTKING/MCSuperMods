/**
 * The checks of the `own_islands` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B887 fills it. While {@link OWN_ISLANDS_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { OWN_ISLANDS_LISTED } from '../lowering/game/mechanics/own-islands';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `own_islands` mechanic. */
export const checkOwnIslands: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  OWN_ISLANDS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'An island each')];
