import { describe, expect, it } from 'vitest';
import { blockColourTableOf, parseState, type Vec3 } from '../../src';
import {
  blockColours,
  blockShape,
  MESH_FAMILIES,
  type MeshFamily,
  meshFamily,
  meshPiece,
  paletteShapes,
} from '../../src/mesh';
import { copyOf } from '../helpers';
import { type Quad, quadsOf, shaded } from './helpers';

const shapeOf = (state: string) => {
  const { name, properties } = parseState(state);
  return blockShape(name, properties);
};
const boxesOf = (state: string): number[][] => {
  const numbers = shapeOf(state).boxes;
  const list: number[][] = [];
  for (let at = 0; at < numbers.length; at += 6) list.push(numbers.slice(at, at + 6));
  return list;
};

const PLANKS: [number, number, number] = [162, 130, 78];
const WOOL: [number, number, number] = [233, 236, 236];
const COLOURS = blockColourTableOf([
  ['minecraft:stone', { side: [125, 125, 125] }],
  ['minecraft:oak_planks', { side: PLANKS }],
  ['minecraft:stone_bricks', { side: [122, 121, 122] }],
  ['minecraft:quartz_block', { side: [235, 229, 222], top: [236, 230, 223] }],
  ['minecraft:white_wool', { side: WOOL }],
  ['minecraft:glass', { side: [200, 220, 230] }],
  ['minecraft:oak_stairs', { side: [1, 2, 3] }],
]);
const FULL = new Set(['minecraft:stone', 'minecraft:oak_planks']);

const mesh = (size: Vec3, list: readonly (readonly [number, number, number, string])[]) => {
  const copy = copyOf(size, list);
  return meshPiece(copy.blocks, copy.palette, paletteShapes(copy.palette, FULL), COLOURS, {
    size,
  });
};
const boxOf = (quads: readonly Quad[]): [Vec3, Vec3] => [
  [0, 1, 2].map((n) => Math.min(...quads.map((quad) => quad.min[n] as number))) as Vec3,
  [0, 1, 2].map((n) => Math.max(...quads.map((quad) => quad.max[n] as number))) as Vec3,
];

describe('the family of a name', () => {
  it('goes by the end of the name, whatever the namespace', () => {
    const cases: [string, MeshFamily][] = [
      ['minecraft:smooth_stone_slab', 'slab'],
      ['minecraft:oak_stairs', 'stairs'],
      ['minecraft:cobblestone_wall', 'wall'],
      ['minecraft:oak_fence', 'fence'],
      ['minecraft:oak_fence_gate', 'gate'],
      ['minecraft:glass_pane', 'pane'],
      ['minecraft:white_stained_glass_pane', 'pane'],
      ['minecraft:iron_bars', 'pane'],
      ['minecraft:red_carpet', 'box'],
      ['minecraft:oak_door', 'door'],
      ['minecraft:oak_trapdoor', 'trapdoor'],
      ['minecraft:glass', 'cube'],
      ['minecraft:lime_stained_glass', 'cube'],
      ['minecraft:oak_leaves', 'cube'],
      ['minecraft:ice', 'cube'],
      ['minecraft:water', 'cube'],
      ['minecraft:chest', 'box'],
      ['minecraft:trapped_chest', 'box'],
      ['minecraft:ladder', 'side'],
      ['minecraft:iron_chain', 'rod'],
      ['minecraft:end_rod', 'rod'],
      ['minecraft:snow', 'snow'],
      ['minecraft:air', 'nothing'],
      ['minecraft:barrier', 'nothing'],
      ['minecraft:torch', 'small'],
      ['minecraft:poppy', 'small'],
      ['minecraft:oak_wall_sign', 'small'],
      ['minecraft:bedrock', 'small'],
      ['minecraft:shroomlight', 'small'],
      ['my_mod:marble_slab', 'slab'],
      ['my_mod:marble_stairs', 'stairs'],
      ['stone_slab', 'slab'],
    ];
    for (const [name, family] of cases) expect([name, meshFamily(name)]).toEqual([name, family]);
  });

  it('has no ending twice, and none that an earlier one hides', () => {
    const endings = MESH_FAMILIES.map((row) => row[0]);
    expect(new Set(endings).size).toBe(endings.length);
    endings.forEach((ending, at) => {
      if (ending.startsWith('=')) return;
      for (const earlier of endings.slice(0, at)) {
        if (earlier.startsWith('=')) continue;
        expect([earlier, ending, ending.endsWith(earlier)]).toEqual([earlier, ending, false]);
      }
    });
  });
});

