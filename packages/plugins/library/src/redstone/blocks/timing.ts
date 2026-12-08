/**
 * The block lists of the Redstone showroom's Timing group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Timing group's block lists, by contraption name. */
export const TIMING_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  repeater_delay_line: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:repeater[delay=1,facing=west,locked=false,powered=false]'],
    [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [3, 1, 0, 'minecraft:repeater[delay=2,facing=west,locked=false,powered=false]'],
    [4, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [5, 1, 0, 'minecraft:repeater[delay=3,facing=west,locked=false,powered=false]'],
    [6, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [7, 1, 0, 'minecraft:repeater[delay=4,facing=west,locked=false,powered=false]'],
    [8, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  observer_clock: [
    [0, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 0, 'minecraft:observer[facing=east,powered=false]'],
    [2, 1, 0, 'minecraft:observer[facing=west,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  comparator_clock: [
    [2, 0, 0, 'minecraft:redstone_lamp[lit=false]'],
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:comparator[facing=west,mode=subtract,powered=false]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=none,north=none,power=0,south=side,west=side]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=none]'],
    [2, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
  ],
  pulse_lengthener: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=side,west=side]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [4, 1, 0, 'minecraft:redstone_wire[east=none,north=none,power=0,south=side,west=side]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [4, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 1, 2, 'minecraft:repeater[delay=4,facing=north,locked=false,powered=false]'],
    [4, 1, 2, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 3, 'minecraft:repeater[delay=4,facing=north,locked=false,powered=false]'],
    [4, 1, 3, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 1, 4, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=none]'],
    [2, 1, 4, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 4, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [4, 1, 4, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
  ],
  rising_edge: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=side,west=side]'],
    [2, 1, 0, 'minecraft:comparator[facing=west,mode=subtract,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [2, 1, 1, 'minecraft:repeater[delay=2,facing=south,locked=false,powered=false]'],
    [1, 1, 2, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=none]'],
    [2, 1, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
  ],
};
