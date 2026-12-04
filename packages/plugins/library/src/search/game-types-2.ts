/**
 * Which of batch 2's game types (ADR 0132; plan `docs/PLAN-game-studio.md` section 6b) are listed
 * yet, read from each starter's own `listed` flag, so that `keywords.ts` and `questions.ts` join
 * a type's words only once its starter is in the library (an unlisted starter's words would be
 * refused by the plugin API's check). B741 made this file with the stubs; B746 to B748 set the
 * flags in their starters' files and never edit it.
 */
import { buildBattleStarter } from '../starters/games/build-battle';
import { hideAndSeekStarter } from '../starters/games/hide-and-seek';
import { murderMysteryStarter } from '../starters/games/murder-mystery';
import { parkourStarter } from '../starters/games/parkour';
import { skyBattlesStarter } from '../starters/games/sky-battles';
import type { GameTypeStarterSpec } from '../starters/games/spec';
import { survivalGamesStarter } from '../starters/games/survival-games';
import { tntRunStarter } from '../starters/games/tnt-run';
import { uhcStarter } from '../starters/games/uhc';

/** Batch 2's eight game type starters, in the catalogue's order. */
const BATCH_2_GAME_TYPES: readonly GameTypeStarterSpec[] = [
  skyBattlesStarter,
  tntRunStarter,
  hideAndSeekStarter,
  murderMysteryStarter,
  buildBattleStarter,
  parkourStarter,
  survivalGamesStarter,
  uhcStarter,
];

/** The ids of batch 2's game types, in the catalogue's order. */
export const BATCH_2_GAME_TYPE_IDS: readonly string[] = Object.freeze(
  BATCH_2_GAME_TYPES.map((spec) => spec.id),
);

/** Whether batch 2's game type `id` is listed (its starter's `listed`). */
export const batch2TypeListed = (id: string): boolean =>
  BATCH_2_GAME_TYPES.some((spec) => spec.id === id && spec.listed);

/** The entries of `byType` whose game type is listed. */
export function listedTypes<T>(byType: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(byType).filter(([id]) => batch2TypeListed(id)));
}