describe('the boxes of a family', () => {
  it('draws a slab as its half and a double slab as a cube', () => {
    expect(boxesOf('minecraft:oak_slab[type=bottom]')).toEqual([[0, 0, 0, 16, 8, 16]]);
    expect(boxesOf('minecraft:oak_slab')).toEqual([[0, 0, 0, 16, 8, 16]]);
    expect(boxesOf('minecraft:oak_slab[type=top]')).toEqual([[0, 8, 0, 16, 16, 16]]);
    expect(shapeOf('minecraft:oak_slab[type=double]')).toEqual({ cube: true, boxes: [] });
  });

  it('draws stairs as a half and the half of the other half their facing names', () => {
    const lower = [0, 0, 0, 16, 8, 16];
    expect(boxesOf('minecraft:oak_stairs[facing=north,half=bottom,shape=straight]')).toEqual([
      lower,
      [0, 8, 0, 16, 16, 8],
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=south,half=bottom,shape=straight]')).toEqual([
      lower,
      [0, 8, 8, 16, 16, 16],
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=west,half=bottom,shape=inner_left]')).toEqual([
      lower,
      [0, 8, 0, 8, 16, 16],
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=east,half=top,shape=straight]')).toEqual([
      [0, 8, 0, 16, 16, 16],
      [8, 0, 0, 16, 8, 16],
    ]);
    // An outer corner keeps a quarter: left of north is west, right of north is east.
    expect(boxesOf('minecraft:oak_stairs[facing=north,half=bottom,shape=outer_left]')[1]).toEqual([
      0, 8, 0, 8, 16, 8,
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=north,half=bottom,shape=outer_right]')[1]).toEqual([
      8, 8, 0, 16, 16, 8,
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=east,half=bottom,shape=outer_left]')[1]).toEqual([
      8, 8, 0, 16, 16, 8,
    ]);
    expect(boxesOf('minecraft:oak_stairs[facing=south,half=top,shape=outer_right]')[1]).toEqual([
      0, 0, 8, 8, 8, 16,
    ]);
    expect(boxesOf('minecraft:oak_stairs')).toEqual([lower, [0, 8, 0, 16, 16, 8]]);
  });

  it('draws a wall, a fence and a pane as a post, with a box along each axis that has an arm', () => {
    expect(boxesOf('minecraft:cobblestone_wall')).toEqual([[4, 0, 4, 12, 16, 12]]);
    expect(
      boxesOf('minecraft:cobblestone_wall[east=none,north=none,south=none,up=true,west=none]'),
    ).toEqual([[4, 0, 4, 12, 16, 12]]);
    expect(boxesOf('minecraft:oak_fence[east=false,north=false,south=false,west=false]')).toEqual([
      [6, 0, 6, 10, 16, 10],
    ]);
    expect(boxesOf('minecraft:glass_pane')).toEqual([[7, 0, 7, 9, 16, 9]]);
    expect(boxesOf('minecraft:glass_pane[east=true,north=false,south=false,west=true]')).toEqual([
      [0, 0, 7, 16, 16, 9],
    ]);
    expect(boxesOf('minecraft:iron_bars[east=false,north=true,south=false,west=false]')).toEqual([
      [7, 0, 0, 9, 16, 9],
    ]);
    expect(
      boxesOf('minecraft:cobblestone_wall[east=low,north=none,south=tall,up=true,west=none]'),
    ).toEqual([
      [4, 0, 4, 12, 16, 16],
      [4, 0, 4, 16, 16, 12],
    ]);
    expect(boxesOf('minecraft:oak_fence_gate[facing=north]')).toEqual([[0, 0, 6, 16, 16, 10]]);
    expect(boxesOf('minecraft:oak_fence_gate[facing=east]')).toEqual([[6, 0, 0, 10, 16, 16]]);
  });

  it('draws a door on the side it stands on, shut or open', () => {
    const south = [0, 0, 13, 16, 16, 16];
    const north = [0, 0, 0, 16, 16, 3];
    const west = [0, 0, 0, 3, 16, 16];
    const east = [13, 0, 0, 16, 16, 16];
    expect(boxesOf('minecraft:oak_door[facing=north,open=false]')).toEqual([south]);
    expect(boxesOf('minecraft:oak_door[facing=east,open=false]')).toEqual([west]);
    expect(boxesOf('minecraft:oak_door[facing=south,open=false]')).toEqual([north]);
    expect(boxesOf('minecraft:oak_door[facing=west,open=false]')).toEqual([east]);
    expect(boxesOf('minecraft:oak_door[facing=north,hinge=left,open=true]')).toEqual([west]);
    expect(boxesOf('minecraft:oak_door[facing=north,hinge=right,open=true]')).toEqual([east]);
    expect(boxesOf('minecraft:oak_door[facing=east,hinge=left,open=true]')).toEqual([north]);
    expect(boxesOf('minecraft:oak_door[facing=south,hinge=right,open=true]')).toEqual([west]);
  });

  it('draws a trapdoor lying or standing, a carpet flat, and the rest of the table', () => {
    expect(boxesOf('minecraft:oak_trapdoor[half=bottom,open=false]')).toEqual([
      [0, 0, 0, 16, 3, 16],
    ]);
    expect(boxesOf('minecraft:oak_trapdoor[half=top,open=false]')).toEqual([
      [0, 13, 0, 16, 16, 16],
    ]);
    expect(boxesOf('minecraft:oak_trapdoor[facing=north,half=top,open=true]')).toEqual([
      [0, 0, 13, 16, 16, 16],
    ]);
    expect(boxesOf('minecraft:oak_trapdoor[facing=west,open=true]')).toEqual([
      [13, 0, 0, 16, 16, 16],
    ]);
    expect(boxesOf('minecraft:ladder[facing=south]')).toEqual([[0, 0, 0, 16, 16, 3]]);
    expect(boxesOf('minecraft:white_carpet')).toEqual([[0, 0, 0, 16, 1, 16]]);
    expect(boxesOf('minecraft:stone_pressure_plate')).toEqual([[1, 0, 1, 15, 1, 15]]);
    expect(boxesOf('minecraft:chest[facing=north]')).toEqual([[1, 0, 1, 15, 14, 15]]);
    expect(boxesOf('minecraft:snow[layers=3]')).toEqual([[0, 0, 0, 16, 6, 16]]);
    expect(boxesOf('minecraft:snow')).toEqual([[0, 0, 0, 16, 2, 16]]);
    expect(shapeOf('minecraft:snow[layers=8]').cube).toBe(true);
    expect(boxesOf('minecraft:iron_chain[axis=x]')).toEqual([[0, 6, 6, 16, 10, 10]]);
    expect(boxesOf('minecraft:end_rod[facing=south]')).toEqual([[6, 6, 0, 10, 10, 16]]);
    expect(boxesOf('minecraft:lightning_rod[facing=up]')).toEqual([[6, 0, 6, 10, 16, 10]]);
  });

  it('draws anything else as a box half the size of a block, and nothing for air', () => {
    expect(boxesOf('minecraft:torch')).toEqual([[4, 0, 4, 12, 8, 12]]);
    expect(boxesOf('my_mod:gizmo[powered=true]')).toEqual([[4, 0, 4, 12, 8, 12]]);
    expect(shapeOf('minecraft:air')).toEqual({ cube: false, boxes: [] });
    expect(shapeOf('minecraft:barrier')).toEqual({ cube: false, boxes: [] });
    expect(shapeOf('minecraft:glass')).toEqual({ cube: true, boxes: [] });
    expect(mesh([1, 1, 1], [[0, 0, 0, 'minecraft:structure_void']]).quads).toBe(0);
    expect(mesh([1, 1, 1], [[0, 0, 0, 'minecraft:torch']]).quads).toBe(6);
  });

  it('never gives more than two boxes, each inside its block', () => {
    const facings = ['north', 'east', 'south', 'west'];
    const states: string[] = [];
    for (const facing of facings) {
      for (const half of ['top', 'bottom']) {
        for (const shape of [
          'straight',
          'inner_left',
          'inner_right',
          'outer_left',
          'outer_right',
        ]) {
          states.push(`minecraft:oak_stairs[facing=${facing},half=${half},shape=${shape}]`);
        }
        for (const open of ['true', 'false']) {
          states.push(`minecraft:oak_trapdoor[facing=${facing},half=${half},open=${open}]`);
          states.push(`minecraft:oak_door[facing=${facing},hinge=left,open=${open}]`);
          states.push(`minecraft:oak_door[facing=${facing},hinge=right,open=${open}]`);
        }
      }
    }
    for (let arms = 0; arms < 16; arms += 1) {
      const text = facings.map((side, n) => `${side}=${(arms >> n) & 1 ? 'true' : 'false'}`);
      states.push(`minecraft:oak_fence[${text.join(',')}]`, `minecraft:glass_pane[${text}]`);
      states.push(
        `minecraft:cobblestone_wall[${facings.map((side, n) => `${side}=${(arms >> n) & 1 ? 'low' : 'none'}`)}]`,
      );
    }
    for (const row of MESH_FAMILIES) states.push(`minecraft:${row[0].replace(/^[_=]/, '')}`);
    for (const state of states) {
      const list = boxesOf(state);
      expect(list.length).toBeLessThanOrEqual(2);
      for (const box of list) {
        expect(box).toHaveLength(6);
        for (let n = 0; n < 3; n += 1) {
          expect(box[n]).toBeGreaterThanOrEqual(0);
          expect(box[n + 3]).toBeLessThanOrEqual(16);
          expect(box[n] as number).toBeLessThan(box[n + 3] as number);
        }
      }
    }
  });
});

