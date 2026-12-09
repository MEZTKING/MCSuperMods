import { describe, expect, it } from 'vitest';
import {
  readWorldHeights,
  WORLD_HEIGHT_NONE,
  WORLD_HEIGHTS_MAX_RADIUS,
  WorldBoxError,
  type WorldHeights,
} from '../../src/index';
import type { StoredSpec } from './encoder';
import {
  AIR,
  type ChunkOptions,
  chunkBytes,
  DEFAULTS,
  FACTS,
  flat,
  GRASS,
  MemoryWorld,
  STAIRS_DEFAULT,
  STONE,
  type StateAt,
  TARGET,
} from './save-builder';

const OVERWORLD = 'dimensions/minecraft/overworld/region';

function heights(
  world: MemoryWorld,
  centre: [number, number],
  radius: number,
  rest: Partial<Parameters<typeof readWorldHeights>[2]> = {},
): Promise<WorldHeights> {
  return readWorldHeights(world.reader, world.dir, {
    dimension: 'minecraft:overworld',
    centre: { x: centre[0], z: centre[1] },
    radius,
    facts: FACTS,
    dataVersion: TARGET,
    defaultStates: DEFAULTS,
    ...rest,
  });
}

/** The height and top block of a world column of a map. */
function column(map: WorldHeights, x: number, z: number): [number, string] {
  const i = (z - map.origin.z) * map.size.x + (x - map.origin.x);
  return [map.heights[i] as number, map.palette[map.top[i] as number] as string];
}

/** Hills: the ground rises with x and z, with a stair on one column and a hole in another. */
const hills: StateAt = (x, y, z) => {
  const ground = 60 + ((x + 64) % 7) + ((z + 64) % 5);
  if (x === 3 && z === 4) return y === ground + 1 ? STAIRS_DEFAULT : y <= ground ? STONE : AIR;
  if (x === -9 && z === -2) return AIR;
  return y < ground ? STONE : y === ground ? GRASS : AIR;
};

function hillWorld(options: ChunkOptions | ((cx: number, cz: number) => ChunkOptions) = {}) {
  const world = new MemoryWorld();
  world.addLand(OVERWORLD, [-2, -2], [1, 1], hills, options);
  return world;
}

function expectHills(map: WorldHeights): void {
  const wrong: string[] = [];
  for (let z = map.origin.z; z < map.origin.z + map.size.z; z += 1) {
    for (let x = map.origin.x; x < map.origin.x + map.size.x; x += 1) {
      const ground = 60 + ((x + 64) % 7) + ((z + 64) % 5);
      const expected: [number, string] =
        x === 3 && z === 4
          ? [ground + 1, STAIRS_DEFAULT]
          : x === -9 && z === -2
            ? [WORLD_HEIGHT_NONE, AIR]
            : [ground, GRASS];
      const got = column(map, x, z);
      if ((got[0] !== expected[0] || got[1] !== expected[1]) && wrong.length < 5) {
        wrong.push(`${x},${z}: ${got} for ${expected}`);
      }
    }
  }
  expect(wrong).toEqual([]);
}

