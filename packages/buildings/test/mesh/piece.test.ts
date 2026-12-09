import { describe, expect, it } from 'vitest';
import { blockColourTableOf, type Vec3 } from '../../src';
import {
  greyOf,
  MESH_BYTES_PER_QUAD,
  MESH_MAX_SIDE,
  meshPiece,
  type PieceBorders,
  paletteShapes,
} from '../../src/mesh';
import { copyOf, random } from '../helpers';
import {
  areaOf,
  facesOfMesh,
  facesTheSlowWay,
  type Quad,
  quadsOf,
  sameMesh,
  shaded,
} from './helpers';

const STONE: [number, number, number] = [125, 125, 125];
const GRASS_SIDE: [number, number, number] = [134, 96, 67];
const GRASS_TOP: [number, number, number] = [91, 141, 58];
const COLOURS = blockColourTableOf([
  ['minecraft:stone', { side: STONE }],
  ['minecraft:grass_block', { side: GRASS_SIDE, top: GRASS_TOP }],
  ['minecraft:bricks', { side: [150, 97, 83] }],
  ['minecraft:brick_copy', { side: [150, 97, 83] }],
  ['minecraft:oak_planks', { side: [162, 130, 78] }],
  ['minecraft:glass', { side: [200, 220, 230] }],
  ['minecraft:white_wool', { side: [233, 236, 236] }],
]);
const FULL = new Set([
  'minecraft:stone',
  'minecraft:grass_block',
  'minecraft:bricks',
  'minecraft:brick_copy',
  'minecraft:oak_planks',
  'minecraft:white_wool',
]);

const mesh = (
  size: Vec3,
  list: readonly (readonly [number, number, number, string])[],
  borders?: PieceBorders,
) => {
  const copy = copyOf(size, list);
  return meshPiece(copy.blocks, copy.palette, paletteShapes(copy.palette, FULL), COLOURS, {
    size,
    ...(borders === undefined ? {} : { borders }),
  });
};

const byDirection = (quads: readonly Quad[]): Quad[] =>
  [...quads].sort((a, b) => a.direction - b.direction);

describe('one cube', () => {
  it('gives six quads, one a side, each a whole block face', () => {
    const made = mesh([1, 1, 1], [[0, 0, 0, 'minecraft:stone']]);
    expect(made.quads).toBe(6);
    expect(made.positions).toBeInstanceOf(Int16Array);
    expect(made.colours).toBeInstanceOf(Uint8Array);
    expect(made.indices).toBeInstanceOf(Uint32Array);
    expect(made.positions.byteLength + made.colours.byteLength + made.indices.byteLength).toBe(
      6 * MESH_BYTES_PER_QUAD,
    );
    const quads = byDirection(quadsOf(made));
    expect(quads.map((quad) => quad.direction)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(quads.map((quad) => [quad.min, quad.max])).toEqual([
      [
        [0, 0, 0],
        [0, 16, 16],
      ],
      [
        [16, 0, 0],
        [16, 16, 16],
      ],
      [
        [0, 0, 0],
        [16, 0, 16],
      ],
      [
        [0, 16, 0],
        [16, 16, 16],
      ],
      [
        [0, 0, 0],
        [16, 16, 0],
      ],
      [
        [0, 0, 16],
        [16, 16, 16],
      ],
    ]);
  });

  it('is drawn in its side colour, its top colour on top, each with the shade of its direction', () => {
    const quads = byDirection(quadsOf(mesh([1, 1, 1], [[0, 0, 0, 'minecraft:grass_block']])));
    expect(quads.map((quad) => quad.colour)).toEqual([
      shaded(GRASS_SIDE, 0),
      shaded(GRASS_SIDE, 1),
      shaded(GRASS_SIDE, 2),
      shaded(GRASS_TOP, 3),
      shaded(GRASS_SIDE, 4),
      shaded(GRASS_SIDE, 5),
    ]);
    expect(shaded(GRASS_TOP, 3)).toEqual(GRASS_TOP);
    expect(shaded(GRASS_SIDE, 2)).toEqual([67, 48, 34]);
    expect(shaded(STONE, 0)).toEqual([75, 75, 75]);
    expect(shaded(STONE, 4)).toEqual([100, 100, 100]);
  });

  it('is drawn in a grey of its own without a colour table, and for a block the table lacks', () => {
    const copy = copyOf(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:stone'],
        [1, 0, 0, 'minecraft:bricks'],
      ],
    );
    const grey = meshPiece(copy.blocks, copy.palette, [1, 1], undefined, { size: copy.size });
    const levels = new Set<number>();
    for (const quad of quadsOf(grey)) {
      if (quad.direction !== 3) continue;
      expect(quad.colour[0]).toBe(quad.colour[1]);
      expect(quad.colour[1]).toBe(quad.colour[2]);
      levels.add(quad.colour[0]);
    }
    expect([...levels].sort()).toEqual(
      [greyOf('minecraft:stone'), greyOf('minecraft:bricks')].sort(),
    );
    expect(levels.size).toBe(2);
    expect(greyOf('minecraft:stone')).toBeGreaterThanOrEqual(96);
    expect(greyOf('minecraft:stone')).toBeLessThan(192);

    const other = copyOf([1, 1, 1], [[0, 0, 0, 'other_mod:marble']]);
    const top = quadsOf(meshPiece(other.blocks, other.palette, [1], COLOURS)).find(
      (quad) => quad.direction === 3,
    );
    const level = greyOf('other_mod:marble');
    expect(top?.colour).toEqual([level, level, level]);
  });
});

