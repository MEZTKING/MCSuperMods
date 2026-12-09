/**
 * Sponge schematics (`.schem`): versions 1, 2 and 3 read, version 3 written, a whole building in
 * one file (ADR 0145 D3, A5). The block data is a byte array of varints, one for every position of
 * the box in the order y, z, x; it is decoded where it lies and written straight into the file's
 * bytes.
 *
 * A schematic has no missing positions. Read, air of any kind and structure void are left out;
 * written, a position without a block is air, so other tools paste it as empty space. `Offset` is
 * not read and is written as zero; biomes are left out and said.
 */
import type { Problem } from '@msm/plugin-api';
import {
  BAD_BLOCKS,
  BlockList,
  blockAt,
  blocksForWriting,
  CORRUPT,
  FLATTENING_DATA_VERSION,
  FormatError,
  fromLegacyNames,
  legacyNameProblems,
  nameOfState,
  newerDataVersion,
  normalState,
  orderedBlockEntities,
  Palette,
  problem,
  TOO_LARGE,
  UNSUPPORTED_VERSION,
  usedPalette,
  WRONG_KIND,
} from './blocks';
import { blockEntityRoot, entityRoot } from './compounds';
import { pack, unpack } from './compress';
import { reading, writing } from './guard';
import {
  byName,
  compoundOf,
  listOf,
  NbtCursor,
  NbtWriter,
  numberOf,
  type RawEntry,
  rootEntries,
  stringOf,
  TAG,
  tripleOf,
} from './nbt-bytes';
import {
  type CopiedBlocks,
  type FormatReadOptions,
  type FormatReadResult,
  type FormatWriteOptions,
  type FormatWriteResult,
  MAX_READ_BLOCKS,
  MAX_READ_VOLUME,
} from './types';

/** The Sponge schematic version {@link writeSchem} writes. */
export const SCHEM_WRITE_VERSION = 3;

/** The largest palette index a file may use. */
const MAX_PALETTE_INDEX = 1 << 24;

const V1_SKIP: ReadonlySet<string> = new Set(['Pos', 'Id', 'ContentVersion']);
const V2_SKIP: ReadonlySet<string> = new Set(['Pos', 'Id']);

