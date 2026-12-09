/**
 * Litematica schematics (`.litematic`): versions 1 to 7 read, every region into one box; version
 * 7, sub-version 1 written, the whole building as one region (ADR 0145 D3, A16).
 *
 * The format, from its description (B1112, CQ1): gzip NBT with `MinecraftDataVersion`, `Version`,
 * `SubVersion`, `Metadata` and `Regions`. A region has a `Position` and a `Size`, either of which
 * may be negative on any axis; its blocks are counted from its minimum corner in the order y, z, x;
 * `BlockStatePalette` lists `{ Name, Properties }` with air first; `BlockStates` is a long array
 * holding one palette index a position at `max(2, ceil(log2(palette size)))` bits, packed with no
 * padding, so an entry may span two longs. A block entity's `x`, `y`, `z` count from the minimum
 * corner; an entity's `Pos` and a hanging entity's block position count from `Position`.
 *
 * The packed states are read from the file's bytes and written into them as 32-bit words; no
 * tree and no array of big integers is built over them.
 */
import type { Problem } from '@msm/plugin-api';
import { BlockStateError, parseBlockState } from '../nbt/block-state';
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
  newerDataVersion,
  ordered,
  orderedBlockEntities,
  Palette,
  problem,
  stateOf,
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
  isNumber,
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

/** The Litematica version {@link writeLitematic} writes, and the newest {@link readLitematic} reads. */
export const LITEMATIC_VERSION = 7;

/** The sub-version {@link writeLitematic} writes. */
export const LITEMATIC_SUB_VERSION = 1;

/** Bits an entry of `BlockStates` takes for a palette of `count` states. */
export function litematicBits(count: number): number {
  return Math.max(2, 32 - Math.clz32(Math.max(1, count) - 1));
}

/** The 32-bit words that hold `count` entries of `bits` bits: two a long, the low word first. */
function wordsFor(count: number, bits: number): Uint32Array {
  return new Uint32Array(Math.ceil((count * bits) / 64) * 2);
}

function setEntry(words: Uint32Array, index: number, bits: number, value: number): void {
  const bit = index * bits;
  const word = Math.floor(bit / 32);
  const shift = bit % 32;
  words[word] = (words[word] as number) | (value << shift);
  if (shift + bits > 32) words[word + 1] = (words[word + 1] as number) | (value >>> (32 - shift));
}

/**
 * Packs palette indexes as Litematica's `BlockStates`: each takes `bits` bits, the first in the
 * lowest bits of the first long, with no padding between them.
 *
 * @param values - The indexes, each below `2 ** bits`.
 * @param bits - Bits an entry, 1 to 32.
 * @returns The longs, signed as NBT holds them.
 */
export function packLitematicStates(values: ArrayLike<number>, bits: number): BigInt64Array {
  const words = wordsFor(values.length, bits);
  for (let i = 0; i < values.length; i += 1) setEntry(words, i, bits, values[i] as number);
  const longs = new BigInt64Array(words.length / 2);
  for (let i = 0; i < longs.length; i += 1) {
    longs[i] = BigInt.asIntN(
      64,
      (BigInt(words[i * 2 + 1] as number) << 32n) | BigInt(words[i * 2] as number),
    );
  }
  return longs;
}

/**
 * Reads `count` entries of `bits` bits back out of packed longs (see {@link packLitematicStates}).
 */
export function unpackLitematicStates(
  longs: BigInt64Array,
  bits: number,
  count: number,
): Int32Array {
  const words = new Uint32Array(longs.length * 2 + 1);
  for (let i = 0; i < longs.length; i += 1) {
    const long = BigInt.asUintN(64, longs[i] as bigint);
    words[i * 2] = Number(long & 0xffffffffn);
    words[i * 2 + 1] = Number(long >> 32n);
  }
  const out = new Int32Array(count);
  const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1;
  let word = 0;
  let shift = 0;
  for (let i = 0; i < count; i += 1) {
    let value = (words[word] as number) >>> shift;
    if (shift + bits > 32) value |= (words[word + 1] as number) << (32 - shift);
    out[i] = value & mask;
    shift += bits;
    if (shift >= 32) {
      shift -= 32;
      word += 1;
    }
  }
  return out;
}