describe('boxes in a piece', () => {
  it('draws stairs as two boxes of six faces in the block they are made of', () => {
    const quads = quadsOf(
      mesh(
        [1, 1, 1],
        [[0, 0, 0, 'minecraft:spruce_stairs[facing=north,half=bottom,shape=straight]']],
      ),
    );
    expect(quads).toHaveLength(12);
    expect(boxOf(quads.slice(0, 6))).toEqual([
      [0, 0, 0],
      [16, 8, 16],
    ]);
    expect(boxOf(quads.slice(6))).toEqual([
      [0, 8, 0],
      [16, 16, 8],
    ]);
    expect(quads.map((quad) => quad.direction)).toEqual([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
  });

  it('takes the colour of the block itself first, then of the block it is made of', () => {
    expect(blockColours('minecraft:oak_stairs', COLOURS).side).toBe(0x010203);
    const packed = (colour: readonly number[]): number =>
      ((colour[0] as number) << 16) | ((colour[1] as number) << 8) | (colour[2] as number);
    expect(blockColours('minecraft:oak_slab', COLOURS).side).toBe(packed(PLANKS));
    expect(blockColours('minecraft:oak_fence_gate', COLOURS).side).toBe(packed(PLANKS));
    expect(blockColours('minecraft:oak_trapdoor', COLOURS).side).toBe(packed(PLANKS));
    expect(blockColours('minecraft:stone_brick_stairs', COLOURS).side).toBe(
      packed([122, 121, 122]),
    );
    expect(blockColours('minecraft:stone_slab', COLOURS).side).toBe(packed([125, 125, 125]));
    expect(blockColours('minecraft:quartz_stairs', COLOURS)).toEqual({
      side: packed([235, 229, 222]),
      top: packed([236, 230, 223]),
    });
    expect(blockColours('minecraft:white_carpet', COLOURS).side).toBe(packed(WOOL));
    expect(blockColours('minecraft:glass_pane', COLOURS).side).toBe(packed([200, 220, 230]));
    const slab = quadsOf(mesh([1, 1, 1], [[0, 0, 0, 'minecraft:oak_slab[type=bottom]']]));
    expect(slab.find((quad) => quad.direction === 3)?.colour).toEqual(PLANKS);
    expect(slab.find((quad) => quad.direction === 0)?.colour).toEqual(shaded(PLANKS, 0));
  });

  it('merges a row and a floor of the same slab into one box', () => {
    const row: [number, number, number, string][] = [];
    for (let x = 0; x < 9; x += 1) row.push([x, 0, 0, 'minecraft:oak_slab[type=bottom]']);
    const rowQuads = quadsOf(mesh([9, 1, 1], row));
    expect(rowQuads).toHaveLength(6);
    expect(boxOf(rowQuads)).toEqual([
      [0, 0, 0],
      [144, 8, 16],
    ]);
    const floor: [number, number, number, string][] = [];
    for (let z = 0; z < 7; z += 1) {
      for (let x = 0; x < 9; x += 1) {
        // Waterlogged or not, it is the same box in the same colours.
        floor.push([x, 2, z, `minecraft:oak_slab[type=top,waterlogged=${(x + z) % 2 === 0}]`]);
      }
    }
    const floorQuads = quadsOf(mesh([9, 3, 7], floor));
    expect(floorQuads).toHaveLength(6);
    expect(boxOf(floorQuads)).toEqual([
      [0, 40, 0],
      [144, 48, 112],
    ]);
    // Slabs do not fill their block upwards, so two on top of each other stay two boxes.
    expect(
      mesh(
        [1, 2, 1],
        [
          [0, 0, 0, 'minecraft:oak_slab[type=bottom]'],
          [0, 1, 0, 'minecraft:oak_slab[type=bottom]'],
        ],
      ).quads,
    ).toBe(12);
  });

  it('merges a run of stairs and a run of panes along the way they run, and posts upwards', () => {
    const stairs: [number, number, number, string][] = [];
    for (let x = 0; x < 6; x += 1) {
      stairs.push([x, 0, 0, 'minecraft:oak_stairs[facing=north,half=bottom,shape=straight]']);
    }
    expect(mesh([6, 1, 1], stairs).quads).toBe(12);
    const across: [number, number, number, string][] = [];
    for (let z = 0; z < 6; z += 1) {
      across.push([0, 0, z, 'minecraft:oak_stairs[facing=north,half=bottom,shape=straight]']);
    }
    // Along z only the lower halves join; each upper half stays its own box.
    expect(mesh([1, 1, 6], across).quads).toBe(6 + 6 * 6);
    const window: [number, number, number, string][] = [];
    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        window.push([x, y, 0, 'minecraft:glass_pane[east=true,north=false,south=false,west=true]']);
      }
    }
    const pane = quadsOf(mesh([4, 3, 1], window));
    expect(pane).toHaveLength(6);
    expect(boxOf(pane)).toEqual([
      [0, 0, 7],
      [64, 48, 9],
    ]);
    const posts: [number, number, number, string][] = [];
    for (let y = 0; y < 5; y += 1) posts.push([0, y, 0, 'minecraft:oak_fence']);
    expect(mesh([1, 5, 1], posts).quads).toBe(6);
  });

  it('keeps boxes of different colours or shapes apart', () => {
    expect(
      mesh(
        [2, 1, 1],
        [
          [0, 0, 0, 'minecraft:oak_slab[type=bottom]'],
          [1, 0, 0, 'minecraft:stone_slab[type=bottom]'],
        ],
      ).quads,
    ).toBe(12);
    expect(
      mesh(
        [2, 1, 1],
        [
          [0, 0, 0, 'minecraft:oak_slab[type=bottom]'],
          [1, 0, 0, 'minecraft:oak_slab[type=top]'],
        ],
      ).quads,
    ).toBe(12);
  });

  it('leaves out the face of a box that lies flat against cubes, and only that', () => {
    // A slab on stone: no underside. A slab beside stone: no face towards it.
    const onStone = quadsOf(
      mesh(
        [1, 2, 1],
        [
          [0, 0, 0, 'minecraft:stone'],
          [0, 1, 0, 'minecraft:oak_slab[type=bottom]'],
        ],
      ),
    );
    expect(onStone).toHaveLength(6 + 5);
    expect(onStone.filter((quad) => quad.direction === 2)).toHaveLength(1);
    // A top slab over stone does not touch it: all six faces stay.
    expect(
      mesh(
        [1, 2, 1],
        [
          [0, 0, 0, 'minecraft:stone'],
          [0, 1, 0, 'minecraft:oak_slab[type=top]'],
        ],
      ).quads,
    ).toBe(12);
    // A floor of four slabs on three stones and a gap keeps its underside whole.
    const floor = quadsOf(
      mesh(
        [4, 2, 1],
        [
          [0, 0, 0, 'minecraft:stone'],
          [1, 0, 0, 'minecraft:stone'],
          [2, 0, 0, 'minecraft:stone'],
          [0, 1, 0, 'minecraft:oak_slab[type=bottom]'],
          [1, 1, 0, 'minecraft:oak_slab[type=bottom]'],
          [2, 1, 0, 'minecraft:oak_slab[type=bottom]'],
          [3, 1, 0, 'minecraft:oak_slab[type=bottom]'],
        ],
      ),
    );
    const under = floor.filter((quad) => quad.direction === 2 && quad.min[1] === 16);
    expect(under).toHaveLength(1);
    expect([under[0]?.min[0], under[0]?.max[0]]).toEqual([0, 64]);
    // Between stone walls a pane loses its two ends.
    expect(
      mesh(
        [3, 1, 1],
        [
          [0, 0, 0, 'minecraft:stone'],
          [1, 0, 0, 'minecraft:glass_pane[east=true,west=true]'],
          [2, 0, 0, 'minecraft:stone'],
        ],
      ).quads,
    ).toBe(6 + 6 + 4);
  });

  it('draws glass and leaves as cubes that hide what is behind them', () => {
    const quads = quadsOf(
      mesh(
        [3, 1, 1],
        [
          [0, 0, 0, 'minecraft:stone'],
          [1, 0, 0, 'minecraft:glass'],
          [2, 0, 0, 'minecraft:oak_leaves[distance=7,persistent=true,waterlogged=false]'],
        ],
      ),
    );
    expect(quads.filter((quad) => quad.direction < 2)).toHaveLength(2);
    expect(quads.find((quad) => quad.direction === 3 && quad.min[0] === 16)?.colour).toEqual([
      200, 220, 230,
    ]);
  });
});
