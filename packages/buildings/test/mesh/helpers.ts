/**
 * Test helpers of the mesher: a mesh read back as rectangles, and the faces a box of cubes must
 * show, counted the slow way.
 */
import { expect } from 'vitest';
import type { Vec3 } from '../../src';
import { MESH_SHADES, MESH_UNITS, type PieceMesh } from '../../src/mesh';

/** One quad of a mesh, read back. */
export interface Quad {
  /** The direction it looks in: 0 west, 1 east, 2 down, 3 up, 4 north, 5 south. */
  direction: number;
  /** Its lowest and highest corner, in sixteenths of a block. */
  min: Vec3;
  max: Vec3;
  colour: [number, number, number];
}

/**
 * Reads a mesh back as rectangles, checking on the way that the buffers have the promised form:
 * four corners a quad in one plane, the plain index pattern, one colour a quad with 255 behind
 * it, and the corners going round counter-clockwise seen from outside.
 */
export function quadsOf(mesh: PieceMesh): Quad[] {
  expect(mesh.positions.length).toBe(mesh.quads * 12);
  expect(mesh.colours.length).toBe(mesh.quads * 16);
  expect(mesh.indices.length).toBe(mesh.quads * 6);
  // Plain checks, not an `expect` a corner: a mesh may have hundreds of thousands of quads.
  const fail = (quad: number, what: string): never => {
    throw new Error(`Quad ${quad}: ${what}.`);
  };
  const quads: Quad[] = [];
  const corners: Vec3[] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let q = 0; q < mesh.quads; q += 1) {
    INDEX_PATTERN.forEach((corner, n) => {
      if (mesh.indices[q * 6 + n] !== q * 4 + corner) fail(q, 'its indices are not the pattern');
    });
    for (let corner = 0; corner < 4; corner += 1) {
      const at = (q * 4 + corner) * 3;
      const one = corners[corner] as Vec3;
      one[0] = mesh.positions[at] as number;
      one[1] = mesh.positions[at + 1] as number;
      one[2] = mesh.positions[at + 2] as number;
      const c = (q * 4 + corner) * 4;
      if (
        mesh.colours[c] !== mesh.colours[q * 16] ||
        mesh.colours[c + 1] !== mesh.colours[q * 16 + 1] ||
        mesh.colours[c + 2] !== mesh.colours[q * 16 + 2] ||
        mesh.colours[c + 3] !== 255
      ) {
        fail(q, 'its corners are not one colour with 255 behind it');
      }
    }
    const [a, b, c, d] = corners as [Vec3, Vec3, Vec3, Vec3];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as Vec3;
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as Vec3;
    const normal = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const axis = normal.findIndex((part) => part !== 0);
    if (normal.filter((part) => part !== 0).length !== 1) fail(q, 'it does not face along an axis');
    const min = [0, 1, 2].map((n) => Math.min(a[n] as number, c[n] as number)) as Vec3;
    const max = [0, 1, 2].map((n) => Math.max(a[n] as number, c[n] as number)) as Vec3;
    // A rectangle: the second and fourth corner are its other two corners.
    for (const corner of [b, d]) {
      for (let n = 0; n < 3; n += 1) {
        if (corner[n] !== min[n] && corner[n] !== max[n]) fail(q, 'it is not a rectangle');
      }
    }
    if (a[axis] !== c[axis] || b[axis] !== a[axis] || d[axis] !== a[axis]) {
      fail(q, 'its corners are not in one plane');
    }
    if (b[0] === d[0] && b[1] === d[1] && b[2] === d[2]) fail(q, 'two corners are the same');
    if (min.some((value, n) => n !== axis && value === max[n])) fail(q, 'it has no area');
    quads.push({
      direction: axis * 2 + ((normal[axis] as number) > 0 ? 1 : 0),
      min,
      max,
      colour: [
        mesh.colours[q * 16] as number,
        mesh.colours[q * 16 + 1] as number,
        mesh.colours[q * 16 + 2] as number,
      ],
    });
  }
  return quads;
}

