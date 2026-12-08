/**
 * Item frames where a template goes (B1094, after B1085 and B1092): `framesFromTemplate` turns and
 * mirrors a frame's cell and facing as `place template` turns the blocks, `place template ...
 * clockwise_90` hangs the turned frames in Try it, and a building ground's frames hang quietly
 * each time the ground is filled in (loaded, or the area cleared).
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  emptyGround,
  framesFromTemplate,
  type GamesProject,
  LocalWorldSource,
  type RedstoneItemFrame,
  type StructureTemplateBlocks,
} from '../../src/index.js';
import type { BlockPos } from '../../src/types.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';
import { builtInTargets } from '../lower-fixture.js';

let facts: RedstoneFacts;

beforeAll(async () => {
  const targets = await builtInTargets();
  facts = (targets[0] as Target).redstone as RedstoneFacts;
});

const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** Stone at 0 and 1, a frame on stone 1's east face (in cell 2), holding a stone. */
const FRAMED = {
  size: [3, 1, 1],
  palette: [{ Name: 'minecraft:stone' }],
  blocks: [
    { pos: [0, 0, 0], state: 0 },
    { pos: [1, 0, 0], state: 0 },
  ],
  entities: [
    {
      blockPos: [2, 0, 0],
      pos: [2.97, 0.5, 0.5],
      nbt: {
        id: 'minecraft:item_frame',
        Facing: 5,
        ItemRotation: 2,
        Item: { id: 'minecraft:stone', count: 1 },
      },
    },
  ],
};

const FRAMED_BLOCKS: StructureTemplateBlocks = {
  size: [3, 1, 1],
  palette: ['minecraft:stone'],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
  ],
};

function area(): LocalWorldSource {
  const games: GamesProject = {
    elements: [],
    templates: new Map([['fx:framed', FRAMED_BLOCKS]]),
  };
  const target = { ...FAKE_TARGET, redstone: facts } as never;
  return new LocalWorldSource({
    files: new Map(testFiles()),
    target,
    seed: 5,
    logLimit: 100_000,
    games,
    templateData: new Map([['fx:framed', FRAMED]]),
  });
}

const frames = (source: LocalWorldSource): readonly RedstoneItemFrame[] =>
  source.redstone.frames?.() ?? [];

describe('a turned or mirrored template’s frames', () => {
  it('turn and mirror with the blocks, about the corner', () => {
    const corner = at(10, 0, 10);
    expect(framesFromTemplate(FRAMED, corner)).toEqual([
      { pos: at(12, 0, 10), facing: 'east', item: 'minecraft:stone', rotation: 2 },
    ]);
    expect(framesFromTemplate(FRAMED, corner, { rotation: 'clockwise_90' })).toEqual([
      { pos: at(10, 0, 12), facing: 'south', item: 'minecraft:stone', rotation: 2 },
    ]);
    expect(
      framesFromTemplate(FRAMED, corner, { rotation: 'counterclockwise_90' })[0],
    ).toMatchObject({ pos: at(10, 0, 8), facing: 'north' });
    expect(framesFromTemplate(FRAMED, corner, { rotation: '180' })[0]).toMatchObject({
      pos: at(8, 0, 10),
      facing: 'west',
    });
    expect(framesFromTemplate(FRAMED, corner, { mirror: 'front_back' })[0]).toMatchObject({
      pos: at(8, 0, 10),
      facing: 'west',
    });
    expect(framesFromTemplate(FRAMED, corner, { mirror: 'left_right' })[0]).toMatchObject({
      pos: at(12, 0, 10),
      facing: 'east',
    });
    // A frame facing north, mirrored left to right, faces south; turned, it faces east.
    const north = {
      ...FRAMED,
      entities: [{ blockPos: [0, 0, 1], nbt: { id: 'minecraft:item_frame', Facing: 2 } }],
    };
    expect(framesFromTemplate(north, corner, { mirror: 'left_right' })[0]).toMatchObject({
      pos: at(10, 0, 9),
      facing: 'south',
    });
    expect(
      framesFromTemplate(north, corner, { mirror: 'left_right', rotation: 'clockwise_90' })[0],
    ).toMatchObject({ pos: at(11, 0, 10), facing: 'west' });
  });

  it('hang in Try it when `place template` turns the template', () => {
    const source = area();
    source.tick();
    expect(
      source.functions.runLine('place template fx:framed 10 0 10 clockwise_90', {
        as: null,
        quiet: true,
      }).result,
    ).toBe('ran');
    expect(source.world.get(at(10, 0, 11))?.name).toBe('minecraft:stone');
    expect(frames(source)).toEqual([
      { pos: at(10, 0, 12), facing: 'south', item: 'minecraft:stone', rotation: 2 },
    ]);
  });
});

describe('a building ground’s frames', () => {
  it('hang when the ground loads and again when the area is cleared', () => {
    const source = area();
    const frame: RedstoneItemFrame = {
      pos: at(6, 1, 5),
      facing: 'east',
      item: 'minecraft:stone',
      rotation: 1,
    };
    source.loadGround('structure', { ...emptyGround(), frames: [frame] });
    expect(frames(source)).toEqual([frame]);
    source.clear();
    expect(frames(source)).toEqual([frame]);
    source.loadGround('flat', emptyGround());
    expect(frames(source)).toEqual([]);
  });
});
