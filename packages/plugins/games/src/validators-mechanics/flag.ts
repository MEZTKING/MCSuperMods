/**
 * The checks of the `flag` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B884 fills it. While {@link FLAG_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { FLAG_LISTED } from '../lowering/game/mechanics/flag';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `flag` mechanic. */
export const checkFlag: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  FLAG_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Flags')];