interface Region {
  name: string;
  /** The corner the file calls `Position`. */
  position: [number, number, number];
  /** The smallest corner. */
  min: [number, number, number];
  /** Blocks on each axis, always positive. */
  extent: [number, number, number];
  fields: Map<string, RawEntry>;
}

function paletteStates(bytes: Uint8Array, entry: RawEntry | undefined): string[] {
  const list = listOf(bytes, entry);
  if (list === undefined || (list.count > 0 && list.inner !== TAG.Compound)) {
    throw new FormatError(WRONG_KIND, 'A region has no block state palette.');
  }
  const states: string[] = [];
  for (let i = 0; i < list.count; i += 1) {
    const fields = byName(list.cursor.entries());
    const name = stringOf(bytes, fields.get('Name')) ?? stringOf(bytes, fields.get('id'));
    if (name === undefined || name === '') {
      throw new FormatError(CORRUPT, `Palette entry ${i} of a region names no block.`);
    }
    const properties: Record<string, string> = {};
    const given =
      compoundOf(bytes, fields.get('Properties')) ?? compoundOf(bytes, fields.get('properties'));
    for (const property of given ?? []) {
      const value = stringOf(bytes, property);
      if (value !== undefined) properties[property.name] = value;
    }
    states.push(stateOf(name, properties));
  }
  return states;
}

/** `x`, `y` and `z` among a compound's own entries, as whole numbers. */
function ownPosition(
  bytes: Uint8Array,
  fields: Map<string, RawEntry>,
  names: readonly [string, string, string],
): [number, number, number] | undefined {
  const [x, y, z] = names.map((name) => fields.get(name));
  if (!isNumber(x) || !isNumber(y) || !isNumber(z)) return undefined;
  return [numberOf(bytes, x, 0), numberOf(bytes, y, 0), numberOf(bytes, z, 0)];
}

