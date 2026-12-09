import { readFileSync } from 'node:fs';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  readSchem,
  SCHEM_WRITE_VERSION,
  writeSchem,
} from '../../src/formats/index';
import { importStructureFile, type StructureTemplateData } from '../../src/index';
import { readNbt, writeNbt } from '../../src/nbt/binary';
import {
  byte,
  bytes,
  compound,
  doubles,
  file,
  int,
  ints,
  list,
  hut as makeHut,
  short,
  text,
  unpacked,
  varints,
} from './support/build';
import { cells, expectWellFormed, plain, snbt, stateAt } from './support/compare';

const target = (builtInTargets[0] as TargetBundle).target;
const sample = (name: string) => new Uint8Array(readFileSync(new URL(name, import.meta.url)));
const codes = (result: { problems: { code: string }[] }) => result.problems.map((p) => p.code);

/** The cells of the plugin's own tree importer, air left out. */
function treeCells(data: StructureTemplateData): Map<string, string> {
  const out = new Map<string, string>();
  for (const [x, y, z, state] of data.blocks) {
    const text = data.palette[state] as string;
    if (text !== 'minecraft:air' && text !== 'minecraft:structure_void')
      out.set(`${x},${y},${z}`, text);
  }
  return out;
}

function tree(bytes: Uint8Array): StructureTemplateData {
  const result = importStructureFile({ name: 'a.schem', bytes }, 'ex', 'schem');
  expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
  return result.elements[0]?.data as unknown as StructureTemplateData;
}

const hut = () => makeHut(target.dataVersion);

