/**
 * Every contraption's block list, by contraption name (B1081): the lazy part of the Redstone
 * showroom, imported only by `contraption.ts`'s `build()` (a chunk of its own in the app).
 */

import type { ContraptionBlock } from '../contraption';
import { BASICS_BLOCKS } from './basics';
import { ITEMS_BLOCKS } from './items';
import { LOGIC_BLOCKS } from './logic';
import { MAP_PARTS_BLOCKS } from './map-parts';
import { MOVEMENT_BLOCKS } from './movement';
import { SOUND_AND_LIGHT_BLOCKS } from './sound-and-light';
import { TIMING_BLOCKS } from './timing';

/** The block lists of every group, the flying machine's among them, by contraption name. */
export const CONTRAPTION_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  ...BASICS_BLOCKS,
  ...TIMING_BLOCKS,
  ...LOGIC_BLOCKS,
  ...MOVEMENT_BLOCKS,
  ...ITEMS_BLOCKS,
  ...SOUND_AND_LIGHT_BLOCKS,
  ...MAP_PARTS_BLOCKS,
};
