import { describe, expect, it } from 'vitest';
import { blockColourTableOf, checkLimits, sortBlocks, stateAt } from '../../src';
import {
  MODEL_BLOCK_CHOICES,
  modelBlockSet,
  readModel,
  textureFromPremultipliedBgra,
  voxelise,
} from '../../src/models';
import {
  BLOCKS,
  bands,
  box,
  countByBlock,
  glb,
  gltfOf,
  meshOf,
  objText,
  quad,
  soup,
  soupOf,
  sphere,
  stlBinary,
  stlText,
  TABLE,
} from './helpers';

const base = { colourTable: TABLE, blocks: BLOCKS };

function cube(): number[] {
  const shape = soup();
  box(shape, [-1, -1, -1], [1, 1, 1]);
  return shape.positions;
}

/** Whether a triangle touches the unit block at x, y, z (the separating axis test). */
function touches(t: ArrayLike<number>, x: number, y: number, z: number): boolean {
  const h = 0.5;
  const v: number[] = [];
  for (let k = 0; k < 9; k += 3) {
    v.push((t[k] as number) - x - h, (t[k + 1] as number) - y - h, (t[k + 2] as number) - z - h);
  }
  const [v0x, v0y, v0z, v1x, v1y, v1z, v2x, v2y, v2z] = v as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const edges = [
    [v1x - v0x, v1y - v0y, v1z - v0z],
    [v2x - v1x, v2y - v1y, v2z - v1z],
    [v0x - v2x, v0y - v2y, v0z - v2z],
  ] as const;
  const apart = (ax: number, ay: number, az: number): boolean => {
    const p0 = v0x * ax + v0y * ay + v0z * az;
    const p1 = v1x * ax + v1y * ay + v1z * az;
    const p2 = v2x * ax + v2y * ay + v2z * az;
    const r = h * (Math.abs(ax) + Math.abs(ay) + Math.abs(az));
    return Math.min(p0, p1, p2) > r || Math.max(p0, p1, p2) < -r;
  };
  for (const [ex, ey, ez] of edges) {
    if (apart(0, -ez, ey) || apart(ez, 0, -ex) || apart(-ey, ex, 0)) return false;
  }
  if (apart(1, 0, 0) || apart(0, 1, 0) || apart(0, 0, 1)) return false;
  const [e0, e1] = edges;
  return !apart(
    e0[1] * e1[2] - e0[2] * e1[1],
    e0[2] * e1[0] - e0[0] * e1[2],
    e0[0] * e1[1] - e0[1] * e1[0],
  );
}

