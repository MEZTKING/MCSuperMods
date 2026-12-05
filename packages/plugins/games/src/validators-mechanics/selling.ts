/**
 * The checks of the `selling` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B888 fills it. While {@link SELLING_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { SELLING_LISTED } from '../lowering/game/mechanics/selling';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `selling` mechanic. */
export const checkSelling: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  SELLING_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Selling')];
