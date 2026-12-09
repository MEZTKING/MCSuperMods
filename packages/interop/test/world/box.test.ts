import { readdirSync, readFileSync } from 'node:fs';
import { NbtCompound, NbtInt, NbtIntArray, NbtString } from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import {
  dimensionFolders,
  readWorldBox,
  type WorldBox,
  WorldBoxError,
  type WorldBoxErrorCode,
  type WorldBoxRead,
  worldBoxFromNbt,
  worldBoxToNbt,
} from '../../src/index';
import {
  AIR,
  blockEntityTag,
  boxStateAt,
  CHEST,
  chestItems,
  chunkBytes,
  DEFAULTS,
  entityChunkBytes,
  entityTag,
  FACTS,
  flat,
  GRASS,
  MemoryWorld,
  type PaletteStyle,
  STAIRS_DEFAULT,
  STAIRS_EAST,
  STONE,
  type StateAt,
  TARGET,
  treeOf,
  withBlocks,
} from './save-builder';

const OVERWORLD = 'dimensions/minecraft/overworld';

function read(
  world: MemoryWorld,
  from: [number, number, number],
  to: [number, number, number],
  rest: Partial<Parameters<typeof readWorldBox>[2]> = {},
): Promise<WorldBoxRead> {
  return readWorldBox(world.reader, world.dir, {
    dimension: 'minecraft:overworld',
    from: { x: from[0], y: from[1], z: from[2] },
    to: { x: to[0], y: to[1], z: to[2] },
    facts: FACTS,
    dataVersion: TARGET,
    defaultStates: DEFAULTS,
    ...rest,
  });
}

async function refusal(run: Promise<unknown>): Promise<WorldBoxError> {
  try {
    await run;
  } catch (error) {
    if (error instanceof WorldBoxError) return error;
    throw error;
  }
  throw new Error('The read was not refused.');
}

/** Checks every cell of a box against the land it was read from. */
function expectBoxOf(box: WorldBoxRead, land: StateAt): void {
  const { origin } = box.report;
  const expected: [number, number, number, string][] = [];
  for (let y = 0; y < box.size[1]; y += 1) {
    for (let z = 0; z < box.size[2]; z += 1) {
      for (let x = 0; x < box.size[0]; x += 1) {
        const state = land(origin.x + x, origin.y + y, origin.z + z);
        if (state !== AIR && state !== 'minecraft:cave_air') expected.push([x, y, z, state]);
      }
    }
  }
  expect(box.blocks.length).toBe(expected.length * 4);
  const mismatches: string[] = [];
  expected.forEach(([x, y, z, state], i) => {
    const got = [
      box.blocks[i * 4],
      box.blocks[i * 4 + 1],
      box.blocks[i * 4 + 2],
      box.palette[box.blocks[i * 4 + 3] as number],
    ];
    if (got[0] !== x || got[1] !== y || got[2] !== z || got[3] !== state) {
      if (mismatches.length < 5) mismatches.push(`${[x, y, z, state]} read as ${got}`);
    }
  });
  expect(mismatches).toEqual([]);
}

const house: StateAt = withBlocks(
  flat(63),
  new Map([
    ['1,64,1', STAIRS_DEFAULT],
    ['2,64,1', STAIRS_EAST],
    ['3,64,2', CHEST],
    ['2,65,1', 'minecraft:cave_air'],
  ]),
);

function houseWorld(style: PaletteStyle = 'modern', statusKey: 'Status' | 'status' = 'Status') {
  const world = new MemoryWorld();
  world.addLand(`${OVERWORLD}/region`, [0, 0], [0, 0], house, {
    style,
    statusKey,
    blockEntities: [blockEntityTag('minecraft:chest', 3, 64, 2, { Items: chestItems() })],
  });
  return world;
}

