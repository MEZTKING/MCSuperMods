/**
 * The checks of the `border` mechanic of `msm:game` (ADR 0132 D2; B726). Codes:
 *
 * - `games.border.grows` (warning): the border "shrinks" to a size larger than it starts.
 * - `games.border.after-round` (warning): the shrinking starts after the round's length, so it
 *   never happens.
 * - `games.border.harmless` (warning, B746): the damage is 0, so players outside the border are
 *   never hurt.
 * - `games.border.warning-unused` (info, B746): a warning time on a border that never shrinks
 *   (only a moving border warns by time).
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readBorder } from '../lowering/game/mechanics/border';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the border check reports. */
export const BORDER_PROBLEM_CODES = Object.freeze([
  'games.border.grows',
  'games.border.after-round',
  'games.border.harmless',
  'games.border.warning-unused',
] as const);

/** Checks one `border` mechanic. */
export const checkBorder: MechanicCheck = (mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const { size, shrink, damage, warning } = readBorder(mechanic);
  if (damage !== undefined && damage.amount === 0) {
    problems.push({
      severity: 'warning',
      code: 'games.border.harmless',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/damage/amount`,
      message:
        'The damage is 0, so players outside the border are never hurt. Give it some damage.',
    });
  }
  if (shrink === undefined && warning?.seconds !== undefined) {
    problems.push({
      severity: 'info',
      code: 'games.border.warning-unused',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/warning/seconds`,
      message:
        'Players are warned by time only while the border shrinks, and this border stays the same size.',
    });
  }
  if (shrink === undefined) return problems;
  if (shrink.to > size) {
    problems.push({
      severity: 'warning',
      code: 'games.border.grows',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/shrink/to`,
      message: `The border starts ${size} blocks across and would grow to ${shrink.to}. Pick a smaller size to shrink to.`,
    });
  }
  const length = readGame(game).length;
  if (length !== undefined && shrink.after >= length) {
    problems.push({
      severity: 'warning',
      code: 'games.border.after-round',
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}/shrink/after_seconds`,
      message: `The round lasts ${length} seconds, so a border that starts shrinking after ${shrink.after} never does.`,
    });
  }
  return problems;
};
