/**
 * Bedrock's structure file, `.mcstructure` (ADR 0146 D7 as amended by A8): a reader of format
 * versions 1 and 2 and of the compressed form, and a writer of version 1, uncompressed (the form
 * older tools and game versions read too).
 *
 * The file is one little-endian NBT compound with no header: `format_version`, `size` (x, y, z),
 * `structure_world_origin`, and `structure` with `block_indices` (two layers of palette indices,
 * -1 for nothing, in the order `(x * sizeY + y) * sizeZ + z`), `entities` and
 * `palette.default` (`block_palette` and `block_position_data`, the block entities by index).
 * Version 2 stores each layer as an int array and may leave the second out; the compressed form
 * holds `structure` as a zlib byte array beside `compression` 1. The layers are read into and
 * written from typed arrays, never as a tree of tags (ADR 0145 A5).
 *
 * The neutral form, {@link Mcstructure}, keeps block states typed, so what is written back has
 * the types it was read with. Nothing throws to the caller: {@link readMcstructure} answers a
 * {@link BedrockResult}.
 *
 * @packageDocumentation
 */

import type { BedrockState } from './chunk';
import { BedrockReadError, type BedrockResult, toBedrockReadError } from './errors';
import {
  BEDROCK_NBT_TAG,
  type BedrockNbt,
  type BedrockNbtCompound,
  bedrockNbt,
  nbtNumber,
  nbtString,
  readNbt,
  writeNbt,
} from './nbt';

/** One entry of a structure's palette: a Bedrock block with typed states. */
export interface McstructureBlock {
  name: string;
  /** The states, sorted by key. */
  states: BedrockState[];
  /** The entry's `version` int, when it has one. */
  version?: number;
}

/** A `.mcstructure` in a neutral form. */
export interface Mcstructure {
  /** The file's `format_version` (the writer always writes 1). */
  formatVersion: number;
  size: [x: number, y: number, z: number];
  origin: [x: number, y: number, z: number];
  palette: McstructureBlock[];
  /**
   * The block layer and the second layer (water in a waterlogged block): an index into
   * {@link Mcstructure.palette} a position, -1 for nothing, at {@link mcstructureIndex}.
   */
  layers: [Int32Array, Int32Array];
  /** The block entities' compounds (`block_entity_data`) by position index. */
  blockEntities: Map<number, BedrockNbtCompound>;
  /** The actors' compounds, as stored. */
  entities: BedrockNbtCompound[];
}

/** The most positions a structure may hold (64 by 384 by 64 is the game's largest box). */
export const MCSTRUCTURE_MAX_POSITIONS = 16 * 1024 * 1024;

/** Options of {@link readMcstructure}. */
export interface ReadMcstructureOptions {
  /** zlib for the compressed form; without it a compressed file is refused. */
  inflate?: (bytes: Uint8Array) => Uint8Array;
  /** The most positions read; {@link MCSTRUCTURE_MAX_POSITIONS} when left out. */
  maxPositions?: number;
}

/** The index of a position in a structure's layers. */
export function mcstructureIndex(
  size: readonly [number, number, number],
  x: number,
  y: number,
  z: number,
): number {
  return (x * size[1] + y) * size[2] + z;
}

const LIST = BEDROCK_NBT_TAG.list;
const INT = BEDROCK_NBT_TAG.int;
const INT_ARRAY = BEDROCK_NBT_TAG.intArray;
const COMPOUND = BEDROCK_NBT_TAG.compound;

function bad(message: string): BedrockReadError {
  return new BedrockReadError('bad-nbt', message);
}

