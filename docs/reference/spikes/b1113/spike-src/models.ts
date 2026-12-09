/**
 * B1113 spike (throwaway) for CQ13's second half: how large a model file small readers of our own
 * take in reasonable time, and what a surface voxeliser costs at 32 and 256 blocks.
 *
 * Writes test meshes (a sphere tessellated to N triangles, MSM's own) as binary STL, text STL,
 * OBJ and GLB into a work folder, reads each back with minimal readers (positions only, as
 * B1119's would start), and voxelises the triangles by a triangle-box overlap test (the
 * separating axis test of Akenine-Moller, written from the method's description) over each
 * triangle's bounding cells.
 *
 * Usage: node --expose-gc models.mjs <work folder> <triangles...>
 */

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A sphere of about `triangles` triangles: positions (x, y, z) and indices. */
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
      indices.set([a, b, a + 1, a + 1, b, b + 1], i);
      i += 6;
    }
  }
  return { positions, indices };
}

function triangleSoup(mesh: { positions: Float32Array; indices: Uint32Array }): Float32Array {
  const out = new Float32Array(mesh.indices.length * 3);
  for (let i = 0; i < mesh.indices.length; i += 1) {
    const v = (mesh.indices[i] as number) * 3;
    out[i * 3] = mesh.positions[v] as number;
    out[i * 3 + 1] = mesh.positions[v + 1] as number;
    out[i * 3 + 2] = mesh.positions[v + 2] as number;
  }
  return out;
}

export function writeStlBinary(soup: Float32Array): Uint8Array {
  const count = soup.length / 9;
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t += 1) {
    const o = 84 + t * 50 + 12;
    for (let k = 0; k < 9; k += 1) view.setFloat32(o + k * 4, soup[t * 9 + k] as number, true);
  }
  return bytes;
}

export function writeStlText(soup: Float32Array): string {
  const lines = ['solid b1113'];
  for (let t = 0; t < soup.length; t += 9) {
    lines.push(' facet normal 0 0 0', '  outer loop');
    for (let k = 0; k < 9; k += 3) {
      lines.push(`   vertex ${soup[t + k]} ${soup[t + k + 1]} ${soup[t + k + 2]}`);
    }
    lines.push('  endloop', ' endfacet');
  }
  lines.push('endsolid b1113');
  return lines.join('\n');
}

export function writeObj(mesh: { positions: Float32Array; indices: Uint32Array }): string {
  const lines: string[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    lines.push(`v ${mesh.positions[i]} ${mesh.positions[i + 1]} ${mesh.positions[i + 2]}`);
  }
  for (let i = 0; i < mesh.indices.length; i += 3) {
    lines.push(
      `f ${(mesh.indices[i] as number) + 1} ${(mesh.indices[i + 1] as number) + 1} ${(mesh.indices[i + 2] as number) + 1}`,
    );
  }
  return lines.join('\n');
}

export function writeGlb(mesh: { positions: Float32Array; indices: Uint32Array }): Uint8Array {
  const pos = new Uint8Array(mesh.positions.buffer);
  const idx = new Uint8Array(mesh.indices.buffer);
  const bin = new Uint8Array(pos.length + idx.length);
  bin.set(pos, 0);
  bin.set(idx, pos.length);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.positions.length; i += 1) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis] as number, mesh.positions[i] as number);
    max[axis] = Math.max(max[axis] as number, mesh.positions[i] as number);
  }
  const gltf = {
    asset: { version: '2.0', generator: 'B1113 spike' },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length, byteLength: idx.length, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: mesh.positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5125, count: mesh.indices.length, type: 'SCALAR' },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  let json = new TextEncoder().encode(JSON.stringify(gltf));
  const pad = (4 - (json.length % 4)) % 4;
  if (pad > 0) {
    const padded = new Uint8Array(json.length + pad).fill(0x20);
    padded.set(json);
    json = padded;
  }
  const total = 12 + 8 + json.length + 8 + bin.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, json.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(json, 20);
  view.setUint32(20 + json.length, bin.length, true);
  view.setUint32(24 + json.length, 0x004e4942, true);
  out.set(bin, 28 + json.length);
  return out;
}

