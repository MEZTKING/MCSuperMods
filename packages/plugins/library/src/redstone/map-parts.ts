/**
 * The Redstone showroom's Map makers' parts group (ADR 0138; plan brief B905): a combination lock, an arrow trap and a start button, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';
import { startCommand, startFunction } from './start-function';

/** Combination lock (map_parts). */
export const combinationLock = defineContraption({
  name: 'combination_lock',
  title: 'Combination lock',
  group: 'map_parts',
  sentence: 'Three levers: the lamp lights only for on, off, on.',
  size: [5, 3, 4],
  blocks: [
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
  parts: [
    {
      pos: [0, 1, 3],
      name: 'Left lever',
      explanation: 'Must be on: it turns the torch on its block out.',
    },
    {
      pos: [2, 1, 3],
      name: 'Middle lever',
      explanation: 'Must be off: on, it powers the wire through its block.',
    },
    {
      pos: [4, 1, 3],
      name: 'Right lever',
      explanation: 'Must be on, like the left one.',
    },
    {
      pos: [2, 2, 2],
      name: 'Wire',
      explanation: 'On if any lever is wrong.',
    },
    {
      pos: [1, 1, 1],
      name: 'Output torch',
      explanation: 'Lights the lamp only when the wire is off, which means the code is right.',
    },
    {
      pos: [1, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Lights for the right code.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 3] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [2, 1, 3] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [2, 1, 3] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [4, 1, 3] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 32, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 33, pos: [1, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'combination_lock',
    offset: [0, 1, 2],
    buildTick: -20,
  },
});

/** Arrow trap on a tripwire (map_parts). */
export const tripwireArrowTrap = defineContraption({
  name: 'tripwire_arrow_trap',
  title: 'Arrow trap on a tripwire',
  group: 'map_parts',
  sentence: "Walk through the string and the dispenser beside the hook's block shoots an arrow.",
  size: [7, 2, 2],
  blocks: [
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
  containers: [
    {
      pos: [0, 1, 1],
      id: 'minecraft:dispenser',
      items: [['minecraft:arrow', 8, 0]],
    },
  ],
  parts: [
    {
      pos: [1, 1, 0],
      name: 'Tripwire hook',
      explanation:
        'With string between two hooks, both give a signal while something touches the string.',
    },
    {
      pos: [3, 1, 0],
      name: 'String',
      explanation: 'Touched, it trips the hooks.',
    },
    {
      pos: [5, 1, 0],
      name: 'Second hook',
      explanation: 'Holds the other end of the string.',
    },
    {
      pos: [0, 1, 0],
      name: 'Block the hook hangs on',
      explanation: 'The hook powers it, and it passes the signal to the dispenser beside it.',
    },
    {
      pos: [0, 1, 1],
      name: 'Dispenser',
      explanation: 'Shoots one arrow on each new signal; arrows fly only in Minecraft.',
    },
  ],
  steps: [
    { do: 'step_on', pos: [3, 1, 0] },
    { do: 'wait', ticks: 30 },
    { do: 'step_off' },
    { do: 'wait', ticks: 30 },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: -1, pos: [5, 1, 0], state: { powered: 'false' } },
    { tick: -1, pos: [0, 1, 1], state: { triggered: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 0, pos: [5, 1, 0], state: { powered: 'true' } },
    { tick: 0, pos: [0, 1, 1], state: { triggered: 'true' } },
    { tick: 29, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 29, pos: [5, 1, 0], state: { powered: 'true' } },
    { tick: 29, pos: [0, 1, 1], state: { triggered: 'true' } },
    { tick: 30, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 30, pos: [5, 1, 0], state: { powered: 'false' } },
    { tick: 30, pos: [0, 1, 1], state: { triggered: 'false' } },
  ],
  source: {
    spikeCase: 'tripwire_arrow_trap',
    offset: [1, 1, 0],
    buildTick: -20,
    compareOnly: [
      [1, 1, 0],
      [5, 1, 0],
      [0, 1, 1],
    ],
  },
});

/** Start button (map_parts). */
export const startButton = defineContraption({
  name: 'start_button',
  title: 'Start button',
  group: 'map_parts',
  sentence:
    'A button sends a signal down the wire to a command block, which runs the function that starts the round.',
  size: [4, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [3, 1, 0, 'minecraft:command_block[conditional=false,facing=east]'],
  ],
  commandBlock: { pos: [3, 1, 0], command: startCommand },
  extra: startFunction,
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Each press is one new signal.',
    },
    {
      pos: [1, 1, 0],
      name: 'Redstone wire',
      explanation: 'Carries the signal to the command block.',
    },
    {
      pos: [3, 1, 0],
      name: 'Command block',
      explanation:
        'On each new signal it runs its command once: here, the function that starts the round.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 40 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [0, 1, 0], state: { powered: 'false' } },
    { tick: 0, pos: [0, 1, 0], state: { powered: 'true' } },
    { tick: 18, pos: [0, 1, 0], state: { powered: 'true' } },
    { tick: 19, pos: [0, 1, 0], state: { powered: 'false' } },
    { tick: 39, pos: [0, 1, 0], state: { powered: 'false' } },
    { tick: 40, pos: [0, 1, 0], state: { powered: 'true' } },
  ],
  source: {
    spikeCase: 'start_button',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const MAP_PARTS_CONTRAPTIONS = Object.freeze([
  combinationLock,
  tripwireArrowTrap,
  startButton,
]);
