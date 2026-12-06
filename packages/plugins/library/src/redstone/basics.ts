/**
 * The Redstone showroom's Basics group (ADR 0138; plan brief B905): levers, wire, buttons, plates and the torch that says no, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** Lever and lamp (basics). */
export const leverAndLamp = defineContraption({
  name: 'lever_and_lamp',
  title: 'Lever and lamp',
  group: 'basics',
  sentence:
    'A lever is on or off: the lamp beside it lights at once and goes out a moment after the lever is turned off.',
  size: [2, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'This lever gives a full signal, 15, for as long as it is on.',
    },
    {
      pos: [1, 1, 0],
      name: 'Redstone lamp',
      explanation:
        'This lamp lights the moment it gets a signal and goes out two redstone ticks (a fifth of a second) after it loses it.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 22, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 23, pos: [1, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'lever_and_lamp',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Wire and its strength (basics). */
export const wireStrength = defineContraption({
  name: 'wire_strength',
  title: 'Wire and its strength',
  group: 'basics',
  sentence:
    'Each block of wire carries the signal one step weaker: the lamp after 15 wires still lights, the one after 16 does not.',
  size: [18, 2, 3],
  blocks: [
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
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'Gives the full strength, 15.',
    },
    {
      pos: [1, 1, 0],
      name: 'Redstone wire',
      explanation: 'Next to the lever the wire carries 15; each block after it carries one less.',
    },
    {
      pos: [15, 1, 0],
      name: 'The 15th wire',
      explanation: 'It carries 1, just enough to light the lamp.',
    },
    {
      pos: [16, 1, 0],
      name: 'Lamp after 15 wires',
      explanation: 'It gets a signal of 1 and lights.',
    },
    {
      pos: [0, 1, 2],
      name: 'Second lever',
      explanation: 'The same lever, one wire further from its lamp.',
    },
    {
      pos: [16, 1, 2],
      name: 'The 16th wire',
      explanation: 'It carries 0: the signal has run out.',
    },
    {
      pos: [17, 1, 2],
      name: 'Lamp after 16 wires',
      explanation: 'It gets nothing, so it stays dark.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'use', pos: [0, 1, 2] },
  ],
  expect: [
    { tick: -1, pos: [15, 1, 0], state: { power: '0' } },
    { tick: -1, pos: [16, 1, 0], state: { lit: 'false' } },
    { tick: -1, pos: [16, 1, 2], state: { power: '0' } },
    { tick: -1, pos: [17, 1, 2], state: { lit: 'false' } },
    { tick: 0, pos: [15, 1, 0], state: { power: '1' } },
    { tick: 0, pos: [16, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'wire_strength',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Button and iron door (basics). */
export const buttonIronDoor = defineContraption({
  name: 'button_iron_door',
  title: 'Button and iron door',
  group: 'basics',
  sentence:
    'A button gives a short signal: the iron door opens, then shuts by itself a second later.',
  size: [2, 3, 1],
  blocks: [
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:iron_door[facing=east,half=lower,hinge=left,open=false,powered=false]'],
    [1, 2, 0, 'minecraft:iron_door[facing=east,half=upper,hinge=left,open=false,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Pressed, it gives a signal for one second (20 game ticks), then pops back out.',
    },
    {
      pos: [1, 1, 0],
      name: 'Iron door',
      explanation: 'An iron door opens only with a signal: a hand cannot open it.',
    },
  ],
  steps: [{ do: 'use', pos: [0, 1, 0] }],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { open: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { open: 'true' } },
    { tick: 18, pos: [1, 1, 0], state: { open: 'true' } },
    { tick: 19, pos: [1, 1, 0], state: { open: 'false' } },
  ],
  source: {
    spikeCase: 'button_iron_door',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Pressure plate door (basics). */
export const pressurePlateDoor = defineContraption({
  name: 'pressure_plate_door',
  title: 'Pressure plate door',
  group: 'basics',
  sentence: 'Step on the plate and the door opens; step off and it shuts again a moment later.',
  size: [3, 3, 1],
  blocks: [
    [0, 1, 0, 'minecraft:stone_pressure_plate[powered=false]'],
    [1, 1, 0, 'minecraft:oak_door[facing=east,half=lower,hinge=left,open=false,powered=false]'],
    [2, 1, 0, 'minecraft:stone_pressure_plate[powered=false]'],
    [1, 2, 0, 'minecraft:oak_door[facing=east,half=upper,hinge=left,open=false,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone pressure plate',
      explanation:
        'It gives a signal while a player or mob stands on it, and looks again once a second after they leave.',
    },
    {
      pos: [1, 1, 0],
      name: 'Oak door',
      explanation: 'A signal opens it and losing the signal shuts it.',
    },
    {
      pos: [2, 1, 0],
      name: 'Plate on the other side',
      explanation: 'The same again, so the door opens from both sides.',
    },
  ],
  steps: [{ do: 'step_on', pos: [0, 1, 0] }, { do: 'wait', ticks: 10 }, { do: 'step_off' }],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { open: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { open: 'true' } },
    { tick: 19, pos: [1, 1, 0], state: { open: 'true' } },
    { tick: 20, pos: [1, 1, 0], state: { open: 'false' } },
  ],
  source: {
    spikeCase: 'pressure_plate_door',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The torch that says no (basics). */
export const torchInverter = defineContraption({
  name: 'torch_inverter',
  title: 'The torch that says no',
  group: 'basics',
  sentence:
    'A redstone torch is on unless its block is powered: the lever powers the stone, the torch goes out and the lamp with it.',
  size: [4, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:lever[face=wall,facing=west,powered=false]'],
    [1, 1, 0, 'minecraft:stone'],
    [2, 1, 0, 'minecraft:redstone_wall_torch[facing=east,lit=true]'],
    [3, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Lever',
      explanation: 'On, it powers the stone it is fixed to.',
    },
    {
      pos: [1, 1, 0],
      name: 'Stone',
      explanation: 'A powered block passes the signal to the torch fixed to it.',
    },
    {
      pos: [2, 1, 0],
      name: 'Redstone torch',
      explanation: 'This torch turns the signal off: when the lever is on, the torch goes out.',
    },
    {
      pos: [3, 1, 0],
      name: 'Redstone lamp',
      explanation: 'Lit by the torch, so it is on while the lever is off.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: -1, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 0, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 1, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 4, pos: [3, 1, 0], state: { lit: 'true' } },
    { tick: 5, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 20, pos: [2, 1, 0], state: { lit: 'false' } },
    { tick: 20, pos: [3, 1, 0], state: { lit: 'false' } },
    { tick: 21, pos: [2, 1, 0], state: { lit: 'true' } },
    { tick: 21, pos: [3, 1, 0], state: { lit: 'true' } },
  ],
  source: {
    spikeCase: 'torch_inverter',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** The group's contraptions, in the showroom's order. */
export const BASICS_CONTRAPTIONS = Object.freeze([
  leverAndLamp,
  wireStrength,
  buttonIronDoor,
  pressurePlateDoor,
  torchInverter,
]);