describe('readWorldHeights', () => {
  it('gives the top block and its height for every column of the chunks around a spot', async () => {
    const map = await heights(hillWorld(), [0, 0], 20);
    expect(map.origin).toEqual({ x: -32, z: -32 });
    expect(map.size).toEqual({ x: 64, z: 64 });
    expect(map.heights).toBeInstanceOf(Int16Array);
    expect(map.heights.length).toBe(64 * 64);
    expect(map.palette[0]).toBe(AIR);
    expect([...map.palette].sort()).toEqual([AIR, GRASS, STAIRS_DEFAULT].sort());
    expect(map.chunks).toEqual({
      x: -2,
      z: -2,
      countX: 4,
      countZ: 4,
      states: new Array(16).fill('ok'),
    });
    expectHills(map);
  });

  it('covers whole chunks, however small the radius', async () => {
    const map = await heights(hillWorld(), [5, -5], 0);
    expect(map.origin).toEqual({ x: 0, z: -16 });
    expect(map.size).toEqual({ x: 16, z: 16 });
    expect(map.chunks.states).toEqual(['ok']);
    expectHills(map);
  });

  it('reads no further than the largest radius', async () => {
    const map = await heights(new MemoryWorld(), [0, 0], 100_000);
    expect(map.size.x).toBe(((WORLD_HEIGHTS_MAX_RADIUS >> 4) * 2 + 1) * 16);
    expect(new Set(map.chunks.states)).toEqual(new Set(['missing']));
    expect(new Set(map.heights)).toEqual(new Set([WORLD_HEIGHT_NONE]));
  });

  it.each([
    ['no height maps', { noHeightmaps: true }],
    ['height maps that say the land is empty', { staleHeightmaps: true }],
  ] as const)('reads the top from the blocks of a chunk with %s', async (_name, options) => {
    expectHills(await heights(hillWorld(options), [0, 0], 20));
  });

  it.each(['modern', 'named', 'string'] as const)('reads the %s palette form', async (style) => {
    expectHills(await heights(hillWorld({ style, statusKey: 'status' }), [0, 0], 20));
  });

  it('reads a dimension of another height from the older folders', async () => {
    const world = new MemoryWorld();
    const land: StateAt = (x, y) => (y <= 30 + (x & 3) ? 'minecraft:netherrack' : AIR);
    world.addLand('DIM-1/region', [0, 0], [0, 0], land, { minSection: 0, maxSection: 15 });
    const map = await heights(world, [8, 8], 4, { dimension: 'minecraft:the_nether' });
    expect(column(map, 0, 0)).toEqual([30, 'minecraft:netherrack']);
    expect(column(map, 7, 9)).toEqual([33, 'minecraft:netherrack']);
  });

  it('says what each chunk is, and gives heights only where they can be trusted', async () => {
    const world = new MemoryWorld();
    const land = flat(70);
    const damaged = chunkBytes(2, 1, land);
    world.addChunks(
      OVERWORLD,
      new Map<string, Uint8Array | StoredSpec>([
        ['0,0', chunkBytes(0, 0, land)],
        // 1,0 is not in the save.
        ['2,0', chunkBytes(2, 0, land, { status: 'minecraft:features' })],
        ['3,0', chunkBytes(3, 0, land, { dataVersion: TARGET - 1 })],
        ['0,1', chunkBytes(0, 1, land, { dataVersion: TARGET + 1 })],
        ['1,1', { nbt: chunkBytes(1, 1, land), compression: 'lz4' }],
        ['2,1', { nbt: damaged.subarray(0, damaged.length - 700), compression: 'none' }],
        ['3,1', chunkBytes(3, 1, land, { oldLayout: true })],
        // The status the game wrote before it gave statuses a namespace: fine to read, not to write.
        ['0,2', chunkBytes(0, 2, land, { status: 'full' })],
        ['1,2', chunkBytes(1, 2, land, { statusKey: 'status' })],
        ['2,2', chunkBytes(2, 2, land, { dataVersion: 2844, style: 'named', status: 'full' })],
        ['3,2', chunkBytes(3, 2, land, { statusKey: null })],
      ]),
    );
    const map = await heights(world, [32, 24], 23);
    expect(map.chunks.countX).toBe(4);
    expect(map.chunks.countZ).toBe(3);
    expect(map.chunks.states).toEqual([
      'ok',
      'missing',
      'not_full',
      'old_version',
      'newer_version',
      'unreadable',
      'unreadable',
      'old_version',
      'not_full',
      'ok',
      'old_version',
      'not_full',
    ]);
    const given = (cx: number, cz: number) => column(map, cx * 16 + 8, cz * 16 + 8)[0];
    expect([given(0, 0), given(3, 0), given(1, 2), given(2, 2)]).toEqual([70, 70, 70, 70]);
    for (const [cx, cz] of [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
      [0, 2],
      [3, 2],
    ] as const) {
      expect(given(cx, cz), `${cx},${cz}`).toBe(WORLD_HEIGHT_NONE);
    }
  });

  it('refuses a folder that is not a world, and a world that is too old', async () => {
    const world = hillWorld();
    world.files.delete('/saves/world/level.dat');
    await expect(heights(world, [0, 0], 8)).rejects.toMatchObject({ code: 'world.no-level-dat' });
    const old = new MemoryWorld('/saves/world', { dataVersion: 2000 });
    const error = await heights(old, [0, 0], 8).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(WorldBoxError);
    expect((error as WorldBoxError).code).toBe('world.too-old');
  });
});

describe('readWorldHeights with other facts', () => {
  it('reads the top from the blocks when the target lists no surface height map', async () => {
    const facts = { save: { ...FACTS.save, heightmaps: ['MOTION_BLOCKING'] } };
    // Height maps that lie: they are not asked.
    const map = await heights(hillWorld({ staleHeightmaps: true }), [0, 0], 20, { facts });
    expectHills(map);
  });
});