describe('the surface', () => {
  it('makes a cube a shell two blocks thick, or solid', () => {
    const mesh = meshOf(cube());
    const hollow = voxelise(mesh, { ...base, size: 8 });
    expect(hollow.problems).toEqual([]);
    expect(hollow.blocks.size).toEqual([8, 8, 8]);
    expect(hollow.stats).toEqual({ triangles: 12, surface: 296, inside: 152, blocks: 448 });
    expect(hollow.blocks.blocks.length).toBe(448 * 4);
    // 8 cubed less the 4 cubed left empty in the middle.
    expect(stateAt(hollow.blocks, 1, 1, 1)).toBe('minecraft:test_grey');
    expect(stateAt(hollow.blocks, 2, 2, 2)).toBeUndefined();
    expect(hollow.blocks.palette).toEqual(['minecraft:test_grey']);
    expect(sortBlocks(hollow.blocks.blocks, hollow.blocks.size)).toBe(hollow.blocks.blocks);

    const solid = voxelise(mesh, { ...base, size: 8, fill: 'solid' });
    expect(solid.stats).toEqual({ triangles: 12, surface: 296, inside: 216, blocks: 512 });
  });

  it('gives a face lying between two blocks to the block behind it', () => {
    // A slab with a smaller box on it, every face on a whole block: no block too many.
    const shape = soup();
    box(shape, [0, 0, 0], [8, 4, 8]);
    box(shape, [2, 4, 2], [6, 8, 6]);
    const solid = voxelise(meshOf(shape.positions), { ...base, size: 8, fill: 'solid' });
    expect(solid.blocks.size).toEqual([8, 8, 8]);
    expect(solid.stats.blocks).toBe(8 * 4 * 8 + 4 * 4 * 4);
    expect(stateAt(solid.blocks, 1, 4, 1)).toBeUndefined();
    expect(stateAt(solid.blocks, 2, 7, 2)).toBeDefined();
    expect(stateAt(solid.blocks, 6, 5, 3)).toBeUndefined();
  });

  it('makes a sphere round, the same on every side', () => {
    const mesh = meshOf(soupOf(sphere(2000)));
    const solid = voxelise(mesh, { ...base, size: 16, fill: 'solid' });
    expect(solid.blocks.size).toEqual([16, 16, 16]);
    const volume = (4 / 3) * Math.PI * 8 ** 3;
    // The surface's blocks stand a little proud of the ball.
    expect(solid.stats.blocks).toBeGreaterThan(volume);
    expect(solid.stats.blocks).toBeLessThan(volume * 1.35);
    expect(solid.stats).toEqual({ triangles: 1984, surface: 1160, inside: 1568, blocks: 2728 });
    const hollow = voxelise(mesh, { ...base, size: 16 });
    expect(hollow.stats).toEqual({ triangles: 1984, surface: 1160, inside: 480, blocks: 1640 });
    // Mirror images across the middle on x and on z.
    for (let at = 0; at < solid.blocks.blocks.length; at += 4) {
      const [x, y, z] = solid.blocks.blocks.subarray(at, at + 3) as unknown as [
        number,
        number,
        number,
      ];
      expect(stateAt(solid.blocks, 15 - x, y, z)).toBeDefined();
      expect(stateAt(solid.blocks, x, y, 15 - z)).toBeDefined();
    }
  });

  it('visits exactly the blocks each triangle touches', () => {
    let seed = 12345;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let round = 0; round < 40; round += 1) {
      const positions = Array.from({ length: 9 }, () => random() * 10 - 5);
      const result = voxelise(meshOf(positions), { ...base, size: 24 });
      const [dx, dy, dz] = result.blocks.size;
      // The triangle as the voxeliser places it: its box at the origin, its longest side 24.
      const min = [0, 1, 2].map((k) =>
        Math.min(positions[k] as number, positions[k + 3] as number, positions[k + 6] as number),
      );
      const max = [0, 1, 2].map((k) =>
        Math.max(positions[k] as number, positions[k + 3] as number, positions[k + 6] as number),
      );
      const scale = 24 / Math.max(...max.map((value, k) => value - (min[k] as number)));
      const placed = positions.map((value, i) => (value - (min[i % 3] as number)) * scale);
      let expected = 0;
      for (let y = 0; y < dy; y += 1) {
        for (let z = 0; z < dz; z += 1) {
          for (let x = 0; x < dx; x += 1) {
            if (!touches(placed, x, y, z)) continue;
            expected += 1;
            expect(
              stateAt(result.blocks, x, y, z),
              `round ${round} at ${x} ${y} ${z}`,
            ).toBeDefined();
          }
        }
      }
      expect(result.stats.surface, `round ${round}`).toBe(expected);
    }
  });

  it('fills exactly what cannot be reached from outside, also round corners', () => {
    // Boxes at odd places: two closed, five with one face open each way, and one to wind through.
    const shape = soup();
    const openBox = (lo: number[], hi: number[], open: number): void => {
      const one = soup();
      box(one, lo as never, hi as never);
      if (open >= 0) one.positions.splice(open * 18, 18);
      shape.positions.push(...one.positions);
    };
    openBox([0.3, 0.2, 0.4], [5.6, 5.7, 5.5], -1);
    openBox([7.3, 0.2, 0.4], [12.6, 5.7, 5.5], 0);
    openBox([14.3, 0.2, 0.4], [19.6, 5.7, 5.5], 1);
    openBox([0.3, 7.2, 0.4], [5.6, 12.7, 5.5], 2);
    openBox([7.3, 7.2, 0.4], [12.6, 12.7, 5.5], 3);
    openBox([14.3, 7.2, 0.4], [19.6, 12.7, 5.5], 4);
    // Open below, with three shelves to go round: in from under, along, up at the far end, back.
    openBox([0.3, 0.2, 8.4], [11.6, 11.7, 19.5], 3);
    quad(shape, [3.3, 3.4, 8.4], [3.3, 3.4, 19.5], [11.6, 3.4, 19.5], [11.6, 3.4, 8.4]);
    quad(shape, [0.3, 6.4, 8.4], [0.3, 6.4, 19.5], [8.4, 6.4, 19.5], [8.4, 6.4, 8.4]);
    quad(shape, [3.3, 9.4, 8.4], [3.3, 9.4, 19.5], [11.6, 9.4, 19.5], [11.6, 9.4, 8.4]);
    openBox([12.3, 14.2, 8.4], [19.9, 19.9, 19.9], -1);
    const positions = shape.positions;
    const count = positions.length / 9;
    const hollow = voxelise(meshOf(positions), { ...base, size: 20 });
    const solid = voxelise(meshOf(positions), { ...base, size: 20, fill: 'solid' });
    const [dx, dy, dz] = solid.blocks.size;
    const min = [0, 1, 2].map((k) => Math.min(...positions.filter((_, i) => i % 3 === k)));
    const max = [0, 1, 2].map((k) => Math.max(...positions.filter((_, i) => i % 3 === k)));
    const scale = 20 / Math.max(...max.map((value, k) => value - (min[k] as number)));
    const placed = positions.map((value, i) => (value - (min[i % 3] as number)) * scale);
    // By brute force: the surface, then outside from the faces, a block at a time.
    const at = (x: number, y: number, z: number): number => (y * dz + z) * dx + x;
    const grid = new Uint8Array(dx * dy * dz);
    for (let y = 0; y < dy; y += 1) {
      for (let z = 0; z < dz; z += 1) {
        for (let x = 0; x < dx; x += 1) {
          for (let t = 0; t < count; t += 1) {
            if (touches(placed.slice(t * 9, t * 9 + 9), x, y, z)) {
              grid[at(x, y, z)] = 1;
              break;
            }
          }
        }
      }
    }
    const stack: [number, number, number][] = [];
    const reach = (x: number, y: number, z: number): void => {
      if (x < 0 || y < 0 || z < 0 || x >= dx || y >= dy || z >= dz) return;
      if (grid[at(x, y, z)] !== 0) return;
      grid[at(x, y, z)] = 2;
      stack.push([x, y, z]);
    };
    for (let y = 0; y < dy; y += 1) {
      for (let z = 0; z < dz; z += 1) {
        for (let x = 0; x < dx; x += 1) {
          if (x === 0 || y === 0 || z === 0 || x === dx - 1 || y === dy - 1 || z === dz - 1) {
            reach(x, y, z);
          }
        }
      }
    }
    while (stack.length > 0) {
      const [x, y, z] = stack.pop() as [number, number, number];
      reach(x - 1, y, z);
      reach(x + 1, y, z);
      reach(x, y - 1, z);
      reach(x, y + 1, z);
      reach(x, y, z - 1);
      reach(x, y, z + 1);
    }
    let surface = 0;
    let inside = 0;
    let shell = 0;
    for (let y = 0; y < dy; y += 1) {
      for (let z = 0; z < dz; z += 1) {
        for (let x = 0; x < dx; x += 1) {
          const cell = grid[at(x, y, z)];
          const where = `${x} ${y} ${z}`;
          expect(stateAt(solid.blocks, x, y, z) !== undefined, where).toBe(cell !== 2);
          if (cell === 1) surface += 1;
          if (cell !== 0) continue;
          inside += 1;
          const beside = [
            [x - 1, y, z],
            [x + 1, y, z],
            [x, y - 1, z],
            [x, y + 1, z],
            [x, y, z - 1],
            [x, y, z + 1],
          ].some(([i, j, k]) => grid[at(i as number, j as number, k as number)] === 1);
          if (beside) shell += 1;
          expect(stateAt(hollow.blocks, x, y, z) !== undefined, where).toBe(beside);
        }
      }
    }
    expect(inside).toBeGreaterThan(100);
    expect(solid.stats).toMatchObject({ surface, inside, blocks: surface + inside });
    expect(hollow.stats).toMatchObject({ surface, inside: shell });
  });

  it('turns the model the right way up', () => {
    const shape = soup();
    box(shape, [0, 0, 0], [2, 4, 8]);
    const mesh = meshOf(shape.positions);
    expect(voxelise(mesh, { ...base, size: 8 }).blocks.size).toEqual([2, 4, 8]);
    expect(voxelise(mesh, { ...base, size: 8, up: 'z' }).blocks.size).toEqual([2, 8, 4]);
    expect(voxelise(mesh, { ...base, size: 8, up: '-z' }).blocks.size).toEqual([2, 8, 4]);
    expect(voxelise(mesh, { ...base, size: 8, up: 'x' }).blocks.size).toEqual([4, 2, 8]);
    expect(voxelise(mesh, { ...base, size: 8, up: '-y' }).blocks.size).toEqual([2, 4, 8]);
    // Z up: what was high on z is high on y, and the model is not mirrored.
    const marked = soup();
    box(marked, [0, 0, 0], [8, 8, 8]);
    box(marked, [6, 0, 8], [8, 2, 10]);
    const up = voxelise(meshOf(marked.positions), { ...base, size: 10, up: 'z', fill: 'solid' });
    expect(up.blocks.size).toEqual([8, 10, 8]);
    // The model's (x 6 to 8, y 0 to 2, z 8 to 10) is the building's (x 6 to 8, y 8 to 10, z 6 to 8).
    expect(stateAt(up.blocks, 7, 9, 7)).toBeDefined();
    expect(stateAt(up.blocks, 7, 9, 0)).toBeUndefined();
    expect(stateAt(up.blocks, 0, 9, 7)).toBeUndefined();
  });

  it('keeps the size between 8 and 256 and 32 by default', () => {
    const mesh = meshOf(cube());
    expect(voxelise(mesh, base).blocks.size).toEqual([32, 32, 32]);
    expect(voxelise(mesh, { ...base, size: 2 }).blocks.size).toEqual([8, 8, 8]);
    expect(voxelise(mesh, { ...base, size: 12.4 }).blocks.size).toEqual([12, 12, 12]);
  });

  it('stops one block past the limit of a copy', () => {
    const solid = voxelise(meshOf(cube()), { ...base, size: 128, fill: 'solid' });
    expect(solid.stats.blocks).toBe(128 ** 3);
    expect(solid.blocks.blocks.length).toBe(500_001 * 4);
    expect(checkLimits(solid.blocks).map((refusal) => refusal.limit)).toContain('blocks');
  });

  it('refuses a model with no surface, and a choice of no blocks', () => {
    const flat = voxelise(meshOf([1, 1, 1, 1, 1, 1, 1, 1, 1]), base);
    expect(flat.problems.map((problem) => problem.code)).toEqual(['buildings.model-empty']);
    expect(flat.blocks.blocks.length).toBe(0);
    const none = voxelise(meshOf(cube()), { colourTable: TABLE, blocks: [] });
    expect(none.problems.map((problem) => problem.code)).toEqual(['buildings.model-no-blocks']);
    const broken = voxelise(meshOf([...cube(), Number.NaN, 0, 0, 1, 1, 1, 2, 2, 2]), {
      ...base,
      size: 8,
    });
    expect(broken.stats.triangles).toBe(12);
    expect(broken.stats.blocks).toBe(448);
  });

  it('uses the first block by name when no colour is known', () => {
    const result = voxelise(meshOf(cube()), {
      colourTable: blockColourTableOf([]),
      blocks: ['minecraft:b', 'minecraft:a'],
      size: 8,
    });
    expect(result.problems.map((problem) => problem.code)).toEqual(['buildings.model-no-colours']);
    expect(result.blocks.palette).toEqual(['minecraft:a']);
  });
});