describe('readWorldBox', () => {
  it('reads blocks, sorted by y, z, x, with a palette by first use and no air', async () => {
    const box = await read(houseWorld(), [0, 62, 0], [4, 66, 4]);
    expect(box.size).toEqual([5, 5, 5]);
    expect(box.palette).toEqual([STONE, GRASS, STAIRS_DEFAULT, STAIRS_EAST, CHEST]);
    expect(box.blocks).toBeInstanceOf(Int32Array);
    expect(box.blocks.length).toBe((25 + 25 + 3) * 4);
    expect([...box.blocks.subarray(0, 8)]).toEqual([0, 0, 0, 0, 1, 0, 0, 0]);
    expect(boxStateAt(box, 1, 2, 1)).toBe(STAIRS_DEFAULT);
    expect(boxStateAt(box, 2, 2, 1)).toBe(STAIRS_EAST);
    expect(boxStateAt(box, 3, 2, 2)).toBe(CHEST);
    expect(boxStateAt(box, 2, 3, 1)).toBeUndefined();
    expect(box.name).toBe('Test World');
    expect(box.dataVersion).toBe(TARGET);
    expect(box.report).toEqual({
      origin: { x: 0, y: 62, z: 0 },
      chunks: { read: 1, missing: [], notFull: [] },
      dataVersions: { oldest: TARGET, newest: TARGET },
      entitiesLeft: 0,
    });
    expectBoxOf(box, house);
  });

  it('gives a block entity its place in the box and its compound without x, y and z', async () => {
    const box = await read(houseWorld(), [1, 62, 1], [4, 66, 4]);
    expect(box.blockEntities).toHaveLength(1);
    const [chest] = box.blockEntities as [WorldBox['blockEntities'][number]];
    expect(chest.pos).toEqual([2, 2, 1]);
    const tree = treeOf(chest.nbt);
    expect([...tree.keys()].sort()).toEqual(['Items', 'components', 'id', 'keepPacked']);
    expect(tree.getString('id')).toBe('minecraft:chest');
    expect(tree.getList('Items').getCompound(0).getString('id')).toBe('minecraft:diamond');
    // A box beside the chest carries none.
    expect((await read(houseWorld(), [0, 62, 0], [2, 66, 4])).blockEntities).toEqual([]);
  });

  it.each([
    ['modern', 'Status'],
    ['modern', 'status'],
    ['named', 'Status'],
    ['named', 'status'],
    ['string', 'Status'],
  ] as const)('reads the %s palette form with the %s key alike', async (style, statusKey) => {
    const box = await read(houseWorld(style, statusKey), [0, 62, 0], [4, 66, 4]);
    expect(box.palette).toEqual([STONE, GRASS, STAIRS_DEFAULT, STAIRS_EAST, CHEST]);
    expectBoxOf(box, house);
  });

  it('expands a bare name to the default state only where the defaults know the block', async () => {
    const world = houseWorld();
    const box = await read(world, [1, 64, 1], [1, 64, 1], { defaultStates: new Map() });
    expect(box.palette).toEqual(['minecraft:oak_stairs']);
  });

  it('takes either corner first and reads across chunks, regions and zero', async () => {
    const land: StateAt = (x, y, z) => {
      if (y > 66) return AIR;
      if (y === 66) return (x + z) % 3 === 0 ? STAIRS_EAST : AIR;
      if (y === 65) return x === -17 || z === 15 ? 'minecraft:glass' : AIR;
      return (x ^ z) & 1 ? STONE : GRASS;
    };
    const world = new MemoryWorld();
    world.addLand(`${OVERWORLD}/region`, [-2, -2], [1, 1], land);
    const box = await read(world, [20, 70, 20], [-20, 60, -20]);
    expect(box.size).toEqual([41, 11, 41]);
    expect(box.report.origin).toEqual({ x: -20, y: 60, z: -20 });
    expect(box.report.chunks.read).toBe(16);
    expectBoxOf(box, land);
    const swapped = await read(world, [-20, 60, 20], [20, 70, -20]);
    expect(swapped.blocks).toEqual(box.blocks);
    expect(swapped.palette).toEqual(box.palette);
  });

  it('reads sections of more than sixteen states and across the section seam', async () => {
    const land: StateAt = (x, y, z) =>
      y < 40 || y > 50 ? AIR : `minecraft:block_${(x * 7 + y * 3 + z) % 37}`;
    const world = new MemoryWorld();
    world.addLand(`${OVERWORLD}/region`, [0, 0], [0, 0], land);
    const box = await read(world, [0, 38, 0], [15, 52, 15]);
    expect(box.palette).toHaveLength(37);
    expectBoxOf(box, land);
  });

  it('reads cave air as air', async () => {
    const world = new MemoryWorld();
    world.addLand(`${OVERWORLD}/region`, [0, 0], [0, 0], (_x, y) =>
      y < 10 ? 'minecraft:cave_air' : y === 10 ? STONE : AIR,
    );
    const box = await read(world, [0, 0, 0], [3, 12, 3]);
    expect(box.palette).toEqual([STONE]);
    expect(box.blocks.length).toBe(16 * 4);
  });

  describe('folders', () => {
    const marker =
      (state: string): StateAt =>
      (x, y, z) =>
        x === 5 && y === 70 && z === 5 ? state : AIR;
    const cases: [string, string, string, string][] = [
      ['the Overworld, 26.x', 'minecraft:overworld', '/saves/world', OVERWORLD],
      ['the Overworld, older', 'minecraft:overworld', '/saves/world', ''],
      [
        'the Nether, 26.x',
        'minecraft:the_nether',
        '/saves/world',
        'dimensions/minecraft/the_nether',
      ],
      ['the Nether, older', 'minecraft:the_nether', '/saves/world', 'DIM-1'],
      [
        'the Nether, Bukkit-style',
        'minecraft:the_nether',
        '/server/world',
        '/server/world_nether/DIM-1',
      ],
      ['the End, 26.x', 'minecraft:the_end', '/saves/world', 'dimensions/minecraft/the_end'],
      ['the End, older', 'minecraft:the_end', '/saves/world', 'DIM1'],
      ['the End, Bukkit-style', 'minecraft:the_end', '/server/world', '/server/world_the_end/DIM1'],
      ['a data pack’s own dimension', 'mypack:moon', '/saves/world', 'dimensions/mypack/moon'],
    ];
    it.each(cases)('finds %s', async (_name, dimension, dir, folder) => {
      const world = new MemoryWorld(dir);
      const base = folder === '' ? 'region' : `${folder}/region`;
      world.addLand(base, [0, 0], [0, 0], marker('minecraft:gold_block'));
      const entities = folder === '' ? 'entities' : `${folder}/entities`;
      world.addChunks(
        entities,
        new Map([
          ['0,0', entityChunkBytes(0, 0, [entityTag('minecraft:armor_stand', [5.5, 71, 5.5])])],
        ]),
      );
      const box = await read(world, [4, 69, 4], [6, 72, 6], { dimension });
      expect(box.palette).toEqual(['minecraft:gold_block']);
      expect([...box.blocks]).toEqual([1, 1, 1, 0]);
      expect(box.entities.map((entity) => entity.pos)).toEqual([[1.5, 2, 1.5]]);
    });

    it('prefers the 26.x folder when both are there', async () => {
      const world = new MemoryWorld();
      world.addLand(`${OVERWORLD}/region`, [0, 0], [0, 0], marker('minecraft:gold_block'));
      world.addLand('region', [0, 0], [0, 0], marker(STONE));
      expect((await read(world, [5, 70, 5], [5, 70, 5])).palette).toEqual(['minecraft:gold_block']);
    });

    it('never hands the reader a path with a step out in it', async () => {
      const world = new MemoryWorld('/server/world');
      const asked: string[] = [];
      await readWorldBox(
        async (path) => {
          asked.push(path);
          return world.files.get(path) ?? null;
        },
        '/server/world/',
        {
          dimension: 'minecraft:the_nether',
          from: { x: 0, y: 0, z: 0 },
          to: { x: 1, y: 1, z: 1 },
          facts: FACTS,
          dataVersion: TARGET,
          defaultStates: DEFAULTS,
        },
      );
      expect(asked).toContain('/server/world_nether/DIM-1/region/r.0.0.mca');
      expect(asked.filter((path) => path.includes('..') || path.includes('//'))).toEqual([]);
    });

    it('lists a dimension’s folders from the facts: the game’s, the older, the server’s', () => {
      expect(dimensionFolders(FACTS.save, 'minecraft:the_end')).toEqual([
        FACTS.save.folders.current['minecraft:the_end'],
        FACTS.save.folders.older['minecraft:the_end'],
        FACTS.save.folders.bukkit['minecraft:the_end'],
      ]);
      // The Overworld is in the same place in the older layout and on a server.
      expect(dimensionFolders(FACTS.save, 'minecraft:overworld')).toEqual([
        FACTS.save.folders.current['minecraft:overworld'],
        FACTS.save.folders.older['minecraft:overworld'],
      ]);
      expect(dimensionFolders(FACTS.save, 'mypack:moon')).toEqual([
        {
          region: 'dimensions/mypack/moon/region',
          entities: 'dimensions/mypack/moon/entities',
          poi: 'dimensions/mypack/moon/poi',
        },
      ]);
    });
  });

  describe('entities', () => {
    function entityWorld(): MemoryWorld {
      const world = new MemoryWorld();
      world.addLand(`${OVERWORLD}/region`, [0, 0], [1, 0], flat(63));
      world.addChunks(
        `${OVERWORLD}/entities`,
        new Map([
          [
            '0,0',
            entityChunkBytes(0, 0, [
              entityTag('minecraft:item_frame', [4.5, 65.5, 4.03125], {
                block_pos: new NbtIntArray([4, 65, 4]),
                Item: new NbtCompound().set('id', new NbtString('minecraft:clock')),
              }),
              entityTag('minecraft:glow_item_frame', [6.5, 65.5, 4.03125], {
                TileX: new NbtInt(6),
                TileY: new NbtInt(65),
                TileZ: new NbtInt(4),
              }),
              entityTag('minecraft:armor_stand', [8.5, 64, 8.5]),
              entityTag('minecraft:pig', [9.5, 64, 9.5]),
              entityTag('minecraft:item', [9.5, 64, 8.5]),
              entityTag('minecraft:armor_stand', [12.5, 90, 12.5]),
            ]),
          ],
          [
            '1,0',
            entityChunkBytes(1, 0, [
              entityTag('minecraft:painting', [17, 66, 5.03125], {
                block_pos: new NbtIntArray([16, 65, 5]),
                variant: new NbtString('minecraft:kebab'),
              }),
              entityTag('minecraft:cow', [30.5, 64, 9.5]),
            ]),
          ],
        ]),
      );
      return world;
    }

    it('takes item frames, armour stands and paintings and counts what it leaves', async () => {
      const box = await read(entityWorld(), [2, 62, 2], [20, 70, 12]);
      expect(box.entities.map((entity) => treeOf(entity.nbt).getString('id'))).toEqual([
        'minecraft:armor_stand',
        'minecraft:item_frame',
        'minecraft:glow_item_frame',
        'minecraft:painting',
      ]);
      expect(box.entities.map((entity) => entity.pos)).toEqual([
        [6.5, 2, 6.5],
        [2.5, 3.5, 2.03125],
        [4.5, 3.5, 2.03125],
        [15, 4, 3.03125],
      ]);
      expect(box.report.entitiesLeft).toBe(2);
    });

    it('drops Pos and UUID and gives a hanging entity’s block in the box', async () => {
      const box = await read(entityWorld(), [2, 62, 2], [20, 70, 12]);
      const frame = treeOf(box.entities[1]?.nbt as Uint8Array);
      expect([...frame.keys()].sort()).toEqual(['Item', 'block_pos', 'id']);
      expect(
        frame
          .getIntArray('block_pos')
          .getItems()
          .map((item) => item.getAsNumber()),
      ).toEqual([2, 3, 2]);
      expect(frame.getCompound('Item').getString('id')).toBe('minecraft:clock');
      const glow = treeOf(box.entities[2]?.nbt as Uint8Array);
      expect([glow.getNumber('TileX'), glow.getNumber('TileY'), glow.getNumber('TileZ')]).toEqual([
        4, 3, 2,
      ]);
      const painting = treeOf(box.entities[3]?.nbt as Uint8Array);
      expect(painting.getString('variant')).toBe('minecraft:kebab');
    });

    it('takes other kinds when asked', async () => {
      const box = await read(entityWorld(), [2, 62, 2], [20, 70, 12], {
        entityIds: new Set(['minecraft:pig']),
      });
      expect(box.entities.map((entity) => treeOf(entity.nbt).getString('id'))).toEqual([
        'minecraft:pig',
      ]);
      expect(box.report.entitiesLeft).toBe(5);
    });
  });

  describe('chunks that are not there or not ready', () => {
    it('reads a missing and an unfinished chunk as air and names them', async () => {
      const world = new MemoryWorld();
      world.addLand(`${OVERWORLD}/region`, [0, 0], [1, 0], flat(63), (cx) =>
        cx === 1 ? { status: 'minecraft:features' } : {},
      );
      const box = await read(world, [8, 62, 8], [40, 64, 8]);
      expect(box.report.chunks).toEqual({ read: 1, missing: [[2, 0]], notFull: [[1, 0]] });
      expect(box.blocks.length).toBe(8 * 2 * 4);
    });

    it('reads a world with no chunks at all as an empty box', async () => {
      const box = await read(new MemoryWorld(), [0, 0, 0], [3, 3, 3]);
      expect(box.blocks.length).toBe(0);
      expect(box.palette).toEqual([]);
      expect(box.dataVersion).toBeUndefined();
      expect(box.report.dataVersions).toBeNull();
      expect(box.report.chunks.missing).toEqual([[0, 0]]);
    });

    it('reads chunks of an older version and says the oldest', async () => {
      const world = new MemoryWorld();
      world.addLand(`${OVERWORLD}/region`, [0, 0], [1, 0], flat(63), (cx) =>
        cx === 0 ? { dataVersion: 2844, style: 'named', status: 'full' } : {},
      );
      const box = await read(world, [8, 63, 8], [24, 63, 8]);
      expect(box.blocks.length).toBe(17 * 4);
      expect(box.dataVersion).toBe(2844);
      expect(box.report.dataVersions).toEqual({ oldest: 2844, newest: TARGET });
    });

    it('reads a chunk kept in its own file', async () => {
      const world = new MemoryWorld();
      world.addChunks(
        `${OVERWORLD}/region`,
        new Map([['0,0', { nbt: chunkBytes(0, 0, flat(63)), external: true }]]),
      );
      expect(world.files.has(`/saves/world/${OVERWORLD}/region/c.0.0.mcc`)).toBe(true);
      expect((await read(world, [0, 63, 0], [1, 63, 1])).blocks.length).toBe(16);
    });

    it('reads an LZ4 chunk kept in its own file (type 4 + 128)', async () => {
      const world = new MemoryWorld();
      world.addChunks(
        `${OVERWORLD}/region`,
        new Map([
          ['0,0', { nbt: chunkBytes(0, 0, flat(63)), compression: 'lz4-stream', external: true }],
        ]),
      );
      const region = world.files.get(`/saves/world/${OVERWORLD}/region/r.0.0.mca`) as Uint8Array;
      expect(region[8192 + 4]).toBe(4 + 128);
      const box = await read(world, [0, 62, 0], [1, 63, 1]);
      expect(box.blocks.length).toBe(8 * 4);
      expect(boxStateAt(box, 1, 1, 1)).toBe(GRASS);
    });

    it('reads the Nether and a custom dimension of a save', async () => {
      const world = new MemoryWorld();
      world.addLand('dimensions/minecraft/the_nether/region', [0, 0], [0, 0], flat(40));
      world.addLand('dimensions/mymod/sky_islands/region', [0, 0], [0, 0], flat(90));
      const nether = await read(world, [0, 39, 0], [3, 41, 3], {
        dimension: 'minecraft:the_nether',
      });
      expect(boxStateAt(nether, 0, 1, 0)).toBe(GRASS);
      expect(nether.report.chunks.read).toBe(1);
      const custom = await read(world, [0, 89, 0], [3, 91, 3], { dimension: 'mymod:sky_islands' });
      expect(boxStateAt(custom, 2, 1, 2)).toBe(GRASS);
      // The Overworld of the same save has no land there.
      const overworld = await read(world, [0, 39, 0], [3, 41, 3]);
      expect(overworld.blocks.length).toBe(0);
      expect(overworld.report.chunks.missing).toEqual([[0, 0]]);
    });
  });

  describe('refusals', () => {
    const one = (options: Parameters<typeof chunkBytes>[3]) => {
      const world = new MemoryWorld();
      world.addLand(`${OVERWORLD}/region`, [0, 0], [1, 0], flat(63), (cx) =>
        cx === 1 ? (options ?? {}) : {},
      );
      return world;
    };
    const codeOf = async (world: MemoryWorld, rest = {}): Promise<WorldBoxErrorCode> =>
      (await refusal(read(world, [8, 62, 8], [24, 64, 8], rest))).code;

    it('refuses a folder without level.dat', async () => {
      const world = one({});
      world.files.delete('/saves/world/level.dat');
      expect(await codeOf(world)).toBe('world.no-level-dat');
    });

    it('refuses a level.dat that is not NBT', async () => {
      const world = one({});
      world.files.set('/saves/world/level.dat', new Uint8Array([1, 2, 3, 4, 5]));
      expect(await codeOf(world)).toBe('world.unreadable-level-dat');
    });

    it('refuses a world last saved before the oldest data version', async () => {
      const world = new MemoryWorld('/saves/world', { dataVersion: 2730, versionName: '1.17.1' });
      const error = await refusal(read(world, [0, 0, 0], [1, 1, 1]));
      expect(error.code).toBe('world.too-old');
      expect(error.message).toContain('1.17.1');
    });

    it('refuses a chunk saved before the oldest data version, in either layout', async () => {
      const error = await refusal(read(one({ dataVersion: 2843 }), [8, 62, 8], [24, 64, 8]));
      expect(error.code).toBe('world.too-old');
      expect(error.chunks).toEqual([[1, 0]]);
      expect(error.message).toContain('X 24, Z 8');
      expect(await codeOf(one({ oldLayout: true }))).toBe('world.too-old');
    });

    it('refuses a chunk newer than the target', async () => {
      const error = await refusal(read(one({ dataVersion: TARGET + 1 }), [8, 62, 8], [24, 64, 8]));
      expect(error.code).toBe('world.too-new');
      expect(error.chunks).toEqual([[1, 0]]);
    });

    it('refuses an entity chunk newer than the target', async () => {
      const world = one({});
      world.addChunks(
        `${OVERWORLD}/entities`,
        new Map([['1,0', entityChunkBytes(1, 0, [], TARGET + 1)]]),
      );
      expect(await codeOf(world)).toBe('world.too-new');
    });

    it('refuses a damaged chunk', async () => {
      const world = new MemoryWorld();
      const whole = chunkBytes(0, 0, flat(63));
      world.addChunks(
        `${OVERWORLD}/region`,
        new Map([['0,0', { nbt: whole.subarray(0, whole.length - 900), compression: 'none' }]]),
      );
      const error = await refusal(read(world, [0, 62, 0], [3, 64, 3]));
      expect(error.code).toBe('world.unreadable');
      expect(error.chunks).toEqual([[0, 0]]);
    });

    it('refuses a chunk whose section data does not fit its palette', async () => {
      const world = new MemoryWorld();
      const bytes = chunkBytes(0, 0, flat(63));
      // Shorten the first `data` array's length field by one long.
      const marker = new TextEncoder().encode('data');
      let at = -1;
      for (let i = 0; i < bytes.length - 4 && at === -1; i += 1) {
        if (marker.every((byte, n) => bytes[i + n] === byte) && bytes[i - 3] === 12) at = i + 4;
      }
      expect(at).toBeGreaterThan(0);
      const view = new DataView(bytes.buffer, bytes.byteOffset);
      view.setInt32(at, view.getInt32(at) - 1);
      world.addChunks(
        `${OVERWORLD}/region`,
        new Map([['0,0', { nbt: bytes, compression: 'none' }]]),
      );
      expect((await refusal(read(world, [0, -64, 0], [3, 80, 3]))).code).toBe('world.unreadable');
    });

    it('reads an LZ4 chunk and refuses a damaged one with the reason', async () => {
      const world = new MemoryWorld();
      world.addChunks(
        `${OVERWORLD}/region`,
        new Map([['0,0', { nbt: chunkBytes(0, 0, flat(63)), compression: 'lz4-stream' }]]),
      );
      const box = await read(world, [0, 62, 0], [3, 64, 3]);
      expect(boxStateAt(box, 0, 1, 0)).toBe(GRASS);
      const damaged = new MemoryWorld();
      damaged.addChunks(
        `${OVERWORLD}/region`,
        new Map([['0,0', { nbt: chunkBytes(0, 0, flat(63)), compression: 'none' }]]),
      );
      // A chunk whose type says LZ4 but whose bytes are not an LZ4Block stream.
      const file = `/saves/world/${OVERWORLD}/region/r.0.0.mca`;
      const bytes = damaged.files.get(file) as Uint8Array;
      bytes[8192 + 4] = 4;
      const error = await refusal(read(damaged, [0, 62, 0], [3, 64, 3]));
      expect(error.code).toBe('world.unreadable');
      expect(error.message).toContain('LZ4');
    });

    it('refuses a box past the size limit before reading a chunk', async () => {
      const world = one({});
      const error = await refusal(read(world, [0, 0, 0], [512, 10, 10]));
      expect(error.code).toBe('world.box-too-large');
      expect(error.message).toContain('513 by 11 by 11');
      expect((await refusal(read(world, [0, -64, 0], [1, 320, 1]))).code).toBe(
        'world.box-too-large',
      );
    });

    it('refuses a box with more blocks than the limit, with the count', async () => {
      const error = await refusal(
        read(one({}), [0, 60, 0], [15, 63, 15], {
          limits: { size: [512, 384, 512], blocks: 1000 },
        }),
      );
      expect(error.code).toBe('world.too-many-blocks');
      expect(error.count).toBe(1024);
      expect(error.message).toContain('1,024');
      const fits = await read(one({}), [0, 60, 0], [15, 63, 15], {
        limits: { size: [512, 384, 512], blocks: 1024 },
      });
      expect(fits.blocks.length).toBe(1024 * 4);
    });

    it('refuses when a file cannot be read', async () => {
      const world = one({});
      const error = await refusal(
        readWorldBox(
          async (path) => {
            if (path.endsWith('.mca')) throw new Error('EBUSY: resource busy or locked');
            return world.files.get(path) ?? null;
          },
          world.dir,
          {
            dimension: 'minecraft:overworld',
            from: { x: 0, y: 0, z: 0 },
            to: { x: 1, y: 1, z: 1 },
            facts: FACTS,
            dataVersion: TARGET,
            defaultStates: DEFAULTS,
          },
        ),
      );
      expect(error.code).toBe('world.read-failed');
      expect(error.message).toContain('EBUSY');
    });
  });
});

