/**
 * The checks of the `healing` mechanic of `msm:game` (ADR 0132 D2; B746). Codes:
 *
 * - `games.healing.does-nothing` (warning): health comes back and is shown nowhere, as without
 *   the part.
 * - `games.healing.no-rule` (warning): the target has no `natural_health_regeneration` game rule,
 *   so health still comes back by itself there.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { hasRegenerationRule, readHealing } from '../lowering/game/mechanics/healing';
import type { MechanicCheck } from './index';

/** Every code the healing check reports. */
export const HEALING_PROBLEM_CODES = Object.freeze([
  'games.healing.does-nothing',
  'games.healing.no-rule',
] as const);

/** Checks one `healing` mechanic. */
export const checkHealing: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const { natural, underNames, inList } = readHealing(mechanic);
  if (natural && !underNames && !inList) {
    problems.push({
      severity: 'warning',
      code: 'games.healing.does-nothing',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/natural`,
      message:
        'Health comes back by itself and is shown nowhere, as in a game without this part. Turn healing off, or show health under names or in the list.',
    });
  }
  if (!natural && !hasRegenerationRule(input.target)) {
    problems.push({
      severity: 'warning',
      code: 'games.healing.no-rule',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/natural`,
      message: `Minecraft ${input.target.id} has no game rule to stop health coming back, so players still heal by themselves there.`,
    });
  }
  return problems;
};