const INDEX_PATTERN = [0, 1, 2, 0, 2, 3];

/** The area of a quad, in block faces. */
export function areaOf(quad: Quad): number {
  let area = 1;
  for (let n = 0; n < 3; n += 1) {
    if (n !== quad.direction >> 1) {
      area *= ((quad.max[n] as number) - (quad.min[n] as number)) / MESH_UNITS;
    }
  }
  return area;
}

/** A colour times a direction's shade, as the mesher rounds it. */
export function shaded(
  colour: readonly [number, number, number],
  direction: number,
): [number, number, number] {
  const shade = MESH_SHADES[direction] as number;
  return [
    Math.round(colour[0] * shade),
    Math.round(colour[1] * shade),
    Math.round(colour[2] * shade),
  ];
}

const STEP: readonly Vec3[] = [
  [-1, 0, 0],
  [1, 0, 0],
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
];

/**
 * The faces a box of cubes must show, the slow way: for every cube and direction with no cube
 * beside it, a key `direction:x,y,z` and the face's colour as text.
 *
 * @param blocks - Four ints a block.
 * @param cubeAt - Whether a position (inside the box or just outside it) holds a cube.
 * @param colourOf - A palette entry's colour for a direction, as text.
 */
export function facesTheSlowWay(
  blocks: Int32Array,
  cubeAt: (x: number, y: number, z: number) => boolean,
  colourOf: (entry: number, direction: number) => string,
): Map<string, string> {
  const faces = new Map<string, string>();
  for (let at = 0; at + 3 < blocks.length; at += 4) {
    const x = blocks[at] as number;
    const y = blocks[at + 1] as number;
    const z = blocks[at + 2] as number;
    if (!cubeAt(x, y, z)) continue;
    for (let direction = 0; direction < 6; direction += 1) {
      const step = STEP[direction] as Vec3;
      if (cubeAt(x + step[0], y + step[1], z + step[2])) continue;
      faces.set(`${direction}:${x},${y},${z}`, colourOf(blocks[at + 3] as number, direction));
    }
  }
  return faces;
}

/**
 * The same faces from a mesh of cubes: every quad cut back into the block faces it covers. Fails
 * when two quads cover the same face.
 */
export function facesOfMesh(mesh: PieceMesh): Map<string, string> {
  const faces = new Map<string, string>();
  for (const quad of quadsOf(mesh)) {
    const axis = quad.direction >> 1;
    const positive = (quad.direction & 1) === 1;
    const low = quad.min.map((value) => value / MESH_UNITS) as Vec3;
    const high = quad.max.map((value) => value / MESH_UNITS) as Vec3;
    if ([...low, ...high].some((value) => !Number.isInteger(value))) {
      throw new Error(`A quad of cubes is not on whole blocks: ${quad.min} to ${quad.max}.`);
    }
    // The cube a face belongs to is behind it.
    low[axis] = (low[axis] as number) - (positive ? 1 : 0);
    high[axis] = (low[axis] as number) + 1;
    const colour = quad.colour.join(',');
    for (let x = low[0]; x < high[0]; x += 1) {
      for (let y = low[1]; y < high[1]; y += 1) {
        for (let z = low[2]; z < high[2]; z += 1) {
          const key = `${quad.direction}:${x},${y},${z}`;
          if (faces.has(key)) throw new Error(`Two quads cover the face ${key}.`);
          faces.set(key, colour);
        }
      }
    }
  }
  return faces;
}

/** Whether two meshes are the same, byte for byte. */
export function sameMesh(a: PieceMesh, b: PieceMesh): boolean {
  if (a.quads !== b.quads) return false;
  for (const key of ['positions', 'colours', 'indices'] as const) {
    const x = a[key];
    const y = b[key];
    if (x.length !== y.length) return false;
    for (let at = 0; at < x.length; at += 1) if (x[at] !== y[at]) return false;
  }
  return true;
}
