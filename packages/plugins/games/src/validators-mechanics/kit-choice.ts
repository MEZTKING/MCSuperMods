/**
 * The checks of the `kit_choice` mechanic of `msm:game` (ADR 0132 D12; B885, the B880 spike's
 * K38). Codes:
 *
 * - `games.kit-choice.unknown-kit` (error): a kit offered, or the kit for who chose nothing, is not
 *   one of the project's kits.
 * - `games.kit-choice.repeated` (warning): the same kit is offered twice.
 * - `games.kit-choice.two-kits` (warning): the game also gives a kit at the start (Kits): players
 *   get both.
 * - `games.kit-choice.no-countdown` (info): the game has no countdown, so the round starts as the
 *   menu opens and a choice counts from the next round.
 * - `games.kit-choice.roles-have-kits` (info): every role has its own kit, which players get
 *   instead of the one they chose.
 */
import type { Problem } from '@msm/plugin-api';
import { KIT_CHOICE_LISTED } from '../lowering/game/mechanics/kit-choice';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Every code the kit choice check reports. */
export const KIT_CHOICE_PROBLEM_CODES = Object.freeze([
  'games.kit-choice.unknown-kit',
  'games.kit-choice.repeated',
  'games.kit-choice.two-kits',
  'games.kit-choice.no-countdown',
  'games.kit-choice.roles-have-kits',
] as const);

type KitChoiceCode = (typeof KIT_CHOICE_PROBLEM_CODES)[number];

/** Checks one `kit_choice` mechanic. */
export const checkKitChoice: MechanicCheck = (mechanic, { game, path, input }): Problem[] => {
  if (!KIT_CHOICE_LISTED) return [notReady(game.id, `${path}/type`, 'Choosing a kit')];
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: KitChoiceCode,
    at: string,
    message: string,
  ): void => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: at,
      message,
    });
  };
  const kits = new Set<string>(
    input.elements.filter((one) => one.kind === 'msm:kit').map((one) => one.id),
  );
  const seen = new Set<string>();
  (Array.isArray(mechanic.kits) ? mechanic.kits : []).forEach((offer, i) => {
    if (offer === null || typeof offer !== 'object' || Array.isArray(offer)) return;
    const kit = offer.kit;
    if (typeof kit !== 'string') return;
    if (!kits.has(kit)) {
      report(
        'error',
        'games.kit-choice.unknown-kit',
        `${path}/kits/${i}/kit`,
        `The kit ${JSON.stringify(kit)} is not one of your project's kits. Pick one, or make it first.`,
      );
    }
    if (seen.has(kit)) {
      report(
        'warning',
        'games.kit-choice.repeated',
        `${path}/kits/${i}/kit`,
        `The kit ${JSON.stringify(kit)} is offered twice. Offer each kit once.`,
      );
    }
    seen.add(kit);
  });
  if (typeof mechanic.default_kit === 'string' && !kits.has(mechanic.default_kit)) {
    report(
      'error',
      'games.kit-choice.unknown-kit',
      `${path}/default_kit`,
      `The kit ${JSON.stringify(mechanic.default_kit)} for players who choose nothing is not one of your project's kits. Pick one, or make it first.`,
    );
  }
  const model = readGame(game);
  const kitOn = model.mechanics.find((one) => one.type === 'kit_on');
  if (kitOn !== undefined && typeof kitOn.start === 'string') {
    report(
      'warning',
      'games.kit-choice.two-kits',
      path,
      'This game also gives a kit when a round starts (Kits), so players get both. Take the start kit out of Kits, or leave the choice out.',
    );
  }
  if (model.countdown === 0) {
    report(
      'info',
      'games.kit-choice.no-countdown',
      `${path}/choose_seconds`,
      'The game has no countdown, so a round starts as the menu opens: a kit chosen then counts from the next round. Give the round a countdown to choose before it starts.',
    );
  }
  if (model.roles.length > 0 && model.roles.every((role) => role.kit !== undefined)) {
    report(
      'info',
      'games.kit-choice.roles-have-kits',
      path,
      'Every role has its own kit, which players get instead of the one they chose.',
    );
  }
  return problems;
};
