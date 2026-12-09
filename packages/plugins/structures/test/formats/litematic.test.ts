import { readFileSync } from 'node:fs';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  LITEMATIC_SUB_VERSION,
  LITEMATIC_VERSION,
  litematicBits,
  packLitematicStates,
  readLitematic,
  readSchem,
  unpackLitematicStates,
  writeLitematic,
} from '../../src/formats/index';
import { parseSnbt, printSnbt, readNbt } from '../../src/nbt/binary';
import {
  compound,
  file,
  int,
  litematicFile,
  hut as makeHut,
  packWithBigInts,
  type TestRegion,
} from './support/build';
import { cells, expectWellFormed, plain, snbt } from './support/compare';

const target = (builtInTargets[0] as TargetBundle).target;
const hut = () => makeHut(target.dataVersion);
const codes = (result: { problems: { code: string }[] }) => result.problems.map((p) => p.code);

/** The seeded numbers the B1112 spike filled its three regions with. */
function sequence(): (n: number) => number {
  let seed = 5;
  return (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 7) % n;
  };
}

/**
 * A region filled as the spike's were: for every position in the order y, z, x, a block of the
 * palette unless the draw falls under the share of air.
 */
function fill(
  next: (n: number) => number,
  extent: [number, number, number],
  states: string[],
  airShare: number,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < extent[0] * extent[1] * extent[2]; i += 1) {
    out.push(next(100) >= airShare ? next(states.length) + 1 : 0);
  }
  return out;
}

const names = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `ex:${prefix}_${i}[axis=${'xyz'[i % 3]}]`);

/** The spike's file: three regions, one with a negative size, at 3, 5 and 9 bits an entry. */
function threeRegions(): { regions: TestRegion[]; expected: Map<string, string> } {
  const next = sequence();
  const CHEST = 'minecraft:chest[facing=north,type=single,waterlogged=false]';
  // The spike filled the region with negative sizes first.
  const negative: TestRegion = {
    name: 'negative sizes',
    position: [30, 5, 25],
    size: [-7, -3, -9],
    palette: ['minecraft:air', ...names('n', 19), CHEST],
    cells: fill(next, [7, 3, 9], names('n', 19), 30),
    tileEntities: [
      parseSnbt(
        '{id:"minecraft:chest",x:2,y:1,z:3,Items:[{Slot:4b,id:"minecraft:gold_ingot",count:7}]}',
      ),
    ],
    entities: [
      parseSnbt(
        '{id:"minecraft:armor_stand",Pos:[-2.5d,-1.0d,-3.5d],Rotation:[0f,0f],UUID:[I;1,2,3,4]}',
      ),
    ],
  };
  negative.cells[(1 * 9 + 3) * 7 + 2] = 20;
  const main: TestRegion = {
    name: 'main',
    position: [0, 0, 0],
    size: [20, 6, 15],
    palette: ['minecraft:air', ...names('m', 4)],
    cells: fill(next, [20, 6, 15], names('m', 4), 20),
  };
  const big: TestRegion = {
    name: 'big',
    position: [0, 10, 0],
    size: [13, 9, 11],
    palette: ['minecraft:air', ...names('b', 300)],
    cells: fill(next, [13, 9, 11], names('b', 300), 5),
  };
  // Where every block lies in the one box: its region's smallest corner plus its place there.
  const expected = new Map<string, string>();
  const corners: [TestRegion, number[], number[]][] = [
    [main, [0, 0, 0], [20, 6, 15]],
    [negative, [24, 3, 17], [7, 3, 9]],
    [big, [0, 10, 0], [13, 9, 11]],
  ];
  for (const [region, min, extent] of corners) {
    const [sx, sy, sz] = extent as [number, number, number];
    for (let y = 0; y < sy; y += 1) {
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          const cell = region.cells[(y * sz + z) * sx + x] as number;
          if (cell === 0) continue;
          const at = [x + (min[0] as number), y + (min[1] as number), z + (min[2] as number)];
          expected.set(at.join(','), region.palette[cell] as string);
        }
      }
    }
  }
  return { regions: [main, negative, big], expected };
}

