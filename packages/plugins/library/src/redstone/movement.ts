/**
 * The Redstone showroom's Movement group (ADR 0138; plan briefs B905 and B1081): pistons, each
 * built from a spike's block list as a template on a smooth stone floor: the first two from the
 * B900 spike's (`docs/reference/spikes/b900/results/builds/`), the flying machine, the slime door
 * and Twelve and no more from the B1076 spike's (R32, `docs/reference/spikes/b1076/results/`,
 * `contraptions.json`, cases and traces `cases-contraptions.json`, `traces-contraptions.json`). Positions are template positions (`y = 0` is the floor); the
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

/**
 * Flying machine (movement): design a of the B1076 spike (R32). The observers fire once when the
 * machine is built (RL13), which makes one push during the host's settle, so the machine rests
 * one step on at tick 0, as in the game. Playing the note block starts it; it flies west one
 * block every 10 ticks, carrying the note block, and stops at the obsidian wall (last change at
 * tick 99), so it never leaves its template.
 *
 * Not listed yet (B1081): the signal engine does not play it as the game does. On both targets
 * the first differing tick is -17, in the settle: the carried observer arrives powered and the
 * carried back piston extends on arrival, where in the game neither fires (R27, R29). It joins
 * {@link MOVEMENT_CONTRAPTIONS} after B1092, which runs R29's structure rules.
 */
export const flyingMachine = defineContraption({
  name: 'flying_machine',
  title: 'Flying machine',
  group: 'movement',
  sentence:
    'Two sticky pistons and two slime blocks push and pull each other along, and the observers start the next push each time. Play the note block and the machine flies, carrying the note block in front of it, until it meets the obsidian wall, which a piston cannot move.',
  size: [19, 7, 7],
  blocks: [
    [14, 3, 2, 'minecraft:sticky_piston[extended=false,facing=east]'],
    [15, 3, 2, 'minecraft:slime_block'],
    [14, 2, 2, 'minecraft:slime_block'],
    [15, 2, 2, 'minecraft:sticky_piston[extended=false,facing=west]'],
    [15, 4, 2, 'minecraft:observer[facing=up,powered=false]'],
    [13, 2, 2, 'minecraft:observer[facing=west,powered=false]'],
    [12, 2, 2, 'minecraft:note_block[instrument=harp,note=0,powered=false]'],
    [2, 2, 1, 'minecraft:obsidian'],
    [2, 2, 2, 'minecraft:obsidian'],
    [2, 2, 3, 'minecraft:obsidian'],
    [2, 3, 1, 'minecraft:obsidian'],
    [2, 3, 2, 'minecraft:obsidian'],
    [2, 3, 3, 'minecraft:obsidian'],
    [2, 4, 1, 'minecraft:obsidian'],
    [2, 4, 2, 'minecraft:obsidian'],
    [2, 4, 3, 'minecraft:obsidian'],
  ],
  parts: [
    {
      pos: [14, 3, 2],
      name: 'Sticky piston',
      explanation: 'This piston pushes the top slime block and pulls the machine after it.',
    },
    {
      pos: [15, 2, 2],
      name: 'Sticky piston',
      explanation: 'This piston faces back and pulls the rest along.',
    },
    {
      pos: [15, 3, 2],
      name: 'Slime block',
      explanation: 'Slime carries every block that touches it.',
    },
    {
      pos: [14, 2, 2],
      name: 'Slime block',
      explanation: 'The lower slime block holds the back piston and the observer.',
    },
    {
      pos: [15, 4, 2],
      name: 'Observer',
      explanation: 'It sees the machine move and powers the next push.',
    },
    {
      pos: [13, 2, 2],
      name: 'Observer',
      explanation: 'It watches the note block: playing it starts the machine.',
    },
    {
      pos: [12, 2, 2],
      name: 'Note block',
      explanation: 'Play it to start the flying machine.',
    },
    {
      pos: [2, 3, 2],
      name: 'Obsidian',
      explanation: 'A piston cannot move obsidian, so the machine stops here.',
    },
  ],
  steps: [{ do: 'use', pos: [12, 2, 2] }],
  expect: [
    { tick: 1, pos: [13, 2, 2], state: { facing: 'west', powered: 'true' } },
    { tick: 1, pos: [14, 3, 2], state: { extended: 'true', facing: 'east' } },
    { tick: 5, pos: [14, 3, 2], state: { extended: 'false', facing: 'east' } },
    { tick: 5, pos: [15, 2, 2], state: { extended: 'false', facing: 'west' } },
    { tick: 5, pos: [15, 4, 2], state: { facing: 'up', powered: 'false' } },
    { tick: 7, pos: [15, 2, 2], state: { extended: 'true', facing: 'west' } },
    { tick: 7, pos: [15, 4, 2], state: { facing: 'up', powered: 'true' } },
    { tick: 9, pos: [13, 3, 2], state: { extended: 'false', facing: 'east' } },
    { tick: 9, pos: [12, 2, 2], state: { facing: 'west', powered: 'false' } },
    { tick: 9, pos: [15, 4, 2], state: { facing: 'up', powered: 'false' } },
    { tick: 11, pos: [13, 3, 2], state: { extended: 'true', facing: 'east' } },
    { tick: 11, pos: [12, 2, 2], state: { facing: 'west', powered: 'true' } },
    { tick: 11, pos: [15, 2, 2], state: { extended: 'false', facing: 'west' } },
    { tick: 49, pos: [11, 4, 2], state: { facing: 'up', powered: 'false' } },
    { tick: 49, pos: [9, 3, 2], state: { extended: 'false', facing: 'east' } },
    { tick: 49, pos: [8, 2, 2], state: { facing: 'west', powered: 'false' } },
    { tick: 99, pos: [6, 4, 2], state: { facing: 'up', powered: 'false' } },
  ],
  source: {
    spikeCase: 'contraption_flying_machine_a',
    offset: [14, 1, 2],
    buildTick: -20,
  },
});

