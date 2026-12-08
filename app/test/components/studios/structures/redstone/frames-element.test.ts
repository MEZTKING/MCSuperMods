/**
 * B1095 (after B1087): a mod's own building keeps its entities as the structures plugin writes
 * them (`block_pos`, and `nbt` as an SNBT string). **Run its redstone** hangs such a building's
 * item frames, and a comparator reading one through a block gives the frame's rotation + 1 once a
 * neighbour update reaches it (R35).
 */
import { describe, expect, it } from 'vitest';
import { RedstoneRun } from '../../../../../src/renderer/src/studios/structures/redstone-model';
import { templateDataOf } from '../../../../../src/renderer/src/tryit/command-blocks/command-blocks';
import { facts, template } from './builds';

/**
 * A lever at the comparator's front, the comparator reading east through stone, and a frame on
 * the stone's east face holding a stone turned three times: as a mod's structure element holds it.
 */
function framedBuilding(rotation: number) {
  return {
    ...(template(
      [4, 2, 1],
      [
        [0, 0, 0, 'minecraft:smooth_stone'],
        [1, 0, 0, 'minecraft:smooth_stone'],
        [2, 0, 0, 'minecraft:smooth_stone'],
        [3, 0, 0, 'minecraft:smooth_stone'],
        [0, 1, 0, 'minecraft:lever[face=floor,facing=east,powered=false]'],
        // A diode's `facing` names its input side: it reads the stone and the frame to the east.
        [1, 1, 0, 'minecraft:comparator[facing=east,mode=compare,powered=false]'],
        [2, 1, 0, 'minecraft:stone'],
      ],
    ) as object),
    entities: [
      {
        block_pos: [3, 1, 0],
        nbt: `{Facing:5b,Item:{count:1,id:"minecraft:stone"},ItemRotation:${rotation}b,id:"minecraft:item_frame"}`,
        pos: [3.03125, 1.5, 0.5],
      },
    ],
  };
}

describe('a mod building’s item frames in Run its redstone', () => {
  it('hangs the frame of an element’s `block_pos` and SNBT `nbt`', () => {
    const run = new RedstoneRun({ facts, data: framedBuilding(3) });
    expect(run.engine.frames?.()).toEqual([
      { pos: run.toArea([3, 1, 0]), facing: 'east', item: 'minecraft:stone', rotation: 3 },
    ]);
  });

  it('a comparator reads it as its rotation + 1 once the lever beside it is switched', () => {
    for (const rotation of [0, 3, 7]) {
      const run = new RedstoneRun({ facts, data: framedBuilding(rotation) });
      for (let i = 0; i < 4; i += 1) run.step();
      // Hung quietly: nothing told the comparator yet (R35).
      expect(run.strengthAt([1, 1, 0])).toBe(0);
      expect(run.use([0, 1, 0])).toBe(true);
      for (let i = 0; i < 4; i += 1) run.step();
      expect(run.strengthAt([1, 1, 0])).toBe(rotation + 1);
    }
  });

  it('is what `templateDataOf` hands Try it for `place template`', () => {
    const data = framedBuilding(2);
    const project = {
      namespaces: [
        {
          elements: [{ id: 'fx:framed', kind: 'minecraft:structure_template', data }],
        },
      ],
    };
    expect(templateDataOf(project).get('fx:framed')).toBe(data);
  });
});
