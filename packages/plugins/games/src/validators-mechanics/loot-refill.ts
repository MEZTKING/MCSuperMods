/**
 * The checks of the `loot_refill` mechanic of `msm:game` (ADR 0132 D2; B746). Codes:
 *
 * - `games.loot-refill.no-chests` (warning): no chest is listed, so nothing is filled.
 * - `games.loot-refill.too-spread` (warning): `keep_loaded` would keep more than
 *   {@link MAX_KEPT_CHUNKS} chunks loaded, which slows the server.
 * - `games.loot-refill.after-round` (warning): the round ends before the first refill.
 * - `games.not-ready` (info): `areas` (every chest in an area) does nothing in this version.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import {
  chestChunks,
  MAX_KEPT_CHUNKS,
  readLootRefill,
} from '../lowering/game/mechanics/loot-refill';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';
import { notReady } from './not-ready';

/** Every code the loot refill check reports (besides `games.not-ready`). */
export const LOOT_REFILL_PROBLEM_CODES = Object.freeze([
  'games.loot-refill.no-chests',
  'games.loot-refill.too-spread',
  'games.loot-refill.after-round',
] as const);

type LootRefillCode = (typeof LOOT_REFILL_PROBLEM_CODES)[number];

/** Checks one `loot_refill` mechanic. */
export const checkLootRefill: MechanicCheck = (mechanic: JsonObject, { game, path }): Problem[] => {
  const problems: Problem[] = [];
  const report = (code: LootRefillCode, at: string, message: string): void => {
    problems.push({
      severity: 'warning',
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const { chests, every, keepLoaded } = readLootRefill(mechanic);
  if (Array.isArray(mechanic.areas) && mechanic.areas.length > 0) {
    problems.push(notReady(game.id, `${path}/areas`, 'Filling every chest in an area'));
  }
  if (chests.length === 0) {
    report(
      'games.loot-refill.no-chests',
      '/chests',
      'No chest is listed, so nothing is filled. Add the chests by their place.',
    );
    return problems;
  }
  const chunks = chestChunks(chests).length;
  if (keepLoaded && chunks > MAX_KEPT_CHUNKS) {
    report(
      'games.loot-refill.too-spread',
      '/keep_loaded',
      `The chests are spread over ${chunks} chunks; keeping that many loaded slows the server. Keep them closer together (at most ${MAX_KEPT_CHUNKS} chunks).`,
    );
  }
  const length = readGame(game).length;
  if (every !== undefined && length !== undefined && every >= length) {
    report(
      'games.loot-refill.after-round',
      '/every_seconds',
      `The round lasts ${length} seconds, so chests filled again every ${every} seconds are only filled at the start. Fill them more often, or leave the time out.`,
    );
  }
  return problems;
};
