/**
 * The block lists of the Redstone showroom's Items group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Items group's block lists, by contraption name. */
export const ITEMS_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  hopper_meter: [
    [0, 1, 0, 'minecraft:hopper[enabled=true,facing=east]'],
    [1, 1, 0, 'minecraft:hopper[enabled=true,facing=east]'],
    [2, 1, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
    [3, 1, 0, 'minecraft:comparator[facing=west,mode=compare,powered=false]'],
    [4, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [5, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [6, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [7, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [8, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [9, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [10, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [11, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [12, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [13, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [14, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [15, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [16, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [17, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [18, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [0, 2, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
  ],
  item_sorter: [
    [1, 1, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
    [2, 1, 0, 'minecraft:stone'],
    [3, 1, 0, 'minecraft:stone'],
    [3, 1, 1, 'minecraft:stone'],
    [3, 1, 2, 'minecraft:stone'],
    [1, 1, 3, 'minecraft:stone'],
    [3, 1, 3, 'minecraft:stone'],
    [3, 1, 4, 'minecraft:stone'],
    [2, 1, 5, 'minecraft:stone'],
    [3, 1, 5, 'minecraft:stone'],
    [1, 2, 0, 'minecraft:hopper[enabled=true,facing=down]'],
    [2, 2, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 2, 0, 'minecraft:redstone_wire[east=none,north=none,power=0,south=side,west=side]'],
    [1, 2, 1, 'minecraft:stone'],
    [3, 2, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 2, 2, 'minecraft:stone'],
    [3, 2, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 2, 3, 'minecraft:redstone_wire[east=none,north=up,power=0,south=side,west=none]'],
    [3, 2, 3, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 2, 4, 'minecraft:stone'],
    [3, 2, 4, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 2, 5, 'minecraft:redstone_wall_torch[facing=south,lit=true]'],
    [2, 2, 5, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 2, 5, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
    [1, 3, 0, 'minecraft:hopper[enabled=true,facing=south]'],
    [1, 3, 1, 'minecraft:comparator[facing=north,mode=compare,powered=false]'],
    [1, 3, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [0, 4, 0, 'minecraft:hopper[enabled=true,facing=east]'],
    [1, 4, 0, 'minecraft:hopper[enabled=true,facing=east]'],
    [2, 4, 0, 'minecraft:hopper[enabled=true,facing=east]'],
    [3, 4, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
  ],
  dropper_and_dispenser: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:dropper[facing=east,triggered=false]'],
    [2, 1, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
    [0, 1, 2, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 2, 'minecraft:dispenser[facing=east,triggered=false]'],
  ],
};
