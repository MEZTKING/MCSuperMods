/**
 * B1139 spike, throwaway: Bedrock's world layout on top of `leveldb.ts`: `level.dat`, the key
 * layout, sub-chunks, 3D biomes, block entities and entities. Read-only.
 *
 * The layout is from public documentation (the Bedrock wiki's "Bedrock Edition level format",
 * Microsoft Learn's "Actor Storage in Minecraft: Bedrock Edition") and measured on the worlds
 * Chunker 1.21.0 writes; what was measured and what is only read is in the README.
 */
import { type Nbt, type NbtCompound, plain, readNbt, readNbtSequence } from './nbt-le.ts';

// ---------------------------------------------------------------------------------------------
// level.dat

export interface LevelDat {
  /** The first little-endian int of the file: the storage version. */
  storageVersion: number;
  /** The second: the length of the NBT that follows. */
  declaredLength: number;
  actualLength: number;
  root: NbtCompound;
}

export function readLevelDat(bytes: Uint8Array): LevelDat {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { root, end } = readNbt(bytes, 8);
  return {
    storageVersion: view.getInt32(0, true),
    declaredLength: view.getInt32(4, true),
    actualLength: end - 8,
    root,
  };
}

export interface LevelSummary {
  name: unknown;
  seed: unknown;
  spawn: unknown[];
  gameType: unknown;
  storageVersion: unknown;
  networkVersion: unknown;
  lastOpenedWithVersion: unknown;
  minimumCompatibleClientVersion: unknown;
}

export function summariseLevel(level: LevelDat): LevelSummary {
  const data = plain(level.root) as Record<string, unknown>;
  return {
    name: data.LevelName,
    seed: typeof data.RandomSeed === 'bigint' ? String(data.RandomSeed) : data.RandomSeed,
    spawn: [data.SpawnX, data.SpawnY, data.SpawnZ],
    gameType: data.GameType,
    storageVersion: data.StorageVersion,
    networkVersion: data.NetworkVersion,
    lastOpenedWithVersion: data.lastOpenedWithVersion,
    minimumCompatibleClientVersion: data.MinimumCompatibleClientVersion,
  };
}

// ---------------------------------------------------------------------------------------------
// Keys

/** The chunk record tags (the byte after the chunk's coordinates), by their documented names. */
export const CHUNK_TAGS: Record<number, string> = {
  43: 'Data3D',
  44: 'Version',
  45: 'Data2D',
  46: 'Data2DLegacy',
  47: 'SubChunkPrefix',
  48: 'LegacyTerrain',
  49: 'BlockEntity',
  50: 'Entity',
  51: 'PendingTicks',
  52: 'LegacyBlockExtraData',
  53: 'BiomeState',
  54: 'FinalizedState',
  55: 'ConversionData',
  56: 'BorderBlocks',
  57: 'HardcodedSpawners',
  58: 'RandomTicks',
  59: 'Checksums',
  60: 'GenerationSeed',
  61: 'GeneratedPreCavesAndCliffsBlending',
  62: 'BlendingBiomeHeight',
  63: 'MetaDataHash',
  64: 'BlendingData',
  65: 'ActorDigestVersion',
  118: 'LegacyVersion',
  119: 'AABBVolumes',
  120: 'JigsawStructureBlueprint',
};

export const TAG_DATA3D = 43;
export const TAG_VERSION = 44;
export const TAG_DATA2D = 45;
export const TAG_SUBCHUNK = 47;
export const TAG_BLOCK_ENTITY = 49;
export const TAG_ENTITY = 50;
export const TAG_LEGACY_VERSION = 118;

export type BedrockKey =
  | {
      kind: 'chunk';
      x: number;
      z: number;
      dimension: number;
      tag: number;
      subChunk?: number;
      /** A JigsawStructureBlueprint record's 8-byte structure id (documented, not measured). */
      structureId?: string;
    }
  | { kind: 'actor'; id: string }
  | { kind: 'actorDigest'; x: number; z: number; dimension: number }
  | { kind: 'text'; name: string; family: string }
  | { kind: 'unknown' };

