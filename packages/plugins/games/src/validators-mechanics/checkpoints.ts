/**
 * The checks of the `checkpoints` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B747 fills it. While {@link CHECKPOINTS_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { CHECKPOINTS_LISTED } from '../lowering/game/mechanics/checkpoints';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `checkpoints` mechanic. */
export const checkCheckpoints: MechanicCheck = (
  _mechanic: JsonObject,
  { game, path },
): Problem[] => (CHECKPOINTS_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Checkpoints')]);