describe('worldBoxToNbt', () => {
  it('keeps a box whole, air entries and fractions included', async () => {
    const world = houseWorld();
    world.addChunks(
      `${OVERWORLD}/entities`,
      new Map([
        ['0,0', entityChunkBytes(0, 0, [entityTag('minecraft:armor_stand', [2.25, 64, 2.75])])],
      ]),
    );
    const read1 = await read(world, [0, 62, 0], [4, 66, 4]);
    const { report: _report, ...box } = read1;
    const withAir: WorldBox = {
      ...box,
      palette: [...box.palette, AIR],
      blocks: Int32Array.of(...box.blocks, 4, 4, 4, box.palette.length),
      author: 'Someone',
    };
    const back = worldBoxFromNbt(worldBoxToNbt(withAir));
    expect(back).toEqual(withAir);
    expect(back?.entities[0]?.pos).toEqual([2.25, 2, 2.75]);
    // It is NBT any reader opens.
    expect(treeOf(worldBoxToNbt(withAir)).getNumber('format')).toBe(1);
  });

  it('answers null for bytes that are not such a file', () => {
    expect(worldBoxFromNbt(new Uint8Array([10, 0, 0, 0]))).toBeNull();
    expect(worldBoxFromNbt(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(worldBoxFromNbt(chunkBytes(0, 0, flat(1), { minSection: 0, maxSection: 0 }))).toBeNull();
  });
});

describe('the byte readers', () => {
  it('build no NBT tree: the new world files import nothing from deepslate', () => {
    const dir = new URL('../../src/world/', import.meta.url);
    const files = ['box.ts', 'entities.ts', 'heights.ts', 'lock.ts', 'nbt-bytes.ts', 'write.ts'];
    expect(readdirSync(dir)).toEqual(expect.arrayContaining(files));
    for (const file of files) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      expect(source.match(/from 'deepslate[^']*'/g), file).toBeNull();
    }
  });
});
