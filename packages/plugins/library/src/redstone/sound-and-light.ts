/**
 * The Redstone showroom's Sound and light group (ADR 0138; plan brief B905): a note block and the daylight detector, each built
 * from the B900 spike's block list (`docs/reference/spikes/b900/results/builds/`) as a template
 * on a smooth stone floor. Positions are template positions (`y = 0` is the floor); the
 * expectations are what the game showed on both targets, counted from the first step.
 */

import { defineContraption } from './contraption';

/** Doorbell (sound_light). */
export const doorbell = defineContraption({
  name: 'doorbell',
  title: 'Doorbell',
  group: 'sound_light',
  sentence:
    'A button on a note block: one note each press, and the gold block under it makes it a bell.',
  size: [2, 2, 1],
  blocks: [
    [1, 0, 0, 'minecraft:gold_block'],
    [0, 1, 0, 'minecraft:stone_button[face=floor,facing=north,powered=false]'],
    [1, 1, 0, 'minecraft:note_block[instrument=bell,note=0,powered=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Stone button',
      explanation: 'Each press is one new signal.',
    },
    {
      pos: [1, 1, 0],
      name: 'Note block',
      explanation: 'Plays one note on each new signal; the block under it picks the sound.',
    },
    {
      pos: [1, 0, 0],
      name: 'Gold block',
      explanation: 'Under a note block, gold makes a bell.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 1, 0] },
    { do: 'wait', ticks: 30 },
    { do: 'use', pos: [0, 1, 0] },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 0, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 18, pos: [1, 1, 0], state: { powered: 'true' } },
    { tick: 19, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 29, pos: [1, 1, 0], state: { powered: 'false' } },
    { tick: 30, pos: [1, 1, 0], state: { powered: 'true' } },
  ],
  source: {
    spikeCase: 'doorbell',
    offset: [0, 1, 0],
    buildTick: -20,
  },
});

/** Daylight lamp (sound_light). */
export const daylightLamp = defineContraption({
  name: 'daylight_lamp',
  title: 'Daylight lamp',
  group: 'sound_light',
  sentence:
    'An inverted daylight detector turns the lamp on at night and off in the day. It follows the clock: in Minecraft it looks at the sky once a second, so there the lamp can switch up to a second later.',
  size: [2, 2, 1],
  blocks: [
    [0, 1, 0, 'minecraft:daylight_detector[inverted=true,power=0]'],
    [1, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
  ],
  parts: [
    {
      pos: [0, 1, 0],
      name: 'Daylight detector (inverted)',
      explanation: 'Inverted, it gives a signal at night instead of by day.',
    },
    {
      pos: [1, 1, 0],
      name: 'Redstone lamp',
      explanation: 'On while it is night.',
    },
  ],
  steps: [
    { do: 'set_time', time: 18000 },
    { do: 'wait', ticks: 60 },
    { do: 'set_time', time: 6000 },
  ],
  expect: [
    { tick: -1, pos: [1, 1, 0], state: { lit: 'false' } },
    { tick: 50, pos: [1, 1, 0], state: { lit: 'true' } },
    { tick: 100, pos: [1, 1, 0], state: { lit: 'false' } },
  ],
  source: {
    spikeCase: 'daylight_lamp',
    offset: [0, 1, 0],
    buildTick: -20,
    notCompared:
      "the game's daylight detector looks at the sky only when the world's own clock is a multiple of 20 ticks, which the spike's trace does not give (RL2)",
  },
});

/** The group's contraptions, in the showroom's order. */
export const SOUND_AND_LIGHT_CONTRAPTIONS = Object.freeze([doorbell, daylightLamp]);
