/**
 * The checks of the `disguise` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B748 fills it. While {@link DISGUISE_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { DISGUISE_LISTED } from '../lowering/game/mechanics/disguise';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `disguise` mechanic. */
export const checkDisguise: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  DISGUISE_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Disguises')];
