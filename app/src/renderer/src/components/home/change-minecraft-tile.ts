/**
 * Home's **Change something in Minecraft** tile (ADR 0150 D12), in the place of **Change a
 * Minecraft texture**: it opens the picker of every file of the user's own Minecraft that a pack
 * can change (`components/minecraft-files/`), with **Start from this** and **Change this in
 * Minecraft**. Also the ids of its two palette commands. Kept in its own file so Home's gallery
 * can be rearranged without touching it. Pure.
 *
 * @packageDocumentation
 */

import type { MakeTile } from './tiles';

/** The palette command **Change something in Minecraft…**; the tile's search result folds into it. */
export const CHANGE_MINECRAFT_COMMAND = 'changeSomethingInMinecraft';

/** The palette command **Start from something in Minecraft…**. */
export const START_FROM_MINECRAFT_COMMAND = 'startFromMinecraft';

/** The tile. */
export const CHANGE_MINECRAFT_TILE: MakeTile = {
  // The id of the tile it took the place of, so search's and the tests' names still hold.
  id: 'minecraft-texture',
  label: 'Change something in Minecraft',
  sentence: 'Pictures, sounds, words, recipes, drops: the game uses yours.',
  group: 'looks',
  action: { type: 'minecraft-texture' },
};
