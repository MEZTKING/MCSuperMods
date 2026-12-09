/** B1160: a hand-written `PreviewFacts` for the adapter's tests (not the measured tables). */
import type { PreviewFacts } from '@msm/plugin-api';
import { STATE_FLAG } from '../../src/index.js';

/** A small table: shapes 0 empty, 1 the full cube, 2 a bottom slab, 3 a top slab, 4 a floor. */
export const HAND_FACTS: PreviewFacts = {
  blockStates: {
    shapes: [
      [],
      [[0, 0, 0, 16, 16, 16]],
      [[0, 0, 0, 16, 8, 16]],
      [[0, 8, 0, 16, 16, 16]],
      [[0, 0, 0, 16, 2, 16]],
    ],
    blocks: {
      'minecraft:oak_stairs': {
        properties: [
          ['facing', ['north', 'south']],
          ['half', ['top', 'bottom']],
          ['waterlogged', ['true', 'false']],
        ],
        defaultState: 3,
        collision: { by: [1], values: [3, 2] },
        outline: { by: [0, 1], values: [3, 2, 3, 2] },
        lightEmission: 0,
        lightBlock: { by: [2], values: [1, 0] },
        faceOcclusion: {
          by: [1],
          values: [
            [0, 1, 3, 3, 3, 3],
            [1, 0, 2, 2, 2, 2],
          ],
        },
        flags: { by: [2], values: [STATE_FLAG.canOcclude, STATE_FLAG.canOcclude | 1] },
        soundType: 'wood',
        fluid: { by: [2], values: ['minecraft:water', null] },
      },
      'minecraft:scaffolding': {
        properties: [['bottom', ['true', 'false']]],
        defaultState: 1,
        collision: 1,
        outline: 1,
        lightEmission: 0,
        lightBlock: 0,
        flags: STATE_FLAG.skyPassesDown,
        soundType: 'scaffolding',
        collisionByEntity: true,
      },
      'minecraft:poppy': {
        properties: [],
        defaultState: 0,
        collision: 0,
        outline: 4,
        lightEmission: 0,
        lightBlock: 0,
        flags: STATE_FLAG.skyPassesDown | STATE_FLAG.replaceableBeside,
        soundType: 'grass',
      },
      'minecraft:glowstone': {
        properties: [],
        defaultState: 0,
        collision: 1,
        outline: 1,
        lightEmission: 15,
        lightBlock: 15,
        flags: STATE_FLAG.canOcclude | STATE_FLAG.sturdyTop,
        soundType: null,
      },
    },
  },
  surfaces: { 'minecraft:honey_block': { speedFactor: 0.4, jumpFactor: 0.5 } },
  offsets: { 'minecraft:poppy': { xz: 0.25 } },
  soundTypes: {
    wood: { break: 'minecraft:block.wood.break', volume: 1, pitch: 1 },
    grass: { step: 'minecraft:block.grass.step', volume: 1, pitch: 1 },
  },
  mobLife: {
    hand: { damage: 1, attackSpeed: 4 },
    hurtTicks: 10,
    removeAfterDeathTicks: 20,
    cooldownFloor: 0.2,
    items: { 'minecraft:iron_sword': { damage: 6, attackSpeed: 1.6 } },
  },
  fuel: { 'minecraft:coal': { ticks: 1600 } },
  light: { max: 15, skyFull: 15 },
};