describe('cubes together', () => {
  it('makes a solid cube of 32 of one block six quads', () => {
    const list: [number, number, number, string][] = [];
    for (let y = 0; y < 32; y += 1) {
      for (let z = 0; z < 32; z += 1) {
        for (let x = 0; x < 32; x += 1) list.push([x, y, z, 'minecraft:stone']);
      }
    }
    const made = mesh([32, 32, 32], list);
    expect(made.quads).toBe(6);
    for (const quad of quadsOf(made)) expect(areaOf(quad)).toBe(32 * 32);
  });

  it('merges faces of the same colour in a plane, whatever the block, and no others', () => {
    // A floor of three bricks, a block of the same colour and one stone: the top is two quads.
    const made = mesh(
      [5, 1, 1],
      [
        [0, 0, 0, 'minecraft:bricks'],
        [1, 0, 0, 'minecraft:brick_copy'],
        [2, 0, 0, 'minecraft:bricks'],
        [3, 0, 0, 'minecraft:bricks'],
        [4, 0, 0, 'minecraft:stone'],
      ],
    );
    const tops = quadsOf(made).filter((quad) => quad.direction === 3);
    expect(
      tops.map((quad) => [quad.min[0], quad.max[0]] as const).sort((a, b) => a[0] - b[0]),
    ).toEqual([
      [0, 64],
      [64, 80],
    ]);
    // Both ends, and the top, bottom, north and south each in two parts.
    expect(made.quads).toBe(10);
  });

  it('makes no face between two cubes, and one towards a block that is not a cube', () => {
    const two = mesh(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:stone'],
        [1, 0, 0, 'minecraft:bricks'],
      ],
    );
    expect(quadsOf(two).filter((quad) => quad.min[0] === 16 && quad.max[0] === 16)).toEqual([]);
    expect(two.quads).toBe(10);
    const withSlab = mesh(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:stone'],
        [1, 0, 0, 'minecraft:oak_slab[type=bottom,waterlogged=false]'],
      ],
    );
    const towards = quadsOf(withSlab).filter(
      (quad) => quad.direction === 1 && quad.min[0] === 16 && quad.max[0] === 16,
    );
    expect(towards).toHaveLength(1);
    expect(towards[0]?.max).toEqual([16, 16, 16]);
  });

  it('shows exactly the faces a slow count finds, for random cubes in random colours', () => {
    const names = ['minecraft:stone', 'minecraft:bricks', 'minecraft:oak_planks', 'other:block'];
    for (const [seed, fill, size] of [
      [1, 0.5, [9, 7, 8]],
      [2, 0.9, [8, 8, 8]],
      [3, 0.15, [12, 5, 10]],
      [4, 1, [6, 6, 6]],
    ] as const) {
      const next = random(seed);
      const list: [number, number, number, string][] = [];
      for (let y = 0; y < size[1]; y += 1) {
        for (let z = 0; z < size[2]; z += 1) {
          for (let x = 0; x < size[0]; x += 1) {
            if (next() < fill) {
              list.push([x, y, z, names[Math.floor(next() * names.length)] as string]);
            }
          }
        }
      }
      const copy = copyOf([...size], list);
      const shapes = copy.palette.map(() => 1);
      const made = meshPiece(copy.blocks, copy.palette, shapes, COLOURS, { size: copy.size });
      const filled = new Set(list.map(([x, y, z]) => `${x},${y},${z}`));
      const single = copy.palette.map((state) => {
        const one = copyOf([1, 1, 1], [[0, 0, 0, state]]);
        return byDirection(quadsOf(meshPiece(one.blocks, one.palette, [1], COLOURS))).map((quad) =>
          quad.colour.join(','),
        );
      });
      const slow = facesTheSlowWay(
        copy.blocks,
        (x, y, z) => filled.has(`${x},${y},${z}`),
        (entry, direction) => single[entry]?.[direction] as string,
      );
      const fast = facesOfMesh(made);
      expect(fast.size).toBe(slow.size);
      expect([...fast].sort()).toEqual([...slow].sort());
      // Merging never makes more quads than faces, and here it makes fewer.
      expect(made.quads).toBeLessThanOrEqual(slow.size);
      if (fill === 1) expect(made.quads).toBeLessThan(slow.size);
    }
  });

  it('gives the same bytes for the same input, whatever was meshed in between', () => {
    const next = random(77);
    const list: [number, number, number, string][] = [];
    const states = [
      'minecraft:stone',
      'minecraft:bricks',
      'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
      'minecraft:oak_slab[type=top,waterlogged=false]',
      'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]',
      'minecraft:torch',
    ];
    for (let y = 0; y < 12; y += 1) {
      for (let z = 0; z < 12; z += 1) {
        for (let x = 0; x < 12; x += 1) {
          if (next() < 0.6) list.push([x, y, z, states[Math.floor(next() * 6)] as string]);
        }
      }
    }
    const first = mesh([12, 12, 12], list);
    mesh([32, 32, 32], [[31, 31, 31, 'minecraft:bricks']]);
    mesh([3, 40, 3], [[1, 39, 1, 'minecraft:oak_fence']]);
    const second = mesh([12, 12, 12], list);
    expect(first.quads).toBeGreaterThan(100);
    expect(sameMesh(first, second)).toBe(true);
    expect(first.positions.buffer).not.toBe(second.positions.buffer);
  });
});

