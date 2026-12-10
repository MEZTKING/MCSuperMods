/**
 * The checks of the `grace` mechanic of `msm:game` (ADR 0132 D2; B746). Codes:
 *
 * - `games.grace.whole-round` (warning): the safe start lasts as long as the round or longer,
 *   so players never fight.
 * - `games.grace.no-rule` (warning): the target has no `pvp` game rule, so the safe start does
 *   nothing on it.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { graceSeconds, hasPvpRule } from '../lowering/game/mechanics/grace';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the grace check reports. */
export const GRACE_PROBLEM_CODES = Object.freeze([
  'games.grace.whole-round',
  'games.grace.no-rule',
] as const);

/** Checks one `grace` mechanic. */
export const checkGrace: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const seconds = graceSeconds(mechanic);
  const length = readGame(game).length;
  if (length !== undefined && seconds >= length) {
    problems.push({
      severity: 'warning',
      code: 'games.grace.whole-round',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/seconds`,
      message: `The round lasts ${length} seconds and the safe start ${seconds}, so players never fight. Make the safe start shorter.`,
    });
  }
  if (!hasPvpRule(input.target)) {
    problems.push({
      severity: 'warning',
      code: 'games.grace.no-rule',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/type`,
      message: `Minecraft ${input.target.id} has no game rule to stop players hurting each other, so the safe start does nothing there.`,
    });
  }
  return problems;
};