/** Text keys seen or documented, by the family the report counts them under. */
const TEXT_FAMILIES: [RegExp, string][] = [
  [/^~local_player$/, 'local player'],
  [/^player_/, 'player'],
  [/^map_/, 'map'],
  [/^portals$/, 'portals'],
  [/^VILLAGE_/, 'village'],
  [/^structuretemplate_/, 'structure template'],
  [/^tickingarea_/, 'ticking area'],
  [/^scoreboard$/, 'scoreboard'],
  [/^(Overworld|Nether|TheEnd)$/, 'dimension'],
  [/^legacy_console_player_/, 'player'],
  [/^(AutonomousEntities|BiomeData|mobevents|schedulerWT|LevelChunkMetaDataDictionary)$/, 'world data'],
  [/^(game_flatworldlayers|dimension\d+|mVillages|PositionTrackDB|RealmsStoriesData_)/, 'world data'],
  [/^(DynamicProperties|DedicatedServerForcedCorruption|SST_)/, 'world data'],
];

function printable(key: Uint8Array): string | undefined {
  let out = '';
  for (let i = 0; i < key.length; i += 1) {
    if (key[i] < 0x20 || key[i] > 0x7e) return undefined;
    out += String.fromCharCode(key[i]);
  }
  return out;
}

function startsWith(key: Uint8Array, text: string): boolean {
  if (key.length < text.length) return false;
  for (let i = 0; i < text.length; i += 1) if (key[i] !== text.charCodeAt(i)) return false;
  return true;
}

/**
 * Says what a key is. Order matters: a text key such as `Overworld` (9 bytes) or `~local_player`
 * (13 bytes) has a chunk key's length, so known text keys are recognised first and a chunk key
 * must have a known tag and, when it names a dimension, 1 or 2.
 */
export function parseKey(key: Uint8Array): BedrockKey {
  const view = new DataView(key.buffer, key.byteOffset, key.byteLength);
  if (startsWith(key, 'actorprefix') && key.length === 19) {
    return { kind: 'actor', id: hex(key.subarray(11)) };
  }
  if (startsWith(key, 'digp') && (key.length === 12 || key.length === 16)) {
    return {
      kind: 'actorDigest',
      x: view.getInt32(4, true),
      z: view.getInt32(8, true),
      dimension: key.length === 16 ? view.getInt32(12, true) : 0,
    };
  }
  const text = printable(key);
  if (text !== undefined) {
    for (const [pattern, family] of TEXT_FAMILIES) {
      if (pattern.test(text)) return { kind: 'text', name: text, family };
    }
  }
  const length = key.length;
  if (length === 21 && key[12] === 120) {
    // Documented: x, z, the dimension (always written here), tag 120 and an 8-byte structure id.
    return {
      kind: 'chunk',
      x: view.getInt32(0, true),
      z: view.getInt32(4, true),
      dimension: view.getInt32(8, true),
      tag: 120,
      structureId: hex(key.subarray(13)),
    };
  }
  if (length === 9 || length === 10 || length === 13 || length === 14) {
    const withDimension = length >= 13;
    const dimension = withDimension ? view.getInt32(8, true) : 0;
    const tagAt = withDimension ? 12 : 8;
    const tag = key[tagAt];
    const hasSub = length === 10 || length === 14;
    const dimensionOk = !withDimension || dimension === 1 || dimension === 2;
    if (dimensionOk && CHUNK_TAGS[tag] !== undefined && (!hasSub || tag === TAG_SUBCHUNK)) {
      const parsed: BedrockKey = {
        kind: 'chunk',
        x: view.getInt32(0, true),
        z: view.getInt32(4, true),
        dimension,
        tag,
      };
      if (hasSub) parsed.subChunk = view.getInt8(tagAt + 1);
      return parsed;
    }
  }
  if (text !== undefined) return { kind: 'text', name: text, family: 'other text' };
  return { kind: 'unknown' };
}

export function chunkKey(
  x: number,
  z: number,
  dimension: number,
  tag: number,
  subChunk?: number,
): Uint8Array {
  const length = 8 + (dimension === 0 ? 0 : 4) + 1 + (subChunk === undefined ? 0 : 1);
  const key = new Uint8Array(length);
  const view = new DataView(key.buffer);
  view.setInt32(0, x, true);
  view.setInt32(4, z, true);
  let at = 8;
  if (dimension !== 0) {
    view.setInt32(8, dimension, true);
    at = 12;
  }
  key[at] = tag;
  if (subChunk !== undefined) view.setInt8(at + 1, subChunk);
  return key;
}

