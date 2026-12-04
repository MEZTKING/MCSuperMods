/**
 * The checks of the `vanishing_floor` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B747 fills it. While {@link VANISHING_FLOOR_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { VANISHING_FLOOR_LISTED } from '../lowering/game/mechanics/vanishing-floor';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `vanishing_floor` mechanic. */
export const checkVanishingFloor: MechanicCheck = (
  _mechanic: JsonObject,
  { game, path },
): Problem[] =>
  VANISHING_FLOOR_LISTED ? [] : [notReady(game.id, `${path}/type`, 'A floor that disappears')];
