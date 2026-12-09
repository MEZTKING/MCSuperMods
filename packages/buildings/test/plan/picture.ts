/**
 * A picture of a building for the reference folder: a software drawing from above the front
 * right or the back left, in each block's own colour, stairs and slabs drawn as their shapes. No
 * WebGL and no dependency: a depth buffer and node's zlib for the PNG.
 */
import { crc32, deflateSync } from 'node:zlib';
import { type CopiedBlocks, parseState } from '../../src';

const WIDTH = 640;
const HEIGHT = 480;
const COS = Math.cos(Math.PI / 6);

/** Which way a picture looks. */
export type PictureView = 'front_right' | 'back_left';

/** A colour as bytes. */
export type Colour = readonly [number, number, number];

/** A box to draw: its corner, its size, its colours. */
interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  top: Colour;
  side: Colour;
}

const QUARTERS = [
  ['north', 'west'],
  ['north', 'east'],
  ['south', 'west'],
  ['south', 'east'],
] as const;
const LEFT: Record<string, string> = { north: 'west', west: 'south', south: 'east', east: 'north' };
const RIGHT: Record<string, string> = {
  north: 'east',
  east: 'south',
  south: 'west',
  west: 'north',
};

/** The quarters of a stairs block that stand a whole block high. */
function highQuarters(facing: string, shape: string): boolean[] {
  return QUARTERS.map((quarter) => {
    const has = (direction: string | undefined): boolean =>
      direction !== undefined && (quarter as readonly string[]).includes(direction);
    switch (shape) {
      case 'outer_left':
        return has(facing) && has(LEFT[facing]);
      case 'outer_right':
        return has(facing) && has(RIGHT[facing]);
      case 'inner_left':
        return has(facing) || has(LEFT[facing]);
      case 'inner_right':
        return has(facing) || has(RIGHT[facing]);
      default:
        return has(facing);
    }
  });
}

/**
 * Draws a building.
 *
 * @param blocks - The building.
 * @param colourOf - A block's top and side colour by its name.
 * @param view - From above the front right, or from above the back left.
 * @returns A PNG, 640 by 480.
 */