describe('the layers of the neighbours', () => {
  const cube: readonly (readonly [number, number, number, string])[] = [
    [0, 0, 0, 'minecraft:stone'],
    [1, 0, 0, 'minecraft:stone'],
    [0, 1, 0, 'minecraft:stone'],
    [1, 1, 0, 'minecraft:stone'],
    [0, 0, 1, 'minecraft:stone'],
    [1, 0, 1, 'minecraft:stone'],
    [0, 1, 1, 'minecraft:stone'],
    [1, 1, 1, 'minecraft:stone'],
  ];

  it('take away the faces that have a cube behind them in the next piece', () => {
    expect(mesh([2, 2, 2], cube).quads).toBe(6);
    const full = new Uint8Array(4).fill(1);
    for (const [side, direction] of [
      ['west', 0],
      ['east', 1],
      ['down', 2],
      ['up', 3],
      ['north', 4],
      ['south', 5],
    ] as const) {
      const quads = quadsOf(mesh([2, 2, 2], cube, { [side]: full }));
      expect(quads).toHaveLength(5);
      expect(quads.some((quad) => quad.direction === direction)).toBe(false);
    }
    expect(
      mesh([2, 2, 2], cube, {
        west: full,
        east: full,
        down: full,
        up: full,
        north: full,
        south: full,
      }).quads,
    ).toBe(0);
  });

  it('are counted as the types say: by y and z, by z and x, by y and x', () => {
    // A box of 2 by 3 by 4, full; one position of each layer is a cube.
    const size: Vec3 = [2, 3, 4];
    const list: [number, number, number, string][] = [];
    for (let y = 0; y < 3; y += 1) {
      for (let z = 0; z < 4; z += 1) {
        for (let x = 0; x < 2; x += 1) list.push([x, y, z, 'minecraft:stone']);
      }
    }
    const hole = (direction: number, borders: PieceBorders): Vec3[] => {
      const whole = new Set<string>();
      const [sx, sy, sz] = size;
      for (let x = 0; x < sx; x += 1) {
        for (let y = 0; y < sy; y += 1) {
          for (let z = 0; z < sz; z += 1) whole.add(`${x},${y},${z}`);
        }
      }
      const seen = facesOfMesh(mesh(size, list, borders));
      const missing: Vec3[] = [];
      for (const key of facesTheSlowWay(
        copyOf(size, list).blocks,
        (x, y, z) => whole.has(`${x},${y},${z}`),
        () => '',
      ).keys()) {
        if (!seen.has(key) && key.startsWith(`${direction}:`)) {
          missing.push(key.slice(2).split(',').map(Number) as Vec3);
        }
      }
      return missing;
    };
    const at = (length: number, index: number): Uint8Array => {
      const layer = new Uint8Array(length);
      layer[index] = 1;
      return layer;
    };
    // y = 2, z = 3 of the layer at x = -1 and at x = 2.
    expect(hole(0, { west: at(12, 2 * 4 + 3) })).toEqual([[0, 2, 3]]);
    expect(hole(1, { east: at(12, 2 * 4 + 3) })).toEqual([[1, 2, 3]]);
    // z = 3, x = 1 of the layer under and over.
    expect(hole(2, { down: at(8, 3 * 2 + 1) })).toEqual([[1, 0, 3]]);
    expect(hole(3, { up: at(8, 3 * 2 + 1) })).toEqual([[1, 2, 3]]);
    // y = 2, x = 1 of the layer at z = -1 and at z = 4.
    expect(hole(4, { north: at(6, 2 * 2 + 1) })).toEqual([[1, 2, 0]]);
    expect(hole(5, { south: at(6, 2 * 2 + 1) })).toEqual([[1, 2, 3]]);
  });
});

