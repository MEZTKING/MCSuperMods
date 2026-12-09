/**
 * A legacy schematic and Sponge schematics of versions 1 and 2, put together byte by byte here:
 * no writer of ours and no library stands between these files and the readers.
 */
import { describe, expect, it } from 'vitest';
import { type CopiedBlocks, readLegacySchematic, readSchem } from '../../src/formats/index';
import { plain } from './support/compare';

const u16 = (value: number): number[] => [(value >> 8) & 0xff, value & 0xff];
const u32 = (value: number): number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];
const chars = (text: string): number[] => [
  ...u16(text.length),
  ...Array.from(text, (char) => char.charCodeAt(0)),
];
const short = (name: string, value: number): number[] => [2, ...chars(name), ...u16(value)];
const int = (name: string, value: number): number[] => [3, ...chars(name), ...u32(value)];
const string = (name: string, value: string): number[] => [8, ...chars(name), ...chars(value)];
const byteArray = (name: string, values: number[]): number[] => [
  7,
  ...chars(name),
  ...u32(values.length),
  ...values,
];
const intArray = (name: string, values: number[]): number[] => [
  11,
  ...chars(name),
  ...u32(values.length),
  ...values.flatMap(u32),
];
const compound = (name: string, ...entries: number[][]): number[] => [
  10,
  ...chars(name),
  ...entries.flat(),
  0,
];
/** A list of compounds, each given as its entries. */
const compounds = (name: string, items: number[][][]): number[] => [
  9,
  ...chars(name),
  items.length === 0 ? 0 : 10,
  ...u32(items.length),
  ...items.flatMap((entries) => [...entries.flat(), 0]),
];

describe('files put together byte by byte', () => {
  it('reads a legacy schematic', () => {
    const file = Uint8Array.from(
      compound(
        'Schematic',
        short('Width', 2),
        short('Height', 1),
        short('Length', 1),
        string('Materials', 'Alpha'),
        byteArray('Blocks', [1, 54]),
        byteArray('Data', [1, 2]),
        compounds('Entities', []),
        compounds('TileEntities', [
          [
            string('id', 'Chest'),
            int('x', 1),
            int('y', 0),
            int('z', 0),
            string('CustomName', 'Loot'),
          ],
        ]),
      ),
    );
    // The head of the file, to show nothing hides in the helpers: a compound named "Schematic".
    expect(Array.from(file.subarray(0, 12))).toEqual([
      10, 0, 9, 83, 99, 104, 101, 109, 97, 116, 105, 99,
    ]);
    const result = readLegacySchematic(file, {
      table: { '1:1': 'minecraft:granite', '54:2': 'minecraft:chest[facing=north]' },
      blockEntityCases: [],
      blockEntityIds: { Chest: { id: 'minecraft:chest' } },
    });
    expect(plain(result.blocks as CopiedBlocks)).toEqual({
      size: [2, 1, 1],
      palette: ['minecraft:granite', 'minecraft:chest[facing=north]'],
      blocks: [0, 0, 0, 0, 1, 0, 0, 1],
      blockEntities: [{ pos: [1, 0, 0], nbt: '{CustomName:"Loot",id:"minecraft:chest"}' }],
      entities: [],
    });
  });

  it('reads a Sponge schematic of version 1', () => {
    const file = Uint8Array.from(
      compound(
        'Schematic',
        int('Version', 1),
        short('Width', 1),
        short('Height', 2),
        short('Length', 1),
        intArray('Offset', [0, 0, 0]),
        int('PaletteMax', 2),
        compound('Palette', int('minecraft:air', 1), int('minecraft:stone', 0)),
        byteArray('BlockData', [1, 0]),
        compounds('TileEntities', []),
      ),
    );
    const result = readSchem(file);
    expect(result.version).toBe(1);
    expect(result.problems).toEqual([]);
    expect(plain(result.blocks as CopiedBlocks)).toEqual({
      size: [1, 2, 1],
      palette: ['minecraft:stone'],
      blocks: [0, 1, 0, 0],
      blockEntities: [],
      entities: [],
    });
  });

  it('reads a Sponge schematic of version 2', () => {
    const file = Uint8Array.from(
      compound(
        'Schematic',
        int('Version', 2),
        int('DataVersion', 2586),
        short('Width', 2),
        short('Height', 1),
        short('Length', 1),
        int('PaletteMax', 2),
        compound(
          'Palette',
          int('minecraft:barrel[open=false,facing=up]', 0),
          int('minecraft:air', 1),
        ),
        // The second position's index, 1, as a varint of two bytes: other tools may write it so.
        byteArray('BlockData', [0, 0x81, 0x00]),
        compounds('BlockEntities', [
          [intArray('Pos', [0, 0, 0]), string('Id', 'minecraft:barrel'), int('LootTableSeed', 7)],
        ]),
      ),
    );
    const result = readSchem(file);
    expect(result.version).toBe(2);
    expect(result.problems).toEqual([]);
    expect(plain(result.blocks as CopiedBlocks)).toEqual({
      size: [2, 1, 1],
      palette: ['minecraft:barrel[facing=up,open=false]'],
      blocks: [0, 0, 0, 0],
      blockEntities: [{ pos: [0, 0, 0], nbt: '{LootTableSeed:7,id:"minecraft:barrel"}' }],
      entities: [],
      dataVersion: 2586,
    });
  });
});
