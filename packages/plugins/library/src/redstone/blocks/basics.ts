/**
 * The block lists of the Redstone showroom's Basics group (B1081): each contraption's build above
 * the floor and the parts set into it, by contraption name, as `[x, y, z, state]` in template
 * coordinates with every state written out as the game placed it. Loaded only when a contraption
 * is built (`contraption.ts`), so the lists stay out of the app's first paint.
 */

import type { ContraptionBlock } from '../contraption';

/** The Basics group's block lists, by contraption name. */
export const BASICS_BLOCKS: Readonly<Record<string, readonly ContraptionBlock[]>> = {
  lever_and_lamp: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  wire_strength: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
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
    [16, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [0, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [4, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [5, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [6, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [7, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [8, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [9, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [10, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [11, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [12, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [13, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [14, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [15, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [16, 1, 2, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [17, 1, 2, 'minecraft:redstone_lamp[lit=false]'],
  ],
  button_iron_door: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:iron_door[facing=east,half=lower,hinge=left,open=false,powered=false]'],
    [1, 2, 0, 'minecraft:iron_door[facing=east,half=upper,hinge=left,open=false,powered=false]'],
  ],
  pressure_plate_door: [
    [0, 1, 0, 'minecraft:stone_pressure_plate[powered=false]'],
    [1, 1, 0, 'minecraft:oak_door[facing=east,half=lower,hinge=left,open=false,powered=false]'],
    [2, 1, 0, 'minecraft:stone_pressure_plate[powered=false]'],
    [1, 2, 0, 'minecraft:oak_door[facing=east,half=upper,hinge=left,open=false,powered=false]'],
  ],
  torch_inverter: [
    [0, 1, 0, 'minecraft:lever[face=wall,facing=west,powered=false]'],
    [1, 1, 0, 'minecraft:stone'],
    [2, 1, 0, 'minecraft:redstone_wall_torch[facing=east,lit=true]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
};
