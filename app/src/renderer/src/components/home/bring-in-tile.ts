/**
 * Home's **Bring in a pack or mod** tile (ADR 0151 D1), under **Start here**: it opens the dialog
 * of the four sources (`components/bring-in/`). Also the ids of its two palette commands and the
 * longer sentence the palette and search show. Kept in its own file so Home's gallery can be
 * rearranged without touching it. Pure.
 *
 * @packageDocumentation
 */

import type { MakeTile } from './tiles';

/** The palette command **Bring in a pack or mod…**; the tile's search result folds into it. */
export const BRING_IN_COMMAND = 'bringIn';

/** The palette command **Bring in a pack or mod from a file…**: the dialog on its file picker. */
export const BRING_IN_FILE_COMMAND = 'bringInFile';

/** The sentence of the palette command and of search (longer than a card holds). */
export const BRING_IN_SENTENCE =
  'Open a data pack, resource pack or mod, from your computer, your game or online, and change it your way.';

/** The tile. Its sentence is the short one a card's two lines hold (ADR 0143 D23). */
export const BRING_IN_TILE: MakeTile = {
  id: 'bring-in',
  label: 'Bring in a pack or mod',
  sentence: 'Open a data pack, resource pack or mod and change it your way.',
  group: 'start',
  action: { type: 'bring-in' },
};