/** Reads the unpacked bytes of a Sponge schematic. */
export function readSchemBytes(bytes: Uint8Array, options: FormatReadOptions): FormatReadResult {
  const cursor = new NbtCursor(bytes);
  cursor.root();
  let schematic = byName(cursor.entries());
  const nested = compoundOf(bytes, schematic.get('Schematic'));
  if (nested !== undefined) schematic = byName(nested);

  const version = numberOf(bytes, schematic.get('Version'), Number.NaN);
  if (Number.isNaN(version)) {
    throw new FormatError(
      WRONG_KIND,
      schematic.has('Materials')
        ? 'The file is an older MCEdit schematic, not a Sponge schematic.'
        : 'The file is not a Sponge schematic: it has no version.',
    );
  }
  if (version !== 1 && version !== 2 && version !== 3) {
    throw new FormatError(
      UNSUPPORTED_VERSION,
      `Sponge schematic version ${version} is not read; versions 1, 2 and 3 are.`,
    );
  }
  const width = numberOf(bytes, schematic.get('Width'), 0) & 0xffff;
  const height = numberOf(bytes, schematic.get('Height'), 0) & 0xffff;
  const length = numberOf(bytes, schematic.get('Length'), 0) & 0xffff;
  if (width < 1 || height < 1 || length < 1) {
    throw new FormatError(
      CORRUPT,
      `The schematic's size is ${width} by ${height} by ${length}; every side must be at least 1.`,
    );
  }
  const volume = width * height * length;
  const maxVolume = options.maxVolume ?? MAX_READ_VOLUME;
  if (volume > maxVolume) {
    throw new FormatError(
      TOO_LARGE,
      `The schematic is ${width} by ${height} by ${length} blocks, more positions than the ${maxVolume.toLocaleString('en-GB')} read.`,
    );
  }

  const container =
    version === 3 ? byName(compoundOf(bytes, schematic.get('Blocks')) ?? []) : schematic;
  const paletteEntries = compoundOf(bytes, container.get('Palette'));
  if (paletteEntries === undefined) {
    throw new FormatError(WRONG_KIND, 'The schematic has no block palette.');
  }
  const dataVersionEntry = schematic.get('DataVersion');
  const dataVersion =
    dataVersionEntry === undefined ? undefined : numberOf(bytes, dataVersionEntry, Number.NaN);
  const problems: Problem[] = [];

  // The file's palette: state text to index. Old names go through the target's table first.
  let states = paletteEntries.map((entry) => normalState(entry.name));
  if (dataVersion === undefined || dataVersion < FLATTENING_DATA_VERSION) {
    const converted = fromLegacyNames(states, options.legacyNamedStates);
    const changed = converted.states.some((state, index) => state !== states[index]);
    // A version 1 file has no data version either way; only one that held old names is said to.
    if (changed || (dataVersion !== undefined && options.legacyNamedStates === undefined)) {
      problems.push(
        ...legacyNameProblems(
          states.length,
          converted.unknown,
          options.legacyNamedStates !== undefined,
        ),
      );
    }
    states = converted.states;
  }
  const palette = new Palette();
  let highest = -1;
  const indexes = paletteEntries.map((entry) => {
    const index = numberOf(bytes, entry, -1);
    if (!Number.isInteger(index) || index < 0 || index > MAX_PALETTE_INDEX) {
      throw new FormatError(CORRUPT, `Palette entry ${entry.name} has the index ${index}.`);
    }
    highest = Math.max(highest, index);
    return index;
  });
  // File index to our index: -1 for a state that is left out, -2 for an index the palette lacks.
  const remap = new Int32Array(highest + 1).fill(-2);
  for (const [i, index] of indexes.entries()) remap[index] = palette.add(states[i] as string);

  const dataEntry = container.get(version === 3 ? 'Data' : 'BlockData');
  if (dataEntry === undefined || dataEntry.type !== TAG.ByteArray) {
    throw new FormatError(WRONG_KIND, 'The schematic has no block data.');
  }
  const list = new BlockList(options.maxBlocks ?? MAX_READ_BLOCKS);
  let at = dataEntry.payload + 4;
  const end = dataEntry.end;
  for (let y = 0; y < height; y += 1) {
    for (let z = 0; z < length; z += 1) {
      for (let x = 0; x < width; x += 1) {
        if (at >= end) {
          throw new FormatError(CORRUPT, 'The block data ends before the last position.');
        }
        let value = bytes[at++] as number;
        if (value >= 0x80) {
          value &= 0x7f;
          for (let shift = 7; ; shift += 7) {
            if (at >= end || shift > 28) {
              throw new FormatError(CORRUPT, 'The block data holds a number that never ends.');
            }
            const byte = bytes[at++] as number;
            value |= (byte & 0x7f) << shift;
            if (byte < 0x80) break;
          }
        }
        const state = value >= 0 && value <= highest ? (remap[value] as number) : -2;
        if (state === -1) continue;
        if (state === -2) {
          throw new FormatError(
            CORRUPT,
            `The block at ${x}, ${y}, ${z} uses palette index ${value}, which the palette lacks.`,
          );
        }
        list.push(x, y, z, state);
      }
    }
  }
  const blocks = list.data.slice(0, list.count * 4);
  const finalPalette = usedPalette(palette.states, blocks);

  let dropped = 0;
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  const blockEntityList =
    listOf(bytes, container.get('BlockEntities')) ?? listOf(bytes, container.get('TileEntities'));
  if (blockEntityList !== undefined && blockEntityList.inner === TAG.Compound) {
    for (let i = 0; i < blockEntityList.count; i += 1) {
      const entries = blockEntityList.cursor.entries();
      const fields = byName(entries);
      const pos = tripleOf(bytes, fields.get('Pos'));
      if (pos === undefined || blockAt(blocks, pos[0], pos[1], pos[2]) < 0) {
        dropped += 1;
        continue;
      }
      const id = stringOf(bytes, fields.get('Id'));
      const withId = id === undefined ? {} : { id };
      const nbt =
        version === 3
          ? blockEntityRoot(bytes, compoundOf(bytes, fields.get('Data')) ?? [], withId)
          : blockEntityRoot(bytes, entries, { skip: version === 1 ? V1_SKIP : V2_SKIP, ...withId });
      blockEntities.push({ pos, nbt });
    }
  }
  if (dropped > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-block-entity-without-block',
        `${dropped} block entities have no block at their place and were left out.`,
      ),
    );
  }

  let lost = 0;
  const entities: CopiedBlocks['entities'] = [];
  const entityList = listOf(bytes, schematic.get('Entities'));
  if (entityList !== undefined && entityList.inner === TAG.Compound) {
    for (let i = 0; i < entityList.count; i += 1) {
      const entries = entityList.cursor.entries();
      const fields = byName(entries);
      const pos = tripleOf(bytes, fields.get('Pos'));
      if (pos === undefined) {
        lost += 1;
        continue;
      }
      const id = stringOf(bytes, fields.get('Id'));
      const withId = id === undefined ? {} : { id };
      const nbt =
        version === 3
          ? entityRoot(bytes, compoundOf(bytes, fields.get('Data')) ?? [], withId)
          : entityRoot(bytes, entries, { skip: V2_SKIP, ...withId });
      entities.push({ pos, nbt });
    }
  }
  if (lost > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-entity-without-position',
        `${lost} entities have no position and were left out.`,
      ),
    );
  }
  const hasBiomes =
    version === 3
      ? schematic.has('Biomes')
      : schematic.has('BiomeData') || schematic.has('BiomePalette');
  if (hasBiomes) {
    problems.push(
      problem(
        'info',
        'structures.format-biomes-dropped',
        'The schematic stores biomes; a building has none, so they were left out.',
      ),
    );
  }
  const result: CopiedBlocks = {
    size: [width, height, length],
    palette: finalPalette,
    blocks,
    blockEntities: orderedBlockEntities(blockEntities),
    entities,
  };
  if (dataVersion !== undefined && !Number.isNaN(dataVersion)) result.dataVersion = dataVersion;
  const metadata = byName(compoundOf(bytes, schematic.get('Metadata')) ?? []);
  const name = stringOf(bytes, metadata.get('Name'));
  const author = stringOf(bytes, metadata.get('Author'));
  if (name !== undefined && name !== '') result.name = name;
  if (author !== undefined && author !== '') result.author = author;
  problems.push(...newerDataVersion(result.dataVersion, options.targetDataVersion));
  return { blocks: result, version, problems };
}

