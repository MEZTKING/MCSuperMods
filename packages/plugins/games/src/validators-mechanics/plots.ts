/**
 * The checks of the `plots` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B748 fills it. While {@link PLOTS_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { PLOTS_LISTED } from '../lowering/game/mechanics/plots';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `plots` mechanic. */
export const checkPlots: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  PLOTS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Build plots')];
