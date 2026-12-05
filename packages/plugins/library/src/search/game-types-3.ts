/**
 * Which of batch 3's game types (ADR 0132; plan `docs/PLAN-game-studio.md` section 6c) are listed
 * yet, read from each starter's own `listed` flag, so that `keywords.ts` and `questions.ts` join
 * a type's words only once its starter is in the library (an unlisted starter's words would be
 * refused by the plugin API's check). B881 made this file with the stubs; B884, B885 and B888 set
 * the flags in their starters' files and never edit it. Skyblock and One block keep the words of
 * their flows.
 */
import { captureTheFlagStarter } from '../starters/games/capture-the-flag';
import { duelsStarter } from '../starters/games/duels';
import { kingOfTheHillStarter } from '../starters/games/king-of-the-hill';
import { prisonStarter } from '../starters/games/prison';
import type { GameTypeStarterSpec } from '../starters/games/spec';

/** Batch 3's four new game type starters, in the catalogue's order. */
const BATCH_3_GAME_TYPES: readonly GameTypeStarterSpec[] = [
  captureTheFlagStarter,
  kingOfTheHillStarter,
  duelsStarter,
  prisonStarter,
];

/** The ids of batch 3's new game types, in the catalogue's order. */
export const BATCH_3_GAME_TYPE_IDS: readonly string[] = Object.freeze(
  BATCH_3_GAME_TYPES.map((spec) => spec.id),
);

/** Whether batch 3's game type `id` is listed (its starter's `listed`). */
export const batch3TypeListed = (id: string): boolean =>
  BATCH_3_GAME_TYPES.some((spec) => spec.id === id && spec.listed);

/** The entries of `byType` whose batch 3 game type is listed. */
export function listedTypes3<T>(byType: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(byType).filter(([id]) => batch3TypeListed(id)));
}
