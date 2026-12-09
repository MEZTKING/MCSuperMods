/**
 * Test only: writers for the records of a Bedrock world (sub-chunks, biome records, block
 * entities, actors, `level.dat`) over the reader's own little-endian NBT writer, and a builder
 * that collects them as database writes. With `leveldb-writer.ts` it makes every fixture the
 * tests read; nothing here is shipped.
 */

import {
  bedrockActorKey,
  bedrockChunkKey,
  bedrockDigestKey,
  bedrockTextKey,
} from '../../src/bedrock/keys';
import { writeBedrockLevelDat } from '../../src/bedrock/level';
import {
  type BedrockNbt,
  type BedrockNbtCompound,
  bedrockNbt,
  writeNbt,
} from '../../src/bedrock/nbt';
import { TEST_FACTS } from './facts';
import { buildDb, type DbSpec, type TestWrite } from './leveldb-writer';

const TAGS = TEST_FACTS.chunkTags;

/** A palette entry as the newer versions store it. */
export function block(
  name: string,
  states: Record<string, BedrockNbt> = {},
  version = 18496512,
): BedrockNbtCompound {
  return bedrockNbt.compound({
    name: bedrockNbt.string(name),
    states: bedrockNbt.compound(states),
    version: bedrockNbt.int(version),
  });
}

/** A palette entry as the oldest palette versions store it: a data value, no states. */
export function oldBlock(name: string, val: number): BedrockNbtCompound {
  return bedrockNbt.compound({ name: bedrockNbt.string(name), val: bedrockNbt.short(val) });
}

function bitsFor(paletteSize: number): number {
  for (const bits of [1, 2, 3, 4, 5, 6, 8, 16]) {
    if (2 ** bits >= paletteSize) return bits;
  }
  throw new Error('palette too large');
}

/** 4,096 indices packed low bits first into little-endian 32-bit words. */
export function packIndices(indices: ArrayLike<number>, bits: number): Uint8Array {
  if (bits === 0) return new Uint8Array(0);
  const perWord = Math.floor(32 / bits);
  const words = Math.ceil(4096 / perWord);
  const out = new Uint8Array(words * 4);
  const view = new DataView(out.buffer);
  for (let word = 0; word < words; word += 1) {
    let value = 0;
    for (let k = 0; k < perWord; k += 1) {
      const index = indices[word * perWord + k] ?? 0;
      value += index * 2 ** (k * bits);
    }
    view.setUint32(word * 4, value >>> 0, true);
  }
  return out;
}

export interface LayerSpec {
  palette: BedrockNbtCompound[];
  /** A palette index for each of the 4,096 positions, by `(x << 8) | (z << 4) | y`. */
  indices: ArrayLike<number>;
  /** Force a bit width (0 writes no index words). */
  bits?: number;
  /** For a width of 0: leave the palette count out. */
  noCount?: boolean;
  /** Set the header's runtime-id flag. */
  runtime?: boolean;
}

export interface SubChunkSpec {
  /** 9, 8 or 1. */
  version: number;
  /** The index a version 9 record carries. */
  yIndex?: number;
  layers: LayerSpec[];
}

function int32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setInt32(0, value, true);
  return out;
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  let size = 0;
  for (const part of parts) size += part.length;
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function encodeSubChunk(spec: SubChunkSpec): Uint8Array {
  const parts: Uint8Array[] = [Uint8Array.of(spec.version)];
  if (spec.version === 9) parts.push(Uint8Array.of(spec.layers.length, (spec.yIndex ?? 0) & 0xff));
  else if (spec.version === 8) parts.push(Uint8Array.of(spec.layers.length));
  for (const layer of spec.layers) {
    const bits = layer.bits ?? bitsFor(layer.palette.length);
    parts.push(Uint8Array.of((bits << 1) | (layer.runtime === true ? 1 : 0)));
    parts.push(packIndices(layer.indices, bits));
    if (!(bits === 0 && layer.noCount === true)) parts.push(int32(layer.palette.length));
    for (const entry of layer.palette) parts.push(writeNbt(entry));
  }
  return join(parts);
}

