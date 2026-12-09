/**
 * B1139 spike, throwaway: the `.mcstructure` layout, a reader and a writer (WQ16's first half).
 *
 * The layout is the documented one (Bedrock wiki, ".mcstructure"): little-endian NBT, not
 * compressed, no header; `format_version` 1, `size` [x, y, z], `structure.block_indices` (two
 * lists of ints, one a layer, -1 for "no block"), `structure.entities`,
 * `structure.palette.default.block_palette` and `block_position_data` (by flattened index), and
 * `structure_world_origin`. The flattened index runs z fastest, then y, then x.
 *
 * Version 2 (the game since 1.26.50, as documented) stores each layer as an int array, may leave
 * the second layer out, and since 1.26.60 may hold `structure` as a zlib-compressed byte array
 * with `compression` 1. The reader takes both versions; the writer writes either.
 */
import { type PaletteBlock, paletteBlock } from './bedrock.ts';
import { type Nbt, type NbtCompound, nbt, readNbt, TAG, writeNbt } from './nbt-le.ts';

export interface McStructure {
  formatVersion: number;
  size: [number, number, number];
  origin: [number, number, number];
  palette: PaletteBlock[];
  /** Two layers of palette indices, -1 for none; index `(x * sizeY + y) * sizeZ + z`. */
  layers: [Int32Array, Int32Array];
  blockEntities: Map<number, NbtCompound>;
  entities: NbtCompound[];
}

const ints = (values: number[]): Nbt => nbt.list(TAG.int, values.map(nbt.int));
const intList = (tag: Nbt | undefined): number[] =>
  tag?.t === 9 ? tag.v.map((item) => (item.t === 3 ? item.v : 0)) : tag?.t === 11 ? [...tag.v] : [];

export interface McstructureWriteOptions {
  /** 1 (every game version that has structures) or 2 (1.26.50 and later). */
  version?: 1 | 2;
  /** Version 2 only: zlib for the `structure` compound (1.26.60 and later). */
  deflate?: (bytes: Uint8Array) => Uint8Array;
}

export function writeMcstructure(
  structure: McStructure,
  rawPalette: NbtCompound[],
  options: McstructureWriteOptions = {},
): Uint8Array {
  const version = options.version ?? 1;
  const positionData: Record<string, Nbt> = {};
  for (const [index, entity] of structure.blockEntities) {
    positionData[String(index)] = nbt.compound({ block_entity_data: entity });
  }
  const secondIsEmpty = structure.layers[1].every((index) => index === -1);
  const layers: Nbt =
    version === 1
      ? nbt.list(TAG.list, [ints([...structure.layers[0]]), ints([...structure.layers[1]])])
      : nbt.list(
          TAG.intArray,
          (secondIsEmpty ? [structure.layers[0]] : structure.layers).map((layer): Nbt => ({ t: 11, v: layer })),
        );
  const body = nbt.compound({
    block_indices: layers,
    entities: nbt.list(TAG.compound, structure.entities),
    palette: nbt.compound({
      default: nbt.compound({
        block_palette: nbt.list(TAG.compound, rawPalette),
        block_position_data: nbt.compound(positionData),
      }),
    }),
  });
  const root: Record<string, Nbt> = { format_version: nbt.int(version) };
  const compress = version === 2 && options.deflate !== undefined;
  if (compress) root.compression = nbt.int(1);
  root.size = ints(structure.size);
  if (compress) {
    // The compound's bytes without a root name: the documented text says "the NBT of this compound".
    const packed = (options.deflate as (bytes: Uint8Array) => Uint8Array)(writeNbt(body));
    root.structure = { t: 7, v: new Int8Array(packed.buffer, packed.byteOffset, packed.length) };
  } else root.structure = body;
  root.structure_world_origin = ints(structure.origin);
  return writeNbt(nbt.compound(root));
}

export function readMcstructure(
  bytes: Uint8Array,
  inflate?: (bytes: Uint8Array) => Uint8Array,
): McStructure {
  const { root } = readNbt(bytes);
  const size = intList(root.v.size) as [number, number, number];
  let body = root.v.structure;
  if (body?.t === 7) {
    if (inflate === undefined) throw new Error('the structure is compressed and no inflate was given');
    body = readNbt(inflate(new Uint8Array(body.v.buffer, body.v.byteOffset, body.v.length))).root;
  }
  if (body?.t !== 10) throw new Error('no structure compound');
  const indices = body.v.block_indices;
  const layers = (indices?.t === 9 ? indices.v : []).map((layer) => Int32Array.from(intList(layer)));
  const paletteRoot = body.v.palette;
  const defaults = paletteRoot?.t === 10 ? paletteRoot.v.default : undefined;
  const palette: PaletteBlock[] = [];
  const blockEntities = new Map<number, NbtCompound>();
  if (defaults?.t === 10) {
    const list = defaults.v.block_palette;
    for (const entry of list?.t === 9 ? list.v : []) {
      if (entry.t === 10) palette.push(paletteBlock(entry));
    }
    const positions = defaults.v.block_position_data;
    for (const [index, value] of Object.entries(positions?.t === 10 ? positions.v : {})) {
      const entity = value.t === 10 ? value.v.block_entity_data : undefined;
      if (entity?.t === 10) blockEntities.set(Number(index), entity);
    }
  }
  const entities = body.v.entities;
  const version = root.v.format_version;
  const count = size[0] * size[1] * size[2];
  return {
    formatVersion: version?.t === 3 ? version.v : 0,
    size,
    origin: intList(root.v.structure_world_origin) as [number, number, number],
    palette,
    // Version 2 leaves an empty second layer out.
    layers: [layers[0] ?? new Int32Array(count).fill(-1), layers[1] ?? new Int32Array(count).fill(-1)],
    blockEntities,
    entities: entities?.t === 9 ? (entities.v.filter((tag) => tag.t === 10) as NbtCompound[]) : [],
  };
}
