import { describe, expect, it } from 'vitest';
import {
  blockColourTableOf,
  type CopiedBlocks,
  PIECE_SIZE,
  splitIntoPieces,
  type Vec3,
} from '../../src';
import {
  type BuildingMesh,
  fullBlocksOf,
  MESH_BYTES_PER_QUAD,
  type MeshedPiece,
  type MeshPieceInput,
  meshBuffers,
  meshBuilding,
  meshBuildingPiece,
  meshBytes,
  meshGround,
  meshPiece,
  type PieceMesh,
  paletteShapes,
  pieceBorders,
} from '../../src/mesh';
import { copyOf, makeTown, random } from '../helpers';
import { facesOfMesh, facesTheSlowWay, quadsOf, sameMesh } from './helpers';

const COLOURS = blockColourTableOf([
  ['minecraft:stone', { side: [125, 125, 125] }],
  ['minecraft:stone_bricks', { side: [122, 121, 122] }],
  ['minecraft:bricks', { side: [150, 97, 83] }],
  ['minecraft:oak_planks', { side: [162, 130, 78] }],
  ['minecraft:spruce_planks', { side: [114, 84, 48] }],
  ['minecraft:dark_oak_planks', { side: [66, 43, 20] }],
  ['minecraft:white_concrete', { side: [207, 213, 214] }],
  ['minecraft:sandstone', { side: [216, 203, 155], top: [223, 214, 170] }],
  ['minecraft:deepslate_tiles', { side: [54, 54, 55] }],
  ['minecraft:mud_bricks', { side: [137, 103, 79] }],
  ['minecraft:smooth_stone', { side: [158, 158, 158] }],
  ['minecraft:polished_andesite', { side: [132, 134, 133] }],
  ['minecraft:glass', { side: [200, 220, 230] }],
  ['minecraft:grass_block', { side: [134, 96, 67], top: [91, 141, 58] }],
  ['minecraft:dirt', { side: [134, 96, 67] }],
]);
const FULL = fullBlocksOf({
  blocks: [
    'minecraft:stone',
    'minecraft:stone_bricks',
    'minecraft:bricks',
    'minecraft:oak_planks',
    'minecraft:spruce_planks',
    'minecraft:white_concrete',
    'minecraft:sandstone',
    'minecraft:deepslate_tiles',
    'minecraft:mud_bricks',
    'minecraft:smooth_stone',
    'minecraft:polished_andesite',
    'minecraft:grass_block',
    'minecraft:dirt',
  ],
  leftOut: { 'minecraft:sand': 'falls', 'minecraft:furnace': 'block_entity' },
});

const meshOf = (piece: MeshedPiece | undefined): PieceMesh => {
  if (piece === undefined) throw new Error('No such piece.');
  return piece.mesh;
};
const meshAt = (made: BuildingMesh, index: number): PieceMesh => meshOf(made.pieces[index]);

function solid(size: Vec3, state = 'minecraft:stone'): CopiedBlocks {
  const list: [number, number, number, string][] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) list.push([x, y, z, state]);
    }
  }
  return copyOf(size, list);
}

/** Random blocks of many kinds, cubes and not, filling `fill` of a box. */
function scatter(size: Vec3, fill: number, seed: number, states: readonly string[]): CopiedBlocks {
  const next = random(seed);
  const list: [number, number, number, string][] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        if (next() < fill) {
          list.push([x, y, z, states[Math.floor(next() * states.length)] as string]);
        }
      }
    }
  }
  return copyOf(size, list);
}

const MIXED = [
  'minecraft:stone',
  'minecraft:bricks',
  'minecraft:oak_planks',
  'minecraft:sandstone',
  'minecraft:glass',
  'minecraft:oak_slab[type=bottom,waterlogged=false]',
  'minecraft:oak_slab[type=top,waterlogged=false]',
  'minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]',
  'minecraft:brick_stairs[facing=east,half=top,shape=outer_left,waterlogged=false]',
  'minecraft:cobblestone_wall[east=low,north=none,south=none,up=true,waterlogged=false,west=low]',
  'minecraft:glass_pane[east=false,north=true,south=true,waterlogged=false,west=false]',
  'minecraft:oak_fence[east=false,north=false,south=false,waterlogged=false,west=false]',
  'minecraft:torch',
];