/** Reads the unpacked bytes of a Litematica schematic. */
export function readLitematicBytes(
  bytes: Uint8Array,
  options: FormatReadOptions,
): FormatReadResult {
  const cursor = new NbtCursor(bytes);
  cursor.root();
  const root = byName(cursor.entries());
  const regionEntries = compoundOf(bytes, root.get('Regions'));
  if (!isNumber(root.get('Version')) || regionEntries === undefined) {
    throw new FormatError(WRONG_KIND, 'The file is not a Litematica schematic.');
  }
  const version = numberOf(bytes, root.get('Version'), 0);
  if (version < 1 || version > LITEMATIC_VERSION) {
    throw new FormatError(
      UNSUPPORTED_VERSION,
      `Litematica version ${version} is not read; versions 1 to ${LITEMATIC_VERSION} are.`,
    );
  }
  const dataVersionEntry = root.get('MinecraftDataVersion');
  const dataVersion = isNumber(dataVersionEntry) ? numberOf(bytes, dataVersionEntry, 0) : undefined;
  const problems: Problem[] = [];

  const regions: Region[] = [];
  let empty = 0;
  let volume = 0;
  for (const entry of regionEntries) {
    const fields = byName(compoundOf(bytes, entry) ?? []);
    const position = tripleOf(bytes, fields.get('Position'));
    const size = tripleOf(bytes, fields.get('Size'));
    if (position === undefined || size === undefined) {
      throw new FormatError(CORRUPT, `Region ${entry.name} has no position or size.`);
    }
    if (size.some((axis) => axis === 0)) {
      empty += 1;
      continue;
    }
    // A negative size runs back from the position: the corners are the position and one short of
    // position plus size.
    const min = position.map((corner, axis) => {
      const side = size[axis] as number;
      return side > 0 ? corner : corner + side + 1;
    }) as [number, number, number];
    const extent = size.map(Math.abs) as [number, number, number];
    volume += extent[0] * extent[1] * extent[2];
    regions.push({ name: entry.name, position, min, extent, fields });
  }
  if (regions.length === 0) {
    throw new FormatError(CORRUPT, 'The schematic has no region with blocks in it.');
  }
  const maxVolume = options.maxVolume ?? MAX_READ_VOLUME;
  if (volume > maxVolume) {
    throw new FormatError(
      TOO_LARGE,
      `The schematic's regions hold ${volume.toLocaleString('en-GB')} positions, more than the ${maxVolume.toLocaleString('en-GB')} read.`,
    );
  }
  if (empty > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-empty-region',
        `${empty} regions have no size and were left out.`,
      ),
    );
  }
  const low = [0, 1, 2].map((axis) =>
    Math.min(...regions.map((region) => region.min[axis] as number)),
  ) as [number, number, number];
  const high = [0, 1, 2].map((axis) =>
    Math.max(
      ...regions.map((region) => (region.min[axis] as number) + (region.extent[axis] as number)),
    ),
  ) as [number, number, number];
  const size: [number, number, number] = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];

  const legacy = dataVersion === undefined || dataVersion < FLATTENING_DATA_VERSION;
  let legacyStates = 0;
  let legacyUnknown = 0;
  const palette = new Palette();
  const list = new BlockList(options.maxBlocks ?? MAX_READ_BLOCKS);
  const view = cursor.view;
  for (const region of regions) {
    let states = paletteStates(bytes, region.fields.get('BlockStatePalette'));
    if (legacy) {
      const converted = fromLegacyNames(states, options.legacyNamedStates);
      legacyStates += states.length;
      legacyUnknown += converted.unknown;
      states = converted.states;
    }
    const remap = new Int32Array(states.length);
    for (const [index, state] of states.entries()) remap[index] = palette.add(state);

    const packed = region.fields.get('BlockStates');
    if (packed === undefined || packed.type !== TAG.LongArray) {
      throw new FormatError(WRONG_KIND, `Region ${region.name} has no block states.`);
    }
    const [sx, sy, sz] = region.extent;
    const bits = litematicBits(states.length);
    const longs = Math.ceil((sx * sy * sz * bits) / 64);
    if (view.getInt32(packed.payload) < longs) {
      throw new FormatError(
        CORRUPT,
        `Region ${region.name}'s block states end before its last position.`,
      );
    }
    // Two 32-bit words a long, the low one first, and one spare so the last entry can look ahead.
    const words = new Uint32Array(longs * 2 + 1);
    for (let i = 0, at = packed.payload + 4; i < longs; i += 1, at += 8) {
      words[i * 2] = view.getUint32(at + 4);
      words[i * 2 + 1] = view.getUint32(at);
    }
    const mask = bits >= 32 ? 0xffffffff : (1 << bits) - 1;
    const ox = region.min[0] - low[0];
    const oy = region.min[1] - low[1];
    const oz = region.min[2] - low[2];
    let word = 0;
    let shift = 0;
    for (let y = 0; y < sy; y += 1) {
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          let value = (words[word] as number) >>> shift;
          if (shift + bits > 32) value |= (words[word + 1] as number) << (32 - shift);
          value = (value & mask) >>> 0;
          shift += bits;
          if (shift >= 32) {
            shift -= 32;
            word += 1;
          }
          if (value >= states.length) {
            throw new FormatError(
              CORRUPT,
              `A block of region ${region.name} uses palette index ${value}, which the palette lacks.`,
            );
          }
          const state = remap[value] as number;
          if (state >= 0) list.push(x + ox, y + oy, z + oz, state);
        }
      }
    }
  }
  const blocks = ordered(list.data.subarray(0, list.count * 4), size);
  // `ordered` answers its argument when the blocks were in order: copy, so the list's spare room goes.
  const exact = blocks.buffer === list.data.buffer ? blocks.slice() : blocks;
  const finalPalette = usedPalette(palette.states, exact);
  if (legacy) {
    problems.push(
      ...legacyNameProblems(legacyStates, legacyUnknown, options.legacyNamedStates !== undefined),
    );
  }

  let dropped = 0;
  let lost = 0;
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  const entities: CopiedBlocks['entities'] = [];
  for (const region of regions) {
    const tiles = listOf(bytes, region.fields.get('TileEntities'));
    if (tiles !== undefined && tiles.inner === TAG.Compound) {
      for (let i = 0; i < tiles.count; i += 1) {
        let entries = tiles.cursor.entries();
        const outer = byName(entries);
        // Version 1 kept the compound under `TileNBT`, with the position beside it.
        const wrapped = compoundOf(bytes, outer.get('TileNBT'));
        const at = ownPosition(bytes, outer, ['x', 'y', 'z']);
        if (wrapped !== undefined) entries = wrapped;
        const pos: [number, number, number] | undefined =
          at === undefined
            ? undefined
            : [
                at[0] + region.min[0] - low[0],
                at[1] + region.min[1] - low[1],
                at[2] + region.min[2] - low[2],
              ];
        if (pos === undefined || blockAt(exact, pos[0], pos[1], pos[2]) < 0) {
          dropped += 1;
          continue;
        }
        blockEntities.push({ pos, nbt: blockEntityRoot(bytes, entries) });
      }
    }
    const shift: [number, number, number] = [
      region.position[0] - low[0],
      region.position[1] - low[1],
      region.position[2] - low[2],
    ];
    const things = listOf(bytes, region.fields.get('Entities'));
    if (things !== undefined && things.inner === TAG.Compound) {
      for (let i = 0; i < things.count; i += 1) {
        let entries = things.cursor.entries();
        const outer = byName(entries);
        // Version 1 kept the compound under `EntityData`, with `dx`, `dy`, `dz` beside it.
        const wrapped = compoundOf(bytes, outer.get('EntityData'));
        let at = ownPosition(bytes, outer, ['dx', 'dy', 'dz']);
        if (wrapped !== undefined) entries = wrapped;
        at ??= tripleOf(bytes, byName(entries).get('Pos'));
        if (at === undefined) {
          lost += 1;
          continue;
        }
        entities.push({
          pos: [at[0] + shift[0], at[1] + shift[1], at[2] + shift[2]],
          nbt: entityRoot(bytes, entries, { shift }),
        });
      }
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
  if (lost > 0) {
    problems.push(
      problem(
        'warning',
        'structures.format-entity-without-position',
        `${lost} entities have no position and were left out.`,
      ),
    );
  }
  const result: CopiedBlocks = {
    size,
    palette: finalPalette,
    blocks: exact,
    blockEntities: orderedBlockEntities(blockEntities),
    entities,
  };
  if (dataVersion !== undefined) result.dataVersion = dataVersion;
  const metadata = byName(compoundOf(bytes, root.get('Metadata')) ?? []);
  const name = stringOf(bytes, metadata.get('Name'));
  const author = stringOf(bytes, metadata.get('Author'));
  if (name !== undefined && name !== '') result.name = name;
  if (author !== undefined && author !== '') result.author = author;
  problems.push(...newerDataVersion(dataVersion, options.targetDataVersion));
  return { blocks: result, version, problems };
}

/**
 * Reads a Litematica schematic (`.litematic`), versions 1 to 7. Every region goes into one box,
 * each at its own place; where two regions overlap, the later region's block stays. A file whose
 * data version is missing or below 1451 names blocks as 1.12 did: its states go through
 * `options.legacyNamedStates`.
 *
 * @param file - The file's bytes (gzip, as the mod writes it, or unpacked).
 * @param options - See {@link FormatReadOptions}.
 * @returns The blocks and problems. Never throws.
 */
export function readLitematic(file: Uint8Array, options: FormatReadOptions = {}): FormatReadResult {
  return reading(() => readLitematicBytes(unpack(file, options.gunzip), options));
}

/** What {@link writeLitematic} takes besides the data version. */
export interface LitematicWriteOptions extends FormatWriteOptions {
  /**
   * The time written as the schematic's creation and change time, in milliseconds since 1970.
   * Zero by default, so the same building always gives the same bytes.
   */
  timestamp?: number;
}

function vector(writer: NbtWriter, name: string, values: readonly number[]): void {
  writer
    .compound(name)
    .int('x', values[0] as number)
    .int('y', values[1] as number)
    .int('z', values[2] as number)
    .end();
}

/**
 * Writes a whole building as one Litematica schematic of one region (version 7, sub-version 1).
 *
 * @param blocks - The building.
 * @param options - See {@link LitematicWriteOptions}.
 * @returns The file's bytes (gzip) and problems. Never throws.
 */
export function writeLitematic(
  blocks: CopiedBlocks,
  options: LitematicWriteOptions,
): FormatWriteResult {
  return writing(() => {
    const data = blocksForWriting(blocks);
    const [sx, sy, sz] = blocks.size;
    const volume = sx * sy * sz;
    if (volume > 0x7fffffff) {
      throw new FormatError(TOO_LARGE, 'The building is too large for one Litematica region.');
    }
    const count = data.length / 4;
    const bits = litematicBits(blocks.palette.length + 1);
    const words = wordsFor(volume, bits);
    for (let at = 0; at < data.length; at += 4) {
      const index =
        ((data[at + 1] as number) * sz + (data[at + 2] as number)) * sx + (data[at] as number);
      // Air is entry 0 of the region's palette; the building's states follow.
      setEntry(words, index, bits, (data[at + 3] as number) + 1);
    }

    let rest = 1024;
    for (const state of blocks.palette) rest += state.length * 3 + 32;
    for (const entity of blocks.blockEntities) rest += entity.nbt.length + 32;
    for (const entity of blocks.entities) rest += entity.nbt.length + 64;
    const name = blocks.name ?? '';
    rest += (name.length * 2 + (blocks.author?.length ?? 0)) * 3;
    const writer = new NbtWriter(words.length * 4 + rest);
    const time = options.timestamp ?? 0;

    writer.compound('');
    writer.int('MinecraftDataVersion', options.dataVersion);
    writer.int('Version', LITEMATIC_VERSION).int('SubVersion', LITEMATIC_SUB_VERSION);
    writer.compound('Metadata');
    writer
      .string('Name', name)
      .string('Author', blocks.author ?? '')
      .string('Description', '');
    writer.int('RegionCount', 1).int('TotalVolume', volume).int('TotalBlocks', count);
    writer.long('TimeCreated', time).long('TimeModified', time);
    vector(writer, 'EnclosingSize', blocks.size);
    writer.end();

    writer.compound('Regions').compound(name === '' ? 'Building' : name);
    vector(writer, 'Position', [0, 0, 0]);
    vector(writer, 'Size', blocks.size);
    writer.list('BlockStatePalette', TAG.Compound, blocks.palette.length + 1);
    writer.string('Name', 'minecraft:air').end();
    for (const text of blocks.palette) {
      let state: ReturnType<typeof parseBlockState>;
      try {
        state = parseBlockState(text);
      } catch (error) {
        if (error instanceof BlockStateError) throw new FormatError(BAD_BLOCKS, error.message);
        throw error;
      }
      writer.string('Name', state.name);
      const keys = Object.keys(state.properties).sort();
      if (keys.length > 0) {
        writer.compound('Properties');
        for (const key of keys) writer.string(key, state.properties[key] as string);
        writer.end();
      }
      writer.end();
    }
    writer.tag(TAG.LongArray, 'BlockStates').i32(words.length / 2);
    let at = writer.reserve(words.length * 4);
    for (let i = 0; i < words.length; i += 2, at += 8) {
      writer.view.setUint32(at, words[i + 1] as number);
      writer.view.setUint32(at + 4, words[i] as number);
    }

    const blockEntities = orderedBlockEntities(blocks.blockEntities);
    writer.list('TileEntities', TAG.Compound, blockEntities.length);
    for (const entity of blockEntities) {
      for (const entry of rootEntries(entity.nbt)) {
        if (entry.name === 'x' || entry.name === 'y' || entry.name === 'z') continue;
        writer.raw(entity.nbt.subarray(entry.start, entry.end));
      }
      writer.int('x', entity.pos[0]).int('y', entity.pos[1]).int('z', entity.pos[2]).end();
    }
    writer.list('Entities', TAG.Compound, blocks.entities.length);
    for (const entity of blocks.entities) {
      // The region's position is the box's corner, so positions are written as they are.
      writer.doubles('Pos', entity.pos);
      for (const entry of rootEntries(entity.nbt)) {
        if (entry.name !== 'Pos') writer.raw(entity.nbt.subarray(entry.start, entry.end));
      }
      writer.end();
    }
    writer.list('PendingBlockTicks', TAG.Compound, 0);
    writer.list('PendingFluidTicks', TAG.Compound, 0);
    writer.end().end().end();
    return { bytes: pack(writer.finish(), options.gzip), problems: [] };
  });
}