/**
 * Reads a Sponge schematic (`.schem`), version 1, 2 or 3. A version 1 file, or one whose data
 * version is below 1451, names blocks as 1.12 did: its states go through
 * `options.legacyNamedStates`.
 *
 * @param file - The file's bytes (gzip, as tools write it, or unpacked).
 * @param options - See {@link FormatReadOptions}.
 * @returns The blocks and problems. Never throws.
 */
export function readSchem(file: Uint8Array, options: FormatReadOptions = {}): FormatReadResult {
  return reading(() => readSchemBytes(unpack(file, options.gunzip), options));
}

const varintExtra = (value: number): number =>
  value < 0x80 ? 0 : value < 0x4000 ? 1 : value < 0x200000 ? 2 : value < 0x10000000 ? 3 : 4;

function idOf(bytes: Uint8Array, entries: readonly RawEntry[]): string | undefined {
  return stringOf(bytes, byName(entries).get('id'));
}

/** Writes entries as the compound `name`, leaving out the entry called `id`. */
function dataCompound(
  writer: NbtWriter,
  name: string,
  bytes: Uint8Array,
  entries: readonly RawEntry[],
): void {
  writer.compound(name);
  for (const entry of entries) {
    if (entry.name !== 'id') writer.raw(bytes.subarray(entry.start, entry.end));
  }
  writer.end();
}

/**
 * Writes a whole building as one Sponge schematic, version 3. A position without a block is
 * written as air. An entity whose NBT has no `id` is left out with a warning.
 *
 * @param blocks - The building.
 * @param options - See {@link FormatWriteOptions}.
 * @returns The file's bytes (gzip) and problems. Never throws.
 */