describe('Litematica packing', () => {
  it('gives an entry max(2, ceil(log2(palette size))) bits', () => {
    expect([1, 2, 4, 5, 8, 9, 16, 17, 21, 301, 4096, 4097].map(litematicBits)).toEqual([
      2, 2, 2, 3, 3, 4, 4, 5, 5, 9, 12, 13,
    ]);
  });

  it("packs CQ1's 22 entries at 3 bits to the longs the spike measured", () => {
    const entries = Array.from({ length: 22 }, (_, i) => i % 5);
    const longs = packLitematicStates(entries, 3);
    expect(Array.from(longs)).toEqual([-8588063626344774008n, 0n]);
    expect(Array.from(unpackLitematicStates(longs, 3, 22))).toEqual(entries);
  });

  it('agrees with a big integer packer at every width', () => {
    const next = sequence();
    for (const bits of [1, 2, 3, 5, 7, 9, 12, 13, 16, 17, 21, 24, 31, 32]) {
      const top = bits >= 31 ? 0x7fffffff : 2 ** bits;
      const values = Array.from({ length: 150 }, (_, i) => (i < 3 ? top - 1 : next(top)));
      if (bits === 32) values[0] = 0xffffffff;
      const longs = packLitematicStates(values, bits);
      expect(Array.from(longs)).toEqual(packWithBigInts(values, bits));
      expect(Array.from(unpackLitematicStates(longs, bits, 150), (value) => value >>> 0)).toEqual(
        values,
      );
    }
  });
});