/** Binary STL to a triangle soup. */
export function readStlBinary(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  const out = new Float32Array(count * 9);
  for (let t = 0; t < count; t += 1) {
    const o = 84 + t * 50 + 12;
    for (let k = 0; k < 9; k += 1) out[t * 9 + k] = view.getFloat32(o + k * 4, true);
  }
  return out;
}

/** Text STL to a triangle soup: every `vertex` line, by a byte scanner (no line split). */
export function readStlText(bytes: Uint8Array): Float32Array {
  const text = new TextDecoder().decode(bytes);
  const values: number[] = [];
  const pattern = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    values.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  return Float32Array.from(values);
}

/** OBJ (v and f lines, polygons fanned) to a triangle soup. */
export function readObj(bytes: Uint8Array): Float32Array {
  const text = new TextDecoder().decode(bytes);
  const positions: number[] = [];
  const soup: number[] = [];
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end);
    start = end + 1;
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      positions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (line.startsWith('f ')) {
      const parts = line.trim().split(/\s+/).slice(1);
      const index = parts.map((part) => {
        const n = Number.parseInt(part, 10);
        return (n < 0 ? positions.length / 3 + n : n - 1) * 3;
      });
      for (let k = 1; k + 1 < index.length; k += 1) {
        for (const v of [index[0], index[k], index[k + 1]] as number[]) {
          soup.push(positions[v] as number, positions[v + 1] as number, positions[v + 2] as number);
        }
      }
    }
  }
  return Float32Array.from(soup);
}

/** GLB with one indexed primitive to a triangle soup. */
export function readGlb(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binStart = 28 + jsonLength;
  const primitive = gltf.meshes[0].primitives[0];
  const accessor = (i: number) => {
    const a = gltf.accessors[i];
    const bv = gltf.bufferViews[a.bufferView];
    return { a, offset: binStart + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0) };
  };
  const p = accessor(primitive.attributes.POSITION);
  const ix = accessor(primitive.indices);
  const positions = new Float32Array(bytes.buffer.slice(bytes.byteOffset + p.offset, bytes.byteOffset + p.offset + p.a.count * 12));
  const indices = new Uint32Array(bytes.buffer.slice(bytes.byteOffset + ix.offset, bytes.byteOffset + ix.offset + ix.a.count * 4));
  return triangleSoup({ positions, indices });
}

/** Whether triangle (a, b, c) overlaps the axis-aligned box of centre `c0` and half size `h`. */
function overlaps(t: Float32Array, o: number, cx: number, cy: number, cz: number, h: number): boolean {
  const v0x = (t[o] as number) - cx, v0y = (t[o + 1] as number) - cy, v0z = (t[o + 2] as number) - cz;
  const v1x = (t[o + 3] as number) - cx, v1y = (t[o + 4] as number) - cy, v1z = (t[o + 5] as number) - cz;
  const v2x = (t[o + 6] as number) - cx, v2y = (t[o + 7] as number) - cy, v2z = (t[o + 8] as number) - cz;
  const e0x = v1x - v0x, e0y = v1y - v0y, e0z = v1z - v0z;
  const e1x = v2x - v1x, e1y = v2y - v1y, e1z = v2z - v1z;
  const e2x = v0x - v2x, e2y = v0y - v2y, e2z = v0z - v2z;
  // Nine edge-cross-axis tests.
  const axis = (ax: number, ay: number, az: number) => {
    const p0 = v0x * ax + v0y * ay + v0z * az;
    const p1 = v1x * ax + v1y * ay + v1z * az;
    const p2 = v2x * ax + v2y * ay + v2z * az;
    const r = h * (Math.abs(ax) + Math.abs(ay) + Math.abs(az));
    return Math.min(p0, p1, p2) > r || Math.max(p0, p1, p2) < -r;
  };
  for (const [ex, ey, ez] of [
    [e0x, e0y, e0z],
    [e1x, e1y, e1z],
    [e2x, e2y, e2z],
  ] as const) {
    if (axis(0, -ez, ey) || axis(ez, 0, -ex) || axis(-ey, ex, 0)) return false;
  }
  // The box's own axes.
  if (Math.min(v0x, v1x, v2x) > h || Math.max(v0x, v1x, v2x) < -h) return false;
  if (Math.min(v0y, v1y, v2y) > h || Math.max(v0y, v1y, v2y) < -h) return false;
  if (Math.min(v0z, v1z, v2z) > h || Math.max(v0z, v1z, v2z) < -h) return false;
  // The triangle's plane.
  const nx = e0y * e1z - e0z * e1y;
  const ny = e0z * e1x - e0x * e1z;
  const nz = e0x * e1y - e0y * e1x;
  const d = nx * v0x + ny * v0y + nz * v0z;
  const r = h * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz));
  return Math.abs(d) <= r;
}

