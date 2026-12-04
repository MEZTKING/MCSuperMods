/**
 * The checks of the `loot_refill` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B746 fills it. While {@link LOOT_REFILL_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { LOOT_REFILL_LISTED } from '../lowering/game/mechanics/loot-refill';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `loot_refill` mechanic. */
export const checkLootRefill: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  LOOT_REFILL_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Loot chests that refill')];
