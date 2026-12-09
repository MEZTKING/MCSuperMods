/**
 * B1114 spike (throwaway): an isometric software picture of generated blocks as a PNG, from the
 * front-right and from the back-left. No WebGL, no dependency: node's zlib writes the PNG.
 */
import { crc32, deflateSync } from 'node:zlib';
import type { Blocks } from './generate.ts';
import { blockHex, rgb } from './palette.ts';

const W = 640;
const H = 480;

function colourOf(id: string): [number, number, number] {
  if (id === 'glass_pane') return [150, 200, 225];
  if (id === 'ladder') return [122, 90, 46];
  if (id === 'oak_log') return [107, 82, 51];
  if (id.startsWith('door:')) {
    const [r, g, b] = rgb(blockHex(id.slice(5)));
    return [r * 0.6, g * 0.6, b * 0.6];
  }
  return rgb(blockHex(id));
}

export function renderPng(blocks: Blocks, view: 'front_right' | 'back_left'): Buffer {
  const flip = view === 'back_left';
  type Cube = { x: number; y: number; z: number; h: number; c: [number, number, number]; full: boolean };
  const cubes: Cube[] = [];
  const solid = new Set<string>();
  for (const [k, b] of blocks) {
    let [x, y, z] = k.split(',').map(Number) as [number, number, number];
    if (flip) {
      x = -x - 1;
      z = -z - 1;
    }
    const full = b.shape === 'full' && b.id !== 'glass_pane' && b.id !== 'ladder';
    cubes.push({ x, y, z, h: b.shape === 'slab' ? 0.5 : 1, c: colourOf(b.id), full });
    if (full) solid.add(`${x},${y},${z}`);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cubes) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minZ = Math.min(minZ, c.z);
    maxZ = Math.max(maxZ, c.z);
  }
  // Ground: a grass layer under and round the building.
  for (let x = minX - 3; x <= maxX + 3; x++)
    for (let z = minZ - 3; z <= maxZ + 3; z++)
      if (!solid.has(`${x},-1,${z}`)) cubes.push({ x, y: -1, z, h: 1, c: [96, 140, 70], full: true });
  const cos = Math.cos(Math.PI / 6);
  const proj = (x: number, y: number, z: number): [number, number] => [(x - z) * cos, (x + z) * 0.5 - y];
  let sx0 = Infinity;
  let sx1 = -Infinity;
  let sy0 = Infinity;
  let sy1 = -Infinity;
  for (const c of cubes)
    for (const [dx, dy, dz] of [
      [0, 0, 0],
      [1, 0, 1],
      [1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 1],
    ] as const) {
      const [px, py] = proj(c.x + dx, c.y + dy * c.h, c.z + dz);
      sx0 = Math.min(sx0, px);
      sx1 = Math.max(sx1, px);
      sy0 = Math.min(sy0, py);
      sy1 = Math.max(sy1, py);
    }
  const s = Math.min((W - 40) / (sx1 - sx0), (H - 40) / (sy1 - sy0), 16);
  const offX = (W - (sx1 - sx0) * s) / 2 - sx0 * s;
  const offY = (H - (sy1 - sy0) * s) / 2 - sy0 * s;
  const px = new Uint8Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = 205;
    px[i * 3 + 1] = 222;
    px[i * 3 + 2] = 238;
  }
  const screen = (x: number, y: number, z: number): [number, number] => {
    const [a, b] = proj(x, y, z);
    return [a * s + offX, b * s + offY];
  };
  const fill = (pts: [number, number][], c: [number, number, number], edge: boolean) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i] as [number, number];
      const [bx, by] = pts[(i + 1) % n] as [number, number];
      area += ax * by - bx * ay;
    }
    const sign = Math.sign(area) || 1;
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.ceil(x1)); x++) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        let inside = true;
        let minEdge = Infinity;
        for (let i = 0; i < n; i++) {
          const [ax, ay] = pts[i] as [number, number];
          const [bx, by] = pts[(i + 1) % n] as [number, number];
          const e = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * sign;
          if (e < -1e-6) {
            inside = false;
            break;
          }
          minEdge = Math.min(minEdge, e / Math.hypot(bx - ax, by - ay));
        }
        if (!inside) continue;
        const k = edge && minEdge < 0.8 ? 0.82 : 1;
        const o = (y * W + x) * 3;
        px[o] = Math.min(255, c[0] * k);
        px[o + 1] = Math.min(255, c[1] * k);
        px[o + 2] = Math.min(255, c[2] * k);
      }
  };
  cubes.sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z) || a.y - b.y);
  const edge = s >= 5;
  const shade = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
  for (const c of cubes) {
    const { x, y, z, h } = c;
    if (!(c.full && solid.has(`${x},${y + 1},${z}`)) || h < 1)
      fill(
        [screen(x, y + h, z), screen(x + 1, y + h, z), screen(x + 1, y + h, z + 1), screen(x, y + h, z + 1)],
        shade(c.c, 1),
        edge,
      );
    if (!solid.has(`${x},${y},${z + 1}`))
      fill(
        [screen(x, y, z + 1), screen(x + 1, y, z + 1), screen(x + 1, y + h, z + 1), screen(x, y + h, z + 1)],
        shade(c.c, 0.8),
        edge,
      );
    if (!solid.has(`${x + 1},${y},${z}`))
      fill(
        [screen(x + 1, y, z), screen(x + 1, y, z + 1), screen(x + 1, y + h, z + 1), screen(x + 1, y + h, z)],
        shade(c.c, 0.62),
        edge,
      );
  }
  return png(px);
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}

function png(px: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