export function picture(
  blocks: CopiedBlocks,
  colourOf: (name: string) => { top: Colour; side: Colour },
  view: PictureView,
): Buffer {
  const flip = view === 'back_left';
  const boxes: Box[] = [];
  const full = new Set<string>();
  const colours = blocks.palette.map((state) => colourOf(parseState(state).name));
  const parts = blocks.palette.map((state) => parseState(state));
  const add = (box: Box): void => {
    boxes.push(flip ? { ...box, x: -box.x - box.w, z: -box.z - box.d } : box);
  };
  const data = blocks.blocks;
  for (let i = 0; i < data.length; i += 4) {
    const x = data[i] as number;
    const y = data[i + 1] as number;
    const z = data[i + 2] as number;
    const { name, properties } = parts[data[i + 3] as number] as ReturnType<typeof parseState>;
    const { top, side } = colours[data[i + 3] as number] as { top: Colour; side: Colour };
    if (name.endsWith('ladder')) continue;
    if (name.endsWith('_slab') && properties.type !== 'double') {
      add({ x, y: y + (properties.type === 'top' ? 0.5 : 0), z, w: 1, h: 0.5, d: 1, top, side });
    } else if (name.endsWith('_stairs')) {
      add({ x, y, z, w: 1, h: 0.5, d: 1, top, side });
      highQuarters(properties.facing ?? 'north', properties.shape ?? 'straight').forEach(
        (high, quarter) => {
          if (!high) return;
          add({
            x: x + (quarter % 2) * 0.5,
            y: y + 0.5,
            z: z + (quarter >> 1) * 0.5,
            w: 0.5,
            h: 0.5,
            d: 0.5,
            top,
            side,
          });
        },
      );
    } else {
      add({ x, y, z, w: 1, h: 1, d: 1, top, side });
      if (!name.endsWith('_pane') && !name.endsWith('_door')) {
        full.add(flip ? `${-x - 1},${y},${-z - 1}` : `${x},${y},${z}`);
      }
    }
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    maxX = Math.max(maxX, box.x + box.w);
    minZ = Math.min(minZ, box.z);
    maxZ = Math.max(maxZ, box.z + box.d);
  }
  if (boxes.length === 0) {
    minX = 0;
    maxX = 1;
    minZ = 0;
    maxZ = 1;
  }
  // The ground: grass under and round the building.
  const grass: Colour = [96, 140, 70];
  boxes.push({
    x: Math.floor(minX) - 3,
    y: -1,
    z: Math.floor(minZ) - 3,
    w: Math.ceil(maxX) - Math.floor(minX) + 6,
    h: 1,
    d: Math.ceil(maxZ) - Math.floor(minZ) + 6,
    top: grass,
    side: grass,
  });

  const project = (x: number, y: number, z: number): [number, number] => [
    (x - z) * COS,
    (x + z) * 0.5 - y,
  ];
  let left = Infinity;
  let right = -Infinity;
  let high = Infinity;
  let low = -Infinity;
  for (const box of boxes) {
    for (const dx of [0, box.w]) {
      for (const dy of [0, box.h]) {
        for (const dz of [0, box.d]) {
          const [px, py] = project(box.x + dx, box.y + dy, box.z + dz);
          left = Math.min(left, px);
          right = Math.max(right, px);
          high = Math.min(high, py);
          low = Math.max(low, py);
        }
      }
    }
  }
  const scale = Math.min((WIDTH - 40) / (right - left), (HEIGHT - 40) / (low - high), 16);
  const offX = (WIDTH - (right - left) * scale) / 2 - left * scale;
  const offY = (HEIGHT - (low - high) * scale) / 2 - high * scale;
  const pixels = new Uint8Array(WIDTH * HEIGHT * 3);
  for (let i = 0; i < WIDTH * HEIGHT; i += 1) pixels.set([205, 222, 238], i * 3);
  const depth = new Float64Array(WIDTH * HEIGHT).fill(Number.NEGATIVE_INFINITY);
  const edges = scale >= 5;

  /**
   * Fills one face. `plane` says which coordinate the face holds still and where, so the depth
   * of a pixel (x + y + z, larger is nearer) can be worked back from its place on the screen.
   */
  const fill = (
    corners: readonly [number, number, number][],
    plane: 'x' | 'y' | 'z',
    where: number,
    colour: Colour,
    shade: number,
    outline: boolean,
  ): void => {
    const points = corners.map(([x, y, z]) => {
      const [px, py] = project(x, y, z);
      return [px * scale + offX, py * scale + offY] as const;
    });
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let area = 0;
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length] as readonly [number, number];
      area += ax * by - bx * ay;
      x0 = Math.min(x0, ax);
      x1 = Math.max(x1, ax);
      y0 = Math.min(y0, ay);
      y1 = Math.max(y1, ay);
    });
    const sign = Math.sign(area) || 1;
    for (let py = Math.max(0, Math.floor(y0)); py <= Math.min(HEIGHT - 1, Math.ceil(y1)); py += 1) {
      for (
        let px = Math.max(0, Math.floor(x0));
        px <= Math.min(WIDTH - 1, Math.ceil(x1));
        px += 1
      ) {
        const cx = px + 0.5;
        const cy = py + 0.5;
        let inside = true;
        let nearest = Infinity;
        for (let i = 0; i < points.length && inside; i += 1) {
          const [ax, ay] = points[i] as readonly [number, number];
          const [bx, by] = points[(i + 1) % points.length] as readonly [number, number];
          const e = ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * sign;
          if (e < -1e-6) inside = false;
          else nearest = Math.min(nearest, e / Math.hypot(bx - ax, by - ay));
        }
        if (!inside) continue;
        const across = (cx - offX) / scale / COS;
        const down = (cy - offY) / scale;
        let far: number;
        if (plane === 'y') {
          far = 2 * (down + where) + where;
        } else if (plane === 'z') {
          const x = where + across;
          far = x + where + ((x + where) / 2 - down);
        } else {
          const z = where - across;
          far = where + z + ((where + z) / 2 - down);
        }
        const at = py * WIDTH + px;
        if (far < (depth[at] as number) - 1e-9) continue;
        depth[at] = far;
        const k = shade * (outline && edges && nearest < 0.8 ? 0.82 : 1);
        pixels[at * 3] = Math.min(255, colour[0] * k);
        pixels[at * 3 + 1] = Math.min(255, colour[1] * k);
        pixels[at * 3 + 2] = Math.min(255, colour[2] * k);
      }
    }
  };

  for (const box of boxes) {
    const { x, y, z, w, h, d } = box;
    const whole = w === 1 && h === 1 && d === 1 && Number.isInteger(x) && Number.isInteger(z);
    const hidden = (dx: number, dy: number, dz: number): boolean =>
      whole && full.has(`${x + dx},${y + dy},${z + dz}`) && full.has(`${x},${y},${z}`);
    const ground = y < 0;
    if (!hidden(0, 1, 0)) {
      fill(
        [
          [x, y + h, z],
          [x + w, y + h, z],
          [x + w, y + h, z + d],
          [x, y + h, z + d],
        ],
        'y',
        y + h,
        box.top,
        1,
        !ground,
      );
    }
    if (!hidden(0, 0, 1)) {
      fill(
        [
          [x, y, z + d],
          [x + w, y, z + d],
          [x + w, y + h, z + d],
          [x, y + h, z + d],
        ],
        'z',
        z + d,
        box.side,
        0.8,
        !ground,
      );
    }
    if (!hidden(1, 0, 0)) {
      fill(
        [
          [x + w, y, z],
          [x + w, y, z + d],
          [x + w, y + h, z + d],
          [x + w, y + h, z],
        ],
        'x',
        x + w,
        box.side,
        0.62,
        !ground,
      );
    }
  }
  return png(pixels);
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, sum]);
}

function png(pixels: Uint8Array): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    Buffer.from(pixels.buffer, y * WIDTH * 3, WIDTH * 3).copy(raw, y * (WIDTH * 3 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
