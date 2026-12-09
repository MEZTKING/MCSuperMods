/**
 * The tests' own writers: files of the other tools' formats built as deepslate trees, apart from
 * the code under test, so a reader is never checked only against the writer beside it.
 */
import {
  NbtByte,
  NbtByteArray,
  NbtCompound,
  NbtDouble,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLongArray,
  NbtShort,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import type { CopiedBlocks } from '../../../src/formats/index';
import { parseSnbt, writeNbt } from '../../../src/nbt/binary';
import { parseBlockState } from '../../../src/nbt/block-state';

export const int = (value: number): NbtTag => new NbtInt(value);
export const short = (value: number): NbtTag => new NbtShort(value);
export const byte = (value: number): NbtTag => new NbtByte(value);
export const double = (value: number): NbtTag => new NbtDouble(value);
export const text = (value: string): NbtTag => new NbtString(value);
export const bytes = (values: ArrayLike<number>): NbtTag =>
  new NbtByteArray(Array.from(values, (value) => (value << 24) >> 24));
export const ints = (values: ArrayLike<number>): NbtTag => new NbtIntArray(Array.from(values));
export const longs = (values: readonly bigint[]): NbtTag => new NbtLongArray(values);
export const list = (items: NbtTag[]): NbtTag => new NbtList(items);
export const doubles = (values: readonly number[]): NbtTag => list(values.map(double));

/** A compound from an object of tags; a missing value leaves its key out. */
export function compound(fields: Record<string, NbtTag | undefined>): NbtCompound {
  const out = new NbtCompound();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) out.set(key, value);
  return out;
}

/** The compound as a gzip file, or unpacked. */
export function file(root: NbtCompound, packed = true): Uint8Array {
  return writeNbt(root, packed ? 'gzip' : 'none');
}

/** `{ Name, Properties }` (or `{ id, properties }`) of a block state. */
export function stateCompound(state: string, keys: 'Name' | 'id' = 'Name'): NbtCompound {
  const parsed = parseBlockState(state);
  const properties = Object.entries(parsed.properties);
  return compound({
    [keys]: text(parsed.name),
    [keys === 'Name' ? 'Properties' : 'properties']:
      properties.length === 0
        ? undefined
        : compound(Object.fromEntries(properties.map(([key, value]) => [key, text(value)]))),
  });
}

/** Varints as Sponge's block data holds them. */
export function varints(values: readonly number[]): number[] {
  const out: number[] = [];
  for (let value of values) {
    while (value >= 0x80) {
      out.push((value & 0x7f) | 0x80);
      value >>>= 7;
    }
    out.push(value);
  }
  return out;
}

/**
 * Litematica's packing with big integers, one entry at a time: `bits` bits each, the first in the
 * lowest bits of the first long, no padding.
 */
export function packWithBigInts(values: readonly number[], bits: number): bigint[] {
  const out = new Array<bigint>(Math.ceil((values.length * bits) / 64)).fill(0n);
  for (const [index, value] of values.entries()) {
    const at = BigInt(index * bits);
    const long = Number(at / 64n);
    const shift = at % 64n;
    out[long] = (out[long] as bigint) | ((BigInt(value) << shift) & 0xffffffffffffffffn);
    if (shift + BigInt(bits) > 64n) {
      out[long + 1] = (out[long + 1] as bigint) | (BigInt(value) >> (64n - shift));
    }
  }
  return out.map((long) => BigInt.asIntN(64, long));
}

/** One region of a Litematica file, for {@link litematicFile}. */
export interface TestRegion {
  name: string;
  position: [number, number, number];
  /** May be negative on any axis. */
  size: [number, number, number];
  /** Air first. */
  palette: string[];
  /** A palette index for every position, counted from the minimum corner in the order y, z, x. */
  cells: number[];
  tileEntities?: NbtTag[];
  entities?: NbtTag[];
  /** Palette entries written as `{ id, properties }`. */
  idKeys?: boolean;
}

const vector = (values: readonly number[]): NbtCompound =>
  compound({
    x: int(values[0] as number),
    y: int(values[1] as number),
    z: int(values[2] as number),
  });

/** A Litematica file of any regions, packed as the format's description says. */
export function litematicFile(
  regions: readonly TestRegion[],
  options: { version?: number; dataVersion?: number; name?: string; author?: string } = {},
): Uint8Array {
  const regionTags: Record<string, NbtTag> = {};
  for (const region of regions) {
    const bits = Math.max(2, Math.ceil(Math.log2(region.palette.length)));
    regionTags[region.name] = compound({
      Position: vector(region.position),
      Size: vector(region.size),
      BlockStatePalette: list(
        region.palette.map((state) => stateCompound(state, region.idKeys === true ? 'id' : 'Name')),
      ),
      BlockStates: longs(packWithBigInts(region.cells, bits)),
      TileEntities: list(region.tileEntities ?? []),
      Entities: list(region.entities ?? []),
      PendingBlockTicks: list([]),
      PendingFluidTicks: list([]),
    });
  }
  return file(
    compound({
      MinecraftDataVersion:
        options.dataVersion === undefined ? undefined : int(options.dataVersion),
      Version: int(options.version ?? 7),
      SubVersion: int(1),
      Metadata: compound({
        Name: text(options.name ?? ''),
        Author: text(options.author ?? ''),
        RegionCount: int(regions.length),
      }),
      Regions: compound(regionTags),
    }),
  );
}

/** SNBT as a compound's own little NBT file, as `CopiedBlocks` carries one. */
export const unpacked = (snbt: string): Uint8Array => writeNbt(parseSnbt(snbt), 'none');

/** A small building with every kind of thing a schematic carries. */
export function hut(dataVersion: number): CopiedBlocks {
  const chest = unpacked('{Items:[{Slot:3b,count:2,id:"minecraft:apple"}],id:"minecraft:chest"}');
  const frame = unpacked(
    '{Facing:3b,block_pos:[I;1,1,1],Item:{id:"minecraft:clock",count:1},id:"minecraft:item_frame"}',
  );
  const stand = unpacked('{Rotation:[90f,0f],id:"minecraft:armor_stand"}');
  return {
    size: [3, 2, 2],
    palette: [
      'minecraft:stone',
      'minecraft:chest[facing=north,type=single,waterlogged=false]',
      'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
    ],
    blocks: Int32Array.from([0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 2, 1, 1, 2]),
    blockEntities: [{ pos: [1, 1, 0], nbt: chest }],
    entities: [
      { pos: [1.5, 1.5, 1.03125], nbt: frame },
      { pos: [0.25, 1, 1.75], nbt: stand },
    ],
    dataVersion,
    name: 'A hut',
    author: 'Someone',
  };
}
