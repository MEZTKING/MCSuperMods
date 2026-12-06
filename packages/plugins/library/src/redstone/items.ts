/**
 * The Redstone showroom's Items group (ADR 0138; plan brief B905): hoppers, a sorter, droppers and dispensers, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** Hopper line with a fill meter (items). */
export const hopperMeter = defineContraption({
  name: 'hopper_meter',
  title: 'Hopper line with a fill meter',
  group: 'items',
  sentence:
    'Hoppers carry swords from the top chest into the chest at the end; a comparator reads how full it is, and the signal reaches further along the wire as it fills.',
  size: [19, 3, 1],
  blocks: [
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
  containers: [
    {
      pos: [0, 2, 0],
      id: 'minecraft:chest',
      items: [
        ['minecraft:iron_sword', 1, 0],
        ['minecraft:iron_sword', 1, 1],
        ['minecraft:iron_sword', 1, 2],
        ['minecraft:iron_sword', 1, 3],
        ['minecraft:iron_sword', 1, 4],
        ['minecraft:iron_sword', 1, 5],
        ['minecraft:iron_sword', 1, 6],
        ['minecraft:iron_sword', 1, 7],
        ['minecraft:iron_sword', 1, 8],
        ['minecraft:iron_sword', 1, 9],
        ['minecraft:iron_sword', 1, 10],
        ['minecraft:iron_sword', 1, 11],
        ['minecraft:iron_sword', 1, 12],
        ['minecraft:iron_sword', 1, 13],
        ['minecraft:iron_sword', 1, 14],
        ['minecraft:iron_sword', 1, 15],
        ['minecraft:iron_sword', 1, 16],
        ['minecraft:iron_sword', 1, 17],
        ['minecraft:iron_sword', 1, 18],
        ['minecraft:iron_sword', 1, 19],
        ['minecraft:iron_sword', 1, 20],
        ['minecraft:iron_sword', 1, 21],
        ['minecraft:iron_sword', 1, 22],
        ['minecraft:iron_sword', 1, 23],
        ['minecraft:iron_sword', 1, 24],
        ['minecraft:iron_sword', 1, 25],
        ['minecraft:iron_sword', 1, 26],
      ],
    },
  ],
  parts: [
    {
      pos: [0, 2, 0],
      name: 'Chest of swords',
      explanation: '27 iron swords wait here; the hopper under it pulls them one at a time.',
    },
    {
      pos: [0, 1, 0],
      name: 'Hopper',
      explanation: 'Moves one item every 8 game ticks to where it points.',
    },
    {
      pos: [2, 1, 0],
      name: 'Chest being filled',
      explanation: 'The comparator reads it.',
    },
    {
      pos: [3, 1, 0],
      name: 'Comparator',
      explanation: 'Reads how full the chest behind it is, from 0 to 15.',
    },
    {
      pos: [4, 1, 0],
      name: 'Wire meter',
      explanation:
        'The fuller the chest, the stronger the signal and the further along the wire it reaches.',
    },
  ],
  steps: [],
  expect: [
    { tick: -1, pos: [3, 1, 0], state: { powered: 'true' } },
    { tick: -1, pos: [4, 1, 0], state: { power: '1' } },
    { tick: 4, pos: [4, 1, 0], state: { power: '1' } },
    { tick: 5, pos: [4, 1, 0], state: { power: '2' } },
    { tick: 20, pos: [4, 1, 0], state: { power: '2' } },
    { tick: 21, pos: [4, 1, 0], state: { power: '3' } },
    { tick: 36, pos: [4, 1, 0], state: { power: '3' } },
    { tick: 37, pos: [4, 1, 0], state: { power: '4' } },
  ],
  source: {
    spikeCase: 'hopper_meter',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Item sorter (items). */
export const itemSorter = defineContraption({
  name: 'item_sorter',
  title: 'Item sorter',
  group: 'items',
  sentence:
    'Iron goes down into the chest below; everything else runs on along the hoppers to the chest at the end.',
  size: [4, 5, 6],
  blocks: [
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
  containers: [
    {
      pos: [1, 3, 0],
      id: 'minecraft:hopper',
      items: [
        ['minecraft:iron_ingot', 18, 0],
        ['minecraft:stick', 1, 1],
        ['minecraft:stick', 1, 2],
        ['minecraft:stick', 1, 3],
        ['minecraft:stick', 1, 4],
      ],
    },
    {
      pos: [0, 4, 0],
      id: 'minecraft:hopper',
      items: [
        ['minecraft:iron_ingot', 6, 0],
        ['minecraft:cobblestone', 6, 1],
      ],
    },
  ],
  parts: [
    {
      pos: [0, 4, 0],
      name: 'Hopper line',
      explanation: 'Carries every item past the filter.',
    },
    {
      pos: [1, 3, 0],
      name: 'Filter hopper',
      explanation:
        'It holds 18 iron and four sticks, so only iron can come in: an iron passing above drops into it.',
    },
    {
      pos: [1, 3, 1],
      name: 'Comparator',
      explanation: 'Reads the filter hopper: a little more while it holds an extra iron.',
    },
    {
      pos: [1, 2, 3],
      name: 'Wire',
      explanation:
        'Only the stronger signal of an extra iron gets along it to the block with the torch.',
    },
    {
      pos: [1, 2, 5],
      name: 'Redstone torch',
      explanation:
        'Keeps the hopper under the filter locked; it goes out while there is an extra iron.',
    },
    {
      pos: [1, 2, 0],
      name: 'Lower hopper',
      explanation: 'Locked while powered; unlocked, it takes the extra iron down into the chest.',
    },
    {
      pos: [1, 1, 0],
      name: 'Chest for iron',
      explanation: 'Where the iron ends up.',
    },
    {
      pos: [3, 4, 0],
      name: 'Chest for the rest',
      explanation: 'Where everything else ends up.',
    },
  ],
  steps: [],
  expect: [
    { tick: -1, pos: [1, 3, 1], state: { powered: 'true' } },
    { tick: 60, pos: [1, 2, 0], state: { enabled: 'false' } },
    { tick: 60, pos: [1, 2, 5], state: { lit: 'true' } },
    { tick: 60, pos: [1, 3, 1], state: { powered: 'true' } },
  ],
  source: {
    spikeCase: 'item_sorter',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Dropper and dispenser (items). */
export const dropperAndDispenser = defineContraption({
  name: 'dropper_and_dispenser',
  title: 'Dropper and dispenser',
  group: 'items',
  sentence:
    'On a button press the dropper puts one stone into the chest and the dispenser shoots an arrow.',
  size: [3, 2, 3],
  blocks: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:dropper[facing=east,triggered=false]'],
    [2, 1, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
    [0, 1, 2, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 2, 'minecraft:dispenser[facing=east,triggered=false]'],
  ],
  containers: [
    {
      pos: [1, 1, 0],
      id: 'minecraft:dropper',
      items: [['minecraft:stone', 8, 0]],
    },
    {
      pos: [1, 1, 2],
      id: 'minecraft:dispenser',
      items: [['minecraft:arrow', 8, 0]],
    },
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Gives the dropper a new signal.',
    },
    {
      pos: [1, 1, 0],
      name: 'Dropper',
      explanation: 'On each new signal it passes one item into the chest it faces.',
    },
    {
      pos: [2, 1, 0],
      name: 'Chest',
      explanation: 'Takes what the dropper passes.',
    },
    {
      pos: [0, 1, 2],
      name: 'Second button',
      explanation: 'Gives the dispenser a new signal.',
    },
    {
      pos: [1, 1, 2],
      name: 'Dispenser',
      explanation: 'On each new signal it shoots one arrow; arrows fly only in Minecraft.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'use', pos: [0, 1, 2] },
    { do: 'wait', ticks: 40 },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { triggered: 'false' } },
    { tick: -1, pos: [1, 1, 2], state: { triggered: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { triggered: 'true' } },
    { tick: 0, pos: [1, 1, 2], state: { triggered: 'true' } },
    { tick: 18, pos: [1, 1, 0], state: { triggered: 'true' } },
    { tick: 18, pos: [1, 1, 2], state: { triggered: 'true' } },
    { tick: 19, pos: [1, 1, 0], state: { triggered: 'false' } },
    { tick: 19, pos: [1, 1, 2], state: { triggered: 'false' } },
  ],
  source: {
    spikeCase: 'dropper_and_dispenser',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const ITEMS_CONTRAPTIONS = Object.freeze([hopperMeter, itemSorter, dropperAndDispenser]);
