/**
 * A made-up town at ADR 0145 D9's limits, MSM's own data, for the speed and memory checks: hollow
 * towers of several materials on a 512 by 512 plot, with floors, glass panes with their states, a
 * stairs rim and a chest on every floor, stopped at exactly `target` blocks. Made the way the
 * B1113 spike made its town (seeded, the same kinds of tower), but straight into typed arrays.
 * Never written to the repository.
 */
import { NbtWriter, rootOf } from '../../../src/formats/nbt-bytes';
import type { CopiedBlocks } from '../../../src/formats/types';

/** mulberry32: a small seeded random source. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WALLS = [
  'minecraft:stone_bricks',
  'minecraft:bricks',
  'minecraft:oak_planks',
  'minecraft:spruce_planks',
  'minecraft:white_concrete',
  'minecraft:sandstone',
  'minecraft:deepslate_tiles',
  'minecraft:mud_bricks',
];
const FLOORS = ['minecraft:oak_planks', 'minecraft:smooth_stone', 'minecraft:polished_andesite'];
const ROOFS = [
  'minecraft:dark_oak_stairs',
  'minecraft:stone_brick_stairs',
  'minecraft:brick_stairs',
];
const FACINGS = ['north', 'south', 'east', 'west'];
const PANE_X =
  'minecraft:glass_pane[east=false,north=true,south=true,waterlogged=false,west=false]';
const PANE_Z =
  'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]';
const CHEST = 'minecraft:chest[facing=south,type=single,waterlogged=false]';

/** A chest's block entity with bread in it, as its own little NBT file. */
export function chestNbt(): Uint8Array {
  const writer = new NbtWriter(96);
  writer.list('Items', 10, 1);
  writer.tag(1, 'Slot').u8(0).int('count', 12).string('id', 'minecraft:bread').end();
  writer.string('id', 'minecraft:chest');
  return rootOf([writer.finish()]);
}

/**
 * Makes the town.
 *
 * @param target - The number of blocks that are not air.
 * @param seed - The seed.
 * @returns The town, its blocks in order.
 */
export function makeTown(target: number, seed = 1113): CopiedBlocks {
  const next = random(seed);
  const plot = 512;
  const maxHeight = 160;
  // One cell a position: the palette index plus one, zero for air.
  const grid = new Uint8Array(plot * plot * (maxHeight + 2));
  const at = (x: number, y: number, z: number) => (y * plot + z) * plot + x;
  const palette: string[] = [];
  const index = new Map<string, number>();
  const id = (state: string): number => {
    let i = index.get(state);
    if (i === undefined) {
      i = palette.length;
      palette.push(state);
      index.set(state, i);
    }
    return i;
  };
  let count = 0;
  const put = (x: number, y: number, z: number, state: string): boolean => {
    if (count >= target) return false;
    const cell = at(x, y, z);
    if (grid[cell] !== 0) return true;
    grid[cell] = id(state) + 1;
    count += 1;
    return true;
  };
  const chest = chestNbt();
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  let maxX = 0;
  let maxY = 0;
  let maxZ = 0;
  for (let towers = 0; count < target && towers < 10_000; towers += 1) {
    const w = 7 + Math.floor(next() * 10);
    const d = 7 + Math.floor(next() * 10);
    const h = 12 + Math.floor(next() * (maxHeight - 12));
    const x0 = Math.floor(next() * (plot - w));
    const z0 = Math.floor(next() * (plot - d));
    const wall = WALLS[Math.floor(next() * WALLS.length)] as string;
    const floor = FLOORS[Math.floor(next() * FLOORS.length)] as string;
    const roof = ROOFS[Math.floor(next() * ROOFS.length)] as string;
    for (let y = 0; y < h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        for (let z = z0; z < z0 + d; z += 1) {
          const edgeX = x === x0 || x === x0 + w - 1;
          const edgeZ = z === z0 || z === z0 + d - 1;
          const floorLayer = y % 6 === 0;
          if (!edgeX && !edgeZ && !floorLayer) continue;
          let state = floorLayer && !edgeX && !edgeZ ? floor : wall;
          if (!floorLayer && edgeX !== edgeZ) {
            const along = edgeX ? z - z0 : x - x0;
            if (y % 6 >= 2 && y % 6 <= 3 && along % 3 === 1) state = edgeX ? PANE_X : PANE_Z;
          }
          put(x, y, z, state);
        }
      }
      if (y % 6 === 1 && count < target && grid[at(x0 + 1, y, z0 + 1)] === 0) {
        put(x0 + 1, y, z0 + 1, CHEST);
        blockEntities.push({ pos: [x0 + 1, y, z0 + 1], nbt: chest });
      }
    }
    for (let x = x0; x < x0 + w; x += 1) {
      for (let z = z0; z < z0 + d; z += 1) {
        if (x !== x0 && x !== x0 + w - 1 && z !== z0 && z !== z0 + d - 1) continue;
        const facing = FACINGS[(x + z) % 4] as string;
        put(x, h, z, `${roof}[facing=${facing},half=bottom,shape=straight,waterlogged=false]`);
      }
    }
    maxX = Math.max(maxX, x0 + w);
    maxZ = Math.max(maxZ, z0 + d);
    maxY = Math.max(maxY, h + 1);
  }
  const blocks = new Int32Array(count * 4);
  let out = 0;
  for (let y = 0; y < maxY; y += 1) {
    for (let z = 0; z < maxZ; z += 1) {
      for (let x = 0; x < maxX; x += 1) {
        const cell = grid[at(x, y, z)] as number;
        if (cell === 0) continue;
        blocks[out] = x;
        blocks[out + 1] = y;
        blocks[out + 2] = z;
        blocks[out + 3] = cell - 1;
        out += 4;
      }
    }
  }
  blockEntities.sort((a, b) => a.pos[1] - b.pos[1] || a.pos[2] - b.pos[2] || a.pos[0] - b.pos[0]);
  return { size: [maxX, maxY, maxZ], palette, blocks, blockEntities, entities: [] };
}

/** A box with a block at every position, `states` kinds of block in a fixed pattern. */
export function denseBox(size: [number, number, number], states = 40): CopiedBlocks {
  const [sx, sy, sz] = size;
  const palette = Array.from({ length: states }, (_, i) => `minecraft:block_${i}[level=${i % 5}]`);
  const blocks = new Int32Array(sx * sy * sz * 4);
  let out = 0;
  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        blocks[out] = x;
        blocks[out + 1] = y;
        blocks[out + 2] = z;
        blocks[out + 3] = (x * 7 + y * 13 + z * 29) % states;
        out += 4;
      }
    }
  }
  return { size, palette, blocks, blockEntities: [], entities: [] };
}
