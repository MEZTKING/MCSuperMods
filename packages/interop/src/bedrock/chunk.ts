/**
 * A Bedrock chunk out of the database (ADR 0146 A7): sub-chunks as palettes with both layers,
 * biomes as numeric ids, block entities and the entities of both storages, and a column's top
 * block found from the sub-chunks.
 *
 * What the reader does about a converter's and the game's habits:
 * - a sub-chunk outside the dimension's height is ignored (a converter writes one above the
 *   build limit) and a missing one is air (the game leaves empty ones out);
 * - a tall world written under an older chunk version numbers its sub-chunks from 0: the shift
 *   comes from the chunk's version record and the indices it holds, by the facts;
 * - the stored heights are never used: they are wrong in most columns of a converted world;
 * - a sub-chunk that stores network runtime ids is refused.
 *
 * The forms only the game writes (the one-layer sub-chunk version, a palette of zero bits, a
 * biome section that repeats the one below, 16-bit column biomes) are coded from public
 * documentation and held by fixtures the tests build (verify at implementation on a world the
 * game saved).
 *
 * @packageDocumentation
 */

import {
  BedrockReadError,
  type BedrockResult,
  type BedrockStopSignal,
  bedrockAttempt,
} from './errors';
import {
  type BedrockDimensionFacts,
  type BedrockLayoutFacts,
  bedrockActorKey,
  bedrockChunkKey,
  bedrockDigestKey,
  bedrockDimension,
  bedrockSubChunkShift,
  classifyBedrockKey,
} from './keys';
import type { LevelDb } from './leveldb';
import {
  type BedrockNbt,
  type BedrockNbtCompound,
  nbtNumber,
  nbtPlain,
  nbtString,
  readNbt,
  readNbtSequence,
} from './nbt';

/** Blocks in a sub-chunk. */
export const BEDROCK_SUB_CHUNK_BLOCKS = 4096;

/** The height {@link BedrockTopBlocks} gives a column with no block at all. */
export const BEDROCK_NO_BLOCK = -32768;

/** The index of a block in a sub-chunk's layer, from its local coordinates (each 0 to 15). */
export function bedrockBlockIndex(x: number, y: number, z: number): number {
  return (x << 8) | (z << 4) | y;
}

// ---------------------------------------------------------------------------------------------
// Palettes

/** The NBT type of a Bedrock block state's value: a writer must give back the same one. */
export type BedrockStateType = 'byte' | 'int' | 'string';

/** One block state: its name, its value's type and its value. */
export type BedrockState = readonly [key: string, type: BedrockStateType, value: number | string];

/** One entry of a sub-chunk's palette. */
export interface BedrockPaletteBlock {
  name: string;
  /** The states, sorted by name. */
  states: BedrockState[];
  /** The entry's `version` int (the block state version), when it has one. */
  version?: number;
  /** The numeric data value older worlds store instead of states. */
  val?: number;
  /** The entry as stored. */
  nbt: BedrockNbtCompound;
}

function stateOf(key: string, tag: BedrockNbt): BedrockState {
  if (tag.t === 1) return [key, 'byte', tag.v];
  if (tag.t === 2 || tag.t === 3) return [key, 'int', tag.v];
  if (tag.t === 8) return [key, 'string', tag.v];
  // Not a type a block state has; kept as text so nothing is lost silently.
  const plain = nbtPlain(tag);
  return [key, 'string', typeof plain === 'bigint' ? plain.toString() : JSON.stringify(plain)];
}

/** A palette entry's compound as a {@link BedrockPaletteBlock}. */
export function bedrockPaletteBlock(entry: BedrockNbtCompound): BedrockPaletteBlock {
  const block: BedrockPaletteBlock = {
    name: nbtString(entry, 'name') ?? '',
    states: [],
    nbt: entry,
  };
  const states = entry.v.states;
  if (states?.t === 10) {
    for (const key of Object.keys(states.v).sort()) {
      block.states.push(stateOf(key, states.v[key] as BedrockNbt));
    }
  }
  const version = nbtNumber(entry, 'version');
  if (version !== undefined) block.version = version;
  const val = nbtNumber(entry, 'val');
  if (val !== undefined) block.val = val;
  return block;
}