describe('readSchem', () => {
  it('reads a version 3 file to the same blocks as the plugin importer', () => {
    const bytes = sample('cottage.schem');
    const result = readSchem(bytes, { targetDataVersion: target.dataVersion });
    expect(result.problems).toEqual([]);
    expect(result.version).toBe(3);
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    const expected = tree(bytes);
    expect(blocks.size).toEqual(expected.size);
    expect(blocks.blocks.length / 4).toBe(292);
    expect(cells(blocks)).toEqual(treeCells(expected));
    expect(
      blocks.blockEntities.map((entity) => ({ pos: entity.pos, nbt: snbt(entity.nbt) })),
    ).toEqual(expected.block_entities);
    expect(blocks.dataVersion).toBe(5023);
  });

  it('reads a version 1 file, old names through the table of named states', () => {
    // 2 by 2 by 1: log, air, planks, a chest.
    const root = compound({
      Version: int(1),
      Width: short(2),
      Height: short(2),
      Length: short(1),
      PaletteMax: int(4),
      Palette: compound({
        'minecraft:air': int(0),
        'minecraft:log[variant=birch,axis=x]': int(1),
        'minecraft:planks[variant=spruce]': int(2),
        'minecraft:chest[facing=west]': int(3),
      }),
      BlockData: bytes(varints([1, 0, 2, 3])),
      TileEntities: list([
        compound({
          Pos: ints([1, 1, 0]),
          Id: text('minecraft:chest'),
          ContentVersion: int(1),
          Lock: text('key'),
        }),
      ]),
    });
    const table = {
      'minecraft:log[axis=x,variant=birch]': 'minecraft:birch_log[axis=x]',
      'planks[variant=spruce]': 'minecraft:spruce_planks',
    };
    const result = readSchem(writeNbt(root, 'gzip', 'Schematic'), { legacyNamedStates: table });
    expect(result.version).toBe(1);
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    expect(blocks.dataVersion).toBeUndefined();
    expect(plain(blocks)).toEqual({
      size: [2, 2, 1],
      palette: [
        'minecraft:birch_log[axis=x]',
        'minecraft:spruce_planks',
        'minecraft:chest[facing=west]',
      ],
      blocks: [0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 2],
      blockEntities: [{ pos: [1, 1, 0], nbt: '{Lock:"key",id:"minecraft:chest"}' }],
      entities: [],
    });
    expect(codes(result)).toEqual([
      'structures.format-legacy-names',
      'structures.format-unknown-legacy-name',
    ]);
    // A version 1 file of today's names says nothing about old names.
    const modern = compound({
      Version: int(1),
      Width: short(1),
      Height: short(1),
      Length: short(1),
      Palette: compound({ 'minecraft:stone': int(0) }),
      BlockData: bytes([0]),
    });
    expect(readSchem(file(modern), { legacyNamedStates: table }).problems).toEqual([]);
    expect(readSchem(file(modern)).problems).toEqual([]);
  });

  it('reads a version 2 file with block entities, entities and biomes', () => {
    const root = compound({
      Version: int(2),
      DataVersion: int(2586),
      Metadata: compound({ Name: text('Old tower'), Author: text('B'), Date: int(0) }),
      Width: short(2),
      Height: short(1),
      Length: short(2),
      Offset: ints([-5, 0, 9]),
      PaletteMax: int(3),
      Palette: compound({
        'minecraft:furnace[lit=false,facing=south]': int(2),
        'minecraft:air': int(0),
        'minecraft:cave_air': int(1),
      }),
      BlockData: bytes(varints([2, 0, 1, 2])),
      BlockEntities: list([
        compound({ Pos: ints([0, 0, 0]), Id: text('minecraft:furnace'), BurnTime: short(7) }),
        compound({ Pos: ints([1, 0, 0]), Id: text('minecraft:furnace') }),
      ]),
      Entities: list([
        compound({
          Pos: doubles([0.5, 0.0625, 1.5]),
          Id: text('minecraft:cow'),
          Health: short(8),
        }),
        compound({ Id: text('minecraft:pig') }),
      ]),
      BiomePalette: compound({ 'minecraft:plains': int(0) }),
      BiomeData: bytes([0, 0, 0, 0]),
    });
    // Unpacked files read as well as gzip ones.
    for (const bytes of [
      writeNbt(root, 'gzip', 'Schematic'),
      writeNbt(root, 'none', 'Schematic'),
    ]) {
      const result = readSchem(bytes, { targetDataVersion: 2586 });
      expect(result.version).toBe(2);
      const blocks = result.blocks as CopiedBlocks;
      expectWellFormed(blocks);
      expect(plain(blocks)).toEqual({
        size: [2, 1, 2],
        palette: ['minecraft:furnace[facing=south,lit=false]'],
        blocks: [0, 0, 0, 0, 1, 0, 1, 0],
        blockEntities: [{ pos: [0, 0, 0], nbt: '{BurnTime:7s,id:"minecraft:furnace"}' }],
        entities: [{ pos: [0.5, 0.0625, 1.5], nbt: '{Health:8s,id:"minecraft:cow"}' }],
        dataVersion: 2586,
        name: 'Old tower',
        author: 'B',
      });
      expect(codes(result)).toEqual([
        'structures.format-block-entity-without-block',
        'structures.format-entity-without-position',
        'structures.format-biomes-dropped',
      ]);
    }
  });

  it('takes a file from before the flattening through the table, and says so without one', () => {
    const root = compound({
      Version: int(2),
      DataVersion: int(1343),
      Width: short(1),
      Height: short(1),
      Length: short(1),
      Palette: compound({ 'minecraft:wool[color=red]': int(0) }),
      BlockData: bytes([0]),
    });
    const withTable = readSchem(file(root), {
      legacyNamedStates: { 'minecraft:wool[color=red]': 'minecraft:red_wool' },
    });
    expect(withTable.blocks?.palette).toEqual(['minecraft:red_wool']);
    expect(withTable.problems).toMatchObject([
      { severity: 'info', code: 'structures.format-legacy-names' },
    ]);
    const without = readSchem(file(root));
    expect(without.blocks?.palette).toEqual(['minecraft:wool[color=red]']);
    expect(without.problems).toMatchObject([
      { severity: 'warning', code: 'structures.format-legacy-names' },
    ]);
  });

  it('says when the file is newer than the target', () => {
    const result = readSchem(sample('cottage.schem'), { targetDataVersion: 5000 });
    expect(result.problems).toMatchObject([
      { severity: 'info', code: 'structures.newer-data-version' },
    ]);
    expect(result.blocks).toBeDefined();
  });

  it('gives a problem, never an exception, for a file it cannot read', () => {
    const base = {
      Version: int(2),
      DataVersion: int(3000),
      Width: short(2),
      Height: short(1),
      Length: short(1),
      Palette: compound({ 'minecraft:stone': int(0), 'minecraft:dirt': int(1) }),
      BlockData: bytes([0, 1]),
    };
    const read = (fields: Record<string, ReturnType<typeof int> | undefined>, options = {}) => {
      const result = readSchem(file(compound({ ...base, ...fields })), options);
      expect(result.blocks).toBeUndefined();
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.severity).toBe('error');
      return result.problems[0]?.code;
    };
    expect(readSchem(file(compound(base))).blocks?.blocks.length).toBe(8);
    expect(read({ Version: int(4) })).toBe('structures.format-unsupported-version');
    expect(read({ Version: undefined })).toBe('structures.format-wrong-kind');
    expect(read({ Version: undefined, Materials: text('Alpha') })).toBe(
      'structures.format-wrong-kind',
    );
    expect(read({ Palette: undefined })).toBe('structures.format-wrong-kind');
    expect(read({ BlockData: undefined })).toBe('structures.format-wrong-kind');
    expect(read({ BlockData: ints([0, 1]) })).toBe('structures.format-wrong-kind');
    expect(read({ BlockData: bytes([0]) })).toBe('structures.format-corrupt');
    expect(read({ BlockData: bytes([0, 2]) })).toBe('structures.format-corrupt');
    expect(read({ BlockData: bytes([0, 0x81]) })).toBe('structures.format-corrupt');
    expect(read({ BlockData: bytes([0, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]) })).toBe(
      'structures.format-corrupt',
    );
    expect(read({ Width: short(0) })).toBe('structures.format-corrupt');
    expect(read({ Palette: compound({ 'minecraft:stone': int(-1) }) })).toBe(
      'structures.format-corrupt',
    );
    expect(read({ Palette: compound({ 'minecraft:stone[': int(0) }) })).toBe(
      'structures.format-corrupt',
    );
    expect(read({}, { maxVolume: 1 })).toBe('structures.format-too-large');
    expect(read({}, { maxBlocks: 1 })).toBe('structures.format-too-large');
  });
});