/** All 4,096 positions from a function of the local coordinates. */
export function fill(pick: (x: number, y: number, z: number) => number): Uint16Array {
  const indices = new Uint16Array(4096);
  for (let x = 0; x < 16; x += 1) {
    for (let z = 0; z < 16; z += 1) {
      for (let y = 0; y < 16; y += 1) indices[(x << 8) | (z << 4) | y] = pick(x, y, z);
    }
  }
  return indices;
}

export type BiomeSectionSpec =
  | 'same'
  | { palette: number[]; indices?: ArrayLike<number>; bits?: number };

/** The newer biome record: 512 bytes of heights, then a section a sub-chunk. */
export function encodeData3d(sections: readonly BiomeSectionSpec[], height = 0): Uint8Array {
  const heights = new Uint8Array(512);
  const view = new DataView(heights.buffer);
  // Deliberately wrong heights, as a converter writes them: the reader must not use them.
  for (let i = 0; i < 256; i += 1) view.setInt16(i * 2, height, true);
  const parts: Uint8Array[] = [heights];
  for (const section of sections) {
    if (section === 'same') {
      parts.push(Uint8Array.of(0xff));
      continue;
    }
    const bits =
      section.bits ?? (section.palette.length === 1 ? 0 : bitsFor(section.palette.length));
    parts.push(Uint8Array.of((bits << 1) | 1));
    parts.push(packIndices(section.indices ?? new Uint16Array(4096), bits));
    if (bits !== 0) parts.push(int32(section.palette.length));
    for (const id of section.palette) parts.push(int32(id));
  }
  return join(parts);
}

/** The older biome record: heights, then a biome a column (a byte, or 16 bits when `wide`). */
export function encodeData2d(ids: ArrayLike<number>, wide = false): Uint8Array {
  const out = new Uint8Array(512 + (wide ? 512 : 256));
  for (let i = 0; i < 256; i += 1) {
    const id = ids[i] ?? 0;
    if (wide) {
      out[512 + i * 2] = id & 0xff;
      out[512 + i * 2 + 1] = id >> 8;
    } else out[512 + i] = id;
  }
  return out;
}

export function nbtSequence(compounds: readonly BedrockNbtCompound[]): Uint8Array {
  return join(compounds.map((compound) => writeNbt(compound)));
}

export function blockEntity(id: string, x: number, y: number, z: number): BedrockNbtCompound {
  return bedrockNbt.compound({
    id: bedrockNbt.string(id),
    x: bedrockNbt.int(x),
    y: bedrockNbt.int(y),
    z: bedrockNbt.int(z),
  });
}

export function actor(identifier: string, uniqueId: bigint): BedrockNbtCompound {
  return bedrockNbt.compound({
    identifier: bedrockNbt.string(identifier),
    UniqueID: bedrockNbt.long(uniqueId),
    Pos: bedrockNbt.list(5, [bedrockNbt.float(1.5), bedrockNbt.float(70), bedrockNbt.float(2.5)]),
  });
}

export function actorId(id: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setUint32(0, id, true);
  return out;
}

export interface LevelSpec {
  name?: string;
  storageVersion?: number;
  version?: number[];
  seed?: bigint;
}

export function levelDat(spec: LevelSpec = {}): Uint8Array {
  const version = spec.version ?? [1, 26, 60, 0, 0];
  const root: Record<string, BedrockNbt> = {
    RandomSeed: bedrockNbt.long(spec.seed ?? 1139n),
    SpawnX: bedrockNbt.int(8),
    SpawnY: bedrockNbt.int(101),
    SpawnZ: bedrockNbt.int(-8),
    GameType: bedrockNbt.int(1),
    StorageVersion: bedrockNbt.int(spec.storageVersion ?? 10),
    NetworkVersion: bedrockNbt.int(2223),
    LastPlayed: bedrockNbt.long(1796777658n),
    lastOpenedWithVersion: bedrockNbt.list(3, version.map(bedrockNbt.int)),
  };
  if (spec.name !== undefined) root.LevelName = bedrockNbt.string(spec.name);
  return writeBedrockLevelDat(spec.storageVersion ?? 10, bedrockNbt.compound(root));
}

