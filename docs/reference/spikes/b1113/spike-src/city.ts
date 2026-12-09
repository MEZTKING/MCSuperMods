/**
 * B1113 spike (throwaway): a deterministic made-up "building" at ADR 0145 D9's limits, MSM's own
 * data: hollow towers of several materials with floors, windows, stairs-trimmed roofs and a few
 * block entities, laid on a 512 by 512 plot, stopped at exactly `target` blocks that are not air.
 */

export type Block = [number, number, number, number];

export interface Building {
  size: [number, number, number];
  palette: string[];
  blocks: Block[];
  blockEntities: { pos: [number, number, number]; nbt: string }[];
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
const ROOFS = ['minecraft:dark_oak_stairs', 'minecraft:stone_brick_stairs', 'minecraft:brick_stairs'];
const FACINGS = ['north', 'south', 'east', 'west'] as const;

/**
 * Makes the building.
 *
 * @param target - The number of blocks that are not air.
 * @param seed - The seed.
 * @param plot - The plot's side in blocks.
 * @param towers - Rough tower footprint range.
 */
export function makeCity(
  target: number,
  seed = 1113,
  plot = 512,
  options: { minSide?: number; maxSide?: number; maxHeight?: number } = {},
): Building {
  const next = random(seed);
  const minSide = options.minSide ?? 7;
  const maxSide = options.maxSide ?? 17;
  const maxHeight = options.maxHeight ?? 160;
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
  const key = (x: number, y: number, z: number) => (x * 512 + z) * 400 + y;
  const blocks: Block[] = [];
  const blockEntities: Building['blockEntities'] = [];
  const put = (x: number, y: number, z: number, state: string): boolean => {
    if (blocks.length >= target) return false;
    const k = key(x, y, z);
    if (taken.has(k)) return true;
    taken.add(k);
    blocks.push([x, y, z, id(state)]);
    return true;
  };
  let maxX = 0;
  let maxY = 0;
  let maxZ = 0;
  let towers = 0;
  while (blocks.length < target && towers < 10_000) {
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
      if (y % 6 === 1 && blocks.length < target) {
        // A chest and a sign on each floor.
        const cx = x0 + 1;
        const cz = z0 + 1;
        if (put(cx, y, cz, 'minecraft:chest[facing=south,type=single,waterlogged=false]')) {
          blockEntities.push({
            pos: [cx, y, cz],
            nbt: '{Items:[{Slot:0b,count:12,id:"minecraft:bread"}],id:"minecraft:chest"}',
          });
        }
      }
    }
    // A stairs rim on the roof.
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
  blocks.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  return { size: [maxX, maxY, maxZ], palette, blocks, blockEntities };
}

/** One piece of the building: a 48-cube cell of the grid, in its own coordinates. */
export interface Piece {
  name: string;
  offset: [number, number, number];
  size: [number, number, number];
  palette: string[];
  blocks: Block[];
  blockEntities: { pos: [number, number, number]; nbt: string }[];
}

/** Splits a building into pieces of at most `cell` on each axis (D2), empty cells skipped. */
export function split(building: Building, cell = 48): Piece[] {
  const cells = new Map<string, Piece>();
  const palettes = new Map<string, Map<number, number>>();
  for (const [x, y, z, p] of building.blocks) {
    const i = Math.floor(x / cell);
    const j = Math.floor(y / cell);
    const k = Math.floor(z / cell);
    const name = `piece_${i}_${j}_${k}`;
    let piece = cells.get(name);
    if (piece === undefined) {
      const offset: [number, number, number] = [i * cell, j * cell, k * cell];
      piece = {
        name,
        offset,
        size: [
          Math.min(cell, building.size[0] - offset[0]),
          Math.min(cell, building.size[1] - offset[1]),
          Math.min(cell, building.size[2] - offset[2]),
        ],
        palette: [],
        blocks: [],
        blockEntities: [],
      };
      cells.set(name, piece);
      palettes.set(name, new Map());
    }
    const map = palettes.get(name) as Map<number, number>;
    let local = map.get(p);
    if (local === undefined) {
      local = piece.palette.length;
      piece.palette.push(building.palette[p] as string);
      map.set(p, local);
    }
    piece.blocks.push([x - piece.offset[0], y - piece.offset[1], z - piece.offset[2], local]);
  }
  for (const entity of building.blockEntities) {
    const [x, y, z] = entity.pos;
    const piece = cells.get(
      `piece_${Math.floor(x / cell)}_${Math.floor(y / cell)}_${Math.floor(z / cell)}`,
    );
    if (piece === undefined) continue;
    piece.blockEntities.push({
      pos: [x - piece.offset[0], y - piece.offset[1], z - piece.offset[2]],
      nbt: entity.nbt,
    });
  }
  return [...cells.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** A dense 48-cube: every position filled (the worst piece). */
export function densePiece(cell = 48): Building {
  const palette = ['minecraft:stone', 'minecraft:oak_planks', 'minecraft:glass', 'minecraft:bricks'];
  const blocks: Block[] = [];
  for (let y = 0; y < cell; y += 1) {
    for (let z = 0; z < cell; z += 1) {
      for (let x = 0; x < cell; x += 1) blocks.push([x, y, z, (x + y + z) % 4]);
    }
  }
  return { size: [cell, cell, cell], palette, blocks, blockEntities: [] };
}