describe('the box', () => {
  it('is worked out from the blocks when it is not given', () => {
    const copy = copyOf(
      [8, 8, 8],
      [
        [0, 0, 0, 'minecraft:stone'],
        [3, 2, 1, 'minecraft:stone'],
      ],
    );
    const made = meshPiece(copy.blocks, copy.palette, [1], COLOURS);
    expect(made.quads).toBe(12);
    expect(Math.max(...made.positions)).toBe(64);
  });

  it('passes over a block outside it or with a palette index the palette lacks', () => {
    const blocks = Int32Array.from([0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 7, -1, 0, 0, 0, 1, 0, 0, 9]);
    expect(meshPiece(blocks, ['minecraft:stone'], [1], COLOURS, { size: [2, 1, 1] }).quads).toBe(6);
    expect(meshPiece(new Int32Array(0), [], [], COLOURS).quads).toBe(0);
  });

  it('refuses a box whose corners would not fit sixteen bits', () => {
    expect(() =>
      meshPiece(new Int32Array(0), [], [], COLOURS, { size: [MESH_MAX_SIDE + 1, 1, 1] }),
    ).toThrow(RangeError);
    const tall = meshPiece(Int32Array.from([0, 2046, 0, 0]), ['minecraft:stone'], [1], COLOURS);
    expect(Math.max(...tall.positions)).toBe(2047 * 16);
  });
});