export interface ChunkSpec {
  dimension?: number;
  x: number;
  z: number;
  /** The version record (tag 44); none when left out. */
  version?: number;
  /** The legacy version record (tag 118); none when left out. */
  legacyVersion?: number;
  /** Sub-chunk records by the index in their key. */
  subChunks?: Record<number, Uint8Array>;
  data3d?: Uint8Array;
  data2d?: Uint8Array;
  blockEntities?: BedrockNbtCompound[];
  /** The older actor record (tag 50). */
  entities?: BedrockNbtCompound[];
  /** Actors of the newer storage: a digest for the chunk and a record an actor. */
  actors?: { id: Uint8Array; nbt: BedrockNbtCompound }[];
  finalizedState?: number;
  /** More records by tag, as they are. */
  records?: Record<number, Uint8Array>;
}

/** Collects the writes of a world; each call gets the next sequence number. */
export class WorldWrites {
  readonly writes: TestWrite[] = [];
  private sequence = 1;
  private taken = 0;

  put(key: Uint8Array, value: Uint8Array): this {
    this.writes.push({ key, value, sequence: this.sequence });
    this.sequence += 1;
    return this;
  }

  remove(key: Uint8Array): this {
    this.writes.push({ key, sequence: this.sequence });
    this.sequence += 1;
    return this;
  }

  /** The writes since the last call: one table's or one log batch's worth. */
  take(): TestWrite[] {
    const taken = this.writes.slice(this.taken);
    this.taken = this.writes.length;
    return taken;
  }

  text(key: string, value: Uint8Array = Uint8Array.of(1)): this {
    return this.put(bedrockTextKey(key), value);
  }

  chunk(spec: ChunkSpec): this {
    const dimension = spec.dimension ?? 0;
    const key = (tag: number, sub?: number): Uint8Array =>
      bedrockChunkKey(spec.x, spec.z, dimension, tag, sub);
    if (spec.version !== undefined) this.put(key(TAGS.version), Uint8Array.of(spec.version));
    if (spec.legacyVersion !== undefined) {
      this.put(key(TAGS.legacyVersion), Uint8Array.of(spec.legacyVersion));
    }
    for (const [index, bytes] of Object.entries(spec.subChunks ?? {})) {
      this.put(key(TAGS.subChunk, Number(index)), bytes);
    }
    if (spec.data3d !== undefined) this.put(key(TAGS.data3d), spec.data3d);
    if (spec.data2d !== undefined) this.put(key(TAGS.data2d), spec.data2d);
    if (spec.blockEntities !== undefined) {
      this.put(key(TAGS.blockEntity), nbtSequence(spec.blockEntities));
    }
    if (spec.entities !== undefined) this.put(key(TAGS.entity), nbtSequence(spec.entities));
    if (spec.finalizedState !== undefined) {
      this.put(key(TAGS.finalizedState), int32(spec.finalizedState));
    }
    for (const [tag, bytes] of Object.entries(spec.records ?? {}))
      this.put(key(Number(tag)), bytes);
    if (spec.actors !== undefined) {
      this.put(
        bedrockDigestKey(TEST_FACTS, spec.x, spec.z, dimension),
        join(spec.actors.map((entry) => entry.id)),
      );
      for (const entry of spec.actors) {
        this.put(bedrockActorKey(TEST_FACTS, entry.id), writeNbt(entry.nbt));
      }
    }
    return this;
  }
}

/** A world folder's files by forward-slash path: `level.dat`, `db/...`, more as given. */
export function worldFiles(
  level: Uint8Array,
  db: DbSpec,
  extra: Readonly<Record<string, Uint8Array>> = {},
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>([['level.dat', level]]);
  for (const [name, bytes] of buildDb(db)) files.set(`db/${name}`, bytes);
  for (const [name, bytes] of Object.entries(extra)) files.set(name, bytes);
  return files;
}
