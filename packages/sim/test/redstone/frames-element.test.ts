/**
 * B1095 (after B1087): a mod's own building keeps its entities as the structures plugin's
 * `EntityData` (`block_pos`, `pos` and `nbt` as an SNBT string), not the game's template layout
 * (`blockPos` and an object `nbt`). `framesFromTemplate` reads both, so Run its redstone, Try it's
 * building ground and `place template` hang the frames of a mod's building.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { readTemplate, structureGround } from '../../src/grounds/structure.js';
import {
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

/** Stone at 0 and 1, a frame on stone 1's east face (in cell 2): a mod's structure element. */
const ELEMENT = {
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
  ],
  entities: [
    {
      block_pos: [2, 0, 0],
      nbt: '{Facing:5b,Item:{count:1,id:"minecraft:stone"},ItemRotation:2b,id:"minecraft:item_frame"}',
      pos: [2.96875, 0.5, 0.5],
    },
    {
      block_pos: [0, 0, 1],
      nbt: '{Facing:2b,id:"minecraft:glow_item_frame"}',
      pos: [0.5, 0.5, 1.03125],
    },
    { block_pos: [1, 0, 1], nbt: '{id:"minecraft:pig"}', pos: [1.5, 0, 1.5] },
    { block_pos: [1, 0, 0], nbt: '{id:"minecraft:item_frame",Facing:', pos: [1.5, 0, 0.5] },
  ],
  palette: ['minecraft:stone'],
  size: [3, 1, 2],
};

/** The same frames in the game's own template layout (as the jar's templates read). */
const GAME_LAYOUT = {
  size: [3, 1, 2],
  palette: [{ Name: 'minecraft:stone' }],
  blocks: [
    { pos: [0, 0, 0], state: 0 },
    { pos: [1, 0, 0], state: 0 },
  ],
  entities: [
    {
      blockPos: [2, 0, 0],
      pos: [2.96875, 0.5, 0.5],
      nbt: {
        id: 'minecraft:item_frame',
        Facing: 5,
        Item: { id: 'minecraft:stone', count: 1 },
        ItemRotation: 2,
      },
    },
    { blockPos: [0, 0, 1], nbt: { id: 'minecraft:glow_item_frame', Facing: 2 } },
  ],
};

const EXPECTED = (corner: BlockPos): RedstoneItemFrame[] => [
  {
    pos: at(corner.x + 2, corner.y, corner.z),
    facing: 'east',
    item: 'minecraft:stone',
    rotation: 2,
  },
  { pos: at(corner.x, corner.y, corner.z + 1), facing: 'north', rotation: 0 },
];

describe('framesFromTemplate on both layouts', () => {
  it('reads a mod element’s `block_pos` and SNBT `nbt`, leaving out what does not read', () => {
    expect(framesFromTemplate(ELEMENT, at(10, 2, 20))).toEqual(EXPECTED(at(10, 2, 20)));
  });

  it('reads the game’s `blockPos` and object `nbt` as before', () => {
    expect(framesFromTemplate(GAME_LAYOUT, at(10, 2, 20))).toEqual(EXPECTED(at(10, 2, 20)));
  });

  it('turns a mod element’s frames with its blocks', () => {
    expect(framesFromTemplate(ELEMENT, at(10, 0, 10), { rotation: 'clockwise_90' })[0]).toEqual({
      pos: at(10, 0, 12),
      facing: 'south',
      item: 'minecraft:stone',
      rotation: 2,
    });
  });
});

describe('a mod building’s frames in Try it', () => {
  function area(): LocalWorldSource {
    const blocks: StructureTemplateBlocks = {
      size: [3, 1, 2],
      palette: ['minecraft:stone'],
      blocks: [
        [0, 0, 0, 0],
        [1, 0, 0, 0],
      ],
    };
    const games: GamesProject = { elements: [], templates: new Map([['fx:framed', blocks]]) };
    return new LocalWorldSource({
      files: new Map(testFiles()),
      target: { ...FAKE_TARGET, redstone: facts } as never,
      seed: 5,
      logLimit: 100_000,
      games,
      // `templateDataOf(project)` hands the element's own data.
      templateData: new Map([['fx:framed', ELEMENT]]),
    });
  }

  it('hangs them when `place template` puts the building down', () => {
    const source = area();
    source.tick();
    expect(
      source.functions.runLine('place template fx:framed 10 0 10', { as: null, quiet: true })
        .result,
    ).toBe('ran');
    expect(source.redstone.frames?.() ?? []).toEqual(EXPECTED(at(10, 0, 10)));
  });

  it('hands them over with the building ground', () => {
    const template = readTemplate(ELEMENT) as NonNullable<ReturnType<typeof readTemplate>>;
    const ground = structureGround(template);
    expect(ground.frames).toEqual(EXPECTED(ground.placedAt as BlockPos));
  });
});