export function hex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

// ---------------------------------------------------------------------------------------------
// Sub-chunks

export interface PaletteBlock {
  name: string;
  /** Block states as written (bytes for booleans, ints, strings). */
  states: Record<string, string | number>;
  /** The palette entry's `version` int (the block state version), when present. */
  version?: number;
  /** Before 1.13 a palette entry has a numeric `val` instead of `states`. */
  val?: number;
  /** The NBT tag type of each state (1 byte, 3 int, 8 string): a writer must keep them. */
  stateTypes: Record<string, number>;
  /** The entry as stored, for writing it out again unchanged. */
  raw: NbtCompound;
}

export interface BlockLayer {
  bitsPerBlock: number;
  palette: PaletteBlock[];
  /** 4096 palette indices; a block at local (x, y, z) is at `(x << 8) | (z << 4) | y`. */
  indices: Uint16Array;
  /** For bitsPerBlock 0: whether a palette length came before the one entry. */
  zeroBitsHadLength?: boolean;
}

export interface SubChunk {
  version: number;
  /** Version 9 writes the sub-chunk's own Y index (signed) after the layer count. */
  yIndex?: number;
  layers: BlockLayer[];
}

export class BedrockFormatError extends Error {}

function stateValue(tag: Nbt): string | number {
  if (tag.t === 8) return tag.v;
  if (tag.t === 4) return String(tag.v);
  if (tag.t === 1 || tag.t === 2 || tag.t === 3 || tag.t === 5 || tag.t === 6) return tag.v;
  return JSON.stringify(plain(tag));
}

export function paletteBlock(entry: NbtCompound): PaletteBlock {
  const name = entry.v.name;
  const block: PaletteBlock = { name: name?.t === 8 ? name.v : '?', states: {}, stateTypes: {}, raw: entry };
  const states = entry.v.states;
  if (states?.t === 10) {
    for (const [key, value] of Object.entries(states.v)) {
      block.states[key] = stateValue(value);
      block.stateTypes[key] = value.t;
    }
  }
  const version = entry.v.version;
  if (version?.t === 3) block.version = version.v;
  const val = entry.v.val;
  if (val?.t === 2 || val?.t === 3) block.val = val.v;
  return block;
}

/** The packed indices of one paletted storage: `count` values of `bits` bits in 32-bit words. */
function unpack(bytes: Uint8Array, at: number, bits: number, count: number): [Uint16Array, number] {
  const out = new Uint16Array(count);
  if (bits === 0) return [out, at];
  const perWord = Math.floor(32 / bits);
  const words = Math.ceil(count / perWord);
  if (at + words * 4 > bytes.length) throw new BedrockFormatError('a storage runs past its value');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
  let i = 0;
  for (let w = 0; w < words; w += 1) {
    let word = view.getUint32(at + w * 4, true);
    for (let k = 0; k < perWord && i < count; k += 1) {
      out[i] = word & mask;
      word >>>= bits;
      i += 1;
    }
  }
  return [out, at + words * 4];
}

