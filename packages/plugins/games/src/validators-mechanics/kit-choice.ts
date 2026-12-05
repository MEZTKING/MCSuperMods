/**
 * The checks of the `kit_choice` mechanic of `msm:game` (ADR 0132 D12; batch 3). B881 made this file
 * as a stub; B885 fills it. While {@link KIT_CHOICE_LISTED} is `false`, the check reports one
 * info problem, `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { KIT_CHOICE_LISTED } from '../lowering/game/mechanics/kit-choice';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `kit_choice` mechanic. */
export const checkKitChoice: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  KIT_CHOICE_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Choosing a kit')];
