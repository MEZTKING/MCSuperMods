/**
 * Test helpers: copies made by hand, and the made-up town of the B1113 spike (its `city.ts`,
 * the same seed and rules) as a {@link CopiedBlocks}.
 */
import { parseSnbt, writeNbt } from '@msm/plugin-structures';
import { type CopiedBlocks, sortBlocks, type Vec3 } from '../src';

/** SNBT as the binary compound a copy carries. */
export function nbt(text: string): Uint8Array {
  return writeNbt(parseSnbt(text), 'none');
}

/** A copy from a list of `[x, y, z, state]`. */
export function copyOf(
  size: Vec3,
  list: readonly (readonly [number, number, number, string])[],
  more: Partial<CopiedBlocks> = {},
): CopiedBlocks {
  const palette: string[] = [];
  const index = new Map<string, number>();
  const blocks = new Int32Array(list.length * 4);
  list.forEach(([x, y, z, state], n) => {
    let at = index.get(state);
    if (at === undefined) {
      at = palette.length;
      palette.push(state);
      index.set(state, at);
    }
    blocks.set([x, y, z, at], n * 4);
  });
  return {
    size,
    palette,
    blocks: sortBlocks(blocks, size),
    blockEntities: [],
    entities: [],
    ...more,
  };
}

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
const FACINGS = ['north', 'south', 'east', 'west'] as const;

/**
 * The B1113 spike's town: hollow towers with floors, windows, stairs-trimmed roofs and a chest a
 * floor, on a 512 by 512 plot, stopped at exactly `target` blocks.
 */
export function makeTown(target: number, seed = 1113, plot = 512): CopiedBlocks {
  const next = random(seed);
  const minSide = 7;
  const maxSide = 17;
  const maxHeight = 160;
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
  const taken = new Set<number>();
  const blocks = new Int32Array(target * 4);
  let count = 0;
  const chest = nbt('{Items:[{Slot:0b,count:12,id:"minecraft:bread"}],id:"minecraft:chest"}');
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  const put = (x: number, y: number, z: number, state: string): boolean => {
    if (count >= target) return false;
    const k = (x * 512 + z) * 400 + y;
    if (taken.has(k)) return true;
    taken.add(k);
    blocks.set([x, y, z, id(state)], count * 4);
    count += 1;
    return true;
  };
  let maxX = 0;
  let maxY = 0;
  let maxZ = 0;
  let towers = 0;
  while (count < target && towers < 10_000) {
    towers += 1;
    const w = minSide + Math.floor(next() * (maxSide - minSide));
    const d = minSide + Math.floor(next() * (maxSide - minSide));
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
          if (!floorLayer && (edgeX || edgeZ) && !(edgeX && edgeZ)) {
            const along = edgeX ? z - z0 : x - x0;
            if (y % 6 >= 2 && y % 6 <= 3 && along % 3 === 1) {
              state = edgeX
                ? 'minecraft:glass_pane[east=false,north=true,south=true,waterlogged=false,west=false]'
                : 'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]';
            }
          }
          if (!put(x, y, z, state)) break;
        }
      }
      if (y % 6 === 1 && count < target) {
        const cx = x0 + 1;
        const cz = z0 + 1;
        if (put(cx, y, cz, 'minecraft:chest[facing=south,type=single,waterlogged=false]')) {
          blockEntities.push({ pos: [cx, y, cz], nbt: chest });
        }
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
  const size: Vec3 = [maxX, maxY, maxZ];
  return {
    size,
    palette,
    blocks: sortBlocks(blocks.subarray(0, count * 4), size),
    blockEntities,
    entities: [],
  };
}
