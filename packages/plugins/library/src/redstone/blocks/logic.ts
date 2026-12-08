/**
 * The block lists of the Redstone showroom's Logic group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Logic group's block lists, by contraption name. */
export const LOGIC_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  and_gate: [
    [0, 1, 0, 'minecraft:lever[face=wall,facing=west,powered=false]'],
    [1, 1, 0, 'minecraft:stone'],
    [1, 1, 1, 'minecraft:stone'],
    [2, 1, 1, 'minecraft:redstone_wall_torch[facing=east,lit=true]'],
    [3, 1, 1, 'minecraft:redstone_lamp[lit=false]'],
    [0, 1, 2, 'minecraft:lever[face=wall,facing=west,powered=false]'],
    [1, 1, 2, 'minecraft:stone'],
    [1, 2, 0, 'minecraft:redstone_torch[lit=true]'],
    [1, 2, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [1, 2, 2, 'minecraft:redstone_torch[lit=true]'],
  ],
  or_gate: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [2, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [2, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  xor_switch: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:observer[facing=west,powered=false]'],
    [2, 1, 0, 'minecraft:copper_bulb[lit=false,powered=false]'],
    [3, 1, 0, 'minecraft:observer[facing=east,powered=false]'],
    [4, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  memory_latch: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:repeater[delay=1,facing=west,locked=false,powered=false]'],
    [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 1, 'minecraft:repeater[delay=1,facing=south,locked=false,powered=false]'],
    [1, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  toggle: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:copper_bulb[lit=false,powered=false]'],
    [2, 1, 0, 'minecraft:comparator[facing=west,mode=compare,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  powered_from_above: [
    [2, 1, 2, 'minecraft:stone'],
    [2, 2, 2, 'minecraft:stone'],
    [3, 2, 2, 'minecraft:lever[face=wall,facing=east,powered=false]'],
    [4, 1, 2, 'minecraft:piston[extended=false,facing=east]'],
    [5, 1, 2, 'minecraft:gold_block'],
    [4, 1, 3, 'minecraft:note_block[instrument=basedrum,note=0,powered=false]'],
  ],
};
