/**
 * The checks of the `series` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B885 fills it. While {@link SERIES_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { SERIES_LISTED } from '../lowering/game/mechanics/series';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `series` mechanic. */
export const checkSeries: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  SERIES_LISTED ? [] : [notReady(game.id, `${path}/type`, 'A match of several rounds')];