/**
 * A block state as text with its value types shown: `name[key=1b,other=3,third="x"]` (a byte, an
 * int, a string), or the bare name without states. One text a distinct state, for tables.
 */
export function bedrockBlockKey(block: Pick<BedrockPaletteBlock, 'name' | 'states'>): string {
  if (block.states.length === 0) return block.name;
  const parts = block.states.map(([key, type, value]) =>
    type === 'byte' ? `${key}=${value}b` : type === 'int' ? `${key}=${value}` : `${key}="${value}"`,
  );
  return `${block.name}[${parts.join(',')}]`;
}

// ---------------------------------------------------------------------------------------------
// Packed storage

function cutShort(what: string): BedrockReadError {
  return new BedrockReadError('bad-chunk', `${what} of this world is cut short.`);
}

/** How many 32-bit words hold 4,096 indices of `bits` bits (padding at the top of each word). */
function wordsFor(bits: number): number {
  return bits === 0 ? 0 : Math.ceil(BEDROCK_SUB_CHUNK_BLOCKS / Math.floor(32 / bits));
}

/** Unpacks a storage's 4,096 indices into `out` (all 0 for a storage of zero bits). */
export function unpackBedrockIndices(
  bytes: Uint8Array,
  at: number,
  bits: number,
  out: Uint16Array,
): void {
  if (bits === 0) {
    out.fill(0);
    return;
  }
  const perWord = Math.floor(32 / bits);
  const mask = (1 << bits) - 1;
  let i = 0;
  for (let pos = at; i < BEDROCK_SUB_CHUNK_BLOCKS; pos += 4) {
    let word =
      ((bytes[pos] as number) |
        ((bytes[pos + 1] as number) << 8) |
        ((bytes[pos + 2] as number) << 16) |
        ((bytes[pos + 3] as number) << 24)) >>>
      0;
    for (let k = 0; k < perWord && i < BEDROCK_SUB_CHUNK_BLOCKS; k += 1) {
      out[i] = word & mask;
      word >>>= bits;
      i += 1;
    }
  }
}

/**
 * Adds a storage's 4,096 indices to `counts` (one slot a palette entry) without keeping them.
 *
 * @throws BedrockReadError `bad-chunk` when an index points outside the palette.
 */
export function tallyBedrockIndices(
  bytes: Uint8Array,
  at: number,
  bits: number,
  counts: Uint32Array,
): void {
  if (bits === 0) {
    counts[0] = (counts[0] as number) + BEDROCK_SUB_CHUNK_BLOCKS;
    return;
  }
  const perWord = Math.floor(32 / bits);
  const mask = (1 << bits) - 1;
  const size = counts.length;
  let i = 0;
  for (let pos = at; i < BEDROCK_SUB_CHUNK_BLOCKS; pos += 4) {
    let word =
      ((bytes[pos] as number) |
        ((bytes[pos + 1] as number) << 8) |
        ((bytes[pos + 2] as number) << 16) |
        ((bytes[pos + 3] as number) << 24)) >>>
      0;
    for (let k = 0; k < perWord && i < BEDROCK_SUB_CHUNK_BLOCKS; k += 1) {
      const index = word & mask;
      if (index >= size) {
        throw new BedrockReadError(
          'bad-chunk',
          'A sub-chunk of this world points outside its own palette.',
        );
      }
      counts[index] = (counts[index] as number) + 1;
      word >>>= bits;
      i += 1;
    }
  }
}

function int32At(bytes: Uint8Array, at: number, what: string): number {
  if (at + 4 > bytes.length) throw cutShort(what);
  return (
    (bytes[at] as number) |
    ((bytes[at + 1] as number) << 8) |
    ((bytes[at + 2] as number) << 16) |
    ((bytes[at + 3] as number) << 24)
  );
}

