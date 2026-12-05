/**
 * The checks of the `mines` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B888 fills it. While {@link MINES_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { MINES_LISTED } from '../lowering/game/mechanics/mines';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `mines` mechanic. */
export const checkMines: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  MINES_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Mines')];