/** A walk over the members of compounds in place, for the fields read without a tree. */
class Walker {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  need(pos: number, count: number): void {
    if (count < 0 || pos + count > this.bytes.length)
      throw bad(`The structure is cut short at ${pos}.`);
  }
  int(pos: number): number {
    this.need(pos, 4);
    return this.view.getInt32(pos, true);
  }
  count(pos: number): number {
    const value = this.int(pos);
    if (value < 0) throw bad(`The structure has a negative length at ${pos}.`);
    return value;
  }
  /** The end of a payload of `type` that starts at `pos`. */
  skip(type: number, pos: number, depth = 0): number {
    if (depth > 512) throw bad('The structure nests too deep.');
    switch (type) {
      case 1:
        return pos + 1;
      case 2:
        return pos + 2;
      case 3:
      case 5:
        return pos + 4;
      case 4:
      case 6:
        return pos + 8;
      case 7:
        return pos + 4 + this.count(pos);
      case 8:
        this.need(pos, 2);
        return pos + 2 + this.view.getUint16(pos, true);
      case 9: {
        this.need(pos, 1);
        const of = this.bytes[pos] as number;
        const count = this.count(pos + 1);
        let at = pos + 5;
        if (of === 0) return at;
        for (let i = 0; i < count; i += 1) at = this.skip(of, at, depth + 1);
        return at;
      }
      case 10:
        return this.members(pos, () => undefined, depth + 1);
      case 11:
        return pos + 4 + 4 * this.count(pos);
      case 12:
        return pos + 4 + 8 * this.count(pos);
      default:
        throw bad(`The structure has an unknown tag type ${type} at ${pos}.`);
    }
  }
  /**
   * Walks the members of a compound whose payload starts at `pos`; `visit` answers the end of a
   * member it read itself, or `undefined` to have it skipped. Answers the end of the compound.
   */
  members(
    pos: number,
    visit: (name: string, type: number, at: number) => number | undefined,
    depth = 0,
  ): number {
    let at = pos;
    for (;;) {
      this.need(at, 1);
      const type = this.bytes[at] as number;
      at += 1;
      if (type === 0) return at;
      this.need(at, 2);
      const length = this.view.getUint16(at, true);
      this.need(at + 2, length);
      const name = decoder.decode(this.bytes.subarray(at + 2, at + 2 + length));
      at += 2 + length;
      at = visit(name, type, at) ?? this.skip(type, at, depth);
    }
  }
  /** One member as a tagged value, through the tree reader (small members only). */
  tagged(type: number, at: number, end: number): BedrockNbt {
    // A root compound with no name around one member named "x", and its end tag.
    const wrapped = new Uint8Array(end - at + 8);
    wrapped[0] = COMPOUND;
    wrapped[3] = type;
    wrapped[4] = 1;
    wrapped[6] = 120;
    wrapped.set(this.bytes.subarray(at, end), 7);
    return readNbt(wrapped).root.v.x as BedrockNbt;
  }
  /** A layer: a list of ints (version 1) or an int array (version 2). */
  layer(type: number, at: number, count: number): { end: number; layer: Int32Array } {
    let first = at;
    if (type === LIST) {
      this.need(at, 1);
      const of = this.bytes[at] as number;
      const length = this.count(at + 1);
      if (length === 0 && (of === 0 || of === INT)) {
        return { end: at + 5, layer: new Int32Array(count).fill(-1) };
      }
      if (of !== INT) throw bad('A layer of the structure is not a list of ints.');
      first = at + 5;
      return { end: first + 4 * length, layer: this.ints(first, length, count) };
    }
    if (type === INT_ARRAY) {
      const length = this.count(at);
      first = at + 4;
      return { end: first + 4 * length, layer: this.ints(first, length, count) };
    }
    throw bad('A layer of the structure is not a list of ints.');
  }
  ints(at: number, length: number, count: number): Int32Array {
    if (length !== count) {
      throw bad(`A layer of the structure holds ${length} positions, not ${count}.`);
    }
    this.need(at, 4 * length);
    const out = new Int32Array(length);
    for (let i = 0; i < length; i += 1) out[i] = this.view.getInt32(at + 4 * i, true);
    return out;
  }
}

const decoder = /* @__PURE__ */ new TextDecoder('utf-8');

function three(tag: BedrockNbt | undefined, what: string): [number, number, number] {
  const values =
    tag?.t === 9
      ? tag.v.map((item) => (item.t === 3 ? item.v : Number.NaN))
      : tag?.t === 11
        ? [...tag.v]
        : [];
  if (values.length !== 3 || values.some((value) => !Number.isInteger(value))) {
    throw bad(`The structure's ${what} is not three whole numbers.`);
  }
  return values as [number, number, number];
}

/** A palette entry's compound as a {@link McstructureBlock}. */
function paletteEntry(entry: BedrockNbtCompound): McstructureBlock {
  const block: McstructureBlock = { name: nbtString(entry, 'name') ?? '', states: [] };
  const states = entry.v.states;
  if (states?.t === 10) {
    for (const key of Object.keys(states.v).sort()) {
      const tag = states.v[key] as BedrockNbt;
      if (tag.t === 1) block.states.push([key, 'byte', tag.v]);
      else if (tag.t === 2 || tag.t === 3) block.states.push([key, 'int', tag.v]);
      else if (tag.t === 8) block.states.push([key, 'string', tag.v]);
    }
  }
  const version = nbtNumber(entry, 'version');
  if (version !== undefined) block.version = version;
  return block;
}