// ---------------------------------------------------------------------------------------------
// Sub-chunks

/** One layer of a sub-chunk as stored: where its packed indices are, and its palette's NBT. */
export interface BedrockRawLayer {
  bits: number;
  /** The offset of the packed indices in the record. */
  wordsAt: number;
  palette: BedrockNbtCompound[];
}

/** A sub-chunk record split into its layers, indices still packed. */
export interface BedrockRawSubChunk {
  version: number;
  /** The index the record itself carries (the newest layout only), else `null`. */
  yIndex: number | null;
  layers: BedrockRawLayer[];
  bytes: Uint8Array;
}

/**
 * Splits a sub-chunk record into its layers without unpacking the indices.
 *
 * @throws BedrockReadError `sub-chunk-version` (a layout this reader does not know, the old
 *   numeric one included), `runtime-ids`, `bad-chunk` or `bad-nbt`.
 */
export function readBedrockSubChunkLayers(
  bytes: Uint8Array,
  facts: BedrockLayoutFacts,
): BedrockRawSubChunk {
  const what = 'A sub-chunk';
  if (bytes.length < 1) throw cutShort(what);
  const version = bytes[0] as number;
  const { indexed, layered, single } = facts.subChunkVersions;
  let pos = 1;
  let layerCount = 1;
  let yIndex: number | null = null;
  if (version === indexed || version === layered) {
    if (bytes.length < (version === indexed ? 3 : 2)) throw cutShort(what);
    layerCount = bytes[1] as number;
    pos = 2;
    if (version === indexed) {
      yIndex = ((bytes[2] as number) << 24) >> 24;
      pos = 3;
    }
  } else if (version !== single) {
    throw new BedrockReadError(
      'sub-chunk-version',
      `A sub-chunk of this world has a layout MSM does not read (version ${version}).`,
    );
  }
  const layers: BedrockRawLayer[] = [];
  for (let layer = 0; layer < layerCount; layer += 1) {
    if (pos >= bytes.length) throw cutShort(what);
    const header = bytes[pos] as number;
    pos += 1;
    if ((header & 1) === 1) {
      throw new BedrockReadError(
        'runtime-ids',
        'A sub-chunk of this world stores network ids instead of block names, which MSM cannot read.',
      );
    }
    const bits = header >> 1;
    if (bits > 16) {
      throw new BedrockReadError('bad-chunk', 'A sub-chunk of this world has a broken palette.');
    }
    const wordsAt = pos;
    pos += wordsFor(bits) * 4;
    if (pos > bytes.length) throw cutShort(what);
    // A palette of zero bits has one entry. Whether its count is still written is not settled by
    // the documentation, so both are read: a compound's tag byte (10) cannot be the count 1.
    let count = 1;
    if (bits !== 0 || bytes[pos] !== 10) {
      count = int32At(bytes, pos, what);
      pos += 4;
    }
    if (count < 1 || count > 65536) {
      throw new BedrockReadError('bad-chunk', 'A sub-chunk of this world has a broken palette.');
    }
    const palette: BedrockNbtCompound[] = [];
    for (let i = 0; i < count; i += 1) {
      const { root, end } = readNbt(bytes, pos);
      palette.push(root);
      pos = end;
    }
    layers.push({ bits, wordsAt, palette });
  }
  return { version, yIndex, layers, bytes };
}

/** One layer of blocks: a palette and an index into it for each of the 4,096 positions. */
export interface BedrockBlockLayer {
  palette: BedrockPaletteBlock[];
  /** By {@link bedrockBlockIndex}. */
  indices: Uint16Array;
}

/** A sub-chunk: the blocks, and a second layer where a block holds water. */
export interface BedrockSubChunk {
  version: number;
  layers: BedrockBlockLayer[];
}

/**
 * Decodes a sub-chunk record.
 *
 * @throws BedrockReadError as {@link readBedrockSubChunkLayers}, and `bad-chunk` when an index
 *   points outside its palette.
 */
