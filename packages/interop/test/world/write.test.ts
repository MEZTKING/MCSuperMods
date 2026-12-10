import { NbtByte, NbtCompound, NbtFile, NbtIntArray, NbtString } from 'deepslate/nbt';
import { unzlibSync, zlibSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  decompressChunk,
  locateChunk,
  readWorldBox,
  type WorldBox,
  WorldBoxError,
  type WorldBoxRead,
  type WriteWorldBoxOptions,
  type WriteWorldBoxResult,
  worldBoxFromNbt,
  worldBoxToNbt,
  writeWorldBox,
} from '../../src/index';
import { rebuildRegion } from '../../src/world/write';
import {
  AIR,
  blockEntityTag,
  boxOf,
  boxStateAt,
  CHEST,
  type ChunkOptions,
  chestItems,
  chunkBytes,
  DEFAULTS,
  entityChunkBytes,
  entityTag,
  FACTS,
  flat,
  GLASS,
  GRASS,
  MemoryWorld,
  nbtOf,
  PLANKS,
  poiChunkBytes,
  SIGN,
  STAIRS_DEFAULT,
  STAIRS_EAST,
  STONE,
  TARGET,
  treeOf,
  treeStates,
  withBlocks,
} from './save-builder';

const BASE = 'dimensions/minecraft/overworld';
const REGION = `${BASE}/region`;
const ENTITIES = `${BASE}/entities`;
const POI = `${BASE}/poi`;
const NOW = 1_765_000_000_000;

type Written = Extract<WriteWorldBoxResult, { ok: true }>;

/** Random bytes that differ from call to call but not from run to run. */
function countedBytes(): (count: number) => Uint8Array {
  let n = 0;
  return (count) => {
    const out = new Uint8Array(count);
    for (let i = 0; i < count; i += 1) {
      out[i] = (n * 37 + 11) & 255;
      n += 1;
    }
    return out;
  };
}

function write(
  world: MemoryWorld,
  box: WorldBox,
  at: [number, number, number],
  rest: Partial<WriteWorldBoxOptions> = {},
  without: readonly ('randomBytes' | 'defaultStates')[] = [],
): Promise<WriteWorldBoxResult> {
  const options: WriteWorldBoxOptions = {
    dimension: 'minecraft:overworld',
    at: { x: at[0], y: at[1], z: at[2] },
    facts: FACTS,
    dataVersion: TARGET,
    defaultStates: DEFAULTS,
    randomBytes: countedBytes(),
    now: () => NOW,
    ...rest,
  };
  for (const key of without) delete options[key];
  return writeWorldBox(world, world.dir, box, options);
}

async function written(run: Promise<WriteWorldBoxResult>): Promise<Written> {
  const result = await run;
  if (!result.ok) throw new Error(`The write was refused: ${JSON.stringify(result)}`);
  return result;
}

function read(
  world: MemoryWorld,
  from: [number, number, number],
  to: [number, number, number],
  dimension = 'minecraft:overworld',
): Promise<WorldBoxRead> {
  return readWorldBox(world.reader, world.dir, {
    dimension,
    from: { x: from[0], y: from[1], z: from[2] },
    to: { x: to[0], y: to[1], z: to[2] },
    facts: FACTS,
    dataVersion: TARGET,
    defaultStates: DEFAULTS,
  });
}

/** A copy of a world: the same files, so a test may change it. */
function copyOf(world: MemoryWorld): MemoryWorld {
  const copy = new MemoryWorld(world.dir);
  for (const [path, bytes] of world.files) copy.files.set(path, bytes);
  return copy;
}

const chestNbt = (): Uint8Array =>
  nbtOf(
    new NbtCompound()
      .set('id', new NbtString('minecraft:chest'))
      .set('components', new NbtCompound())
      .set('keepPacked', new NbtByte(0))
      .set('Items', chestItems()),
  );

/**
 * A sign with its own components; `foreign` leaves out `keepPacked`, as a source other than a
 * save does.
 */
function signNbt(foreign = false): Uint8Array {
  const sign = new NbtCompound()
    .set('id', new NbtString('minecraft:sign'))
    .set('is_waxed', new NbtByte(1))
    .set('components', new NbtCompound().set('minecraft:custom_name', new NbtString('Sign')));
  if (!foreign) sign.set('keepPacked', new NbtByte(0));
  return nbtOf(sign);
}

/** A small house: a floor, glass walls, stairs, a chest, a sign, a frame and an armour stand. */
function house(extraCells: [number, number, number, string][] = []): WorldBox {
  const cells: [number, number, number, string][] = [];
  for (let z = 0; z < 12; z += 1) {
    for (let x = 0; x < 12; x += 1) {
      cells.push([x, 0, z, PLANKS]);
      if (x === 0 || x === 11 || z === 0 || z === 11)
        cells.push([x, 1, z, GLASS], [x, 2, z, GLASS]);
    }
  }
  cells.push([3, 1, 3, STAIRS_DEFAULT], [4, 1, 3, STAIRS_EAST], [5, 1, 5, CHEST], [6, 1, 5, SIGN]);
  cells.push(...extraCells);
  return boxOf([12, 4, 12], cells, {
    blockEntities: [
      { pos: [5, 1, 5], nbt: chestNbt() },
      { pos: [6, 1, 5], nbt: signNbt() },
    ],
    entities: [
      {
        pos: [7.5, 1, 7.5],
        nbt: nbtOf(new NbtCompound().set('id', new NbtString('minecraft:armor_stand'))),
      },
      {
        pos: [5.5, 2.5, 5.03125],
        nbt: nbtOf(
          new NbtCompound()
            .set('id', new NbtString('minecraft:item_frame'))
            .set('block_pos', new NbtIntArray([5, 2, 5]))
            .set('Item', new NbtCompound().set('id', new NbtString('minecraft:clock'))),
        ),
      },
    ],
    dataVersion: TARGET,
  });
}

const sectionsOf = (tree: NbtCompound): NbtCompound[] => tree.getList('sections', 10).getItems();
const sectionOf = (tree: NbtCompound, y: number): NbtCompound =>
  sectionsOf(tree).find((section) => section.getNumber('Y') === y) as NbtCompound;

/** A chunk as text without what a write may change, to compare the rest. */
function untouchedText(tree: NbtCompound, touched: ReadonlySet<number>): string {
  for (const key of ['Heightmaps', 'isLightOn', 'block_entities']) tree.delete(key);
  for (const section of sectionsOf(tree)) {
    section.delete('SkyLight');
    section.delete('BlockLight');
    if (touched.has(section.getNumber('Y'))) section.delete('block_states');
  }
  return tree.toString();
}