/** A house: tan walls under a brown gable roof, its picture brown above and tan below. */
function house(): ReturnType<typeof soup> {
  const shape = soup();
  const wall = [0.5, 0.75] as const;
  const roof = [0.5, 0.25] as const;
  box(shape, [0, 0, 0], [8, 4, 6], wall);
  const t = [roof, roof, roof, roof] as const;
  // Two roof slopes meeting at a ridge along x, and the two gable ends in the wall's colour.
  const quadOf = (a: number[], b: number[], c: number[], d: number[], uv = t): void => {
    shape.positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    shape.uvs.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]);
  };
  quadOf([0, 4, 6], [8, 4, 6], [8, 7, 3], [0, 7, 3]);
  quadOf([8, 4, 0], [0, 4, 0], [0, 7, 3], [8, 7, 3]);
  shape.positions.push(8, 4, 6, 8, 4, 0, 8, 7, 3, 0, 4, 0, 0, 4, 6, 0, 7, 3);
  shape.uvs.push(...wall, ...wall, ...wall, ...wall, ...wall, ...wall);
  return shape;
}

const HOUSE_PICTURE = bands(4, [
  [110, 70, 40, 255],
  [110, 70, 40, 255],
  [216, 200, 150, 255],
  [216, 200, 150, 255],
]);