describe('readLitematic', () => {
  it("reads the spike's three regions, one of a negative size, into one box: 2,812 of 2,812", () => {
    const { regions, expected } = threeRegions();
    const count = (region: TestRegion) => region.cells.filter((cell) => cell !== 0).length;
    expect(regions.map(count)).toEqual([1443, 139, 1230]);
    const result = readLitematic(
      litematicFile(regions, { dataVersion: 5023, name: 'b1112 test', author: 'MSM spike' }),
      { targetDataVersion: 5023 },
    );
    expect(result.problems).toEqual([]);
    expect(result.version).toBe(7);
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    expect(blocks.size).toEqual([31, 19, 26]);
    expect(blocks.blocks.length / 4).toBe(2812);
    expect(expected.size).toBe(2812);
    const read = cells(blocks);
    let same = 0;
    for (const [at, state] of expected) if (read.get(at) === state) same += 1;
    expect(`${same} of ${read.size}`).toBe('2812 of 2812');
    expect(blocks.dataVersion).toBe(5023);
    expect(blocks.name).toBe('b1112 test');
    expect(blocks.author).toBe('MSM spike');
    // The chest counts from its region's smallest corner (24, 3, 17); the armour stand from the
    // region's position (30, 5, 25).
    expect(
      blocks.blockEntities.map((entity) => ({ pos: entity.pos, nbt: snbt(entity.nbt) })),
    ).toEqual([
      {
        pos: [26, 4, 20],
        nbt: '{id:"minecraft:chest",Items:[{Slot:4b,id:"minecraft:gold_ingot",count:7}]}',
      },
    ]);
    expect(read.get('26,4,20')).toBe('minecraft:chest[facing=north,type=single,waterlogged=false]');
    expect(blocks.entities.map((entity) => ({ pos: entity.pos, nbt: snbt(entity.nbt) }))).toEqual([
      { pos: [27.5, 4, 21.5], nbt: '{id:"minecraft:armor_stand",Rotation:[0.0f,0.0f]}' },
    ]);
  });

  const one = (overrides: Partial<TestRegion> = {}): TestRegion => ({
    name: 'r',
    position: [0, 0, 0],
    size: [2, 1, 2],
    palette: ['minecraft:air', 'minecraft:stone', 'minecraft:oak_log[axis=z]'],
    cells: [1, 0, 2, 1],
    ...overrides,
  });

  it('reads every version from 1 to 7, and no other', () => {
    for (let version = 1; version <= LITEMATIC_VERSION; version += 1) {
      const result = readLitematic(litematicFile([one()], { version, dataVersion: 2586 }));
      expect(result.version).toBe(version);
      expect(plain(result.blocks as CopiedBlocks)).toMatchObject({
        size: [2, 1, 2],
        palette: ['minecraft:stone', 'minecraft:oak_log[axis=z]'],
        blocks: [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 0],
      });
    }
    for (const version of [0, 8]) {
      const result = readLitematic(litematicFile([one()], { version, dataVersion: 2586 }));
      expect(result.blocks).toBeUndefined();
      expect(codes(result)).toEqual(['structures.format-unsupported-version']);
    }
  });

  it('reads a palette written with id and properties', () => {
    const result = readLitematic(litematicFile([one({ idKeys: true })], { dataVersion: 5127 }));
    expect(result.blocks?.palette).toEqual(['minecraft:stone', 'minecraft:oak_log[axis=z]']);
  });

  it('lets the later of two overlapping regions keep its blocks', () => {
    const first = one({ name: 'a' });
    const second = one({
      name: 'b',
      position: [2, 0, 0],
      size: [-2, 1, 1],
      palette: ['minecraft:air', 'minecraft:glass'],
      cells: [0, 1],
    });
    const blocks = readLitematic(litematicFile([first, second], { dataVersion: 5023 }))
      .blocks as CopiedBlocks;
    expectWellFormed(blocks);
    // The second region's smallest corner is 1, 0, 0: air at 1, glass at 2. Its air hides nothing.
    expect(blocks.size).toEqual([3, 1, 2]);
    expect(cells(blocks)).toEqual(
      new Map([
        ['0,0,0', 'minecraft:stone'],
        ['2,0,0', 'minecraft:glass'],
        ['0,0,1', 'minecraft:oak_log[axis=z]'],
        ['1,0,1', 'minecraft:stone'],
      ]),
    );
    const over = one({
      name: 'c',
      palette: ['minecraft:air', 'minecraft:dirt'],
      cells: [1, 0, 0, 0],
    });
    const stacked = readLitematic(litematicFile([first, over], { dataVersion: 5023 }))
      .blocks as CopiedBlocks;
    expectWellFormed(stacked);
    expect(cells(stacked).get('0,0,0')).toBe('minecraft:dirt');
    expect(stacked.blocks.length / 4).toBe(3);
  });

  it('moves a hanging entity with its region, and reads the first version’s wrappers', () => {
    const region = one({
      position: [5, 0, 9],
      size: [-2, 1, -2],
      tileEntities: [
        compound({
          x: int(1),
          y: int(0),
          z: int(1),
          TileNBT: parseSnbt('{id:"minecraft:sign",x:99,y:99,z:99,Text1:"a"}'),
        }),
        parseSnbt('{id:"minecraft:chest",x:1,y:0,z:0}'),
      ],
      entities: [
        parseSnbt(
          '{id:"minecraft:painting",Pos:[-0.5d,0.5d,-0.96875d],block_pos:[I;-1,0,-1],UUID:[I;1,2,3,4]}',
        ),
        parseSnbt(
          '{id:"minecraft:item_frame",Pos:[0.5d,0.5d,0.5d],TileX:0,TileY:0,TileZ:0,UUIDMost:1L,UUIDLeast:2L}',
        ),
        parseSnbt('{id:"minecraft:pig"}'),
      ],
    });
    const result = readLitematic(litematicFile([region], { version: 1, dataVersion: 2586 }));
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    // The smallest corner is 4, 0, 8, so the position lies at 1, 0, 1 of the box.
    expect(plain(blocks)).toMatchObject({
      blockEntities: [{ pos: [1, 0, 1], nbt: '{id:"minecraft:sign",Text1:"a"}' }],
      entities: [
        { pos: [0.5, 0.5, 0.03125], nbt: '{id:"minecraft:painting",block_pos:[I;0,0,0]}' },
        { pos: [1.5, 0.5, 1.5], nbt: '{id:"minecraft:item_frame",TileX:1,TileY:0,TileZ:1}' },
      ],
    });
    expect(codes(result)).toEqual([
      'structures.format-block-entity-without-block',
      'structures.format-entity-without-position',
    ]);
  });

  it('takes a file from before the flattening through the table of named states', () => {
    const region = one({
      palette: [
        'minecraft:air',
        'minecraft:stone[variant=granite]',
        'minecraft:log[axis=z,variant=oak]',
      ],
    });
    const table = { 'minecraft:stone[variant=granite]': 'minecraft:granite' };
    const result = readLitematic(litematicFile([region], { version: 4, dataVersion: 1343 }), {
      legacyNamedStates: table,
    });
    expect(result.blocks?.palette).toEqual([
      'minecraft:granite',
      'minecraft:log[axis=z,variant=oak]',
    ]);
    expect(codes(result)).toEqual([
      'structures.format-legacy-names',
      'structures.format-unknown-legacy-name',
    ]);
    // No data version at all means the same.
    expect(
      readLitematic(litematicFile([region]), { legacyNamedStates: table }).blocks?.palette,
    ).toEqual(['minecraft:granite', 'minecraft:log[axis=z,variant=oak]']);
    expect(readLitematic(litematicFile([region], { dataVersion: 1343 })).problems).toMatchObject([
      { severity: 'warning', code: 'structures.format-legacy-names' },
    ]);
  });

  it('gives a problem, never an exception, for a file it cannot read', () => {
    const failing = (bytes: Uint8Array, options = {}) => {
      const result = readLitematic(bytes, options);
      expect(result.blocks).toBeUndefined();
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.severity).toBe('error');
      return result.problems[0]?.code;
    };
    expect(failing(file(compound({ Version: int(7) })))).toBe('structures.format-wrong-kind');
    expect(failing(file(compound({ Regions: compound({}) })))).toBe('structures.format-wrong-kind');
    expect(failing(readFileSync(new URL('cottage.schem', import.meta.url)))).toBe(
      'structures.format-wrong-kind',
    );
    // 48 positions at two bits need two longs; twenty entries fill one.
    const short = one({ size: [8, 3, 2], cells: new Array<number>(20).fill(1) });
    expect(failing(litematicFile([short], { dataVersion: 5023 }))).toBe(
      'structures.format-corrupt',
    );
    // Two bits an entry hold 3, an index the palette of three lacks.
    expect(failing(litematicFile([one({ cells: [1, 0, 3, 1] })], { dataVersion: 5023 }))).toBe(
      'structures.format-corrupt',
    );
    expect(failing(litematicFile([one({ size: [0, 1, 2] })], { dataVersion: 5023 }))).toBe(
      'structures.format-corrupt',
    );
    expect(failing(litematicFile([one()], { dataVersion: 5023 }), { maxVolume: 3 })).toBe(
      'structures.format-too-large',
    );
    expect(failing(litematicFile([one()], { dataVersion: 5023 }), { maxBlocks: 2 })).toBe(
      'structures.format-too-large',
    );
    // A region without a size beside one with: left out and said.
    const result = readLitematic(
      litematicFile([one(), one({ name: 'flat', size: [3, 0, 3], cells: [] })], {
        dataVersion: 5023,
      }),
    );
    expect(result.blocks?.blocks.length).toBe(12);
    expect(codes(result)).toEqual(['structures.format-empty-region']);
  });
});

