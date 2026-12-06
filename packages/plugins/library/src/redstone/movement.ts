/**
 * The Redstone showroom's Movement group (ADR 0138; plan brief B905): pistons, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** Piston door (2 by 2) (movement). */
export const pistonDoor = defineContraption({
  name: 'piston_door_2x2',
  title: 'Piston door (2 by 2)',
  group: 'movement',
  sentence:
    'Torches keep four sticky pistons pushed out, closing the doorway; the lever turns the torches off and the pistons pull the door open.',
  size: [10, 3, 4],
  blocks: [
    [4, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [0, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=side,west=none]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [4, 1, 1, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=side]'],
    [5, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [6, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [7, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [8, 1, 1, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [9, 1, 1, 'minecraft:redstone_wire[east=none,north=none,power=0,south=side,west=side]'],
    [0, 1, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [9, 1, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [0, 1, 3, 'minecraft:stone'],
    [1, 1, 3, 'minecraft:redstone_wall_torch[facing=east,lit=true]'],
    [2, 1, 3, 'minecraft:sticky_piston[extended=false,facing=east]'],
    [3, 1, 3, 'minecraft:stone'],
    [6, 1, 3, 'minecraft:stone'],
    [7, 1, 3, 'minecraft:sticky_piston[extended=false,facing=west]'],
    [8, 1, 3, 'minecraft:redstone_wall_torch[facing=west,lit=true]'],
    [9, 1, 3, 'minecraft:stone'],
    [1, 2, 3, 'minecraft:stone'],
    [2, 2, 3, 'minecraft:sticky_piston[extended=false,facing=east]'],
    [3, 2, 3, 'minecraft:stone'],
    [6, 2, 3, 'minecraft:stone'],
    [7, 2, 3, 'minecraft:sticky_piston[extended=false,facing=west]'],
    [8, 2, 3, 'minecraft:stone'],
  ],
  parts: [
    {
      pos: [4, 1, 0],
      name: 'Lever',
      explanation: 'On, it powers the wire that runs round to both torch blocks.',
    },
    {
      pos: [0, 1, 3],
      name: 'Block the torch hangs on',
      explanation: 'The wire powers it, which turns its torch off.',
    },
    {
      pos: [1, 1, 3],
      name: 'Redstone torch',
      explanation:
        'Powers the piston beside it and, through the stone above, the piston over that one.',
    },
    {
      pos: [2, 1, 3],
      name: 'Sticky piston',
      explanation:
        'Out, it holds a door block in the doorway; drawn back, it takes the block with it.',
    },
    {
      pos: [7, 1, 3],
      name: 'Sticky piston',
      explanation: 'The same on the other side.',
    },
    {
      pos: [8, 1, 3],
      name: 'Redstone torch',
      explanation: 'The torch of the other side.',
    },
  ],
  steps: [
    { do: 'use', pos: [4, 1, 0] },
    { do: 'wait', ticks: 40 },
    { do: 'use', pos: [4, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [2, 1, 3], state: { extended: 'true' } },
    { tick: -1, pos: [7, 1, 3], state: { extended: 'true' } },
    { tick: 3, pos: [2, 1, 3], state: { extended: 'false' } },
    { tick: 3, pos: [7, 1, 3], state: { extended: 'false' } },
    { tick: 40, pos: [2, 1, 3], state: { extended: 'false' } },
    { tick: 40, pos: [7, 1, 3], state: { extended: 'false' } },
    { tick: 41, pos: [2, 1, 3], state: { extended: 'true' } },
    { tick: 41, pos: [7, 1, 3], state: { extended: 'true' } },
  ],
  source: {
    spikeCase: 'piston_door_2x2',
    offset: [2, 1, 3],
    buildTick: -20,
  },
});

/** Sticky piston (movement). */
export const stickyPiston = defineContraption({
  name: 'sticky_piston',
  title: 'Sticky piston',
  group: 'movement',
  sentence: 'A sticky piston pushes its block out and pulls it back again.',
  size: [4, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:sticky_piston[extended=false,facing=east]'],
    [2, 1, 0, 'minecraft:gold_block'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'Powers the piston.',
    },
    {
      pos: [1, 1, 0],
      name: 'Sticky piston',
      explanation: 'Powered, it pushes the block in front of it; unpowered, it pulls it back.',
    },
    {
      pos: [2, 1, 0],
      name: 'Gold block',
      explanation: 'The block it moves. A plain piston would leave it behind.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { extended: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { extended: 'true' } },
    { tick: 22, pos: [1, 1, 0], state: { extended: 'false' } },
  ],
  source: {
    spikeCase: 'sticky_piston',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const MOVEMENT_CONTRAPTIONS = Object.freeze([pistonDoor, stickyPiston]);