function readBody(
  walker: Walker,
  at: number,
  count: number,
  out: Pick<Mcstructure, 'palette' | 'layers' | 'blockEntities' | 'entities'>,
): void {
  const layers: Int32Array[] = [];
  walker.members(at, (name, type, member) => {
    if (name === 'block_indices') {
      if (type !== LIST) throw bad('The structure has no list of layers.');
      walker.need(member, 1);
      const of = walker.bytes[member] as number;
      const length = walker.count(member + 1);
      let pos = member + 5;
      if (length > 0 && of !== LIST && of !== INT_ARRAY) {
        throw bad('A layer of the structure is not a list of ints.');
      }
      for (let i = 0; i < length; i += 1) {
        const read = walker.layer(of, pos, count);
        if (i < 2) layers.push(read.layer);
        pos = read.end;
      }
      return pos;
    }
    if (name === 'entities' || name === 'palette') {
      const end = walker.skip(type, member);
      const tag = walker.tagged(type, member, end);
      if (name === 'entities' && tag.t === 9) {
        for (const item of tag.v) if (item.t === 10) out.entities.push(item);
      }
      if (name === 'palette' && tag.t === 10) {
        const defaults = tag.v.default;
        if (defaults?.t === 10) {
          const list = defaults.v.block_palette;
          for (const entry of list?.t === 9 ? list.v : []) {
            if (entry.t === 10) out.palette.push(paletteEntry(entry));
          }
          const positions = defaults.v.block_position_data;
          for (const [key, value] of Object.entries(positions?.t === 10 ? positions.v : {})) {
            const index = Number(key);
            const data = value.t === 10 ? value.v.block_entity_data : undefined;
            if (data?.t === 10 && Number.isInteger(index) && index >= 0 && index < count) {
              out.blockEntities.set(index, data);
            }
          }
        }
      }
      return end;
    }
    return undefined;
  });
  if (layers.length === 0) throw bad('The structure has no block layer.');
  out.layers[0] = layers[0] as Int32Array;
  if (layers[1] !== undefined) out.layers[1] = layers[1];
  for (const layer of out.layers) {
    for (const index of layer) {
      if (index < -1 || index >= out.palette.length) {
        throw bad(
          `A position of the structure names palette entry ${index} of ${out.palette.length}.`,
        );
      }
    }
  }
}

/**
 * Reads a `.mcstructure`: format version 1 or 2, compressed or not.
 *
 * @param bytes - The file's bytes.
 * @param options - zlib for the compressed form and the most positions.
 * @returns The structure, or why it cannot be read (`bad-nbt` for a file that is not a
 *   structure, `too-large` past the limit).
 */
export function readMcstructure(
  bytes: Uint8Array,
  options: ReadMcstructureOptions = {},
): BedrockResult<Mcstructure> {
  try {
    const walker = new Walker(bytes);
    walker.need(0, 3);
    if (bytes[0] !== COMPOUND) throw bad('This is not a Bedrock structure file.');
    const rootAt = 3 + walker.view.getUint16(1, true);
    const head: Record<string, BedrockNbt> = {};
    const where: { body?: { type: number; at: number } } = {};
    walker.members(rootAt, (name, type, at) => {
      if (name === 'structure') {
        where.body = { type, at };
        return undefined;
      }
      if (name === 'format_version' || name === 'size' || name === 'structure_world_origin') {
        const end = walker.skip(type, at);
        head[name] = walker.tagged(type, at, end);
        return end;
      }
      return undefined;
    });
    const version = head.format_version;
    const found = where.body;
    if (version?.t !== 3 || found === undefined) {
      throw bad('This is not a Bedrock structure file: it has no format version or structure.');
    }
    const size = three(head.size, 'size');
    if (size.some((side) => side < 0)) throw bad('The structure has a negative size.');
    const count = size[0] * size[1] * size[2];
    const max = options.maxPositions ?? MCSTRUCTURE_MAX_POSITIONS;
    if (count > max) {
      throw new BedrockReadError(
        'too-large',
        `This structure holds ${count} positions; MCSuperMods reads at most ${max}.`,
      );
    }
    const structure: Mcstructure = {
      formatVersion: version.v,
      size,
      origin:
        head.structure_world_origin === undefined
          ? [0, 0, 0]
          : three(head.structure_world_origin, 'origin'),
      palette: [],
      layers: [new Int32Array(count).fill(-1), new Int32Array(count).fill(-1)],
      blockEntities: new Map(),
      entities: [],
    };
    if (found.type === BEDROCK_NBT_TAG.byteArray) {
      if (options.inflate === undefined) {
        throw bad('The structure is compressed and nothing was given to open it.');
      }
      const length = walker.count(found.at);
      walker.need(found.at + 4, length);
      const inner = new Walker(
        options.inflate(bytes.subarray(found.at + 4, found.at + 4 + length)),
      );
      inner.need(0, 3);
      if (inner.bytes[0] !== COMPOUND) throw bad('The compressed structure is not a compound.');
      readBody(inner, 3 + inner.view.getUint16(1, true), count, structure);
    } else if (found.type === COMPOUND) {
      readBody(walker, found.at, count, structure);
    } else {
      throw bad('The structure member is neither a compound nor compressed bytes.');
    }
    return { ok: true, value: structure };
  } catch (error) {
    return { ok: false, error: toBedrockReadError(error, 'bad-nbt') };
  }
}

