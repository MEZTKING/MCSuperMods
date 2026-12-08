/**
 * The Redstone showroom's Logic group (ADR 0138; plan briefs B905 and B1081): AND, OR, XOR, memory
 * and a toggle, each built from the B900 spike's block list
 * (`docs/reference/spikes/b900/results/builds/`), and Powered from above from the B1076 spike's
 * (R32, `docs/reference/spikes/b1076/results/contraptions.json`), as a template on a smooth stone
 * floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** AND gate (logic). */
export const andGate = defineContraption({
  name: 'and_gate',
  title: 'AND gate',
  group: 'logic',
  sentence: 'The lamp lights only when both levers are on.',
  size: [4, 3, 3],
  blocks: [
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
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'On, it powers its block and turns the torch on top out.',
    },
    {
      pos: [0, 1, 2],
      name: 'Second lever',
      explanation: 'The same for the other torch.',
    },
    {
      pos: [1, 2, 0],
      name: 'Torch on the block',
      explanation: 'Goes out while its lever is on.',
    },
    {
      pos: [1, 2, 1],
      name: 'Wire',
      explanation: 'Powered by either torch: it goes off only when both levers are on.',
    },
    {
      pos: [2, 1, 1],
      name: 'Output torch',
      explanation:
        'Says no to the wire: it lights the lamp only when the wire is off, which means both levers are on.',
    },
    {
      pos: [3, 1, 1],
      name: 'Redstone lamp',
      explanation:
        'Lights a moment after the second lever, once the signal has passed two torches.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [0, 1, 2] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [3, 1, 1], state: { lit: 'false' } },
    { tick: 12, pos: [3, 1, 1], state: { lit: 'false' } },
    { tick: 13, pos: [3, 1, 1], state: { lit: 'true' } },
    { tick: 36, pos: [3, 1, 1], state: { lit: 'true' } },
    { tick: 37, pos: [3, 1, 1], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'and_gate',
    offset: [1, 1, 0],
    buildTick: -20,
  },
});

/** OR gate (logic). */
export const orGate = defineContraption({
  name: 'or_gate',
  title: 'OR gate',
  group: 'logic',
  sentence: 'Either lever lights the lamp: two wires meet at it.',
  size: [3, 2, 3],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_wire[east=side,north=none,power=0,south=none,west=side]'],
    [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [2, 1, 1, 'minecraft:redstone_wire[east=none,north=side,power=0,south=side,west=none]'],
    [2, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'One way to light the lamp.',
    },
    {
      pos: [2, 1, 2],
      name: 'Second lever',
      explanation: 'The other way.',
    },
    {
      pos: [2, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Lit while either wire brings a signal.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [2, 1, 2] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [2, 1, 2] },
  ],
  expect: [
    { tick: -1, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 12, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 13, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 19, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 20, pos: [2, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'or_gate',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** XOR switch (logic). */
export const xorSwitch = defineContraption({
  name: 'xor_switch',
  title: 'XOR switch',
  group: 'logic',
  sentence:
    'The two-way light switch: flipping either lever changes the light. The bulb starts lit, because observers flash once when they are built.',
  size: [5, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:observer[facing=west,powered=false]'],
    [2, 1, 0, 'minecraft:copper_bulb[lit=false,powered=false]'],
    [3, 1, 0, 'minecraft:observer[facing=east,powered=false]'],
    [4, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'Flip it either way to change the light.',
    },
    {
      pos: [1, 1, 0],
      name: 'Observer',
      explanation: 'It sees its lever flip, either way, and flashes the bulb.',
    },
    {
      pos: [2, 1, 0],
      name: 'Copper bulb',
      explanation: 'Each flash switches it on or off, and it stays as it is between flashes.',
    },
    {
      pos: [3, 1, 0],
      name: 'Second observer',
      explanation: 'It watches the other lever.',
    },
    {
      pos: [4, 1, 0],
      name: 'Second lever',
      explanation: 'Also changes the light, wherever the first lever is.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [4, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [4, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 0, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 1, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 20, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 21, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 40, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 41, pos: [2, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'xor_switch',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Memory (logic). */
export const memoryLatch = defineContraption({
  name: 'memory_latch',
  title: 'Memory',
  group: 'logic',
  sentence:
    'While the side repeater is on, the front repeater is locked and keeps what it had, whatever its lever does.',
  size: [3, 2, 3],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:repeater[delay=1,facing=west,locked=false,powered=false]'],
    [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
    [1, 1, 1, 'minecraft:repeater[delay=1,facing=south,locked=false,powered=false]'],
    [1, 1, 2, 'minecraft:lever[face=floor,facing=north,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Input lever',
      explanation: 'What the memory should keep.',
    },
    {
      pos: [1, 1, 0],
      name: 'Front repeater',
      explanation: 'Passes the input to the lamp, unless it is locked.',
    },
    {
      pos: [1, 1, 1],
      name: 'Side repeater',
      explanation: "Pointing into the front repeater's side, it locks it while it is on.",
    },
    {
      pos: [1, 1, 2],
      name: 'Lock lever',
      explanation: 'On, it locks the memory.',
    },
    {
      pos: [2, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Shows what the memory holds.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [1, 1, 2] },
    { do: 'wait', ticks: 10 },
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [1, 1, 2] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { locked: 'false' } },
    { tick: -1, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: -1, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 0, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 1, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 1, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 10, pos: [1, 1, 0], state: { locked: 'false' } },
    { tick: 11, pos: [1, 1, 0], state: { locked: 'true' } },
    { tick: 40, pos: [1, 1, 0], state: { locked: 'true' } },
    { tick: 41, pos: [1, 1, 0], state: { locked: 'false' } },
    { tick: 42, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 43, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 46, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 47, pos: [2, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'memory_latch',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Toggle (logic). */
export const toggle = defineContraption({
  name: 'toggle',
  title: 'Toggle',
  group: 'logic',
  sentence:
    'Each press of the button switches the copper bulb on or off, and it stays as it is between presses; a comparator reads the bulb to light the lamp.',
  size: [4, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:copper_bulb[lit=false,powered=false]'],
    [2, 1, 0, 'minecraft:comparator[facing=west,mode=compare,powered=false]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Each press is one new signal.',
    },
    {
      pos: [1, 1, 0],
      name: 'Copper bulb',
      explanation: 'Each new signal switches it; it remembers between presses.',
    },
    {
      pos: [2, 1, 0],
      name: 'Comparator',
      explanation: 'Reads the lit bulb as a full signal.',
    },
    {
      pos: [3, 1, 0],
      name: 'Redstone lamp',
      explanation: 'On while the bulb is lit.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 40 },
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 40 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: -1, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 0, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 1, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 39, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 40, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 44, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 45, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 79, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 80, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 80, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 81, pos: [3, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'toggle',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/**
 * Powered from above (logic): a piston's quasi-connectivity, from the B1076 spike (R25, R32). The
 * lever powers the space above the piston, which the piston feels but only looks at when a block
 * beside it changes: the note block played beside it is that change.
 */
export const poweredFromAbove = defineContraption({
  name: 'powered_from_above',
  title: 'Powered from above',
  group: 'logic',
  sentence:
    'The lever is beside the space above the piston, not beside the piston, yet it powers it: a piston feels power one block up. It only notices when something next to it changes, such as the note block.',
  size: [9, 5, 6],
  blocks: [
    [2, 1, 2, 'minecraft:stone'],
    [2, 2, 2, 'minecraft:stone'],
    [3, 2, 2, 'minecraft:lever[face=wall,facing=east,powered=false]'],
    [4, 1, 2, 'minecraft:piston[extended=false,facing=east]'],
    [5, 1, 2, 'minecraft:gold_block'],
    [4, 1, 3, 'minecraft:note_block[instrument=basedrum,note=0,powered=false]'],
  ],
  parts: [
    {
      pos: [3, 2, 2],
      name: 'Lever',
      explanation: 'It powers the space above the piston.',
    },
    {
      pos: [4, 1, 2],
      name: 'Piston',
      explanation: 'It moves only when a block beside it changes.',
    },
    {
      pos: [4, 1, 3],
      name: 'Note block',
      explanation: 'Playing it changes a block beside the piston, so the piston looks again.',
    },
  ],
  steps: [
    { do: 'use', pos: [3, 2, 2] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [4, 1, 3] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [3, 2, 2] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [4, 1, 3] },
  ],
  expect: [
    { tick: 0, pos: [3, 2, 2], state: { face: 'wall', facing: 'east', powered: 'true' } },
    { tick: 0, pos: [4, 1, 2], state: { extended: 'false', facing: 'east' } },
    { tick: 20, pos: [4, 1, 2], state: { extended: 'true', facing: 'east' } },
    {
      tick: 20,
      pos: [4, 1, 3],
      state: { instrument: 'basedrum', note: '1', powered: 'false' },
    },
    { tick: 40, pos: [3, 2, 2], state: { face: 'wall', facing: 'east', powered: 'false' } },
    { tick: 40, pos: [4, 1, 2], state: { extended: 'true', facing: 'east' } },
    {
      tick: 60,
      pos: [4, 1, 3],
      state: { instrument: 'basedrum', note: '2', powered: 'false' },
    },
    { tick: 62, pos: [4, 1, 2], state: { extended: 'false', facing: 'east' } },
  ],
  source: {
    spikeCase: 'contraption_powered_from_above',
    offset: [3, 1, 2],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const LOGIC_CONTRAPTIONS = Object.freeze([
  andGate,
  orGate,
  xorSwitch,
  memoryLatch,
  toggle,
  poweredFromAbove,
]);
