/**
 * The checks of the `start_spots` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B746 fills it. While {@link START_SPOTS_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { START_SPOTS_LISTED } from '../lowering/game/mechanics/start-spots';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `start_spots` mechanic. */
export const checkStartSpots: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  START_SPOTS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Start spots')];