describe('the full cubes of a target', () => {
  it('are its building blocks and the full blocks left out of them', () => {
    expect(FULL.has('minecraft:stone')).toBe(true);
    expect(FULL.has('minecraft:sand')).toBe(true);
    expect(FULL.has('minecraft:furnace')).toBe(true);
    expect(FULL.has('minecraft:glass')).toBe(false);
    expect(fullBlocksOf({ blocks: [], leftOut: {} }, ['my_mod:marble']).has('my_mod:marble')).toBe(
      true,
    );
    expect([
      ...paletteShapes(
        [
          'minecraft:stone',
          'minecraft:oak_slab[type=double]',
          'stone',
          'minecraft:furnace[facing=north,lit=false]',
        ],
        FULL,
      ),
    ]).toEqual([1, 0, 1, 1]);
  });
});

describe('a building of several pieces', () => {
  it('has no faces on the border two pieces share', () => {
    const two = solid([64, 32, 32]);
    const pieces = splitIntoPieces(two);
    expect(pieces).toHaveLength(2);
    const made = meshBuilding(pieces, FULL, COLOURS);
    expect(made.pieces.map((piece) => piece.offset)).toEqual([
      [0, 0, 0],
      [32, 0, 0],
    ]);
    expect(made.pieces.map((piece) => piece.size)).toEqual([
      [32, 32, 32],
      [32, 32, 32],
    ]);
    expect(made.pieces.map((piece) => piece.mesh.quads)).toEqual([5, 5]);
    expect(quadsOf(meshAt(made, 0)).some((quad) => quad.direction === 1)).toBe(false);
    expect(quadsOf(meshAt(made, 1)).some((quad) => quad.direction === 0)).toBe(false);
    expect(made.quads).toBe(10);
    expect(made.blocks).toBe(64 * 32 * 32);
    expect(made.bytes).toBe(10 * MESH_BYTES_PER_QUAD);
    // On its own each piece shows all six sides.
    const alone = pieces[0] as (typeof pieces)[number];
    expect(
      meshPiece(
        alone.blocks.blocks,
        alone.blocks.palette,
        paletteShapes(alone.blocks.palette, FULL),
        COLOURS,
        { size: alone.blocks.size },
      ).quads,
    ).toBe(6);
  });

  it('has no faces inside a solid block of eight pieces', () => {
    const made = meshBuilding(splitIntoPieces(solid([40, 40, 40])), FULL, COLOURS);
    expect(made.pieces).toHaveLength(8);
    expect(made.quads).toBe(8 * 3);
  });

  it('shows, over all its pieces, exactly the faces a slow count over the whole finds', () => {
    const names = ['minecraft:stone', 'minecraft:bricks', 'minecraft:oak_planks'];
    const whole = scatter([70, 37, 45], 0.55, 5, names);
    const filled = new Set<number>();
    const key = (x: number, y: number, z: number): number => (y * 64 + z) * 128 + x;
    for (let at = 0; at < whole.blocks.length; at += 4) {
      filled.add(
        key(
          whole.blocks[at] as number,
          whole.blocks[at + 1] as number,
          whole.blocks[at + 2] as number,
        ),
      );
    }
    const slow = facesTheSlowWay(
      whole.blocks,
      (x, y, z) => x >= 0 && y >= 0 && z >= 0 && filled.has(key(x, y, z)),
      () => '',
    );
    const pieces = splitIntoPieces(whole);
    expect(pieces.length).toBe(3 * 2 * 2);
    const made = meshBuilding(pieces, FULL, COLOURS);
    const fast = new Set<string>();
    for (const piece of made.pieces) {
      for (const face of facesOfMesh(piece.mesh).keys()) {
        const [direction, place] = face.split(':') as [string, string];
        const [x, y, z] = place.split(',').map(Number) as Vec3;
        fast.add(
          `${direction}:${x + piece.offset[0]},${y + piece.offset[1]},${z + piece.offset[2]}`,
        );
      }
    }
    expect(fast.size).toBe(slow.size);
    for (const face of slow.keys()) if (!fast.has(face)) expect(face).toBe('in the mesh');
    expect(made.blocks).toBe(whole.blocks.length / 4);
  });

  it('hands a piece the layers of its neighbours, wherever their boxes lie', () => {
    // Three boxes that are not on the grid of 32: one in the middle, one east of it shifted up,
    // one on top of it.
    const middle: MeshPieceInput = { offset: [10, 10, 10], blocks: solid([4, 4, 4]) };
    const east: MeshPieceInput = { offset: [14, 12, 10], blocks: solid([3, 5, 4]) };
    const top: MeshPieceInput = { offset: [9, 14, 9], blocks: solid([4, 2, 4]) };
    const slab: MeshPieceInput = {
      offset: [6, 10, 10],
      blocks: solid([4, 4, 4], 'minecraft:oak_slab[type=bottom]'),
    };
    const pieces = [middle, east, top, slab];
    const borders = pieceBorders(pieces, 0, FULL);
    // East: the upper two layers of y, every z. Counted by y * sizeZ + z.
    expect([...(borders.east as Uint8Array)]).toEqual([
      0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1,
    ]);
    // Up: x 10 to 12 and z 10 to 12 of the piece. Counted by z * sizeX + x.
    expect([...(borders.up as Uint8Array)]).toEqual([
      1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0,
    ]);
    // Slabs are no cubes, and nothing lies on the other sides.
    expect(Object.keys(borders).sort()).toEqual(['east', 'up']);
    expect(pieceBorders(pieces, 9, FULL)).toEqual({});

    const made = meshBuilding(pieces, FULL, COLOURS);
    const alone = meshPiece(
      middle.blocks.blocks,
      middle.blocks.palette,
      paletteShapes(middle.blocks.palette, FULL),
      COLOURS,
      { size: middle.blocks.size, borders },
    );
    expect(sameMesh(meshAt(made, 0), alone)).toBe(true);
    const faces = facesOfMesh(alone);
    expect([...faces.keys()].filter((face) => face.startsWith('1:'))).toHaveLength(8);
    expect([...faces.keys()].filter((face) => face.startsWith('3:'))).toHaveLength(7);
    expect([...faces.keys()].filter((face) => face.startsWith('0:'))).toHaveLength(16);
  });

  it('treats a box at a border as it treats one inside: no face flat against the next piece', () => {
    const pane = 'minecraft:glass_pane[east=true,north=false,south=false,west=true]';
    const whole = copyOf(
      [64, 1, 1],
      [
        [30, 0, 0, pane],
        [31, 0, 0, pane],
        [32, 0, 0, 'minecraft:stone'],
        [33, 0, 0, 'minecraft:oak_slab[type=bottom]'],
      ],
    );
    const made = meshBuilding(splitIntoPieces(whole), FULL, COLOURS);
    // The two panes are one box without its east end; the stone keeps all its faces but the
    // slab lost the one towards the stone.
    expect(made.pieces.map((piece) => piece.mesh.quads)).toEqual([5, 6 + 5]);
    expect(quadsOf(meshAt(made, 0)).some((quad) => quad.direction === 1)).toBe(false);
  });

  it('meshes one piece again as the whole building meshed it', () => {
    const whole = scatter([50, 40, 70], 0.4, 9, MIXED);
    const pieces = splitIntoPieces(whole);
    const made = meshBuilding(pieces, FULL, COLOURS);
    expect(made.pieces).toHaveLength(pieces.length);
    pieces.forEach((piece, index) => {
      const again = meshBuildingPiece(pieces, index, FULL, COLOURS);
      expect(again?.offset).toEqual(piece.offset);
      expect(again?.size).toEqual(piece.blocks.size);
      expect(sameMesh(meshOf(again), meshAt(made, index))).toBe(true);
    });
    expect(meshBuildingPiece(pieces, pieces.length, FULL, COLOURS)).toBeUndefined();
    // After an edit only the piece's own buffers change, unless the edit is at its border.
    const edited = pieces.map((piece, index) =>
      index === 0
        ? {
            ...piece,
            blocks: copyOf(piece.blocks.size, [[16, 16, 16, 'minecraft:stone']]),
          }
        : piece,
    );
    const after = meshBuilding(edited, FULL, COLOURS);
    expect(after.pieces[0]?.mesh.quads).toBe(6);
    expect(sameMesh(meshAt(after, 5), meshAt(made, 5))).toBe(true);
  });

  it('gives the same bytes for the same building, and buffers to hand over', () => {
    const pieces = splitIntoPieces(scatter([40, 40, 40], 0.5, 11, MIXED));
    const first = meshBuilding(pieces, FULL, COLOURS);
    meshBuilding(splitIntoPieces(solid([33, 3, 3])), FULL, undefined);
    const second = meshBuilding(pieces, FULL, COLOURS);
    expect(first.quads).toBe(second.quads);
    expect(first.bytes).toBe(second.bytes);
    first.pieces.forEach((piece, index) => {
      expect(sameMesh(piece.mesh, meshAt(second, index))).toBe(true);
    });
    const buffers = meshBuffers(first);
    expect(buffers).toHaveLength(first.pieces.length * 3);
    expect(new Set(buffers).size).toBe(buffers.length);
    expect(buffers.reduce((sum, buffer) => sum + buffer.byteLength, 0)).toBe(first.bytes);
    expect(first.bytes).toBe(first.quads * MESH_BYTES_PER_QUAD);
    const one = meshAt(first, 0);
    expect(meshBuffers(one)).toHaveLength(3);
    expect(meshBytes(one)).toBe(one.quads * MESH_BYTES_PER_QUAD);
    expect(meshBuffers(meshBuilding([], FULL, COLOURS))).toEqual([]);
  });
});