export function decodeBedrockSubChunk(
  bytes: Uint8Array,
  facts: BedrockLayoutFacts,
): BedrockSubChunk {
  const raw = readBedrockSubChunkLayers(bytes, facts);
  return {
    version: raw.version,
    layers: raw.layers.map((layer) => {
      const indices = new Uint16Array(BEDROCK_SUB_CHUNK_BLOCKS);
      unpackBedrockIndices(bytes, layer.wordsAt, layer.bits, indices);
      const size = layer.palette.length;
      for (let i = 0; i < BEDROCK_SUB_CHUNK_BLOCKS; i += 1) {
        if ((indices[i] as number) >= size) {
          throw new BedrockReadError(
            'bad-chunk',
            'A sub-chunk of this world points outside its own palette.',
          );
        }
      }
      return { palette: layer.palette.map(bedrockPaletteBlock), indices };
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Biomes

/** One biome section as stored: packed indices and a palette of numeric biome ids. */
export interface BedrockRawBiomeSection {
  bits: number;
  wordsAt: number;
  palette: Int32Array;
}

/** The bytes of heights before the biomes in both biome records (never used: A7). */
const HEIGHT_BYTES = 512;

/**
 * The biome sections of the newer biome record, bottom one first, at most `limit` of them (a
 * converter writes one more than the dimension has). `'same'` stands for a section the record
 * says equals the one below it.
 *
 * @throws BedrockReadError `bad-chunk`.
 */
export function readBedrockBiomeSections(
  bytes: Uint8Array,
  limit: number,
): (BedrockRawBiomeSection | 'same')[] {
  const what = 'A biome record';
  if (bytes.length < HEIGHT_BYTES) throw cutShort(what);
  const sections: (BedrockRawBiomeSection | 'same')[] = [];
  let pos = HEIGHT_BYTES;
  while (pos < bytes.length && sections.length < limit) {
    const header = bytes[pos] as number;
    pos += 1;
    if (header === 0xff) {
      if (sections.length === 0) {
        throw new BedrockReadError(
          'bad-chunk',
          'A biome record of this world repeats a section that is not there.',
        );
      }
      sections.push('same');
      continue;
    }
    const bits = header >> 1;
    if (bits > 16) {
      throw new BedrockReadError('bad-chunk', 'A biome record of this world is broken.');
    }
    const wordsAt = pos;
    pos += wordsFor(bits) * 4;
    if (pos > bytes.length) throw cutShort(what);
    let count = 1;
    if (bits !== 0) {
      count = int32At(bytes, pos, what);
      pos += 4;
      if (count < 1 || count > 65536) {
        throw new BedrockReadError('bad-chunk', 'A biome record of this world is broken.');
      }
    }
    const palette = new Int32Array(count);
    for (let i = 0; i < count; i += 1) palette[i] = int32At(bytes, pos + i * 4, what);
    pos += count * 4;
    sections.push({ bits, wordsAt, palette });
  }
  return sections;
}

/**
 * The 256 biome ids of the older biome record, by `z * 16 + x`: a byte a column, or 16 bits a
 * column when the record is long enough to hold that (documented for newer versions; verify at
 * implementation).
 *
 * @throws BedrockReadError `bad-chunk`.
 */
export function readBedrockColumnBiomes(bytes: Uint8Array): Uint16Array {
  if (bytes.length < HEIGHT_BYTES + 256) throw cutShort('A biome record');
  const ids = new Uint16Array(256);
  const wide = bytes.length >= HEIGHT_BYTES + 512;
  for (let i = 0; i < 256; i += 1) {
    ids[i] = wide
      ? (bytes[HEIGHT_BYTES + i * 2] as number) | ((bytes[HEIGHT_BYTES + i * 2 + 1] as number) << 8)
      : (bytes[HEIGHT_BYTES + i] as number);
  }
  return ids;
}

/** One 16 by 16 by 16 section of biomes. */
export interface BedrockBiomeSection {
  /** Bedrock's numeric biome ids. */
  palette: Int32Array;
  /** By {@link bedrockBlockIndex}; `null` when the section is one biome throughout. */
  indices: Uint16Array | null;
}

/** A chunk's biomes: a section a sub-chunk, or one biome a column in older worlds. */
export type BedrockBiomes =
  | {
      kind: 'sections';
      /** From the dimension's lowest sub-chunk up; `null` where the record ends early. */
      sections: (BedrockBiomeSection | null)[];
    }
  | { kind: 'columns' /** By `z * 16 + x`. */; ids: Uint16Array };

function decodeBiomeSections(bytes: Uint8Array, count: number): (BedrockBiomeSection | null)[] {
  const raw = readBedrockBiomeSections(bytes, count);
  const sections: (BedrockBiomeSection | null)[] = [];
  for (let i = 0; i < count; i += 1) {
    const section = raw[i];
    if (section === undefined) sections.push(null);
    else if (section === 'same') sections.push(sections[i - 1] ?? null);
    else {
      let indices: Uint16Array | null = null;
      if (section.bits !== 0) {
        indices = new Uint16Array(BEDROCK_SUB_CHUNK_BLOCKS);
        unpackBedrockIndices(bytes, section.wordsAt, section.bits, indices);
        const size = section.palette.length;
        for (let k = 0; k < BEDROCK_SUB_CHUNK_BLOCKS; k += 1) {
          if ((indices[k] as number) >= size) {
            throw new BedrockReadError(
              'bad-chunk',
              'A biome record of this world points outside its own palette.',
            );
          }
        }
      }
      sections.push({ palette: section.palette, indices });
    }
  }
  return sections;
}

// ---------------------------------------------------------------------------------------------
// Chunks

/** Where a chunk is: its dimension's number and its chunk coordinates. */
export interface BedrockChunkPosition {
  dimension: number;
  x: number;
  z: number;
}

/** A chunk {@link listBedrockChunks} found. */
export interface BedrockChunkEntry extends BedrockChunkPosition {
  /**
   * False when the chunk carries a finalized-state record below the facts' "done" (the game had
   * not finished it). A chunk without the record counts as finished: converters write none.
   */
  finished: boolean;
}

/** A chunk read whole. */
export interface BedrockChunk extends BedrockChunkPosition {
  /** The chunk's format version (the version record, else the legacy one), or `null`. */
  version: number | null;
  /** The finalized-state record's value, or `null` when the chunk has none. */
  finalizedState: number | null;
  /** The real index of `subChunks[0]`: the dimension's lowest. */
  minSubChunk: number;
  /** One slot a sub-chunk of the dimension, lowest first; `null` is all air (none stored). */
  subChunks: (BedrockSubChunk | null)[];
  biomes: BedrockBiomes | null;
  blockEntities: BedrockNbtCompound[];
  /** The entities of both storages: the older record and the actors the chunk's digest lists. */
  entities: BedrockNbtCompound[];
}

function unknownDimension(id: number): BedrockReadError {
  return new BedrockReadError('bad-chunk', `MSM does not know a Bedrock dimension numbered ${id}.`);
}

interface ChunkAccess {
  dimension: BedrockDimensionFacts;
  version: number | null;
  /** A record of the chunk by tag. */
  record(tag: number): Promise<Uint8Array | undefined>;
  /** The sub-chunk record at a real index, or `undefined` when none is stored. */
  subChunk(realIndex: number): Promise<Uint8Array | undefined>;
}

/** Finds a chunk's version and works out its sub-chunk shift; `null` when there is no chunk. */
async function openChunk(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  pos: BedrockChunkPosition,
): Promise<ChunkAccess | null> {
  const dimension = bedrockDimension(facts, pos.dimension);
  if (dimension === undefined) throw unknownDimension(pos.dimension);
  const { chunkTags, subChunkShift } = facts;
  const record = (tag: number): Promise<Uint8Array | undefined> =>
    db.get(bedrockChunkKey(pos.x, pos.z, pos.dimension, tag));
  const versionRecord = await record(chunkTags.version);
  const legacyRecord =
    versionRecord === undefined ? await record(chunkTags.legacyVersion) : undefined;
  const versionBytes = versionRecord ?? legacyRecord;
  if (versionBytes === undefined) return null;
  const version = versionBytes[0] ?? null;
  const byKey = (index: number): Promise<Uint8Array | undefined> =>
    db.get(bedrockChunkKey(pos.x, pos.z, pos.dimension, chunkTags.subChunk, index));
  let shift = 0;
  const probed = new Map<number, Uint8Array | undefined>();
  if (dimension.minSubChunk < 0 && version !== null && version < subChunkShift.belowChunkVersion) {
    // An older chunk of a tall dimension: its keys may count from 0. The indices above the old
    // height say so; they are the top sub-chunks either way, so nothing is read twice.
    let highest: number | null = null;
    const top = dimension.minSubChunk + dimension.subChunks - 1 + subChunkShift.amount;
    for (let index = subChunkShift.aboveIndex + 1; index <= top; index += 1) {
      const bytes = await byKey(index);
      probed.set(index, bytes);
      if (bytes !== undefined) highest = index;
    }
    shift = bedrockSubChunkShift(facts, dimension, version, highest);
  }
  return {
    dimension,
    version,
    record,
    subChunk: async (realIndex) => {
      const index = realIndex + shift;
      return probed.has(index) ? probed.get(index) : byKey(index);
    },
  };
}

async function readChunk(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  pos: BedrockChunkPosition,
): Promise<BedrockChunk | null> {
  const access = await openChunk(db, facts, pos);
  if (access === null) return null;
  const { dimension } = access;
  const { chunkTags } = facts;
  const subChunks: (BedrockSubChunk | null)[] = [];
  for (let i = 0; i < dimension.subChunks; i += 1) {
    const bytes = await access.subChunk(dimension.minSubChunk + i);
    subChunks.push(bytes === undefined ? null : decodeBedrockSubChunk(bytes, facts));
  }
  let biomes: BedrockBiomes | null = null;
  const data3d = await access.record(chunkTags.data3d);
  if (data3d !== undefined) {
    biomes = { kind: 'sections', sections: decodeBiomeSections(data3d, dimension.subChunks) };
  } else {
    const data2d = await access.record(chunkTags.data2d);
    if (data2d !== undefined) biomes = { kind: 'columns', ids: readBedrockColumnBiomes(data2d) };
  }
  const blockEntityBytes = await access.record(chunkTags.blockEntity);
  const blockEntities = blockEntityBytes === undefined ? [] : readNbtSequence(blockEntityBytes);
  const entityBytes = await access.record(chunkTags.entity);
  const entities = entityBytes === undefined ? [] : readNbtSequence(entityBytes);
  const digest = await db.get(bedrockDigestKey(facts, pos.x, pos.z, pos.dimension));
  if (digest !== undefined) {
    for (let at = 0; at + 8 <= digest.length; at += 8) {
      const actor = await db.get(bedrockActorKey(facts, digest.subarray(at, at + 8)));
      if (actor !== undefined) entities.push(readNbt(actor).root);
    }
  }
  const finalized = await access.record(chunkTags.finalizedState);
  return {
    dimension: pos.dimension,
    x: pos.x,
    z: pos.z,
    version: access.version,
    finalizedState:
      finalized === undefined || finalized.length < 4 ? null : int32At(finalized, 0, 'A chunk'),
    minSubChunk: dimension.minSubChunk,
    subChunks,
    biomes,
    blockEntities,
    entities,
  };
}

/**
 * Reads one chunk by point reads: its sub-chunks over the dimension's height (both layers),
 * its biomes, block entities and the entities of both storages.
 *
 * @returns The chunk; `null` when the database has no such chunk; or why it cannot be read.
 *   Never throws.
 */
export function readBedrockChunk(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  pos: BedrockChunkPosition,
): Promise<BedrockResult<BedrockChunk | null>> {
  return bedrockAttempt(() => readChunk(db, facts, pos));
}

/** Options of {@link listBedrockChunks}. */
export interface ListBedrockChunksOptions {
  signal?: BedrockStopSignal;
}

/**
 * Every chunk of the world, from one pass over the database's keys: a chunk is one that has a
 * version record (the newer or the legacy one). Sorted by dimension, then x, then z.
 *
 * @returns The list, or why the database cannot be read. Never throws.
 */
export function listBedrockChunks(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  options: ListBedrockChunksOptions = {},
): Promise<BedrockResult<BedrockChunkEntry[]>> {
  return bedrockAttempt(async () => {
    const { chunkTags, finalizedDone } = facts;
    const chunks: BedrockChunkEntry[] = [];
    // A chunk's records lie together in key order, so one chunk is open at a time.
    let open: (BedrockChunkEntry & { versioned: boolean }) | undefined;
    const close = (): void => {
      if (open?.versioned === true) {
        chunks.push({ dimension: open.dimension, x: open.x, z: open.z, finished: open.finished });
      }
      open = undefined;
    };
    for await (const [key, value] of db.entries(options.signal)) {
      const parsed = classifyBedrockKey(key, facts);
      if (parsed.kind !== 'chunk') continue;
      if (
        open === undefined ||
        open.x !== parsed.x ||
        open.z !== parsed.z ||
        open.dimension !== parsed.dimension
      ) {
        close();
        open = {
          dimension: parsed.dimension,
          x: parsed.x,
          z: parsed.z,
          finished: true,
          versioned: false,
        };
      }
      if (parsed.tag === chunkTags.version || parsed.tag === chunkTags.legacyVersion) {
        open.versioned = true;
      } else if (parsed.tag === chunkTags.finalizedState && value.length >= 4) {
        open.finished = int32At(value, 0, 'A chunk') >= finalizedDone;
      }
    }
    close();
    return chunks.sort((a, b) => a.dimension - b.dimension || a.x - b.x || a.z - b.z);
  });
}

// ---------------------------------------------------------------------------------------------
// Looking things up in a chunk

/**
 * The block at a position of a chunk (x and z local, 0 to 15; y a world height), in the first
 * layer or the second; `null` for air where no sub-chunk is stored, outside the dimension's
 * height, or where the sub-chunk has no such layer.
 */
export function bedrockBlockAt(
  chunk: BedrockChunk,
  x: number,
  y: number,
  z: number,
  layer = 0,
): BedrockPaletteBlock | null {
  const storage = chunk.subChunks[(y >> 4) - chunk.minSubChunk]?.layers[layer];
  if (storage === undefined) return null;
  return storage.palette[storage.indices[bedrockBlockIndex(x, y & 15, z)] as number] ?? null;
}

/** The numeric biome id at a position of a chunk, or `null` where the chunk stores none. */
export function bedrockBiomeAt(
  chunk: BedrockChunk,
  x: number,
  y: number,
  z: number,
): number | null {
  const { biomes } = chunk;
  if (biomes === null) return null;
  if (biomes.kind === 'columns') return biomes.ids[z * 16 + x] ?? null;
  const section = biomes.sections[(y >> 4) - chunk.minSubChunk];
  if (section === undefined || section === null) return null;
  if (section.indices === null) return section.palette[0] ?? null;
  return section.palette[section.indices[bedrockBlockIndex(x, y & 15, z)] as number] ?? null;
}

// ---------------------------------------------------------------------------------------------
// Top blocks

/** The top block of each of a chunk's 256 columns, found from the sub-chunks. */
export interface BedrockTopBlocks {
  /** By `z * 16 + x`: the height of the highest block that is not air, or {@link BEDROCK_NO_BLOCK}. */
  heights: Int16Array;
  /** By `z * 16 + x`: an index into `palette` (0 where the column has no block). */
  blocks: Uint16Array;
  palette: BedrockPaletteBlock[];
}

/** Collects top blocks sub-chunk by sub-chunk, highest first. */
class TopScan {
  readonly heights = new Int16Array(256).fill(BEDROCK_NO_BLOCK);
  readonly blocks = new Uint16Array(256);
  readonly palette: BedrockPaletteBlock[] = [];
  private readonly slots = new Map<string, number>();
  /** Columns still without a block. */
  left = 256;

  /** Looks at one sub-chunk's first layer; `airFlags[i]` says palette entry `i` is air. */
  add(
    baseY: number,
    indices: Uint16Array,
    airFlags: readonly boolean[],
    blockOf: (index: number) => BedrockPaletteBlock,
  ): void {
    const local: number[] = [];
    for (let x = 0; x < 16; x += 1) {
      for (let z = 0; z < 16; z += 1) {
        const column = z * 16 + x;
        if (this.heights[column] !== BEDROCK_NO_BLOCK) continue;
        const base = (x << 8) | (z << 4);
        for (let y = 15; y >= 0; y -= 1) {
          const index = indices[base | y] as number;
          if (airFlags[index] !== false) continue;
          let slot = local[index];
          if (slot === undefined) {
            const block = blockOf(index);
            const id = bedrockBlockKey(block);
            slot = this.slots.get(id);
            if (slot === undefined) {
              slot = this.palette.length;
              this.palette.push(block);
              this.slots.set(id, slot);
            }
            local[index] = slot;
          }
          this.heights[column] = baseY + y;
          this.blocks[column] = slot;
          this.left -= 1;
          break;
        }
      }
    }
  }

  done(): BedrockTopBlocks {
    return { heights: this.heights, blocks: this.blocks, palette: this.palette };
  }
}

/** The top block of each column of a chunk already read. */
export function bedrockTopBlocks(chunk: BedrockChunk, facts: BedrockLayoutFacts): BedrockTopBlocks {
  const scan = new TopScan();
  for (let i = chunk.subChunks.length - 1; i >= 0 && scan.left > 0; i -= 1) {
    const layer = chunk.subChunks[i]?.layers[0];
    if (layer === undefined) continue;
    const airFlags = layer.palette.map((block) => block.name === facts.air);
    if (!airFlags.includes(false)) continue;
    scan.add(
      (chunk.minSubChunk + i) * 16,
      layer.indices,
      airFlags,
      (index) => layer.palette[index] as BedrockPaletteBlock,
    );
  }
  return scan.done();
}

/**
 * The top block of each column of a chunk, read from the database top sub-chunk down and
 * stopping once every column has one. A sub-chunk whose palette is air alone is skipped without
 * unpacking its indices; the stored heights are never read.
 *
 * @returns The top blocks; `null` when the database has no such chunk; or why not. Never throws.
 */
export function readBedrockTopBlocks(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  pos: BedrockChunkPosition,
): Promise<BedrockResult<BedrockTopBlocks | null>> {
  return bedrockAttempt(async () => {
    const access = await openChunk(db, facts, pos);
    if (access === null) return null;
    const { dimension } = access;
    const scan = new TopScan();
    const indices = new Uint16Array(BEDROCK_SUB_CHUNK_BLOCKS);
    for (let i = dimension.subChunks - 1; i >= 0 && scan.left > 0; i -= 1) {
      const real = dimension.minSubChunk + i;
      const bytes = await access.subChunk(real);
      if (bytes === undefined) continue;
      const layer = readBedrockSubChunkLayers(bytes, facts).layers[0];
      if (layer === undefined) continue;
      const airFlags = layer.palette.map((entry) => nbtString(entry, 'name') === facts.air);
      if (!airFlags.includes(false)) continue;
      unpackBedrockIndices(bytes, layer.wordsAt, layer.bits, indices);
      scan.add(real * 16, indices, airFlags, (index) =>
        bedrockPaletteBlock(layer.palette[index] as BedrockNbtCompound),
      );
    }
    return scan.done();
  });
}