describe('writeSchem', () => {
  it('writes a version 3 file other readers read', () => {
    const written = writeSchem(hut(), { dataVersion: target.dataVersion });
    expect(written.problems).toEqual([]);
    const bytes = written.bytes as Uint8Array;
    // The file as deepslate sees it.
    const { root, compression } = readNbt(bytes);
    expect(compression).toBe('gzip');
    const schematic = root.getCompound('Schematic');
    expect(schematic.getNumber('Version')).toBe(SCHEM_WRITE_VERSION);
    expect(schematic.getNumber('DataVersion')).toBe(target.dataVersion);
    expect(schematic.getCompound('Metadata').getString('Name')).toBe('A hut');
    expect([
      schematic.getNumber('Width'),
      schematic.getNumber('Height'),
      schematic.getNumber('Length'),
    ]).toEqual([3, 2, 2]);
    const blocks = schematic.getCompound('Blocks');
    expect(blocks.getCompound('Palette').getNumber('minecraft:air')).toBe(0);
    // Every position has an entry; one without a block is air.
    expect(
      Array.from(blocks.getByteArray('Data').getItems(), (item) => item.getAsNumber()),
    ).toEqual([1, 0, 1, 1, 0, 0, 0, 2, 0, 0, 0, 3]);
    // And as the plugin's own importer sees it.
    const data = tree(bytes);
    expect(treeCells(data)).toEqual(cells(hut()));
    expect(data.block_entities).toEqual([
      {
        pos: [1, 1, 0],
        nbt: '{Items:[{Slot:3b,count:2,id:"minecraft:apple"}],id:"minecraft:chest"}',
      },
    ]);
    expect(data.entities?.map((entity) => entity.pos)).toEqual([
      [1.5, 1.5, 1.03125],
      [0.25, 1, 1.75],
    ]);
  });

  it('round-trips a building, and writes the same bytes again', () => {
    for (const source of [hut(), readSchem(sample('cottage.schem')).blocks as CopiedBlocks]) {
      const dataVersion = source.dataVersion as number;
      const first = writeSchem(source, { dataVersion }).bytes as Uint8Array;
      const back = readSchem(first, { targetDataVersion: dataVersion });
      expect(back.problems).toEqual([]);
      expectWellFormed(back.blocks as CopiedBlocks);
      expect(plain(back.blocks as CopiedBlocks)).toEqual(plain(source));
      const second = writeSchem(back.blocks as CopiedBlocks, { dataVersion });
      expect(Buffer.from(second.bytes as Uint8Array).equals(Buffer.from(first))).toBe(true);
    }
  });

  it('round-trips more states than one byte holds, given out of order', () => {
    const palette = Array.from({ length: 300 }, (_, i) => `ex:block_${i}`);
    const size: [number, number, number] = [20, 4, 20];
    const blocks: number[] = [];
    for (let i = 0; i < 1200; i += 1) {
      // Backwards, and every fourth position left empty.
      const at = 1599 - i - Math.floor(i / 3);
      blocks.push(at % 20, Math.floor(at / 400), Math.floor(at / 20) % 20, (i * 7) % 300);
    }
    const source: CopiedBlocks = {
      size,
      palette,
      blocks: Int32Array.from(blocks),
      blockEntities: [],
      entities: [],
    };
    const written = writeSchem(source, { dataVersion: target.dataVersion }).bytes as Uint8Array;
    const back = readSchem(written).blocks as CopiedBlocks;
    expectWellFormed(back);
    expect(cells(back)).toEqual(cells(source));
    expect(back.blocks.length).toBe(4800);
    expect(treeCells(tree(written))).toEqual(cells(source));
  });

  it('leaves out an entity without an id and says so', () => {
    const source = hut();
    source.entities.push({ pos: [1, 1, 1], nbt: unpacked('{Health:1f}') });
    const written = writeSchem(source, { dataVersion: target.dataVersion });
    expect(written.problems).toMatchObject([
      { severity: 'warning', code: 'structures.format-entity-without-id' },
    ]);
    expect(readSchem(written.bytes as Uint8Array).blocks?.entities).toHaveLength(2);
  });

  it('gives a problem, never an exception, for blocks it cannot write', () => {
    const bad = (change: (blocks: CopiedBlocks) => void) => {
      const source = hut();
      change(source);
      const result = writeSchem(source, { dataVersion: target.dataVersion });
      expect(result.bytes).toBeUndefined();
      expect(result.problems).toHaveLength(1);
      return result.problems[0]?.code;
    };
    expect(bad((b) => (b.blocks[0] = 3))).toBe('structures.format-bad-blocks');
    expect(bad((b) => (b.blocks[3] = 9))).toBe('structures.format-bad-blocks');
    expect(bad((b) => (b.blocks = b.blocks.subarray(0, 7)))).toBe('structures.format-bad-blocks');
    expect(bad((b) => (b.size = [3, 0, 2]))).toBe('structures.format-bad-blocks');
    expect(
      bad((b) => (b.blockEntities[0] = { pos: [1, 1, 0], nbt: Uint8Array.of(10, 0, 0, 8) })),
    ).toBe('structures.format-bad-blocks');
  });

  it('keeps structure void and air out when reading what another tool wrote', () => {
    const root = compound({
      Schematic: compound({
        Version: int(3),
        DataVersion: int(target.dataVersion),
        Width: short(4),
        Height: short(1),
        Length: short(1),
        Blocks: compound({
          Palette: compound({
            'minecraft:structure_void': int(0),
            'minecraft:void_air': int(1),
            'minecraft:stone': int(2),
            'minecraft:air': int(3),
          }),
          Data: bytes([0, 1, 2, 3]),
          BlockEntities: list([
            compound({
              Pos: ints([2, 0, 0]),
              Id: text('minecraft:x'),
              Data: compound({ a: byte(1) }),
            }),
          ]),
        }),
      }),
    });
    const blocks = readSchem(file(root)).blocks as CopiedBlocks;
    expect(plain(blocks)).toMatchObject({
      palette: ['minecraft:stone'],
      blocks: [2, 0, 0, 0],
      blockEntities: [{ pos: [2, 0, 0], nbt: '{a:1b,id:"minecraft:x"}' }],
    });
    expect(stateAt(blocks, 2, 0, 0)).toBe('minecraft:stone');
  });
});
