/**
 * Test helpers for the voxeliser: shapes made by the tests, writers for each model format, and a
 * made-up colour table.
 */
import { type BlockColourTable, blockColourTableOf } from '../../src';
import type { ModelMesh } from '../../src/models';

/** Triangles as nine floats each, with an optional u, v a corner. */
export interface Soup {
  positions: number[];
  uvs: number[];
}

export function soup(): Soup {
  return { positions: [], uvs: [] };
}

type P = readonly [number, number, number];
type UV = readonly [number, number];

/** A four-cornered face, anticlockwise seen from outside, as two triangles. */
export function quad(into: Soup, a: P, b: P, c: P, d: P, uv?: readonly [UV, UV, UV, UV]): void {
  into.positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  const t = uv ?? [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  into.uvs.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]);
}

/** A box from `lo` to `hi`, every face looking out; each face one spot `uv` of the picture. */
export function box(into: Soup, lo: P, hi: P, uv: UV = [0, 0]): void {
  const [x0, y0, z0] = lo;
  const [x1, y1, z1] = hi;
  const t = [uv, uv, uv, uv] as const;
  quad(into, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], t);
  quad(into, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], t);
  quad(into, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], t);
  quad(into, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], t);
  quad(into, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], t);
  quad(into, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], t);
}

/** A sphere of radius 1 as rings and segments: positions and corner numbers. */
export function sphere(triangles: number): { positions: Float32Array; indices: Uint32Array } {
  const rings = Math.max(4, Math.round(Math.sqrt(triangles / 2)));
  const segments = Math.max(4, Math.round(triangles / (2 * rings)));
  const positions = new Float32Array((rings + 1) * (segments + 1) * 3);
  let p = 0;
  for (let r = 0; r <= rings; r += 1) {
    const phi = (Math.PI * r) / rings;
    for (let s = 0; s <= segments; s += 1) {
      const theta = (2 * Math.PI * s) / segments;
      positions[p++] = Math.sin(phi) * Math.cos(theta);
      positions[p++] = Math.cos(phi);
      positions[p++] = Math.sin(phi) * Math.sin(theta);
    }
  }
  const indices = new Uint32Array(rings * segments * 6);
  let i = 0;
  for (let r = 0; r < rings; r += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = r * (segments + 1) + s;
      const b = a + segments + 1;
      indices.set([a, a + 1, b, a + 1, b + 1, b], i);
      i += 6;
    }
  }
  return { positions, indices };
}

export function soupOf(mesh: { positions: Float32Array; indices: Uint32Array }): Float32Array {
  const out = new Float32Array(mesh.indices.length * 3);
  for (let i = 0; i < mesh.indices.length; i += 1) {
    const v = (mesh.indices[i] as number) * 3;
    out[i * 3] = mesh.positions[v] as number;
    out[i * 3 + 1] = mesh.positions[v + 1] as number;
    out[i * 3 + 2] = mesh.positions[v + 2] as number;
  }
  return out;
}

/** A mesh straight from triangles, one plain material. */
export function meshOf(positions: ArrayLike<number>): ModelMesh {
  const triangles = positions.length / 9;
  return {
    triangles,
    positions: Float32Array.from(positions),
    materialOf: new Int32Array(triangles),
    materials: [
      { colour: [0.2, 0.2, 0.2], hasColour: false, image: -1, wrapS: 'repeat', wrapT: 'repeat' },
    ],
    images: [],
  };
}

export function stlBinary(positions: ArrayLike<number>, header = 'made by the test'): Uint8Array {
  const count = positions.length / 9;
  const bytes = new Uint8Array(84 + count * 50);
  bytes.set(new TextEncoder().encode(header).subarray(0, 80));
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t += 1) {
    const o = 84 + t * 50 + 12;
    for (let k = 0; k < 9; k += 1) view.setFloat32(o + k * 4, positions[t * 9 + k] as number, true);
  }
  return bytes;
}

export function stlText(positions: ArrayLike<number>): Uint8Array {
  const lines = ['solid test'];
  for (let t = 0; t < positions.length; t += 9) {
    lines.push(' facet normal 0 0 0', '  outer loop');
    for (let k = 0; k < 9; k += 3) {
      lines.push(`   vertex ${positions[t + k]} ${positions[t + k + 1]} ${positions[t + k + 2]}`);
    }
    lines.push('  endloop', ' endfacet');
  }
  lines.push('endsolid test');
  return new TextEncoder().encode(lines.join('\n'));
}

/** OBJ text of a soup; `v` counted from the bottom of the picture, as OBJ does. */
export function objText(
  shape: Soup,
  options: { mtllib?: string; material?: string; uvs?: boolean } = {},
): Uint8Array {
  const lines: string[] = ['# made by the test'];
  if (options.mtllib !== undefined) lines.push(`mtllib ${options.mtllib}`);
  const count = shape.positions.length / 3;
  for (let i = 0; i < count; i += 1) {
    lines.push(
      `v ${shape.positions[i * 3]} ${shape.positions[i * 3 + 1]} ${shape.positions[i * 3 + 2]}`,
    );
    if (options.uvs === true) {
      lines.push(`vt ${shape.uvs[i * 2]} ${1 - (shape.uvs[i * 2 + 1] as number)}`);
    }
  }
  if (options.material !== undefined) lines.push(`usemtl ${options.material}`);
  for (let i = 0; i < count; i += 3) {
    const corner = (n: number): string => (options.uvs === true ? `${n}/${n}` : `${n}`);
    lines.push(`f ${corner(i + 1)} ${corner(i + 2)} ${corner(i + 3)}`);
  }
  return new TextEncoder().encode(lines.join('\n'));
}

