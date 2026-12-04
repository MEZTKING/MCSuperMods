/**
 * The checks of the `healing` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B746 fills it. While {@link HEALING_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { HEALING_LISTED } from '../lowering/game/mechanics/healing';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `healing` mechanic. */
export const checkHealing: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  HEALING_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Healing')];
