/**
 * The checks of the `grace` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B746 fills it. While {@link GRACE_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { GRACE_LISTED } from '../lowering/game/mechanics/grace';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `grace` mechanic. */
export const checkGrace: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  GRACE_LISTED ? [] : [notReady(game.id, `${path}/type`, 'A safe start')];