/** Slime door (movement): the B1076 spike's (R32). */
export const slimeDoor = defineContraption({
  name: 'slime_door',
  title: 'Slime door',
  group: 'movement',
  sentence:
    'A sticky piston pushes two slime blocks, and the planks stuck to them close the doorway. Pull the lever again and the piston pulls the whole wall back.',
  size: [9, 6, 7],
  blocks: [
    [2, 1, 3, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [3, 1, 3, 'minecraft:sticky_piston[extended=false,facing=east]'],
    [4, 1, 3, 'minecraft:slime_block'],
    [4, 2, 3, 'minecraft:slime_block'],
    [5, 1, 3, 'minecraft:oak_planks'],
    [5, 2, 3, 'minecraft:oak_planks'],
    [6, 1, 2, 'minecraft:stone_bricks'],
    [6, 1, 4, 'minecraft:stone_bricks'],
    [6, 2, 2, 'minecraft:stone_bricks'],
    [6, 2, 4, 'minecraft:stone_bricks'],
    [6, 3, 2, 'minecraft:stone_bricks'],
    [6, 3, 4, 'minecraft:stone_bricks'],
    [6, 3, 3, 'minecraft:stone_bricks'],
    [4, 0, 3, 'minecraft:obsidian'],
    [5, 0, 3, 'minecraft:obsidian'],
  ],
  parts: [
    {
      pos: [2, 1, 3],
      name: 'Lever',
      explanation: 'Pull it to open or close the door.',
    },
    {
      pos: [3, 1, 3],
      name: 'Sticky piston',
      explanation: 'It pushes the slime blocks and pulls them back.',
    },
    {
      pos: [4, 1, 3],
      name: 'Slime block',
      explanation: 'The slime blocks carry the planks in front of them.',
    },
    {
      pos: [5, 1, 3],
      name: 'Planks',
      explanation: 'The door itself.',
    },
    {
      pos: [4, 0, 3],
      name: 'Obsidian',
      explanation: 'Slime would stick to the floor; obsidian will not move, so it stays.',
    },
  ],
  steps: [
    { do: 'use', pos: [2, 1, 3] },
    { do: 'wait', ticks: 30 },
    { do: 'use', pos: [2, 1, 3] },
    { do: 'wait', ticks: 30 },
    { do: 'use', pos: [2, 1, 3] },
  ],
  expect: [
    { tick: 0, pos: [2, 1, 3], state: { face: 'floor', facing: 'north', powered: 'true' } },
    { tick: 0, pos: [3, 1, 3], state: { extended: 'true', facing: 'east' } },
    { tick: 30, pos: [2, 1, 3], state: { face: 'floor', facing: 'north', powered: 'false' } },
    { tick: 32, pos: [3, 1, 3], state: { extended: 'false', facing: 'east' } },
    { tick: 60, pos: [2, 1, 3], state: { face: 'floor', facing: 'north', powered: 'true' } },
    { tick: 60, pos: [3, 1, 3], state: { extended: 'true', facing: 'east' } },
  ],
  source: {
    spikeCase: 'contraption_slime_door',
    offset: [2, 1, 3],
    buildTick: -20,
  },
});

/** Twelve and no more (movement): the push limit, from the B1076 spike (R32). */
export const twelveAndNoMore = defineContraption({
  name: 'twelve_and_no_more',
  title: 'Twelve and no more',
  group: 'movement',
  sentence:
    'A piston can push 12 blocks. One lever powers two pistons: the row of 12 moves, the row of 13 does not.',
  size: [19, 4, 5],
  blocks: [
    [2, 1, 1, 'minecraft:piston[extended=false,facing=east]'],
    [2, 1, 3, 'minecraft:piston[extended=false,facing=east]'],
    [2, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [3, 1, 1, 'minecraft:orange_concrete'],
    [4, 1, 1, 'minecraft:yellow_concrete'],
    [5, 1, 1, 'minecraft:orange_concrete'],
    [6, 1, 1, 'minecraft:yellow_concrete'],
    [7, 1, 1, 'minecraft:orange_concrete'],
    [8, 1, 1, 'minecraft:yellow_concrete'],
    [9, 1, 1, 'minecraft:orange_concrete'],
    [10, 1, 1, 'minecraft:yellow_concrete'],
    [11, 1, 1, 'minecraft:orange_concrete'],
    [12, 1, 1, 'minecraft:yellow_concrete'],
    [13, 1, 1, 'minecraft:orange_concrete'],
    [14, 1, 1, 'minecraft:yellow_concrete'],
    [3, 1, 3, 'minecraft:blue_concrete'],
    [4, 1, 3, 'minecraft:light_blue_concrete'],
    [5, 1, 3, 'minecraft:blue_concrete'],
    [6, 1, 3, 'minecraft:light_blue_concrete'],
    [7, 1, 3, 'minecraft:blue_concrete'],
    [8, 1, 3, 'minecraft:light_blue_concrete'],
    [9, 1, 3, 'minecraft:blue_concrete'],
    [10, 1, 3, 'minecraft:light_blue_concrete'],
    [11, 1, 3, 'minecraft:blue_concrete'],
    [12, 1, 3, 'minecraft:light_blue_concrete'],
    [13, 1, 3, 'minecraft:blue_concrete'],
    [14, 1, 3, 'minecraft:light_blue_concrete'],
    [15, 1, 3, 'minecraft:blue_concrete'],
  ],
  parts: [
    {
      pos: [2, 1, 2],
      name: 'Lever',
      explanation: 'It powers both pistons.',
    },
    {
      pos: [2, 1, 1],
      name: 'Piston',
      explanation: 'Twelve blocks in front of it: it pushes them.',
    },
    {
      pos: [2, 1, 3],
      name: 'Piston',
      explanation: 'Thirteen blocks in front of it: too many, it stays in.',
    },
  ],
  steps: [
    { do: 'use', pos: [2, 1, 2] },
    { do: 'wait', ticks: 30 },
    { do: 'use', pos: [2, 1, 2] },
  ],
  expect: [
    { tick: 0, pos: [2, 1, 1], state: { extended: 'true', facing: 'east' } },
    { tick: 0, pos: [2, 1, 2], state: { face: 'floor', facing: 'north', powered: 'true' } },
    { tick: 2, pos: [2, 1, 3], state: { extended: 'false', facing: 'east' } },
    { tick: 30, pos: [2, 1, 2], state: { face: 'floor', facing: 'north', powered: 'false' } },
    { tick: 32, pos: [2, 1, 1], state: { extended: 'false', facing: 'east' } },
  ],
  source: {
    spikeCase: 'contraption_twelve_and_no_more',
    offset: [2, 1, 1],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const MOVEMENT_CONTRAPTIONS = Object.freeze([
  pistonDoor,
  stickyPiston,
  slimeDoor,
  twelveAndNoMore,
]);
