/**
 * The Redstone showroom's Timing group (ADR 0138; plan brief B905): repeaters, observers, comparator clocks and pulses, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** Repeater delay line (timing). */
export const repeaterDelayLine = defineContraption({
  name: 'repeater_delay_line',
  title: 'Repeater delay line',
  group: 'timing',
  sentence:
    'Each repeater waits before it passes the signal on, from 1 to 4 redstone ticks, so the lamps light one after another.',
  size: [9, 2, 1],
  blocks: [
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
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'Starts the signal.',
    },
    {
      pos: [1, 1, 0],
      name: 'Repeater set to 1',
      explanation: 'This repeater waits 1 redstone tick (a tenth of a second).',
    },
    {
      pos: [3, 1, 0],
      name: 'Repeater set to 2',
      explanation: 'This repeater waits 2 redstone ticks.',
    },
    {
      pos: [5, 1, 0],
      name: 'Repeater set to 3',
      explanation: 'This repeater waits 3 redstone ticks.',
    },
    {
      pos: [7, 1, 0],
      name: 'Repeater set to 4',
      explanation: 'This repeater waits 4 redstone ticks, the longest it can.',
    },
    {
      pos: [8, 1, 0],
      name: 'Last lamp',
      explanation: 'Lights last: it waits for all four repeaters, 10 redstone ticks in all.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 40 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: -1, pos: [4, 1, 0], state: { lit: 'false' } },
    { tick: -1, pos: [6, 1, 0], state: { lit: 'false' } },
    { tick: -1, pos: [8, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 1, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 4, pos: [4, 1, 0], state: { lit: 'false' } },
    { tick: 5, pos: [4, 1, 0], state: { lit: 'true' } },
    { tick: 10, pos: [6, 1, 0], state: { lit: 'false' } },
    { tick: 11, pos: [6, 1, 0], state: { lit: 'true' } },
    { tick: 18, pos: [8, 1, 0], state: { lit: 'false' } },
    { tick: 19, pos: [8, 1, 0], state: { lit: 'true' } },
    { tick: 44, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 45, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 48, pos: [4, 1, 0], state: { lit: 'true' } },
    { tick: 49, pos: [4, 1, 0], state: { lit: 'false' } },
    { tick: 54, pos: [6, 1, 0], state: { lit: 'true' } },
    { tick: 55, pos: [6, 1, 0], state: { lit: 'false' } },
    { tick: 62, pos: [8, 1, 0], state: { lit: 'true' } },
    { tick: 63, pos: [8, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'repeater_delay_line',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Observer clock (timing). */
export const observerClock = defineContraption({
  name: 'observer_clock',
  title: 'Observer clock',
  group: 'timing',
  sentence:
    "Two observers face each other: each one's flash is a change the other sees, so they flash for ever and keep both lamps lit.",
  size: [4, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 0, 'minecraft:observer[facing=east,powered=false]'],
    [2, 1, 0, 'minecraft:observer[facing=west,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  parts: [
    {
      pos: [1, 1, 0],
      name: 'Observer',
      explanation:
        'It watches the block in front of it and gives a short flash from its back when that block changes.',
    },
    {
      pos: [2, 1, 0],
      name: 'Second observer',
      explanation: 'It watches the first one, so each flash sets off the other.',
    },
    {
      pos: [0, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Lit by the observer behind it; the flashes come too fast for it to go out.',
    },
    {
      pos: [3, 1, 0],
      name: 'Redstone lamp',
      explanation: 'The same on the other side.',
    },
  ],
  steps: [],
  expect: [
    { tick: -1, pos: [0, 1, 0], state: { lit: 'true' } },
    { tick: -1, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 40, pos: [0, 1, 0], state: { lit: 'true' } },
    { tick: 40, pos: [3, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'observer_clock',
    offset: [1, 1, 0],
    buildTick: 0,
  },
});

/** Comparator clock (timing). */
export const comparatorClock = defineContraption({
  name: 'comparator_clock',
  title: 'Comparator clock',
  group: 'timing',
  sentence:
    'A comparator set to subtract feeds its own output back into its side, so the signal switches itself off and on again, very fast, while the lever is on.',
  size: [3, 2, 2],
  blocks: [
    [2, 0, 0, 'minecraft:redstone_lamp[lit=false]'],
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:comparator[facing=west,mode=subtract,powered=false]'],
    [2, 1, 0, 'minecraft:redstone_wire[east=none,north=none,power=0,south=side,west=side]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=none]'],
    [2, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'Feeds the comparator from behind.',
    },
    {
      pos: [1, 1, 0],
      name: 'Comparator (subtract)',
      explanation:
        'It gives its back signal minus its side signal; its own output comes round to its side, so it keeps switching.',
    },
    {
      pos: [2, 1, 1],
      name: 'Wire loop',
      explanation: "Carries the comparator's output back round to its side.",
    },
    {
      pos: [2, 0, 0],
      name: 'Lamp under the wire',
      explanation:
        'Powered through the wire above it; it stays lit because the clock is faster than a lamp can go out.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 60 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [2, 0, 0], state: { lit: 'false' } },
    { tick: -1, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 0, pos: [2, 0, 0], state: { lit: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 1, pos: [2, 0, 0], state: { lit: 'true' } },
    { tick: 1, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 60, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 61, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 64, pos: [2, 0, 0], state: { lit: 'true' } },
    { tick: 65, pos: [2, 0, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'comparator_clock',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Pulse lengthener (timing). */
export const pulseLengthener = defineContraption({
  name: 'pulse_lengthener',
  title: 'Pulse lengthener',
  group: 'timing',
  sentence:
    "The button's short signal also goes the long way round through two slow repeaters, so the lamp stays on almost twice as long.",
  size: [5, 2, 5],
  blocks: [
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
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Gives a signal for one second.',
    },
    {
      pos: [1, 1, 2],
      name: 'Slow repeater',
      explanation:
        'Set to 4, it waits 4 redstone ticks, and keeps the signal going as long again after the button lets go.',
    },
    {
      pos: [1, 1, 3],
      name: 'Second slow repeater',
      explanation: 'Another 4 redstone ticks.',
    },
    {
      pos: [4, 1, 2],
      name: 'Redstone lamp',
      explanation: 'Lit by the short way first and by the long way until it ends.',
    },
  ],
  steps: [{ do: 'use', pos: [0, 1, 0] }],
  expect: [
    { tick: -1, pos: [4, 1, 2], state: { lit: 'false' } },
    { tick: 0, pos: [4, 1, 2], state: { lit: 'true' } },
    { tick: 38, pos: [4, 1, 2], state: { lit: 'true' } },
    { tick: 39, pos: [4, 1, 2], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'pulse_lengthener',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Rising edge (timing). */
export const risingEdge = defineContraption({
  name: 'rising_edge',
  title: 'Rising edge',
  group: 'timing',
  sentence: 'Turning the lever on gives the lamp one short flash; turning it off gives none.',
  size: [4, 2, 3],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=side,west=side]'],
    [2, 1, 0, 'minecraft:comparator[facing=west,mode=subtract,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [2, 1, 1, 'minecraft:repeater[delay=2,facing=south,locked=false,powered=false]'],
    [1, 1, 2, 'minecraft:redstone_wire[east=side,north=side,power=0,south=none,west=none]'],
    [2, 1, 2, 'minecraft:redstone_wire[east=none,north=side,power=0,south=none,west=side]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation:
        'Its signal goes two ways: straight to the comparator and round through the repeater.',
    },
    {
      pos: [2, 1, 0],
      name: 'Comparator (subtract)',
      explanation: "It passes the lever's signal on, minus what reaches its side.",
    },
    {
      pos: [2, 1, 1],
      name: 'Repeater',
      explanation:
        "It brings the same signal to the comparator's side 2 redstone ticks later, which cancels it: only the first moment gets through.",
    },
    {
      pos: [3, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Flashes once each time the lever goes on.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 30 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 1, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 8, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 9, pos: [3, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'rising_edge',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const TIMING_CONTRAPTIONS = Object.freeze([
  repeaterDelayLine,
  observerClock,
  comparatorClock,
  pulseLengthener,
  risingEdge,
]);
