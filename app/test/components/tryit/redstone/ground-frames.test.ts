/**
 * A building ground's item frames reach Try it (B1094, after B1085): `gamesGroundFor` keeps the
 * template's frames on the ground it hands the area, and the area hangs them, so a comparator in
 * the building reads its frame and the canvas draws it.
 */

import {
  type GamesProject,
  type GroundWithFrames,
  type LocalSourceTarget,
  LocalWorldSource,
  readTemplate,
  type StructureTemplateBlocks,
} from '@msm/sim';
import { describe, expect, it } from 'vitest';
import { gamesGroundFor } from '../../../../src/renderer/src/tryit/grounds';
import { NS, TARGET } from '../tryit-fixture';

const FRAMED = {
  size: [3, 1, 1],
  palette: ['minecraft:stone'],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
  ],
  entities: [
    {
      blockPos: [2, 0, 0],
      nbt: { id: 'minecraft:item_frame', Facing: 5, Item: { id: 'minecraft:stone' } },
    },
  ],
};

function games(data: object): GamesProject {
  return {
    elements: [],
    templates: new Map([[`${NS}:framed`, readTemplate(data) as StructureTemplateBlocks]]),
  };
}

describe('a building ground’s frames in Try it', () => {
  it('ride on the ground and hang in the area', () => {
    const made = gamesGroundFor({ kind: 'structure', structure: `${NS}:framed` }, games(FRAMED));
    if (typeof made === 'string') throw new Error(made);
    const ground = made.ground.ground as GroundWithFrames;
    expect(ground.frames).toHaveLength(1);
    expect(ground.frames).toEqual(made.ground.frames);
    const source = new LocalWorldSource({
      files: new Map(),
      target: TARGET as unknown as LocalSourceTarget,
      games: games(FRAMED),
    });
    source.loadGround('structure', ground);
    const hung = source.redstone.frames?.() ?? [];
    expect(hung).toEqual(ground.frames);
    expect(hung[0]).toMatchObject({ facing: 'east', item: 'minecraft:stone' });
    // The frame hangs on the template's second stone.
    const frame = hung[0] as (typeof hung)[number];
    expect(source.world.get({ ...frame.pos, x: frame.pos.x - 1 })?.name).toBe('minecraft:stone');
  });

  it('leave a ground without frames as it was', () => {
    const { entities: _, ...bare } = FRAMED;
    const made = gamesGroundFor({ kind: 'structure', structure: `${NS}:framed` }, games(bare));
    if (typeof made === 'string') throw new Error(made);
    expect((made.ground.ground as GroundWithFrames).frames).toBeUndefined();
  });
});
