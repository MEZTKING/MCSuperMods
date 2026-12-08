/**
 * B1085: the building ground reads a template's item frames (ADR 0138 D11): `readTemplate` keeps
 * its entities and `structureGround` hands the frames over at the corner the template goes to,
 * leaving out a frame outside the area.
 */
import { describe, expect, it } from 'vitest';
import {
  centredCorner,
  readTemplate,
  structureGround,
  templateFrames,
} from '../../src/grounds/structure.js';

const data = {
  size: [3, 1, 1],
  palette: ['minecraft:stone'],
  blocks: [[1, 0, 0, 0]],
  entities: [
    { blockPos: [2, 0, 0], nbt: { id: 'minecraft:item_frame', Facing: 5, ItemRotation: 3 } },
    { blockPos: [0, 0, 0], nbt: { id: 'minecraft:pig' } },
  ],
};

describe('the building ground’s item frames', () => {
  it('keeps a template’s entities and hands its frames over where the template goes', () => {
    const template = readTemplate(data);
    expect(template?.entities).toHaveLength(2);
    const ground = structureGround(template as NonNullable<typeof template>);
    const corner = centredCorner([3, 1, 1], 0);
    expect(ground.placedAt).toEqual(corner);
    expect(ground.frames).toEqual([
      { pos: { x: corner.x + 2, y: 0, z: corner.z }, facing: 'east', rotation: 3 },
    ]);
  });

  it('has no frames without entities, and leaves out a frame outside the area', () => {
    const { entities: _, ...bare } = data;
    const plain = readTemplate(bare);
    expect(plain?.entities).toBeUndefined();
    expect(structureGround(plain as NonNullable<typeof plain>).frames).toBeUndefined();
    const template = readTemplate(data) as NonNullable<ReturnType<typeof readTemplate>>;
    expect(templateFrames(template, { x: -2, y: 0, z: 0 })).toHaveLength(1);
    expect(templateFrames(template, { x: -3, y: 0, z: 0 })).toEqual([]);
  });
});