describe('colours', () => {
  it('gives a textured house tan walls and a brown roof, from OBJ and from GLB alike', () => {
    const shape = house();
    const mtl = new TextEncoder().encode(
      'newmtl house\nKd 0.8 0.8 0.8\nmap_Kd -clamp on house.png\n',
    );
    const obj = readModel(
      'house.obj',
      objText(shape, { mtllib: 'house.mtl', material: 'house', uvs: true }),
      {
        files: (name) => (name === 'house.mtl' ? mtl : undefined),
      },
    );
    expect(obj.problems).toEqual([]);
    expect(obj.mesh?.images).toEqual([{ name: 'house.png', uri: 'house.png' }]);
    expect(obj.mesh?.materials[1]?.wrapS).toBe('clamp');

    const made = gltfOf(Float32Array.from(shape.positions), {
      uvs: Float32Array.from(shape.uvs),
      material: { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
      more: { textures: [{ source: 0 }], images: [{ uri: 'house.png' }] },
    });
    const gltf = readModel('house.glb', glb(made.json, made.bin));
    expect(gltf.problems).toEqual([]);
    expect(gltf.mesh?.images).toEqual([{ name: 'house.png', uri: 'house.png' }]);

    const results = [obj, gltf].map((read) =>
      voxelise(read.mesh as NonNullable<typeof read.mesh>, {
        ...base,
        size: 8,
        textures: [HOUSE_PICTURE],
      }),
    );
    const [first, second] = results as [(typeof results)[number], (typeof results)[number]];
    expect(first.blocks.size).toEqual([8, 7, 6]);
    expect(first.stats).toEqual({ triangles: 18, surface: 204, inside: 84, blocks: 288 });
    expect(countByBlock(first.blocks)).toEqual({
      'minecraft:test_brown': 58,
      'minecraft:test_tan': 230,
    });
    // A wall, the ridge, and the gable end under the roof's edge.
    expect(stateAt(first.blocks, 3, 1, 0)).toBe('minecraft:test_tan');
    expect(stateAt(first.blocks, 3, 6, 3)).toBe('minecraft:test_brown');
    expect(stateAt(first.blocks, 3, 4, 5)).toBe('minecraft:test_brown');
    expect(second.blocks.palette).toEqual(first.blocks.palette);
    expect([...second.blocks.blocks]).toEqual([...first.blocks.blocks]);
  });

  it('takes the material colour without a picture, and multiplies a picture by it', () => {
    const shape = soup();
    box(shape, [0, 0, 0], [1, 1, 1], [0.5, 0.5]);
    const made = gltfOf(Float32Array.from(shape.positions), {
      material: { pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } },
    });
    const red = readModel('red.glb', glb(made.json, made.bin));
    expect(voxelise(red.mesh as never, { ...base, size: 8 }).blocks.palette).toEqual([
      'minecraft:test_red',
    ]);
    const tinted = gltfOf(Float32Array.from(shape.positions), {
      uvs: Float32Array.from(shape.uvs),
      material: {
        pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1], baseColorTexture: { index: 0 } },
      },
      more: { textures: [{ source: 0 }], images: [{ uri: 'white.png' }] },
    });
    const blue = readModel('blue.glb', glb(tinted.json, tinted.bin));
    const white = bands(2, [[255, 255, 255, 255]]);
    expect(
      voxelise(blue.mesh as never, { ...base, size: 8, textures: [white] }).blocks.palette,
    ).toEqual(['minecraft:test_blue']);
    // A picture that could not be decoded: the material's colour alone.
    expect(voxelise(blue.mesh as never, { ...base, size: 8 }).blocks.palette).toEqual([
      'minecraft:test_blue',
    ]);
  });

  it('passes over see-through texels: the neighbours colour, or the material when it has one', () => {
    // A box whose top face lies on a see-through part of the picture.
    const shape = soup();
    box(shape, [0, 0, 0], [8, 8, 8], [0.5, 0.75]);
    // The top face is the third of the box's faces: move its corners to the see-through band.
    for (let i = 12 * 2; i < 18 * 2; i += 2) shape.uvs[i + 1] = 0.25;
    const picture = bands(2, [
      [0, 0, 0, 0],
      [200, 30, 30, 255],
    ]);
    const plain = gltfOf(Float32Array.from(shape.positions), {
      uvs: Float32Array.from(shape.uvs),
      material: { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
      more: { textures: [{ source: 0 }], images: [{ uri: 'p.png' }] },
    });
    const read = readModel('box.glb', glb(plain.json, plain.bin));
    const result = voxelise(read.mesh as never, { ...base, size: 8, textures: [picture] });
    expect(result.stats.blocks).toBe(448);
    expect(result.blocks.palette).toEqual(['minecraft:test_red']);

    const own = gltfOf(Float32Array.from(shape.positions), {
      uvs: Float32Array.from(shape.uvs),
      material: {
        pbrMetallicRoughness: { baseColorFactor: [0, 0, 1, 1], baseColorTexture: { index: 0 } },
      },
      more: { textures: [{ source: 0 }], images: [{ uri: 'p.png' }] },
    });
    const tinted = voxelise(readModel('box.glb', glb(own.json, own.bin)).mesh as never, {
      ...base,
      size: 8,
      textures: [
        bands(2, [
          [0, 0, 0, 0],
          [255, 255, 255, 255],
        ]),
      ],
    });
    // The middle of the top takes the material's blue; nothing is left without a colour.
    expect(stateAt(tinted.blocks, 4, 7, 4)).toBe('minecraft:test_blue');
    expect(tinted.stats.blocks).toBe(448);
  });

  it('undoes premultiplied BGRA', () => {
    // The B1113 spike's probe: (200, 100, 50) at alpha 128 comes back as (100, 50, 25, 128).
    const texture = textureFromPremultipliedBgra(
      [25, 50, 100, 128, 0, 0, 0, 0, 30, 20, 10, 255],
      3,
      1,
    );
    const [red, green, blue, alpha] = texture.pixels;
    expect(Math.abs((red as number) - 200)).toBeLessThanOrEqual(1);
    expect(Math.abs((green as number) - 100)).toBeLessThanOrEqual(1);
    expect(Math.abs((blue as number) - 50)).toBeLessThanOrEqual(1);
    expect(alpha).toBe(128);
    expect([...texture.pixels.subarray(4, 12)]).toEqual([0, 0, 0, 0, 10, 20, 30, 255]);
  });

  it('picks the named sets out of the building blocks', () => {
    const facts = {
      blocks: [
        'minecraft:oak_planks',
        'minecraft:red_concrete',
        'minecraft:red_glazed_terracotta',
        'minecraft:red_terracotta',
        'minecraft:red_wool',
        'minecraft:terracotta',
      ],
    };
    expect(MODEL_BLOCK_CHOICES).toEqual(['building_blocks', 'wool_and_concrete', 'terracotta']);
    expect(modelBlockSet('building_blocks', facts)).toEqual(facts.blocks);
    expect(modelBlockSet(undefined, facts)).toEqual(facts.blocks);
    expect(modelBlockSet('wool_and_concrete', facts)).toEqual([
      'minecraft:red_concrete',
      'minecraft:red_wool',
    ]);
    expect(modelBlockSet('terracotta', facts)).toEqual([
      'minecraft:red_terracotta',
      'minecraft:terracotta',
    ]);
    expect(modelBlockSet(['minecraft:a', 'minecraft:a'], facts)).toEqual(['minecraft:a']);
  });
});

describe('the same cube from every format', () => {
  it('is the same blocks', () => {
    const positions = cube();
    const shape = { positions, uvs: [] };
    const made = gltfOf(Float32Array.from(positions));
    const files: [string, Uint8Array][] = [
      ['cube.stl', stlBinary(positions)],
      ['cube-text.stl', stlText(positions)],
      ['cube.obj', objText(shape)],
      ['cube.glb', glb(made.json, made.bin)],
    ];
    for (const [name, bytes] of files) {
      const read = readModel(name, bytes);
      expect(read.problems, name).toEqual([]);
      expect(read.mesh?.triangles, name).toBe(12);
      const result = voxelise(read.mesh as never, { ...base, size: 8 });
      expect(result.stats.blocks, name).toBe(448);
    }
  });
});
