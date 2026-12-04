/**
 * The checks of the `themes` mechanic of `msm:game` (ADR 0132 D2; batch 2). B741 made this file as a
 * stub; B748 fills it. While {@link THEMES_LISTED} is `false`, the check reports one info problem,
 * `games.not-ready`, and nothing else.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { THEMES_LISTED } from '../lowering/game/mechanics/themes';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Checks one `themes` mechanic. */
export const checkThemes: MechanicCheck = (_mechanic: JsonObject, { game, path }): Problem[] =>
  THEMES_LISTED ? [] : [notReady(game.id, `${path}/type`, 'Themes')];