/** Options of {@link writeMcstructure}. */
export interface WriteMcstructureOptions {
  /**
   * The `version` of a palette entry that has none: the paired Bedrock version's, from the
   * target's facts (`BedrockFacts.paletteVersion`).
   */
  paletteVersion: number;
}

/** The bytes of one member of a compound (its tag, name and payload), through the writer. */
function member(name: string, tag: BedrockNbt): Uint8Array {
  const whole = writeNbt(bedrockNbt.compound({ [name]: tag }));
  return whole.subarray(3, whole.length - 1);
}

/**
 * Writes a structure as format version 1, uncompressed: both layers as lists of ints, every
 * palette entry with its typed states and a `version`.
 *
 * @throws BedrockReadError `bad-nbt` when a layer's length is not the size's volume or names a
 *   palette entry that is not there.
 */
export function writeMcstructure(
  structure: Mcstructure,
  options: WriteMcstructureOptions,
): Uint8Array {
  const [sx, sy, sz] = structure.size;
  const count = sx * sy * sz;
  for (const layer of structure.layers) {
    if (layer.length !== count) throw bad('A layer does not fit the structure size.');
    for (const index of layer) {
      if (index < -1 || index >= structure.palette.length) {
        throw bad(`A position names palette entry ${index} of ${structure.palette.length}.`);
      }
    }
  }
  const n = bedrockNbt;
  const ints = (values: readonly number[]): BedrockNbt => n.list(INT, values.map(n.int));
  const palette = structure.palette.map((block) => {
    const states: Record<string, BedrockNbt> = {};
    for (const [key, type, value] of block.states) {
      states[key] =
        type === 'byte'
          ? n.byte(Number(value))
          : type === 'int'
            ? n.int(Number(value))
            : n.string(String(value));
    }
    return n.compound({
      name: n.string(block.name),
      states: n.compound(states),
      version: n.int(block.version ?? options.paletteVersion),
    });
  });
  const positions: Record<string, BedrockNbt> = {};
  for (const index of [...structure.blockEntities.keys()].sort((a, b) => a - b)) {
    positions[String(index)] = n.compound({
      block_entity_data: structure.blockEntities.get(index) as BedrockNbtCompound,
    });
  }

  // `block_indices` by hand: a list of two lists of ints, straight from the typed arrays.
  const indices = new Uint8Array(1 + 2 + 13 + 1 + 4 + 2 * (5 + 4 * count));
  const view = new DataView(indices.buffer);
  let at = 0;
  indices[at++] = LIST;
  view.setUint16(at, 13, true);
  at += 2;
  indices.set(new TextEncoder().encode('block_indices'), at);
  at += 13;
  indices[at++] = LIST;
  view.setInt32(at, 2, true);
  at += 4;
  for (const layer of structure.layers) {
    indices[at++] = INT;
    view.setInt32(at, count, true);
    at += 4;
    for (let i = 0; i < count; i += 1) {
      view.setInt32(at, layer[i] as number, true);
      at += 4;
    }
  }

  const parts: Uint8Array[] = [
    Uint8Array.of(COMPOUND, 0, 0),
    member('format_version', n.int(1)),
    member('size', ints(structure.size)),
    Uint8Array.of(COMPOUND, 9, 0),
    new TextEncoder().encode('structure'),
    indices,
    member('entities', n.list(COMPOUND, structure.entities)),
    member(
      'palette',
      n.compound({
        default: n.compound({
          block_palette: n.list(COMPOUND, palette),
          block_position_data: n.compound(positions),
        }),
      }),
    ),
    Uint8Array.of(0),
    member('structure_world_origin', ints(structure.origin)),
    Uint8Array.of(0),
  ];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
