/**
 * The checks of the `voting` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B748 fills it. While {@link VOTING_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { VOTING_LISTED } from '../lowering/game/mechanics/voting';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `voting` mechanic. */
export const checkVoting: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  VOTING_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Voting')];