describe('the land of a world box', () => {
  it('is meshed as a building of the same blocks is, without splitting them first', () => {
    const land = scatter([70, 50, 45], 0.7, 21, [
      'minecraft:stone',
      'minecraft:dirt',
      'minecraft:grass_block',
      'minecraft:oak_fence[east=false,north=false,south=false,waterlogged=false,west=false]',
      'minecraft:water[level=0]',
      'minecraft:short_grass',
    ]);
    const ground = meshGround(land, FULL, COLOURS);
    const building = meshBuilding(splitIntoPieces(land), FULL, COLOURS);
    expect(ground.pieces).toHaveLength(building.pieces.length);
    expect(ground.pieces).toHaveLength(3 * 2 * 2);
    expect(ground.quads).toBe(building.quads);
    expect(ground.blocks).toBe(land.blocks.length / 4);
    ground.pieces.forEach((piece, index) => {
      const other = building.pieces[index];
      expect(piece.offset).toEqual(other?.offset);
      expect(piece.size).toEqual(other?.size);
      expect(sameMesh(piece.mesh, meshOf(other))).toBe(true);
    });
  });

  it('makes flat land a few quads, and nothing of a box with no block', () => {
    const list: [number, number, number, string][] = [];
    for (let z = 0; z < 80; z += 1) {
      for (let x = 0; x < 80; x += 1) {
        for (let y = 0; y < 4; y += 1) {
          list.push([x, y, z, y === 3 ? 'minecraft:grass_block' : 'minecraft:dirt']);
        }
      }
    }
    const flat = meshGround(copyOf([80, 4, 80], list), FULL, COLOURS);
    expect(flat.pieces).toHaveLength(9);
    // Top and bottom of every box, and the outer sides in one colour (dirt and grass sides agree).
    expect(flat.quads).toBe(9 * 2 + 12);
    const empty = meshGround(copyOf([100, 20, 100], []), FULL, COLOURS);
    expect(empty).toEqual({ pieces: [], blocks: 0, quads: 0, bytes: 0 });
  });
});

