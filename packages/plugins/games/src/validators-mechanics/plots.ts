/**
 * The checks of the `plots` mechanic of `msm:game` (ADR 0132 D2; B748, the B740 spike's K25).
 * Codes:
 *
 * - `games.plots.too-few` (warning): fewer plots than the game's most players; the players past
 *   the last plot watch the round.
 * - `games.plots.out-of-world` (error): a plot's walls go above or below the world's height.
 *
 * The limit (GL19) is the Studio's to state, not a problem: a modified client can place a few
 * blocks past the wall, which is built again on time.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { plotWalls, readPlots } from '../lowering/game/mechanics/plots';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the plots check reports. */
export const PLOTS_PROBLEM_CODES = Object.freeze([
  'games.plots.too-few',
  'games.plots.out-of-world',
] as const);

/** The Overworld's lowest and highest block (vanilla's, both targets). */
const WORLD_BOTTOM = -64;
const WORLD_TOP = 319;

/** Checks one `plots` mechanic. */
export const checkPlots: MechanicCheck = (mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const settings = readPlots(mechanic);
  const model = readGame(game);
  if (settings.count < model.max) {
    problems.push({
      severity: 'warning',
      code: 'games.plots.too-few',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/count`,
      message: `The game takes ${model.max} players but has ${settings.count} plots, so the players past the last plot watch. Add plots, or take fewer players.`,
    });
  }
  const walls = plotWalls(settings, 1);
  if (walls.min[1] < WORLD_BOTTOM || walls.max[1] > WORLD_TOP) {
    problems.push({
      severity: 'error',
      code: 'games.plots.out-of-world',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/origin`,
      message: `The plots' walls reach from height ${walls.min[1]} to ${walls.max[1]}, past the world's ${WORLD_BOTTOM} to ${WORLD_TOP}. Move them, or make them lower.`,
    });
  }
  return problems;
};
