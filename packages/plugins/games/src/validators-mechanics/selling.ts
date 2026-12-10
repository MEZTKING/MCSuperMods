/**
 * The checks of the `selling` mechanic of `msm:game` (ADR 0132 D12; B888, K40, GL31). Codes:
 *
 * - `games.selling.unknown-money` (error): the money names an objective the project does not have
 *   (without one, the game keeps its own, `<ns>.msm_money`).
 * - `games.selling.no-area` (error): selling by the area without one of the project's areas.
 * - `games.selling.no-person` (error): selling to a trader without where the trader stands.
 * - `games.selling.twice` (warning): one item priced twice; only the first price counts.
 * - `games.selling.area-cost` (info): the sell area is checked once a second (GL31), so a player
 *   walking in waits up to a second.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readSelling } from '../lowering/game/mechanics/selling';
import type { MechanicCheck } from './index';

/** Every code the selling check reports. */
export const SELLING_PROBLEM_CODES = Object.freeze([
  'games.selling.unknown-money',
  'games.selling.no-area',
  'games.selling.no-person',
  'games.selling.twice',
  'games.selling.area-cost',
] as const);

type Code = (typeof SELLING_PROBLEM_CODES)[number];

/** Checks one `selling` mechanic. */
export const checkSelling: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const settings = readSelling(mechanic);
  const has = (kind: string, id: string | undefined): boolean =>
    id !== undefined && input.elements.some((one) => one.kind === kind && one.id === id);
  if (settings.money !== undefined && !has('msm:objective', settings.money)) {
    report(
      'error',
      'games.selling.unknown-money',
      '/money',
      `The money ${JSON.stringify(mechanic.money ?? '')} is not one of your project's objectives. Pick the objective money is kept on, or make it first.`,
    );
  }
  if (settings.ways.includes('area')) {
    if (!has('msm:area', settings.area)) {
      report(
        'error',
        'games.selling.no-area',
        '/area',
        settings.area === undefined
          ? 'Players sell by walking into the sell area, but there is none: pick an area.'
          : `The sell area ${JSON.stringify(settings.area)} is not one of your project's areas.`,
      );
    } else {
      report(
        'info',
        'games.selling.area-cost',
        '/area',
        'The sell area is checked once a second, so a player who walks in waits up to a second for the sale.',
      );
    }
  }
  if (settings.ways.includes('person') && settings.person === undefined) {
    report(
      'error',
      'games.selling.no-person',
      '/person',
      'Players sell to a trader, but the trader has no place: say where it stands.',
    );
  }
  const seen = new Set<string>();
  settings.prices.forEach((one, i) => {
    if (seen.has(one.item)) {
      report(
        'warning',
        'games.selling.twice',
        `/prices/${i}`,
        `${one.item} has a price already; this one counts for nothing. Keep one price an item.`,
      );
    }
    seen.add(one.item);
  });
  return problems;
};
