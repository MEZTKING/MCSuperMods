/**
 * The checks of the `themes` mechanic of `msm:game` (ADR 0132 D2; B748). Codes:
 *
 * - `games.themes.same-name` (warning): two themes with the same name (the second is never seen
 *   as different).
 * - `games.themes.no-plots` (info): themes with nothing to build them in; they are still shown.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readThemes } from '../lowering/game/mechanics/themes';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the themes check reports. */
export const THEMES_PROBLEM_CODES = Object.freeze([
  'games.themes.same-name',
  'games.themes.no-plots',
] as const);

/** Checks one `themes` mechanic. */
export const checkThemes: MechanicCheck = (mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  readThemes(mechanic).forEach((theme, i) => {
    const key = theme.name.toLowerCase();
    if (seen.has(key)) {
      problems.push({
        severity: 'warning',
        code: 'games.themes.same-name',
        elementId: game.id,
        elementKind: game.kind,
        path: `${path}/themes/${i}/name`,
        message: `Two themes are called "${theme.name}". Give each its own name, or raise one's weight.`,
      });
    }
    seen.add(key);
  });
  if (!readGame(game).mechanics.some((one) => one.type === 'plots')) {
    problems.push({
      severity: 'info',
      code: 'games.themes.no-plots',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message:
        'The theme is shown when a round starts; add plots so each builder has a place to build it.',
    });
  }
  return problems;
};
