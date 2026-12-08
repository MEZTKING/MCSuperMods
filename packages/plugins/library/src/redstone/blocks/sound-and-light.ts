/**
 * The block lists of the Redstone showroom's Sound and light group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Sound and light group's block lists, by contraption name. */
export const SOUND_AND_LIGHT_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  doorbell: [
    [1, 0, 0, 'minecraft:gold_block'],
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:note_block[instrument=bell,note=0,powered=false]'],
  ],
  daylight_lamp: [
    [0, 1, 0, 'minecraft:daylight_detector[inverted=true,power=0]'],
    [1, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
};
