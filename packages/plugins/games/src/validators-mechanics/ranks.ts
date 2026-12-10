/**
 * The checks of the `ranks` mechanic of `msm:game` (ADR 0132 D12; B888, K41, GL35). Codes:
 *
 * - `games.ranks.no-selling` (error): ranks are bought with money, and the game has no `selling`.
 * - `games.ranks.none` (error): no ranks, or only one (nothing to rank up to).
 * - `games.ranks.bad-id` (error): a rank id that is empty, not lower case letters, digits and
 *   underscores, or a second of one id (such ranks are left out).
 * - `games.ranks.unknown-kit` (error): a rank's kit is not one of the project's kits.
 * - `games.ranks.no-free-place` (error): the last rank sets players free but says nowhere.
 * - `games.ranks.cheaper` (warning): a rank costs less than the one before it.
 * - `games.ranks.under-names` (warning): money is shown under names, so the rank is not (one slot).
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { moneyUnderNames, readRanks } from '../lowering/game/mechanics/ranks';
import { readGame } from '../lowering/game/names';
import { isRecord, str } from '../lowering/shared-functions';
import type { MechanicCheck } from './index';

/** Every code the ranks check reports. */
export const RANKS_PROBLEM_CODES = Object.freeze([
  'games.ranks.no-selling',
  'games.ranks.none',
  'games.ranks.bad-id',
  'games.ranks.unknown-kit',
  'games.ranks.no-free-place',
  'games.ranks.cheaper',
  'games.ranks.under-names',
] as const);

type Code = (typeof RANKS_PROBLEM_CODES)[number];

const RANK_ID = /^[a-z0-9_]+$/;

/** Checks one `ranks` mechanic. */
export const checkRanks: MechanicCheck = (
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
  const model = readGame(game);
  if (!model.mechanics.some((one) => one.type === 'selling')) {
    report(
      'error',
      'games.ranks.no-selling',
      '/type',
      'Ranks are bought with money, and players of this game have no way to make any: add Selling.',
    );
  }
  const raw = Array.isArray(mechanic.ranks) ? mechanic.ranks : [];
  const seen = new Set<string>();
  raw.forEach((one, i) => {
    if (!isRecord(one)) return;
    const id = str(one.id, '');
    if (!RANK_ID.test(id) || seen.has(id)) {
      report(
        'error',
        'games.ranks.bad-id',
        `/ranks/${i}/id`,
        seen.has(id)
          ? `Two ranks are called ${JSON.stringify(id)}; give each its own id.`
          : `The rank id ${JSON.stringify(id)} may hold only small letters, digits and underscores.`,
      );
    }
    seen.add(id);
    const kit = typeof one.kit === 'string' ? one.kit : undefined;
    if (kit !== undefined && !input.elements.some((el) => el.kind === 'msm:kit' && el.id === kit)) {
      report(
        'error',
        'games.ranks.unknown-kit',
        `/ranks/${i}/kit`,
        `The kit ${JSON.stringify(kit)} is not one of your project's kits.`,
      );
    }
  });
  const settings = readRanks(mechanic);
  if (settings.ranks.length < 2) {
    report(
      'error',
      'games.ranks.none',
      '/ranks',
      'A game with ranks needs at least two: the one players start at and one to rank up to.',
    );
  }
  settings.ranks.forEach((one, i) => {
    const before = settings.ranks[i - 1];
    if (i > 1 && before !== undefined && one.price < before.price) {
      report(
        'warning',
        'games.ranks.cheaper',
        `/ranks/${i}/price`,
        `Rank ${one.name} costs less than rank ${before.name} before it; players usually pay more for each rank.`,
      );
    }
  });
  if (settings.last === 'free' && settings.freeAt === undefined) {
    report(
      'error',
      'games.ranks.no-free-place',
      '/free_at',
      'The last rank sets players free, but there is no place to send them: say where they go.',
    );
  }
  if (moneyUnderNames(model.mechanics)) {
    report(
      'warning',
      'games.ranks.under-names',
      '/type',
      "Money is shown under players' names, so their rank is not: there is room for one number there. Show money on the side or above the hotbar to see ranks under names.",
    );
  }
  return problems;
};