export function writeSchem(blocks: CopiedBlocks, options: FormatWriteOptions): FormatWriteResult {
  return writing(() => {
    const data = blocksForWriting(blocks);
    const [width, height, length] = blocks.size;
    if (width > 0xffff || height > 0xffff || length > 0xffff) {
      throw new FormatError(BAD_BLOCKS, 'A schematic is at most 65,535 blocks on each side.');
    }
    const problems: Problem[] = [];
    // Air is entry 0; the building's palette follows in its own order.
    let dataLength = width * height * length;
    for (let at = 3; at < data.length; at += 4) dataLength += varintExtra((data[at] as number) + 1);
    if (dataLength > 0x7fffffff) {
      throw new FormatError(TOO_LARGE, 'The building is too large for one schematic.');
    }
    let rest = 512;
    for (const state of blocks.palette) rest += state.length * 3 + 8;
    for (const entity of blocks.blockEntities) rest += entity.nbt.length + 96;
    for (const entity of blocks.entities) rest += entity.nbt.length + 96;
    rest += ((blocks.name?.length ?? 0) + (blocks.author?.length ?? 0)) * 3;

    const writer = new NbtWriter(dataLength + rest);
    writer.compound('').compound('Schematic');
    writer.int('Version', SCHEM_WRITE_VERSION).int('DataVersion', options.dataVersion);
    if (blocks.name !== undefined || blocks.author !== undefined) {
      writer.compound('Metadata');
      if (blocks.name !== undefined) writer.string('Name', blocks.name);
      if (blocks.author !== undefined) writer.string('Author', blocks.author);
      writer.end();
    }
    writer.short('Width', (width << 16) >> 16);
    writer.short('Height', (height << 16) >> 16);
    writer.short('Length', (length << 16) >> 16);
    writer.ints('Offset', [0, 0, 0]);

    writer.compound('Blocks').compound('Palette').int('minecraft:air', 0);
    for (const [index, state] of blocks.palette.entries()) writer.int(state, index + 1);
    writer.end();
    writer.tag(TAG.ByteArray, 'Data').i32(dataLength);
    let at = writer.reserve(dataLength);
    const out = writer.bytes;
    let previous = -1;
    for (let i = 0; i < data.length; i += 4) {
      const index =
        ((data[i + 1] as number) * length + (data[i + 2] as number)) * width + (data[i] as number);
      // The positions between two blocks are air: index 0, one zero byte each, there already.
      at += index - previous - 1;
      previous = index;
      let value = (data[i + 3] as number) + 1;
      while (value >= 0x80) {
        out[at++] = (value & 0x7f) | 0x80;
        value >>>= 7;
      }
      out[at++] = value;
    }

    const blockEntities = orderedBlockEntities(blocks.blockEntities);
    writer.list('BlockEntities', TAG.Compound, blockEntities.length);
    for (const entity of blockEntities) {
      const entries = rootEntries(entity.nbt);
      const [x, y, z] = entity.pos;
      const state = blockAt(data, x, y, z);
      const id =
        idOf(entity.nbt, entries) ??
        (state < 0 ? 'minecraft:air' : nameOfState(blocks.palette[state] as string));
      writer.ints('Pos', [x, y, z]).string('Id', id);
      dataCompound(writer, 'Data', entity.nbt, entries);
      writer.end();
    }
    writer.end();

    const entities: { pos: readonly number[]; id: string; entries: RawEntry[]; nbt: Uint8Array }[] =
      [];
    let withoutId = 0;
    for (const entity of blocks.entities) {
      const entries = rootEntries(entity.nbt);
      const id = idOf(entity.nbt, entries);
      if (id === undefined) withoutId += 1;
      else entities.push({ pos: entity.pos, id, entries, nbt: entity.nbt });
    }
    if (withoutId > 0) {
      problems.push(
        problem(
          'warning',
          'structures.format-entity-without-id',
          `${withoutId} entities have no id in their NBT, so the schematic leaves them out.`,
        ),
      );
    }
    writer.list('Entities', TAG.Compound, entities.length);
    for (const entity of entities) {
      writer.doubles('Pos', entity.pos).string('Id', entity.id);
      dataCompound(writer, 'Data', entity.nbt, entity.entries);
      writer.end();
    }
    writer.end().end();
    return { bytes: pack(writer.finish(), options.gzip), problems };
  });
}
