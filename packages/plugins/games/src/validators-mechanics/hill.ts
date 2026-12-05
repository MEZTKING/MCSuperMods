/**
 * The checks of the `hill` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B884 fills it. While {@link HILL_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { HILL_LISTED } from '../lowering/game/mechanics/hill';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `hill` mechanic. */
export const checkHill: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  HILL_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Hills')];