export function decodeSubChunk(bytes: Uint8Array): SubChunk {
  const version = bytes[0];
  let pos = 1;
  let layerCount = 1;
  const sub: SubChunk = { version, layers: [] };
  if (version === 8 || version === 9) {
    layerCount = bytes[pos];
    pos += 1;
    if (version === 9) {
      sub.yIndex = (bytes[pos] << 24) >> 24;
      pos += 1;
    }
  } else if (version !== 1) {
    // Versions 0 and 2 to 7 are the pre-1.2.13 layout (4096 ids, then data nibbles): not palettes.
    throw new BedrockFormatError(`sub-chunk version ${version} is the old numeric layout`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let layer = 0; layer < layerCount; layer += 1) {
    const header = bytes[pos];
    pos += 1;
    const bits = header >> 1;
    if ((header & 1) === 1) {
      throw new BedrockFormatError('a sub-chunk uses runtime ids (the network form), not names');
    }
    let indices: Uint16Array;
    [indices, pos] = unpack(bytes, pos, bits, 4096);
    let size = 1;
    let zeroBitsHadLength: boolean | undefined;
    if (bits !== 0 || bytes[pos] !== 10) {
      size = view.getInt32(pos, true);
      pos += 4;
      if (bits === 0) zeroBitsHadLength = true;
    } else zeroBitsHadLength = false;
    const palette: PaletteBlock[] = [];
    for (let i = 0; i < size; i += 1) {
      const { root, end } = readNbt(bytes, pos);
      palette.push(paletteBlock(root));
      pos = end;
    }
    const blockLayer: BlockLayer = { bitsPerBlock: bits, palette, indices };
    if (zeroBitsHadLength !== undefined) blockLayer.zeroBitsHadLength = zeroBitsHadLength;
    sub.layers.push(blockLayer);
  }
  if (pos !== bytes.length) {
    throw new BedrockFormatError(`a sub-chunk has ${bytes.length - pos} bytes left over`);
  }
  return sub;
}

// ---------------------------------------------------------------------------------------------
// Biomes and heights

export interface BiomeSection {
  bitsPerBlock: number;
  /** Bedrock's numeric biome ids. */
  palette: number[];
  indices: Uint16Array;
  /** True when the record said "the same as the section below" (header 0xff). */
  repeated: boolean;
}

export interface Data3d {
  /** 256 heights, `z * 16 + x`, counted from the dimension's lowest block. */
  heights: Int16Array;
  /** Sections from the dimension's lowest sub-chunk up. */
  sections: BiomeSection[];
  bytesLeft: number;
}

export function decodeData3d(bytes: Uint8Array): Data3d {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const heights = new Int16Array(256);
  for (let i = 0; i < 256; i += 1) heights[i] = view.getInt16(i * 2, true);
  let pos = 512;
  const sections: BiomeSection[] = [];
  while (pos < bytes.length) {
    const header = bytes[pos];
    pos += 1;
    if (header === 0xff) {
      const below = sections[sections.length - 1];
      if (below === undefined) throw new BedrockFormatError('the lowest biome section repeats nothing');
      sections.push({ ...below, repeated: true });
      continue;
    }
    const bits = header >> 1;
    let indices: Uint16Array;
    [indices, pos] = unpack(bytes, pos, bits, 4096);
    const palette: number[] = [];
    if (bits === 0) {
      palette.push(view.getInt32(pos, true));
      pos += 4;
    } else {
      const size = view.getInt32(pos, true);
      pos += 4;
      for (let i = 0; i < size; i += 1) palette.push(view.getInt32(pos + i * 4, true));
      pos += size * 4;
    }
    sections.push({ bitsPerBlock: bits, palette, indices, repeated: false });
  }
  return { heights, sections, bytesLeft: bytes.length - pos };
}

export interface Data2d {
  heights: Int16Array;
  /** 256 numeric biome ids, `z * 16 + x`. */
  biomes: Uint16Array;
}

export function decodeData2d(bytes: Uint8Array): Data2d {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const heights = new Int16Array(256);
  for (let i = 0; i < 256; i += 1) heights[i] = view.getInt16(i * 2, true);
  const biomes = new Uint16Array(256);
  // 256 bytes (measured), or 256 little-endian shorts since 1.21.40 (documented, not measured).
  const wide = bytes.length >= 512 + 512;
  for (let i = 0; i < 256; i += 1) {
    biomes[i] = wide ? view.getUint16(512 + i * 2, true) : (bytes[512 + i] ?? 0);
  }
  return { heights, biomes };
}

// ---------------------------------------------------------------------------------------------
// Block entities and entities

export function readBlockEntities(bytes: Uint8Array): NbtCompound[] {
  return readNbtSequence(bytes);
}

/** The 8-byte actor ids a chunk's `digp` record lists. */
export function readActorDigest(bytes: Uint8Array): string[] {
  const ids: string[] = [];
  for (let at = 0; at + 8 <= bytes.length; at += 8) ids.push(hex(bytes.subarray(at, at + 8)));
  return ids;
}

export function actorKey(idHex: string): Uint8Array {
  const key = new Uint8Array(19);
  for (let i = 0; i < 11; i += 1) key[i] = 'actorprefix'.charCodeAt(i);
  for (let i = 0; i < 8; i += 1) key[11 + i] = Number.parseInt(idHex.slice(i * 2, i * 2 + 2), 16);
  return key;
}

/** The lowest sub-chunk index of a dimension since 1.18 (the Overworld starts at y = -64). */
export function lowestSubChunk(dimension: number): number {
  return dimension === 0 ? -4 : 0;
}