describe('writeLitematic', () => {
  it('writes version 7, sub-version 1 with one region, as the format is described', () => {
    const written = writeLitematic(hut(), {
      dataVersion: target.dataVersion,
      timestamp: 1765238400000,
    });
    expect(written.problems).toEqual([]);
    const { root, compression } = readNbt(written.bytes as Uint8Array);
    expect(compression).toBe('gzip');
    expect(root.getNumber('Version')).toBe(LITEMATIC_VERSION);
    expect(root.getNumber('SubVersion')).toBe(LITEMATIC_SUB_VERSION);
    expect([LITEMATIC_VERSION, LITEMATIC_SUB_VERSION]).toEqual([7, 1]);
    expect(root.getNumber('MinecraftDataVersion')).toBe(target.dataVersion);
    const metadata = root.getCompound('Metadata');
    expect(printSnbt(metadata)).toBe(
      '{Name:"A hut",Author:"Someone",Description:"",RegionCount:1,TotalVolume:12,TotalBlocks:5,' +
        'TimeCreated:1765238400000L,TimeModified:1765238400000L,EnclosingSize:{x:3,y:2,z:2}}',
    );
    const regions = root.getCompound('Regions');
    expect([...regions.keys()]).toEqual(['A hut']);
    const region = regions.getCompound('A hut');
    expect(printSnbt(region.getCompound('Position'))).toBe('{x:0,y:0,z:0}');
    expect(printSnbt(region.getCompound('Size'))).toBe('{x:3,y:2,z:2}');
    expect(printSnbt(region.getList('BlockStatePalette'))).toBe(
      '[{Name:"minecraft:air"},{Name:"minecraft:stone"},' +
        '{Name:"minecraft:chest",Properties:{facing:"north",type:"single",waterlogged:"false"}},' +
        '{Name:"minecraft:oak_stairs",Properties:{facing:"east",half:"bottom",shape:"straight",waterlogged:"false"}}]',
    );
    // Four states take two bits; the twelve positions in the order y, z, x.
    expect(
      region
        .getLongArray('BlockStates')
        .getItems()
        .map((long) => long.toBigInt()),
    ).toEqual(packWithBigInts([1, 0, 1, 1, 0, 0, 0, 2, 0, 0, 0, 3], 2));
    expect(printSnbt(region.getList('TileEntities'))).toBe(
      '[{Items:[{Slot:3b,count:2,id:"minecraft:apple"}],id:"minecraft:chest",x:1,y:1,z:0}]',
    );
    expect(printSnbt(region.getList('Entities'))).toBe(
      '[{Pos:[1.5d,1.5d,1.03125d],Facing:3b,block_pos:[I;1,1,1],Item:{id:"minecraft:clock",count:1},id:"minecraft:item_frame"},' +
        '{Pos:[0.25d,1.0d,1.75d],Rotation:[90.0f,0.0f],id:"minecraft:armor_stand"}]',
    );
    expect(region.has('PendingBlockTicks') && region.has('PendingFluidTicks')).toBe(true);
  });

  it('round-trips a building, and writes the same bytes again', () => {
    const cottage = readSchem(
      new Uint8Array(readFileSync(new URL('cottage.schem', import.meta.url))),
    ).blocks as CopiedBlocks;
    for (const source of [hut(), cottage]) {
      const dataVersion = source.dataVersion as number;
      const first = writeLitematic(source, { dataVersion }).bytes as Uint8Array;
      const back = readLitematic(first, { targetDataVersion: dataVersion });
      expect(back.problems).toEqual([]);
      expect(back.version).toBe(7);
      expectWellFormed(back.blocks as CopiedBlocks);
      expect(plain(back.blocks as CopiedBlocks)).toEqual(plain(source));
      const second = writeLitematic(back.blocks as CopiedBlocks, { dataVersion });
      expect(Buffer.from(second.bytes as Uint8Array).equals(Buffer.from(first))).toBe(true);
    }
  });

  it('round-trips entries that span longs, given out of order, under a region name of its own', () => {
    const palette = Array.from({ length: 300 }, (_, i) => `ex:block_${i}[lit=${i % 2 === 0}]`);
    const blocks: number[] = [];
    for (let i = 0; i < 1200; i += 1) {
      const at = 1599 - i - Math.floor(i / 3);
      blocks.push(at % 20, Math.floor(at / 400), Math.floor(at / 20) % 20, (i * 7) % 300);
    }
    const source: CopiedBlocks = {
      size: [20, 4, 20],
      palette,
      blocks: Int32Array.from(blocks),
      blockEntities: [],
      entities: [],
    };
    const written = writeLitematic(source, { dataVersion: target.dataVersion }).bytes as Uint8Array;
    const { root } = readNbt(written);
    expect([...root.getCompound('Regions').keys()]).toEqual(['Building']);
    const back = readLitematic(written).blocks as CopiedBlocks;
    expectWellFormed(back);
    expect(cells(back)).toEqual(cells(source));
    expect(back.name).toBeUndefined();
  });

  it('gives a problem, never an exception, for blocks it cannot write', () => {
    const source = hut();
    source.palette[0] = 'not a state[';
    const result = writeLitematic(source, { dataVersion: target.dataVersion });
    expect(result.bytes).toBeUndefined();
    expect(codes(result)).toEqual(['structures.format-bad-blocks']);
    const outside = hut();
    outside.blocks[1] = 2;
    expect(codes(writeLitematic(outside, { dataVersion: target.dataVersion }))).toEqual([
      'structures.format-bad-blocks',
    ]);
  });
});