/** Surface voxels of a soup scaled so its longest side is `size` cells. */
export function voxelise(soup: Float32Array, size: number): { cells: number; dims: number[] } {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < soup.length; i += 3) {
    const x = soup[i] as number, y = soup[i + 1] as number, z = soup[i + 2] as number;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const scale = size / Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  const dims = [maxX - minX, maxY - minY, maxZ - minZ].map((v) => Math.max(1, Math.ceil(v * scale)));
  const [dx, dy, dz] = dims as [number, number, number];
  const grid = new Uint8Array(dx * dy * dz);
  const t = new Float32Array(9);
  let cells = 0;
  for (let o = 0; o < soup.length; o += 9) {
    for (let k = 0; k < 9; k += 3) {
      t[k] = ((soup[o + k] as number) - minX) * scale;
      t[k + 1] = ((soup[o + k + 1] as number) - minY) * scale;
      t[k + 2] = ((soup[o + k + 2] as number) - minZ) * scale;
    }
    const x0 = Math.max(0, Math.floor(Math.min(t[0] as number, t[3] as number, t[6] as number)));
    const x1 = Math.min(dx - 1, Math.floor(Math.max(t[0] as number, t[3] as number, t[6] as number)));
    const y0 = Math.max(0, Math.floor(Math.min(t[1] as number, t[4] as number, t[7] as number)));
    const y1 = Math.min(dy - 1, Math.floor(Math.max(t[1] as number, t[4] as number, t[7] as number)));
    const z0 = Math.max(0, Math.floor(Math.min(t[2] as number, t[5] as number, t[8] as number)));
    const z1 = Math.min(dz - 1, Math.floor(Math.max(t[2] as number, t[5] as number, t[8] as number)));
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          const cell = (y * dz + z) * dx + x;
          if (grid[cell] === 1) continue;
          if (overlaps(t, 0, x + 0.5, y + 0.5, z + 0.5, 0.5)) {
            grid[cell] = 1;
            cells += 1;
          }
        }
      }
    }
  }
  return { cells, dims };
}

if (process.argv[1]?.endsWith('models.mjs')) {
  const work = process.argv[2] as string;
  const counts = process.argv.slice(3).map(Number);
  const gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
  const results: Record<string, unknown>[] = [];
  for (const count of counts) {
    const mesh = sphere(count);
    const soup = triangleSoup(mesh);
    const files: [string, Uint8Array, (b: Uint8Array) => Float32Array][] = [
      ['stl', writeStlBinary(soup), readStlBinary],
      ['glb', writeGlb(mesh), readGlb],
      ['obj', new TextEncoder().encode(writeObj(mesh)), readObj],
    ];
    if (count <= 1_000_000) files.push(['stl-text', new TextEncoder().encode(writeStlText(soup)), readStlText]);
    for (const [format, bytes, read] of files) {
      const path = join(work, `sphere-${count}.${format}`);
      writeFileSync(path, bytes);
      gc();
      const heapBefore = process.memoryUsage().heapUsed;
      const t0 = performance.now();
      const read0 = read(new Uint8Array(readFileSync(path)));
      const t1 = performance.now();
      const heapAfter = process.memoryUsage().heapUsed;
      const v32 = voxelise(read0, 32);
      const t2 = performance.now();
      const v256 = voxelise(read0, 256);
      const t3 = performance.now();
      results.push({
        triangles: read0.length / 9,
        format,
        fileMb: Math.round((statSync(path).size / 1048576) * 10) / 10,
        readMs: Math.round(t1 - t0),
        heapGrowthMb: Math.round((heapAfter - heapBefore) / 1048576),
        voxelise32Ms: Math.round(t2 - t1),
        cells32: v32.cells,
        voxelise256Ms: Math.round(t3 - t2),
        cells256: v256.cells,
      });
      console.error(JSON.stringify(results.at(-1)));
    }
  }
  console.log(JSON.stringify({ node: process.version, results }, null, 2));
}
