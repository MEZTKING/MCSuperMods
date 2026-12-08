/**
 * The block lists of the Redstone showroom's Map makers' parts group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Map makers' parts group's block lists, by contraption name. */
export const MAP_PARTS_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  combination_lock: [
    [1, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 1, 'minecraft:redstone_wall_torch[facing=north,lit=true]'],
    [0, 1, 2, 'minecraft:stone'],
    [1, 1, 2, 'minecraft:stone'],
    [2, 1, 2, 'minecraft:stone'],
    [3, 1, 2, 'minecraft:stone'],
    [4, 1, 2, 'minecraft:stone'],
    [0, 1, 3, 'minecraft:lever[face=wall,facing=south,powered=false]'],
    [2, 1, 3, 'minecraft:lever[face=wall,facing=south,powered=false]'],
    [4, 1, 3, 'minecraft:lever[face=wall,facing=south,powered=false]'],
    [0, 2, 2, 'minecraft:redstone_torch[lit=true]'],
    [1, 2, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 2, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 2, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [4, 2, 2, 'minecraft:redstone_torch[lit=true]'],
  ],
  tripwire_arrow_trap: [
    [0, 1, 0, 'minecraft:stone'],
    [1, 1, 0, 'minecraft:tripwire_hook[attached=false,facing=east,powered=false]'],
    [
      2,
      1,
      0,
      'minecraft:tripwire[attached=false,disarmed=false,east=true,north=false,powered=false,south=false,west=true]',
    ],
    [
      3,
      1,
      0,
      'minecraft:tripwire[attached=false,disarmed=false,east=true,north=false,powered=false,south=false,west=true]',
    ],
    [
      4,
      1,
      0,
      'minecraft:tripwire[attached=false,disarmed=false,east=true,north=false,powered=false,south=false,west=true]',
    ],
    [5, 1, 0, 'minecraft:tripwire_hook[attached=false,facing=west,powered=false]'],
    [6, 1, 0, 'minecraft:stone'],
    [0, 1, 1, 'minecraft:dispenser[facing=east,triggered=false]'],
  ],
  start_button: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 0, 'minecraft:command_block[conditional=false,facing=east]'],
  ],
};