/** Wraps a glTF description and its numbers as a `.glb`. */
export function glb(json: unknown, bin?: Uint8Array, version = 2): Uint8Array {
  let text = new TextEncoder().encode(JSON.stringify(json));
  if (text.length % 4 !== 0) {
    const padded = new Uint8Array(text.length + 4 - (text.length % 4)).fill(0x20);
    padded.set(text);
    text = padded;
  }
  const binLength = bin === undefined ? 0 : bin.length + ((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + text.length + (bin === undefined ? 0 : 8 + binLength);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, version, true);
  view.setUint32(8, total, true);
  view.setUint32(12, text.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  if (bin !== undefined) {
    view.setUint32(20 + text.length, binLength, true);
    view.setUint32(24 + text.length, 0x004e4942, true);
    out.set(bin, 28 + text.length);
  }
  return out;
}

/** A glTF description of one mesh: positions, optional uvs, optional corner numbers. */
export function gltfOf(
  positions: Float32Array,
  options: {
    indices?: Uint32Array;
    uvs?: Float32Array;
    material?: Record<string, unknown>;
    more?: Record<string, unknown>;
    node?: Record<string, unknown>;
    mode?: number;
    bufferUri?: string;
  } = {},
): { json: Record<string, unknown>; bin: Uint8Array } {
  const parts: Uint8Array[] = [
    new Uint8Array(positions.buffer, positions.byteOffset, positions.byteLength),
  ];
  if (options.uvs !== undefined) {
    parts.push(new Uint8Array(options.uvs.buffer, options.uvs.byteOffset, options.uvs.byteLength));
  }
  if (options.indices !== undefined) {
    parts.push(
      new Uint8Array(
        options.indices.buffer,
        options.indices.byteOffset,
        options.indices.byteLength,
      ),
    );
  }
  const bin = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  const bufferViews: Record<string, unknown>[] = [];
  let at = 0;
  for (const part of parts) {
    bin.set(part, at);
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: part.length });
    at += part.length;
  }
  const accessors: Record<string, unknown>[] = [
    { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3' },
  ];
  const attributes: Record<string, number> = { POSITION: 0 };
  if (options.uvs !== undefined) {
    attributes.TEXCOORD_0 = accessors.length;
    accessors.push({
      bufferView: accessors.length,
      componentType: 5126,
      count: options.uvs.length / 2,
      type: 'VEC2',
    });
  }
  const primitive: Record<string, unknown> = { attributes };
  if (options.indices !== undefined) {
    primitive.indices = accessors.length;
    accessors.push({
      bufferView: accessors.length,
      componentType: 5125,
      count: options.indices.length,
      type: 'SCALAR',
    });
  }
  if (options.mode !== undefined) primitive.mode = options.mode;
  const json: Record<string, unknown> = {
    asset: { version: '2.0' },
    buffers: [
      options.bufferUri === undefined
        ? { byteLength: bin.length }
        : { byteLength: bin.length, uri: options.bufferUri },
    ],
    bufferViews,
    accessors,
    meshes: [{ primitives: [primitive] }],
    nodes: [{ mesh: 0, ...options.node }],
    scenes: [{ nodes: [0] }],
    scene: 0,
    ...options.more,
  };
  if (options.material !== undefined) {
    json.materials = [options.material];
    primitive.material = 0;
  }
  return { json, bin };
}

/** A made-up colour table: six blocks with plain colours. */
export const TABLE: BlockColourTable = blockColourTableOf([
  ['minecraft:test_tan', { side: [216, 200, 150] }],
  ['minecraft:test_brown', { side: [110, 70, 40] }],
  ['minecraft:test_grey', { side: [128, 128, 128] }],
  ['minecraft:test_white', { side: [250, 250, 250] }],
  ['minecraft:test_red', { side: [200, 30, 30] }],
  ['minecraft:test_blue', { side: [30, 30, 200] }],
]);

export const BLOCKS: readonly string[] = TABLE.blocks;

/** How many blocks of a copy are each block. */
export function countByBlock(copy: {
  palette: string[];
  blocks: Int32Array;
}): Record<string, number> {
  const counts: Record<string, number> = {};
  for (let at = 3; at < copy.blocks.length; at += 4) {
    const name = copy.palette[copy.blocks[at] as number] as string;
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

/** A picture of flat colour bands, top to bottom: RGBA rows. */
export function bands(
  width: number,
  rows: readonly (readonly [number, number, number, number])[],
): { width: number; height: number; pixels: Uint8Array } {
  const pixels = new Uint8Array(width * rows.length * 4);
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x += 1) pixels.set(row, (y * width + x) * 4);
  });
  return { width, height: rows.length, pixels };
}