describe("the budgets of ADR 0145's amendment A8", () => {
  it('meshes the town of 500,000 blocks in at most 3 s and 160 MB of buffers', {
    timeout: 240_000,
  }, () => {
    const town = makeTown(500_000);
    expect(town.size).toEqual([510, 159, 504]);
    const pieces = splitIntoPieces(town);
    // Once to warm up, then the best of three: the machine is shared.
    let made = meshBuilding(pieces, FULL, COLOURS);
    let meshMs = Infinity;
    for (let run = 0; run < 3; run += 1) {
      const start = performance.now();
      made = meshBuilding(pieces, FULL, COLOURS);
      meshMs = Math.min(meshMs, performance.now() - start);
    }
    let start = performance.now();
    const ground = meshGround(town, FULL, COLOURS);
    const groundMs = performance.now() - start;
    start = performance.now();
    const grey = meshBuilding(pieces, FULL, undefined);
    const greyMs = performance.now() - start;
    const perPiece = made.pieces.map((piece) => piece.mesh.quads);
    const largest = perPiece.indexOf(Math.max(...perPiece));
    start = performance.now();
    const again = meshBuildingPiece(pieces, largest, FULL, COLOURS);
    const onePieceMs = performance.now() - start;
    expect(sameMesh(meshOf(again), meshAt(made, largest))).toBe(true);
    console.info(
      `B1119b town: ${JSON.stringify({
        blocks: made.blocks,
        pieces: made.pieces.length,
        quads: made.quads,
        quadsAPiece: { max: Math.max(...perPiece), mean: Math.round(made.quads / pieces.length) },
        megabytes: Math.round(made.bytes / 1e4) / 100,
        meshMs: Math.round(meshMs),
        onePieceAgainMs: Math.round(onePieceMs * 10) / 10,
        asGroundMs: Math.round(groundMs),
        inGreysMs: Math.round(greyMs),
        greyQuads: grey.quads,
      })}`,
    );
    expect(made.blocks).toBe(500_000);
    expect(made.pieces).toHaveLength(pieces.length);
    expect(meshMs).toBeLessThanOrEqual(3000);
    expect(made.bytes).toBeLessThanOrEqual(160 * 1024 * 1024);
    expect(made.bytes).toBe(made.quads * MESH_BYTES_PER_QUAD);
    expect(ground.quads).toBe(made.quads);
  });

  it('meshes a dense cube of 32 of random blocks in at most 150 ms', { timeout: 120_000 }, () => {
    // Every position a block: three in four a cube in one of 200 colours, the rest slabs,
    // stairs, walls, fences, panes, doors, trapdoors, carpets and small things in all their
    // states.
    const next = random(1119);
    const cubes: string[] = [];
    const colours: [string, { side: [number, number, number] }][] = [];
    for (let n = 0; n < 200; n += 1) {
      cubes.push(`test:cube_${n}`);
      colours.push([
        `test:cube_${n}`,
        { side: [Math.floor(next() * 256), Math.floor(next() * 256), Math.floor(next() * 256)] },
      ]);
    }
    const facings = ['north', 'east', 'south', 'west'];
    const shaped: string[] = ['minecraft:torch', 'minecraft:white_carpet', 'minecraft:chest'];
    for (const facing of facings) {
      for (const half of ['top', 'bottom']) {
        for (const shape of ['straight', 'outer_left', 'inner_right']) {
          shaped.push(`test:cube_1_stairs[facing=${facing},half=${half},shape=${shape}]`);
        }
        shaped.push(`test:cube_2_trapdoor[facing=${facing},half=${half},open=false]`);
        shaped.push(`test:cube_3_door[facing=${facing},half=${half},open=true]`);
      }
    }
    for (const type of ['top', 'bottom', 'double']) shaped.push(`test:cube_4_slab[type=${type}]`);
    for (let arms = 0; arms < 16; arms += 1) {
      const text = facings.map((side, n) => `${side}=${(arms >> n) & 1 ? 'true' : 'false'}`);
      shaped.push(`test:cube_5_fence[${text}]`, `test:cube_6_pane[${text}]`);
      shaped.push(
        `test:cube_7_wall[${facings.map((side, n) => `${side}=${(arms >> n) & 1 ? 'tall' : 'none'}`)}]`,
      );
    }
    const list: [number, number, number, string][] = [];
    for (let y = 0; y < 32; y += 1) {
      for (let z = 0; z < 32; z += 1) {
        for (let x = 0; x < 32; x += 1) {
          const from = next() < 0.75 ? cubes : shaped;
          list.push([x, y, z, from[Math.floor(next() * from.length)] as string]);
        }
      }
    }
    const dense = copyOf([32, 32, 32], list);
    const full = new Set(cubes);
    const table = blockColourTableOf(colours);
    const shapes = paletteShapes(dense.palette, full);
    const run = () => meshPiece(dense.blocks, dense.palette, shapes, table, { size: dense.size });
    let made = run();
    let meshMs = Infinity;
    for (let n = 0; n < 5; n += 1) {
      const start = performance.now();
      made = run();
      meshMs = Math.min(meshMs, performance.now() - start);
    }
    // All cubes in 200 colours, the outside only: nothing to merge to speak of.
    const allCubes = copyOf(
      [32, 32, 32],
      list.map(([x, y, z], n) => [x, y, z, cubes[n % cubes.length] as string]),
    );
    const start = performance.now();
    const shell = meshPiece(
      allCubes.blocks,
      allCubes.palette,
      allCubes.palette.map(() => 1),
      table,
    );
    const shellMs = performance.now() - start;
    console.info(
      `B1119b dense 32-cube: ${JSON.stringify({
        blocks: dense.blocks.length / 4,
        palette: dense.palette.length,
        quads: made.quads,
        megabytes: Math.round(meshBytes(made) / 1e4) / 100,
        meshMs: Math.round(meshMs * 10) / 10,
        allCubesQuads: shell.quads,
        allCubesMs: Math.round(shellMs * 10) / 10,
      })}`,
    );
    expect(dense.blocks.length / 4).toBe(PIECE_SIZE ** 3);
    expect(meshMs).toBeLessThanOrEqual(150);
    expect(shell.quads).toBeLessThanOrEqual(6 * 32 * 32);
    expect(shell.quads).toBeGreaterThan(5 * 32 * 32);
  });
});
