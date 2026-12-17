/**
 * Extra words for the library's starters and Creator flows, by starter id (ADR 0124 D5, D13):
 * the words people type for the thing where the title does not carry them ("Weapon": sword, bow,
 * katana; "Empty sky with a start island": skyblock). Words already in a word group of
 * `things.ts` reach the flow through the group; these lists name the flow's own things.
 *
 * Examples have no keywords here: the plugin API's keywords name templates, starters and kinds
 * only, and an example's `tags` already carry its words.
 *
 * The Custom sword starter keeps few words on purpose: the Weapon flow makes a sword too and
 * should come first for "blue sword" (B650 SQ5).
 *
 * The words themselves are in `keywords.json` beside this file (B1491, ADR 0163 D3): `starters`
 * by starter id, `gameTypes2` and `gameTypes3` by game type id, `redstoneShowroom` and
 * `redstoneContraptions`. As data the renderer build packs them deflated (`app/packed-data.ts`);
 * this module joins them as before, with the same exports.
 */

import { listedTypes } from './game-types-2';
import { listedTypes3 } from './game-types-3';
import data from './keywords.json' with { type: 'json' };

/** The words as stored in `keywords.json`. */
interface KeywordsData {
  readonly starters: Record<string, string[]>;
  readonly gameTypes2: Record<string, string[]>;
  readonly gameTypes3: Record<string, string[]>;
  readonly redstoneShowroom: Record<string, readonly string[]>;
  readonly redstoneContraptions: Record<string, readonly string[]>;
}

const DATA: KeywordsData = data;

/**
 * The words of batch 2's game types (ADR 0132; B741: the catalogue's words and the names players
 * know them by), joined to {@link KEYWORDS} for each type once its starter is listed (B746 to
 * B748).
 */
export const GAME_TYPE_KEYWORDS_2: Readonly<Record<string, string[]>> = DATA.gameTypes2;

/**
 * The words of batch 3's new game types (ADR 0132; B881: the catalogue's words and the names
 * players know them by), joined to {@link KEYWORDS} for each type once its starter is listed (B884,
 * B885 and B888).
 */
export const GAME_TYPE_KEYWORDS_3: Readonly<Record<string, string[]>> = DATA.gameTypes3;

/**
 * The words of the Redstone showroom (ADR 0138; B901): for the showroom itself
 * (`redstone-showroom`) and each of its seven groups by group id, the words people type for them.
 * Not joined to {@link KEYWORDS}: the plugin API's keywords name only templates, starters and
 * kinds, and the showroom is none of them, so the app's search reaches it (B911) once
 * `REDSTONE_SHOWROOM_LISTED` is `true`.
 */
export const REDSTONE_SHOWROOM_KEYWORDS: Readonly<Record<string, readonly string[]>> =
  DATA.redstoneShowroom;

/**
 * The words people type for each contraption of the Redstone showroom (B905), by contraption name
 * (the example id without `redstone_`): they become the example's tags, which the app's search
 * reads, so "piston door" or "t flip flop" finds the contraption once the showroom is listed.
 */
export const REDSTONE_CONTRAPTION_KEYWORDS: Readonly<Record<string, readonly string[]>> =
  DATA.redstoneContraptions;

/** Extra words by starter id. */
export const KEYWORDS: Record<string, string[]> = {
  ...DATA.starters,
  // Batch 2's game types, each once its starter is listed (B741).
  ...listedTypes(GAME_TYPE_KEYWORDS_2),
  // Batch 3's new game types, each once its starter is listed (B881).
  ...listedTypes3(GAME_TYPE_KEYWORDS_3),
};