const land = flat(63);
let plain: MemoryWorld;

beforeAll(() => {
  plain = new MemoryWorld();
  plain.addLand(REGION, [-2, -2], [2, 2], land);
});

describe('writeWorldBox', () => {
  it.each([
    ['inside one region', [10, 64, 10]],
    ['across zero', [-22, 64, -7]],
    ['at a chunk’s corner', [16, 64, -16]],
  ] as const)('writes a box that reads back equal, %s', async (_name, at) => {
    const world = copyOf(plain);
    const box = house();
    const result = await written(write(world, box, [...at]));
    const back = await read(world, [...at], [at[0] + 11, at[1] + 3, at[2] + 11]);
    const { report, ...readBox } = back;
    expect(readBox).toEqual({ ...box, name: 'Test World' });
    expect(report.entitiesLeft).toBe(0);
    expect(result.chunks).toBe(at[0] === 16 ? 1 : 4);

    // The second opinion: every block, through the tree parser.
    const stateAt = treeStates(world, REGION);
    const wrong: string[] = [];
    for (let y = -1; y < 5; y += 1) {
      for (let z = -2; z < 14; z += 1) {
        for (let x = -2; x < 14; x += 1) {
          const expected = boxStateAt(box, x, y, z) ?? land(at[0] + x, at[1] + y, at[2] + z);
          const got = stateAt(at[0] + x, at[1] + y, at[2] + z);
          if (got !== expected && wrong.length < 5) wrong.push(`${x},${y},${z}: ${got}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('changes exactly the list in a touched chunk and nothing else in it', async () => {
    const world = copyOf(plain);
    const before = world.chunkTree(REGION, 0, 0) as NbtCompound;
    expect(before.has('Heightmaps')).toBe(true);
    expect(before.getNumber('isLightOn')).toBe(1);
    expect(sectionOf(before, 4).has('SkyLight')).toBe(true);
    await written(write(world, house(), [10, 64, 10]));
    for (const [cx, cz] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const after = world.chunkTree(REGION, cx, cz) as NbtCompound;
      expect(after.has('Heightmaps')).toBe(false);
      expect(after.get('isLightOn')?.isByte()).toBe(true);
      expect(after.getNumber('isLightOn')).toBe(0);
      expect(sectionsOf(after)).toHaveLength(24);
      for (const section of sectionsOf(after)) {
        expect(section.has('SkyLight') || section.has('BlockLight')).toBe(false);
      }
      expect(after.getString('Status')).toBe('minecraft:full');
      expect(after.getString('msm_test_keep')).toBe(`chunk ${cx} ${cz}`);
      const original = plain.chunkTree(REGION, cx, cz) as NbtCompound;
      expect(untouchedText(after, new Set([4]))).toBe(untouchedText(original, new Set([4])));
    }
  });

  it('adds the light flag and the block entity list to a chunk that has neither', async () => {
    const world = new MemoryWorld();
    const tree = NbtFile.read(chunkBytes(0, 0, land), { compression: 'none' });
    tree.root.delete('isLightOn');
    tree.root.delete('block_entities');
    world.addChunks(REGION, new Map([['0,0', tree.write()]]));
    await written(write(world, house(), [2, 64, 2]));
    const after = world.chunkTree(REGION, 0, 0) as NbtCompound;
    expect(after.getNumber('isLightOn')).toBe(0);
    expect(after.getList('block_entities', 10).length).toBe(2);
  });

  it('takes the list of what it changes from the facts, not from itself', async () => {
    const world = copyOf(plain);
    world.addChunks(POI, new Map([['0,0', poiChunkBytes([4])]]));
    const facts = {
      save: {
        ...FACTS.save,
        write: {
          ...FACTS.save.write,
          removedFromEverySection: ['SkyLight'],
          removedFromChunk: ['msm_test_keep'],
          chunkBytes: { isLightOn: 0, msm_flag: 7 },
          poiSectionBytes: {},
          blockEntity: { emptyCompounds: ['components', 'extra'], bytes: { keepPacked: 3 } },
        },
      },
    };
    const box = house();
    (box.blockEntities[1] as WorldBox['blockEntities'][number]).nbt = signNbt(true);
    const result = await written(write(world, box, [2, 64, 2], { facts }));
    const tree = world.chunkTree(REGION, 0, 0) as NbtCompound;
    expect(tree.has('Heightmaps')).toBe(true);
    expect(tree.has('msm_test_keep')).toBe(false);
    expect([tree.getNumber('isLightOn'), tree.getNumber('msm_flag')]).toEqual([0, 7]);
    expect(sectionOf(tree, 4).has('SkyLight')).toBe(false);
    expect(sectionOf(tree, 4).has('BlockLight')).toBe(true);
    const sign = tree.getList('block_entities', 10).getCompound(1);
    expect(sign.getNumber('keepPacked')).toBe(3);
    expect(sign.getCompound('extra').size).toBe(0);
    expect(result.files.filter((file) => file.includes('/poi/'))).toEqual([]);
  });

  it('leaves every neighbour as it was, byte for byte', async () => {
    const world = copyOf(plain);
    const path = `/saves/world/${REGION}/r.0.0.mca`;
    const original = world.files.get(path) as Uint8Array;
    await written(write(world, house(), [10, 64, 10]));
    const changed = new Set(['0,0', '1,0', '0,1', '1,1']);
    // Other region files are not written at all.
    for (const name of ['r.-1.-1.mca', 'r.-1.0.mca', 'r.0.-1.mca']) {
      const file = `/saves/world/${REGION}/${name}`;
      expect(world.files.get(file), name).toBe(plain.files.get(file));
    }
    const after = world.files.get(path) as Uint8Array;
    expect(after).not.toBe(original);
    const stamp = (file: Uint8Array, cx: number, cz: number): number =>
      new DataView(file.buffer, file.byteOffset).getUint32(
        4096 + (((cz & 31) << 5) | (cx & 31)) * 4,
      );
    for (let cz = 0; cz <= 2; cz += 1) {
      for (let cx = 0; cx <= 2; cx += 1) {
        const was = locateChunk(original, cx, cz)?.payload as Uint8Array;
        const is = locateChunk(after, cx, cz)?.payload as Uint8Array;
        if (changed.has(`${cx},${cz}`)) {
          expect(stamp(after, cx, cz)).toBe(NOW / 1000);
          expect(Buffer.compare(was, is)).not.toBe(0);
        } else {
          expect(stamp(after, cx, cz)).toBe(stamp(original, cx, cz));
          expect(Buffer.compare(was, is), `${cx},${cz}`).toBe(0);
        }
      }
    }
    expect(after.length % 4096).toBe(0);
  });

  it('marks the chunks beside the box to be lit again when asked, and changes nothing else in them', async () => {
    // Take it back out (B1130b, F6): light the building shed beside its chunks goes.
    const world = new MemoryWorld();
    // Three sections around the house (y 48 to 95) are all this needs: 36 chunks of the full
    // height took most of the test's 2.3 s, and it timed out on a busy machine.
    const sections = { minSection: 3, maxSection: 5 };
    world.addLand(REGION, [-2, -2], [3, 3], land, (cx, cz) =>
      cx === 2 && cz === -1 ? { ...sections, status: 'minecraft:features' } : sections,
    );
    const before = copyOf(world);
    const result = await written(write(world, house(), [10, 64, 10], { relightBeside: true }));
    expect(result.chunks).toBe(4);
    for (let cz = -2; cz <= 3; cz += 1) {
      for (let cx = -2; cx <= 3; cx += 1) {
        const after = world.chunkTree(REGION, cx, cz) as NbtCompound;
        const was = before.chunkTree(REGION, cx, cz) as NbtCompound;
        const under = cx >= 0 && cx <= 1 && cz >= 0 && cz <= 1;
        const beside = !under && cx >= -1 && cx <= 2 && cz >= -1 && cz <= 2;
        // The unfinished chunk is left alone, as is every chunk further away.
        const relit = beside && !(cx === 2 && cz === -1);
        if (under) continue;
        if (!relit) {
          expect(after.toString(), `${cx},${cz}`).toBe(was.toString());
          continue;
        }
        expect(after.getNumber('isLightOn'), `${cx},${cz}`).toBe(0);
        for (const section of sectionsOf(after)) {
          expect(section.has('SkyLight') || section.has('BlockLight')).toBe(false);
        }
        // Blocks and height maps stay: only the light goes.
        expect(after.has('Heightmaps')).toBe(true);
        for (const tree of [after, was]) {
          tree.delete('isLightOn');
          for (const section of sectionsOf(tree)) {
            section.delete('SkyLight');
            section.delete('BlockLight');
          }
        }
        expect(after.toString(), `${cx},${cz}`).toBe(was.toString());
      }
    }
  });

  it('marks the points of interest of the touched sections for rebuilding, and no others', async () => {
    const world = copyOf(plain);
    world.addChunks(
      POI,
      new Map([
        ['0,0', poiChunkBytes([3, 4, 5])],
        ['1,1', poiChunkBytes([4])],
        ['2,2', poiChunkBytes([4])],
      ]),
    );
    const far = world.chunkNbt(POI, 2, 2) as Uint8Array;
    await written(write(world, house(), [10, 64, 10]));
    const valid = (cx: number, cz: number, y: number): number =>
      (world.chunkTree(POI, cx, cz) as NbtCompound)
        .getCompound('Sections')
        .getCompound(String(y))
        .getNumber('Valid');
    expect([valid(0, 0, 3), valid(0, 0, 4), valid(0, 0, 5)]).toEqual([1, 0, 1]);
    expect(valid(1, 1, 4)).toBe(0);
    expect(world.chunkNbt(POI, 2, 2)).toEqual(far);
    expect(world.chunkNbt(POI, 1, 0)).toBeNull();
    // The rest of the chunk is as it was.
    const tree = world.chunkTree(POI, 0, 0) as NbtCompound;
    expect(tree.getNumber('DataVersion')).toBe(TARGET);
    expect(tree.getCompound('Sections').getCompound('4').has('Records')).toBe(true);
  });

  it('writes no points-of-interest file when no flag changes', async () => {
    const world = copyOf(plain);
    world.addChunks(POI, new Map([['0,0', poiChunkBytes([7])]]));
    const result = await written(write(world, house(), [10, 64, 10]));
    expect(result.files.filter((file) => file.includes('/poi/'))).toEqual([]);
  });

  describe('block entities', () => {
    it('writes them at their place with the keys the game gives every block entity', async () => {
      const world = copyOf(plain);
      const box = house();
      (box.blockEntities[1] as WorldBox['blockEntities'][number]).nbt = signNbt(true);
      await written(write(world, box, [2, 64, 2]));
      const list = (world.chunkTree(REGION, 0, 0) as NbtCompound).getList('block_entities', 10);
      const [chest, sign] = list.getItems() as [NbtCompound, NbtCompound];
      expect(list.length).toBe(2);
      expect([chest.getNumber('x'), chest.getNumber('y'), chest.getNumber('z')]).toEqual([
        7, 65, 7,
      ]);
      expect(chest.get('x')?.isInt()).toBe(true);
      expect(chest.getString('id')).toBe('minecraft:chest');
      expect(chest.getList('Items').getCompound(0).getNumber('count')).toBe(3);
      expect(chest.getCompound('components').size).toBe(0);
      expect(chest.get('keepPacked')?.isByte()).toBe(true);
      expect([sign.getNumber('x'), sign.getNumber('y'), sign.getNumber('z')]).toEqual([8, 65, 7]);
      // The sign brought its own components and lacked keepPacked.
      expect(sign.getCompound('components').getString('minecraft:custom_name')).toBe('Sign');
      expect(sign.getNumber('keepPacked')).toBe(0);
      expect(sign.getNumber('is_waxed')).toBe(1);
      expect([...sign.keys()].filter((key) => key === 'components')).toHaveLength(1);
    });

    it('replaces the ones under what it writes and keeps the others as they were', async () => {
      const world = new MemoryWorld();
      world.addLand(
        REGION,
        [0, 0],
        [1, 1],
        withBlocks(
          land,
          new Map([
            ['12,65,12', CHEST],
            ['15,65,15', CHEST],
            ['14,66,14', CHEST],
            ['3,70,3', SIGN],
          ]),
        ),
        (cx, cz) =>
          cx === 0 && cz === 0
            ? {
                blockEntities: [
                  blockEntityTag('minecraft:chest', 12, 65, 12, { Items: chestItems() }),
                  blockEntityTag('minecraft:chest', 15, 65, 15, { Old: new NbtByte(1) }),
                  blockEntityTag('minecraft:chest', 14, 66, 14, { Inside: new NbtByte(1) }),
                  blockEntityTag('minecraft:sign', 3, 70, 3, { Far: new NbtByte(1) }),
                ],
              }
            : {},
      );
      const result = await written(
        write(world, house([[2, 1, 2, 'minecraft:gold_block']]), [10, 64, 10]),
      );
      const list = (world.chunkTree(REGION, 0, 0) as NbtCompound)
        .getList('block_entities', 10)
        .getItems();
      // Kept: the chest in the house's air (no entry there) and the far sign. Gone: the chest
      // under the gold block, and the one where the house's own chest now stands.
      expect(list.map((entity) => [...entity.keys()].join(' '))).toEqual([
        'id x y z components keepPacked Inside',
        'id x y z components keepPacked Far',
        'id components keepPacked Items x y z',
      ]);
      expect(list.map((entity) => entity.has('Old'))).toEqual([false, false, false]);
      expect(result.covered.blockEntities.map((entity) => entity.pos)).toEqual([
        [2, 1, 2],
        [5, 1, 5],
      ]);
      const [under, replaced] = result.covered.blockEntities.map((entity) => treeOf(entity.nbt));
      expect(under?.getList('Items').length).toBe(1);
      expect(under?.has('x')).toBe(false);
      expect(replaced?.getNumber('Old')).toBe(1);
    });
  });

  describe('entities', () => {
    it('adds them with new UUIDs at their place, beside the ones already there', async () => {
      const world = copyOf(plain);
      world.addChunks(
        ENTITIES,
        new Map([
          [
            '1,1',
            entityChunkBytes(1, 1, [
              entityTag('minecraft:pig', [17.5, 64, 17.5], {}, [9, 9, 9, 9]),
            ]),
          ],
        ]),
      );
      const result = await written(write(world, house(), [10, 64, 10]));
      expect(world.chunkNbt(ENTITIES, 0, 1)).toBeNull();
      const frames = (world.chunkTree(ENTITIES, 0, 0) as NbtCompound).getList('Entities', 10);
      expect(frames.length).toBe(1);
      const frame = frames.getCompound(0);
      const numbers = (tree: NbtCompound, key: string): number[] =>
        (key === 'Pos' ? tree.getList(key) : tree.getIntArray(key))
          .getItems()
          .map((item) => item.getAsNumber());
      expect(frame.getString('id')).toBe('minecraft:item_frame');
      expect(numbers(frame, 'Pos')).toEqual([15.5, 66.5, 15.03125]);
      expect(frame.getList('Pos').getType()).toBe(6);
      expect(numbers(frame, 'block_pos')).toEqual([15, 66, 15]);
      expect(frame.getCompound('Item').getString('id')).toBe('minecraft:clock');
      const root = world.chunkTree(ENTITIES, 0, 0) as NbtCompound;
      expect(root.getNumber('DataVersion')).toBe(TARGET);
      expect(numbers(root, 'Position')).toEqual([0, 0]);

      const others = (world.chunkTree(ENTITIES, 1, 1) as NbtCompound).getList('Entities', 10);
      expect(others.getItems().map((entity) => entity.getString('id'))).toEqual([
        'minecraft:pig',
        'minecraft:armor_stand',
      ]);
      expect(numbers(others.getCompound(0), 'UUID')).toEqual([9, 9, 9, 9]);
      expect(numbers(others.getCompound(1), 'Pos')).toEqual([17.5, 65, 17.5]);

      // Chunk (0, 0) comes first, so the frame's UUID does.
      const uuids = [numbers(frame, 'UUID'), numbers(others.getCompound(1), 'UUID')];
      expect([...result.addedEntities]).toEqual(uuids.flat());
      expect(uuids[0]).not.toEqual(uuids[1]);
      for (const uuid of uuids) {
        expect(uuid).toHaveLength(4);
        expect(((uuid[1] as number) >>> 12) & 0xf).toBe(4);
        expect((uuid[2] as number) >>> 30).toBe(2);
      }
    });

    it('gives every write its own UUIDs by default', async () => {
      const first = await written(write(copyOf(plain), house(), [10, 64, 10], {}, ['randomBytes']));
      const second = await written(
        write(copyOf(plain), house(), [10, 64, 10], {}, ['randomBytes']),
      );
      expect(first.addedEntities).toHaveLength(8);
      expect([...first.addedEntities]).not.toEqual([...second.addedEntities]);
    });

    it('gives a hanging entity from another source the block it is in', async () => {
      const world = copyOf(plain);
      const box = boxOf([4, 4, 4], [[0, 0, 0, STONE]], {
        entities: [
          {
            pos: [1.5, 1.5, 1.03125],
            nbt: nbtOf(
              new NbtCompound()
                .set('id', new NbtString('minecraft:painting'))
                .set('block_pos', new NbtIntArray([-4000, 70, 9000])),
            ),
          },
        ],
      });
      await written(write(world, box, [0, 64, 0]));
      const painting = (world.chunkTree(ENTITIES, 0, 0) as NbtCompound)
        .getList('Entities', 10)
        .getCompound(0);
      expect(
        painting
          .getIntArray('block_pos')
          .getItems()
          .map((item) => item.getAsNumber()),
      ).toEqual([1, 65, 1]);
    });
  });

  describe('files', () => {
    it('writes each file beside itself first and moves it into place in one step', async () => {
      const world = copyOf(plain);
      world.addChunks(POI, new Map([['0,0', poiChunkBytes([4])]]));
      const result = await written(write(world, house(), [10, 64, 10]));
      const at = (folder: string): string => `/saves/world/${folder}/r.0.0.mca`;
      expect(world.steps).toEqual([
        { op: 'write', path: `${at(POI)}.msm-tmp` },
        { op: 'write', path: `${at(REGION)}.msm-tmp` },
        { op: 'mkdirp', path: `/saves/world/${ENTITIES}` },
        { op: 'write', path: `${at(ENTITIES)}.msm-tmp` },
        { op: 'rename', from: `${at(POI)}.msm-tmp`, to: at(POI) },
        { op: 'rename', from: `${at(REGION)}.msm-tmp`, to: at(REGION) },
        { op: 'rename', from: `${at(ENTITIES)}.msm-tmp`, to: at(ENTITIES) },
      ]);
      expect(result.files).toEqual([at(POI), at(REGION), at(ENTITIES)]);
      expect([...world.files.keys()].filter((path) => path.endsWith('.msm-tmp'))).toEqual([]);
    });

    it('writes each region file of a box across regions once', async () => {
      const world = copyOf(plain);
      const result = await written(write(world, house(), [-6, 64, -6]));
      expect(result.files.filter((file) => file.includes('/region/')).sort()).toEqual(
        ['r.-1.-1.mca', 'r.-1.0.mca', 'r.0.-1.mca', 'r.0.0.mca'].map(
          (name) => `/saves/world/${REGION}/${name}`,
        ),
      );
      expect(world.steps.filter((step) => step.op === 'rename')).toHaveLength(result.files.length);
    });

    it('removes its temporary files and says so when a move fails', async () => {
      const world = copyOf(plain);
      const region = `/saves/world/${REGION}/r.0.0.mca`;
      world.failRenameTo = region;
      await expect(write(world, house(), [10, 64, 10])).rejects.toThrow('rename refused');
      expect([...world.files.keys()].filter((path) => path.endsWith('.msm-tmp'))).toEqual([]);
      expect(world.files.get(region)).toBe(plain.files.get(region));
      expect(world.steps.filter((step) => step.op === 'remove').map((step) => step.path)).toEqual([
        `${region}.msm-tmp`,
        `/saves/world/${ENTITIES}/r.0.0.mca.msm-tmp`,
      ]);
    });

    it('hands over the covered box before it changes anything, and stops when that fails', async () => {
      const world = copyOf(plain);
      let stepsThen = -1;
      let seen: WorldBox | undefined;
      const result = await written(
        write(world, house(), [10, 63, 10], {
          beforeWrite: async (covered) => {
            stepsThen = world.steps.length;
            seen = covered;
          },
        }),
      );
      expect(stepsThen).toBe(0);
      expect(seen).toBe(result.covered);

      const other = copyOf(plain);
      await expect(
        write(other, house(), [10, 63, 10], {
          beforeWrite: () => Promise.reject(new Error('no room for the backup')),
        }),
      ).rejects.toThrow('no room for the backup');
      expect(other.steps).toEqual([]);
    });

    it('writes into the older folders and the Bukkit-style ones', async () => {
      const old = new MemoryWorld();
      old.addLand('region', [0, 0], [0, 0], land);
      const first = await written(write(old, house(), [2, 64, 2]));
      expect(first.files).toEqual([
        '/saves/world/region/r.0.0.mca',
        '/saves/world/entities/r.0.0.mca',
      ]);

      const server = new MemoryWorld('/server/world');
      server.addLand('/server/world_nether/DIM-1/region', [0, 0], [0, 0], land);
      const second = await written(
        write(server, house(), [2, 64, 2], { dimension: 'minecraft:the_nether' }),
      );
      expect(second.files).toEqual([
        '/server/world_nether/DIM-1/region/r.0.0.mca',
        '/server/world_nether/DIM-1/entities/r.0.0.mca',
      ]);
      const back = await read(server, [2, 64, 2], [13, 67, 13], 'minecraft:the_nether');
      expect(back.blocks).toEqual(house().blocks);
      expect(back.entities).toHaveLength(2);
    });

    it('puts a chunk too large for the region file in its own file', async () => {
      const world = new MemoryWorld();
      world.addLand(REGION, [0, 0], [1, 0], land);
      const huge = new Uint8Array(1_100_000).fill(7);
      const box = boxOf([1, 1, 1], [[0, 0, 0, STONE]]);
      const result = await written(write(world, box, [3, 70, 3], { deflate: () => huge }));
      const folder = `/saves/world/${REGION}`;
      expect(result.files).toEqual([`${folder}/c.0.0.mcc`, `${folder}/r.0.0.mca`]);
      expect(world.files.get(`${folder}/c.0.0.mcc`)).toEqual(huge);
      const region = world.files.get(`${folder}/r.0.0.mca`) as Uint8Array;
      expect(locateChunk(region, 0, 0)).toMatchObject({ external: true, compression: 2 });
      expect(locateChunk(region, 1, 0)?.external).toBe(false);
    });
  });

  describe('what was there', () => {
    function lived(): MemoryWorld {
      const world = new MemoryWorld();
      world.addLand(
        REGION,
        [0, 0],
        [1, 1],
        withBlocks(
          land,
          new Map([
            ['12,64,12', CHEST],
            ['30,64,30', SIGN],
            ['13,65,13', 'minecraft:cave_air'],
          ]),
        ),
        (cx, cz) => ({
          blockEntities:
            cx === 0 && cz === 0
              ? [blockEntityTag('minecraft:chest', 12, 64, 12, { Items: chestItems() })]
              : cx === 1 && cz === 1
                ? [blockEntityTag('minecraft:sign', 30, 64, 30)]
                : [],
        }),
      );
      world.addChunks(
        ENTITIES,
        new Map([
          [
            '0,0',
            entityChunkBytes(0, 0, [
              entityTag('minecraft:pig', [3.5, 64, 3.5]),
              entityTag('minecraft:armor_stand', [13.5, 64, 13.5], {}, [5, 6, 7, 8]),
            ]),
          ],
        ]),
      );
      return world;
    }
    const builds = (): WorldBox =>
      house([
        [2, 1, 2, 'minecraft:gold_block'],
        [3, 2, 3, PLANKS],
      ]);

    it('answers what it covered: the state under every entry, air included', async () => {
      const world = lived();
      const box = builds();
      const { covered } = await written(write(world, box, [10, 63, 10]));
      expect(covered.size).toEqual(box.size);
      expect(covered.blocks.length).toBe(box.blocks.length);
      expect(covered.dataVersion).toBe(TARGET);
      expect(new Set(covered.palette)).toEqual(new Set([GRASS, AIR, CHEST, 'minecraft:cave_air']));
      for (let i = 0; i < box.blocks.length; i += 4) {
        expect([...covered.blocks.subarray(i, i + 3)]).toEqual([...box.blocks.subarray(i, i + 3)]);
      }
      expect(boxStateAt(covered, 0, 0, 0)).toBe(GRASS);
      expect(boxStateAt(covered, 0, 1, 0)).toBe(AIR);
      expect(boxStateAt(covered, 2, 1, 2)).toBe(CHEST);
      expect(boxStateAt(covered, 3, 2, 3)).toBe('minecraft:cave_air');
      expect(covered.blockEntities.map((entity) => entity.pos)).toEqual([[2, 1, 2]]);
      expect(covered.entities).toEqual([]);
    });

    it('takes the building back out when the covered box is written back', async () => {
      const world = lived();
      const whole = (): Promise<WorldBoxRead> => read(world, [0, 56, 0], [31, 72, 31]);
      const before = await whole();
      const cave = treeStates(world, REGION)(13, 65, 13);
      const first = await written(write(world, builds(), [10, 63, 10]));
      expect((await whole()).blocks).not.toEqual(before.blocks);

      // The covered box survives being stored.
      const stored = worldBoxFromNbt(worldBoxToNbt(first.covered)) as WorldBox;
      expect(stored).toEqual(first.covered);
      const second = await written(
        write(world, stored, [10, 63, 10], { removeEntities: first.addedEntities }),
      );
      const after = await whole();
      expect(after.palette).toEqual(before.palette);
      expect(after.blocks).toEqual(before.blocks);
      expect(after.blockEntities).toEqual(before.blockEntities);
      expect(after.entities).toEqual(before.entities);
      expect(treeStates(world, REGION)(13, 65, 13)).toBe(cave);
      const entities = (world.chunkTree(ENTITIES, 0, 0) as NbtCompound).getList('Entities', 10);
      expect(entities.getItems().map((entity) => entity.getString('id'))).toEqual([
        'minecraft:pig',
        'minecraft:armor_stand',
      ]);
      expect(second.addedEntities).toHaveLength(0);
      // What the second write covered is the building.
      const built = builds();
      for (let i = 0; i < built.blocks.length; i += 4) {
        const [x, y, z] = built.blocks.subarray(i, i + 3) as unknown as [number, number, number];
        expect(boxStateAt(second.covered, x, y, z)).toBe(boxStateAt(built, x, y, z));
      }
      expect(second.covered.blockEntities.map((entity) => entity.pos)).toEqual([
        [5, 1, 5],
        [6, 1, 5],
      ]);
    });

    it('writes air where the box says air and keeps the world where it says nothing', async () => {
      const world = copyOf(plain);
      const box = boxOf(
        [3, 1, 1],
        [
          [0, 0, 0, AIR],
          [2, 0, 0, STONE],
        ],
      );
      const { covered } = await written(write(world, box, [10, 63, 10]));
      const stateAt = treeStates(world, REGION);
      expect([stateAt(10, 63, 10), stateAt(11, 63, 10), stateAt(12, 63, 10)]).toEqual([
        AIR,
        GRASS,
        STONE,
      ]);
      expect(covered.palette).toEqual([GRASS]);
    });
  });

  describe('palettes and sections', () => {
    const paletteOf = (world: MemoryWorld, y: number): string[] =>
      sectionOf(world.chunkTree(REGION, 0, 0) as NbtCompound, y)
        .getCompound('block_states')
        .getList('palette', 10)
        .getItems()
        .map((entry) => entry.toString());

    const mixed = (): WorldBox =>
      boxOf(
        [5, 1, 1],
        [
          [0, 0, 0, STAIRS_DEFAULT],
          [1, 0, 0, STAIRS_EAST],
          [2, 0, 0, 'stone'],
          [3, 0, 0, 'minecraft:oak_stairs[facing=west]'],
          [
            4,
            0,
            0,
            'minecraft:oak_stairs[waterlogged=false,shape=straight,half=bottom,facing=east]',
          ],
        ],
      );

    it('writes a default state by its bare name and any other with its properties', async () => {
      const world = copyOf(plain);
      await written(write(world, mixed(), [0, 64, 0]));
      expect(paletteOf(world, 4)).toEqual([
        '{:"minecraft:air"}',
        '{:"minecraft:oak_stairs"}',
        '{id:"minecraft:oak_stairs",properties:{facing:"east",half:"bottom",shape:"straight",waterlogged:"false"}}',
        '{:"minecraft:stone"}',
        '{id:"minecraft:oak_stairs",properties:{facing:"west",half:"bottom",shape:"straight",waterlogged:"false"}}',
      ]);
      const stateAt = treeStates(world, REGION);
      expect(stateAt(3, 64, 0)).toBe(
        'minecraft:oak_stairs[facing=west,half=bottom,shape=straight,waterlogged=false]',
      );
      expect(stateAt(4, 64, 0)).toBe(STAIRS_EAST);
    });

    it('writes every state with its id when it has no defaults', async () => {
      const world = copyOf(plain);
      await written(write(world, mixed(), [0, 64, 0], {}, ['defaultStates']));
      expect(paletteOf(world, 4).slice(0, 4)).toEqual([
        '{:"minecraft:air"}',
        '{id:"minecraft:oak_stairs",properties:{facing:"north",half:"bottom",shape:"straight",waterlogged:"false"}}',
        '{id:"minecraft:oak_stairs",properties:{facing:"east",half:"bottom",shape:"straight",waterlogged:"false"}}',
        '{id:"minecraft:stone"}',
      ]);
    });

    it('keeps the entries a section has, in the form it has them', async () => {
      const world = new MemoryWorld();
      world.addLand(REGION, [0, 0], [0, 0], land, { style: 'named' });
      await written(write(world, boxOf([1, 1, 1], [[0, 0, 0, PLANKS]]), [0, 62, 0]));
      expect(paletteOf(world, 3)).toEqual([
        '{Name:"minecraft:stone"}',
        '{Name:"minecraft:grass_block",Properties:{snowy:"false"}}',
        '{:"minecraft:oak_planks"}',
      ]);
      const text = new MemoryWorld();
      text.addLand(REGION, [0, 0], [0, 0], land, { style: 'string' });
      await written(write(text, boxOf([1, 1, 1], [[0, 0, 0, PLANKS]]), [0, 62, 0]));
      expect(treeStates(text, REGION)(0, 62, 0)).toBe(PLANKS);
      expect(treeStates(text, REGION)(1, 62, 0)).toBe(STONE);
      expect(treeStates(text, REGION)(1, 63, 0)).toBe(GRASS);
    });

    it('widens a section past sixteen states and reads back equal', async () => {
      const world = copyOf(plain);
      const cells: [number, number, number, string][] = [];
      for (let y = 0; y < 3; y += 1) {
        for (let z = 0; z < 16; z += 1) {
          for (let x = 0; x < 16; x += 1) {
            cells.push([x, y, z, `minecraft:block_${(x * 5 + y * 11 + z * 3) % 41}`]);
          }
        }
      }
      const box = boxOf([16, 3, 16], cells);
      await written(write(world, box, [0, 61, 0]));
      const states = sectionOf(world.chunkTree(REGION, 0, 0) as NbtCompound, 3).getCompound(
        'block_states',
      );
      // 41 new states and the stone below them; the grass is all written over, so its entry
      // goes. 42 states: 6 bits, ten cells a long.
      expect(states.getList('palette').length).toBe(42);
      expect(states.getLongArray('data').length).toBe(410);
      const back = await read(world, [0, 61, 0], [15, 63, 15]);
      expect(back.palette).toEqual(box.palette);
      expect(back.blocks).toEqual(box.blocks);
      const stateAt = treeStates(world, REGION);
      expect(stateAt(7, 60, 7)).toBe(STONE);
      expect(stateAt(15, 63, 15)).toBe(boxStateAt(box, 15, 2, 15));
    });

    it('drops an entry no block uses, down to a section of one state without data', async () => {
      const world = new MemoryWorld();
      world.addLand(REGION, [0, 0], [0, 0], withBlocks(land, new Map([['3,85,3', STONE]])));
      const tree = (): NbtCompound =>
        sectionOf(world.chunkTree(REGION, 0, 0) as NbtCompound, 5).getCompound('block_states');
      expect(tree().getList('palette').length).toBe(2);
      await written(write(world, boxOf([1, 1, 1], [[0, 0, 0, AIR]]), [3, 85, 3]));
      expect(tree().getList('palette').length).toBe(1);
      expect(tree().has('data')).toBe(false);
      // And back up: one block into a section of air.
      await written(write(world, boxOf([1, 1, 1], [[0, 0, 0, GLASS]]), [4, 86, 4]));
      expect(tree().getList('palette').length).toBe(2);
      expect(tree().getLongArray('data').length).toBe(256);
      expect(treeStates(world, REGION)(4, 86, 4)).toBe(GLASS);
      expect(treeStates(world, REGION)(3, 85, 3)).toBe(AIR);
    });
  });

  describe('refusals', () => {
    function worldWith(options: (cx: number, cz: number) => ChunkOptions | null): MemoryWorld {
      const world = new MemoryWorld();
      const chunks = new Map<string, Uint8Array>();
      for (let cz = 0; cz <= 1; cz += 1) {
        for (let cx = 0; cx <= 1; cx += 1) {
          const chunk = options(cx, cz);
          if (chunk !== null) chunks.set(`${cx},${cz}`, chunkBytes(cx, cz, land, chunk));
        }
      }
      world.addChunks(REGION, chunks);
      return world;
    }
    const only10 =
      (options: ChunkOptions | null) =>
      (cx: number, cz: number): ChunkOptions | null =>
        cx === 1 && cz === 0 ? options : {};

    it.each([
      ['is not in the save', null, 'missing'],
      ['is not finished', { status: 'minecraft:features' }, 'not_full'],
      ['carries the status of an older game', { status: 'full' }, 'not_full'],
      ['was saved by an older version', { dataVersion: TARGET - 1 }, 'old_version'],
      ['was saved before the layout read', { oldLayout: true }, 'old_version'],
      ['was saved by a newer version', { dataVersion: TARGET + 1 }, 'newer_version'],
    ] as const)('refuses when a chunk %s, and writes nothing', async (_name, options, reason) => {
      const world = worldWith(only10(options));
      const result = await write(world, house(), [10, 64, 10]);
      expect(result).toEqual({ ok: false, reason: 'chunks', chunks: [{ x: 1, z: 0, reason }] });
      expect(world.steps).toEqual([]);
    });

    it('takes the target’s own status key and name only', async () => {
      const lower = worldWith(() => ({ statusKey: 'status' }));
      expect((await write(lower, house(), [10, 64, 10])).ok).toBe(true);
      const none = worldWith(() => ({ statusKey: null }));
      expect(await write(none, house(), [10, 64, 10])).toMatchObject({
        ok: false,
        reason: 'chunks',
      });
    });

    it('refuses a chunk it cannot read', async () => {
      const world = new MemoryWorld();
      world.addChunks(
        REGION,
        new Map([
          ['0,0', { nbt: chunkBytes(0, 0, land) }],
          ['1,0', { nbt: chunkBytes(1, 0, land), compression: 'lz4' as const }],
        ]),
      );
      const result = await write(world, boxOf([20, 1, 1], [[0, 0, 0, STONE]]), [0, 64, 0]);
      expect(result).toEqual({
        ok: false,
        reason: 'chunks',
        chunks: [{ x: 1, z: 0, reason: 'unreadable' }],
      });
    });

    it('writes into an LZ4 chunk of a server save and stores it as zlib', async () => {
      const world = new MemoryWorld();
      world.addChunks(
        REGION,
        new Map([['0,0', { nbt: chunkBytes(0, 0, land), compression: 'lz4-stream' as const }]]),
      );
      await written(write(world, boxOf([1, 1, 1], [[0, 0, 0, STONE]]), [3, 70, 4]));
      const region = world.files.get(`${world.dir}/${REGION}/r.0.0.mca`) as Uint8Array;
      expect(region[8192 + 4]).toBe(2);
      expect(treeStates(world, REGION)(3, 70, 4)).toBe(STONE);
    });

    it('lists every chunk that refuses, each with its reason', async () => {
      const world = worldWith((cx, cz) =>
        cx === 0 && cz === 0 ? {} : cx === 1 && cz === 1 ? null : { dataVersion: TARGET - 5 },
      );
      expect(await write(world, house(), [10, 64, 10])).toEqual({
        ok: false,
        reason: 'chunks',
        chunks: [
          { x: 1, z: 0, reason: 'old_version' },
          { x: 0, z: 1, reason: 'old_version' },
          { x: 1, z: 1, reason: 'missing' },
        ],
      });
    });

    it('checks every chunk under the box, also one it would not change', async () => {
      const world = worldWith((cx) => (cx === 1 ? null : {}));
      const box = boxOf([14, 1, 20], [[0, 0, 0, STONE]]);
      expect(await write(world, box, [4, 64, 4])).toMatchObject({
        ok: false,
        chunks: [
          { x: 1, z: 0, reason: 'missing' },
          { x: 1, z: 1, reason: 'missing' },
        ],
      });
    });

    it.each([
      ['above', 318],
      ['below', -66],
    ])('refuses a box that reaches %s the dimension', async (_name, y) => {
      const world = copyOf(plain);
      const result = await write(world, house(), [2, y, 2]);
      expect(result).toEqual({
        ok: false,
        reason: 'chunks',
        chunks: [{ x: 0, z: 0, reason: 'outside_height' }],
      });
      // The top and the bottom themselves are fine.
      expect((await write(copyOf(plain), house(), [2, y === 318 ? 316 : -64, 2])).ok).toBe(true);
    });

    it('refuses to add entities to an entity chunk of another version', async () => {
      const world = copyOf(plain);
      world.addChunks(ENTITIES, new Map([['0,0', entityChunkBytes(0, 0, [], TARGET - 1)]]));
      expect(await write(world, house(), [2, 64, 2])).toEqual({
        ok: false,
        reason: 'chunks',
        chunks: [{ x: 0, z: 0, reason: 'old_version' }],
      });
      expect(world.steps).toEqual([]);
    });

    it('refuses block entities and entities of another data version, but not bare blocks', async () => {
      const world = copyOf(plain);
      const old = { ...house(), dataVersion: 3465 };
      expect(await write(world, old, [2, 64, 2])).toEqual({
        ok: false,
        reason: 'other_data_version',
        dataVersion: 3465,
      });
      expect(world.steps).toEqual([]);
      const bare = { ...old, blockEntities: [], entities: [] };
      expect((await write(world, bare, [2, 64, 2])).ok).toBe(true);
    });

    it('throws for a folder that is not a world', async () => {
      const world = copyOf(plain);
      world.files.delete('/saves/world/level.dat');
      const error = await write(world, house(), [2, 64, 2]).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(WorldBoxError);
      expect((error as WorldBoxError).code).toBe('world.no-level-dat');
    });
  });

  it('writes a dense 48-cube in at most a second', async () => {
    const world = new MemoryWorld();
    world.addLand(REGION, [0, 0], [3, 3], land);
    const palette = Array.from({ length: 12 }, (_, i) => `minecraft:block_${i}`);
    const blocks = new Int32Array(48 * 48 * 48 * 4);
    let i = 0;
    for (let y = 0; y < 48; y += 1) {
      for (let z = 0; z < 48; z += 1) {
        for (let x = 0; x < 48; x += 1) {
          blocks.set([x, y, z, (x * 3 + y * 5 + z * 7 + ((x * z) >> 3)) % 12], i);
          i += 4;
        }
      }
    }
    const box: WorldBox = { size: [48, 48, 48], palette, blocks, blockEntities: [], entities: [] };
    let best = Number.POSITIVE_INFINITY;
    let last: MemoryWorld = world;
    for (let run = 0; run < 3 && best > 500; run += 1) {
      last = copyOf(world);
      const start = performance.now();
      const result = await written(write(last, box, [5, 64, 5]));
      best = Math.min(best, performance.now() - start);
      expect(result.chunks).toBe(16);
    }
    const back = await read(last, [5, 64, 5], [52, 111, 52]);
    // Compared by hand: a failed `toEqual` would print 442,368 numbers.
    expect(back.blocks.length).toBe(blocks.length);
    let firstWrong = -1;
    for (let n = 0; n < blocks.length && firstWrong === -1; n += 4) {
      const same =
        back.blocks[n] === blocks[n] &&
        back.blocks[n + 1] === blocks[n + 1] &&
        back.blocks[n + 2] === blocks[n + 2] &&
        back.palette[back.blocks[n + 3] as number] === palette[blocks[n + 3] as number];
      if (!same) firstWrong = n / 4;
    }
    expect(firstWrong).toBe(-1);
    expect(best).toBeLessThanOrEqual(1000);
  });
});

describe('rebuildRegion', () => {
  const chunk = (text: string): Uint8Array => zlibSync(new TextEncoder().encode(text.repeat(500)));
  const textOf = (region: Uint8Array, x: number, z: number): string => {
    const stored = locateChunk(region, x, z);
    if (stored === null) return '';
    return new TextDecoder()
      .decode(decompressChunk(stored.compression, stored.payload))
      .slice(0, 3);
  };
  const header = (region: Uint8Array, index: number): [number, number] => {
    const view = new DataView(region.buffer, region.byteOffset);
    return [view.getUint32(index * 4), view.getUint32(4096 + index * 4)];
  };

  /** Bytes that do not compress. */
  const noise = (count: number): Uint8Array => {
    const out = new Uint8Array(count);
    let seed = 12345;
    for (let i = 0; i < count; i += 1) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      out[i] = seed >>> 16;
    }
    return out;
  };

  it('makes a new file of whole sectors', () => {
    const { bytes, external } = rebuildRegion(null, new Map([[33, chunk('one')]]), 77);
    expect(bytes.length).toBe(3 * 4096);
    expect(header(bytes, 33)).toEqual([(2 << 8) | 1, 77]);
    expect(textOf(bytes, 1, 1)).toBe('one');
    expect(external.size).toBe(0);
  });

  it('replaces chunks and carries the others over with their time stamps', () => {
    const first = rebuildRegion(
      null,
      new Map([
        [0, chunk('aaa')],
        [5, zlibSync(noise(30_000))],
        [1023, chunk('ccc')],
      ]),
      100,
    ).bytes;
    const second = rebuildRegion(
      first,
      new Map([
        [5, chunk('bbb')],
        [64, chunk('ddd')],
      ]),
      200,
    ).bytes;
    expect([
      textOf(second, 0, 0),
      textOf(second, 5, 0),
      textOf(second, 0, 2),
      textOf(second, 31, 31),
    ]).toEqual(['aaa', 'bbb', 'ddd', 'ccc']);
    expect([
      header(second, 0)[1],
      header(second, 5)[1],
      header(second, 64)[1],
      header(second, 1023)[1],
    ]).toEqual([100, 200, 200, 100]);
    // The large chunk gave its sectors back.
    expect(second.length).toBeLessThan(first.length);
    expect(second.length).toBe((2 + 4) * 4096);
    expect(unzlibSync(locateChunk(second, 0, 0)?.payload as Uint8Array)).toEqual(
      unzlibSync(locateChunk(first, 0, 0)?.payload as Uint8Array),
    );
  });

  it('hands back a chunk past 255 sectors for its own file and leaves a stub', () => {
    const huge = new Uint8Array(255 * 4096);
    const { bytes, external } = rebuildRegion(null, new Map([[2, huge]]), 5);
    expect(external.get(2)).toBe(huge);
    expect(bytes.length).toBe(3 * 4096);
    expect([...bytes.subarray(8192, 8197)]).toEqual([0, 0, 0, 1, 130]);
    const fits = rebuildRegion(null, new Map([[2, new Uint8Array(255 * 4096 - 5)]]), 5);
    expect(fits.external.size).toBe(0);
    expect(header(fits.bytes, 2)[0]).toBe((2 << 8) | 255);
  });
});
