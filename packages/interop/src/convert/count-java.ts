/**
 * What a Java world holds, counted by a reader that skips (ADR 0146 A6): a chunk's bytes are
 * walked once and only the status, each section's block and biome palettes with their data, the
 * block entities' ids and the structure starts are read. Everything else is stepped over by its
 * length, the light arrays above all: a converter's result carries two zero-filled ones a
 * section, and building a tag for each made a count slower than the conversion. No tag tree is
 * ever built here.
 *
 * The counting rules:
 * - a chunk whose status is one of the facts' skipped ones is unfinished: counted apart, its
 *   contents never read, as the converter leaves it out;
 * - a palette entry is read in its three spellings: a plain string, a compound that holds the
 *   name under `""`, and a compound with `id` (or `Name`) and properties;
 * - a block is counted by name; the facts' kinds of air count as air;
 * - biomes are counted in block positions, so a cell of 4 by 4 by 4 counts 64 and both storages
 *   give the same numbers; the storage is the facts', checked against the data's length;
 * - entities (passengers too), players and maps cover the whole world; with a sample, blocks,
 *   biomes and block entities cover the sample's chunks only;
 * - a chunk saved before the sections moved to the chunk's root is counted as a chunk and its
 *   blocks are not read (`unreadChunks`).
 *
 * Pure: files and inflate are injected. Layout numbers and names come in as arguments.
 *
 * @packageDocumentation
 */

import {
  listAt,
  type NbtBytes,
  NbtType,
  nbtBytes,
  rootPayload,
  skipPayload,
  stringAt,
  textAt,
} from '../world/nbt-bytes';
import {
  decompressChunk,
  EXTERNAL_CHUNK_FLAG,
  fflateInflate,
  type Inflate,
  REGION_HEADER_BYTES,
  REGION_SECTOR_BYTES,
} from '../world/region';
import {
  type ChunkPosition,
  type DimensionCounts,
  sampleChunkPositions,
  type WorldCounts,
} from './counts';

/** A world folder's files, by forward-slash paths under it. */
export interface JavaWorldFiles {
  /** The names of a folder's entries, files and folders alike; none when it is not there. */
  list(folder: string): Promise<readonly string[]>;
  /** A whole file, or `null` when it is not there. */
  read(path: string): Promise<Uint8Array | null>;
}

/** The folders of one dimension; a candidate with a `worldSuffix` lies outside the world folder. */
export interface JavaDimensionFolders {
  region: string;
  entities: string;
  worldSuffix?: string;
}

/** What the counter takes from the target's facts. */
export interface JavaCountFacts {
  /** The keys a chunk's status may be under, the target's own first. The first a chunk has counts. */
  statusKeys: readonly string[];
  /** The statuses of chunks the converter leaves out, with or without `minecraft:`. */
  skippedStatuses: readonly string[];
  /** How the target stores a section's biomes: 64 cells or 4,096 blocks. */
  biomeStorage: 'cells' | 'blocks';
  /** The blocks counted as air, by namespaced id. */
  countedAsAir: readonly string[];
  /** Each dimension's folder candidates, tried in order; the dimensions are counted in this order. */
  dimensions: Readonly<Record<string, readonly JavaDimensionFolders[]>>;
}

/** Where a Java world keeps what is not in a chunk. Both layouts the game has had are tried. */
export interface JavaSideFiles {
  /** Folders of player files (`<uuid>.dat`). */
  playerFolders: readonly string[];
  /** Folders of map files, each with the pattern a map's file name has. */
  mapFolders: readonly { folder: string; pattern: RegExp }[];
  /** The scoreboard's file. */
  scoreboards: readonly string[];
  /** The data packs' folder. */
  datapacks: string;
}

/** The side files of the 26.x layout and of the one before it (the newer one's scoreboard path: verify at implementation). */
export const JAVA_SIDE_FILES: JavaSideFiles = {
  playerFolders: ['players/data', 'playerdata'],
  mapFolders: [
    { folder: 'data/minecraft/maps', pattern: /^\d+\.dat$/ },
    { folder: 'data', pattern: /^map_\d+\.dat$/ },
  ],
  scoreboards: ['data/minecraft/scoreboard.dat', 'data/scoreboard.dat'],
  datapacks: 'datapacks',
};

/** Options of {@link countJavaWorld}. */
export interface CountJavaWorldOptions {
  /** Count blocks, biomes and block entities at these chunks only (the other side's sample). */
  positions?: readonly ChunkPosition[];
  /**
   * Sample by itself: with more than `limit` finished chunks, blocks, biomes and block entities
   * are counted over `size` positions taken from the sorted list by a fixed step, and the
   * answer names them. Ignored with `positions`.
   */
  sample?: { limit: number; size: number };
  /** Called after each region file. */
  onProgress?: (progress: { chunks: number; files: number; totalFiles: number }) => void;
  signal?: { readonly aborted: boolean };
  /** Decompresses a chunk; `fflate` by default. The main process passes Node's zlib. */
  inflate?: Inflate;
  sideFiles?: JavaSideFiles;
}

/** {@link countJavaWorld}'s answer: never throws. */
export type JavaCountResult =
  | {
      ok: true;
      counts: WorldCounts;
      /** The sample's finished chunks, sorted, for the other side; `null` when all were counted. */
      positions: ChunkPosition[] | null;
    }
  | { ok: false; code: 'cancelled' | 'read-failed'; message: string };

const SECTION_BLOCKS = 4096;
const SECTION_CELLS = 64;
const AIR = 'minecraft:air';
const INVALID_START = 'INVALID';

class Cancelled extends Error {}

type Tally = Map<string, number>;

function bump(tally: Tally, key: string, by: number): void {
  tally.set(key, (tally.get(key) ?? 0) + by);
}

function sorted(tally: Tally): Record<string, number> {
  return Object.fromEntries([...tally].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function plain(status: string): string {
  return status.startsWith('minecraft:') ? status.slice(10) : status;
}

// One dimension's tallies while it is counted.
class DimensionTally {
  chunks = 0;
  unfinished = 0;
  unread = 0;
  compared = 0;
  starts = 0;
  readonly blocks: Tally = new Map();
  readonly biomes: Tally = new Map();
  readonly blockEntities: Tally = new Map();
  readonly entities: Tally = new Map();
  // Finished chunks as x, z pairs, kept only while a sample may be needed.
  finished: number[] = [];

  dropContents(): void {
    this.blocks.clear();
    this.biomes.clear();
    this.blockEntities.clear();
    this.compared = 0;
    this.unread = 0;
  }
}

// What the root of a chunk says, found in one walk that skips everything else.
interface ChunkRoot {
  status: string | null;
  sections: number;
  blockEntities: number;
  starts: number;
  old: boolean;
}

// The reader of one world: the facts as sets, the name cache and the scratch tally.
class Reader {
  private readonly skipped: Set<string>;
  private readonly air: Set<string>;
  private readonly names = new Map<string, string>();
  private readonly scratch = new Uint32Array(SECTION_BLOCKS);
  private readonly facts: JavaCountFacts;

  constructor(facts: JavaCountFacts) {
    this.facts = facts;
    this.skipped = new Set(facts.skippedStatuses.map(plain));
    this.air = new Set([AIR, ...facts.countedAsAir]);
  }

  isSkipped(status: string | null): boolean {
    return status !== null && this.skipped.has(plain(status));
  }

  // A block's counted name from a palette entry's text: namespaced, without states, air as air.
  private blockName(raw: string): string {
    let name = this.names.get(raw);
    if (name === undefined) {
      const bracket = raw.indexOf('[');
      name = bracket === -1 ? raw : raw.slice(0, bracket);
      if (name === '') name = AIR;
      else if (!name.includes(':')) name = `minecraft:${name}`;
      if (this.air.has(name)) name = AIR;
      this.names.set(raw, name);
    }
    return name;
  }

  root(nbt: NbtBytes): ChunkRoot {
    const { view } = nbt;
    const found = new Map<string, string>();
    const out: ChunkRoot = { status: null, sections: -1, blockEntities: -1, starts: 0, old: false };
    let level = -1;
    let at = rootPayload(nbt);
    for (;;) {
      const type = view.getUint8(at);
      if (type === NbtType.end) break;
      const length = view.getUint16(at + 1);
      const payload = at + 3 + length;
      const name = textAt(nbt, at + 3, length);
      if (type === NbtType.string && this.facts.statusKeys.includes(name)) {
        found.set(name, stringAt(nbt, payload));
      } else if (type === NbtType.list && name === 'sections') out.sections = payload;
      else if (type === NbtType.list && name === 'block_entities') out.blockEntities = payload;
      else if (type === NbtType.compound && name === 'structures')
        out.starts = this.starts(nbt, payload);
      else if (type === NbtType.compound && name === 'Level') level = payload;
      at = skipPayload(nbt, payload, type);
    }
    if (level >= 0 && out.sections < 0) {
      // The layout before the sections moved to the root: its status is read, its blocks are not.
      out.old = true;
      at = level;
      for (;;) {
        const type = view.getUint8(at);
        if (type === NbtType.end) break;
        const length = view.getUint16(at + 1);
        const payload = at + 3 + length;
        if (type === NbtType.string) {
          const name = textAt(nbt, at + 3, length);
          if (this.facts.statusKeys.includes(name)) found.set(name, stringAt(nbt, payload));
        }
        at = skipPayload(nbt, payload, type);
      }
    }
    for (const key of this.facts.statusKeys) {
      const status = found.get(key);
      if (status !== undefined) {
        out.status = status;
        break;
      }
    }
    return out;
  }

  // The structure starts a chunk knows of: the entries of `starts` that are not the game's "none here" mark.
  private starts(nbt: NbtBytes, payload: number): number {
    const { view } = nbt;
    let count = 0;
    let at = payload;
    for (;;) {
      const type = view.getUint8(at);
      if (type === NbtType.end) return count;
      const length = view.getUint16(at + 1);
      const inner = at + 3 + length;
      if (type === NbtType.compound && textAt(nbt, at + 3, length).toLowerCase() === 'starts') {
        let start = inner;
        for (;;) {
          const startType = view.getUint8(start);
          if (startType === NbtType.end) break;
          const startPayload = start + 3 + view.getUint16(start + 1);
          if (startType === NbtType.compound && this.entryId(nbt, startPayload) !== INVALID_START) {
            count += 1;
          }
          start = skipPayload(nbt, startPayload, startType);
        }
      }
      at = skipPayload(nbt, inner, type);
    }
  }

  // The string under `id` of the compound at `payload`, or `null`.
  private entryId(nbt: NbtBytes, payload: number): string | null {
    const { view } = nbt;
    let at = payload;
    for (;;) {
      const type = view.getUint8(at);
      if (type === NbtType.end) return null;
      const length = view.getUint16(at + 1);
      const inner = at + 3 + length;
      if (type === NbtType.string && length === 2 && textAt(nbt, at + 3, 2) === 'id') {
        return stringAt(nbt, inner);
      }
      at = skipPayload(nbt, inner, type);
    }
  }

  // The sections' blocks and biomes, tallied into `blocks` and `biomes`.
  sections(nbt: NbtBytes, payload: number, blocks: Tally, biomes: Tally): void {
    const { view } = nbt;
    const list = listAt(nbt, payload);
    if (list.item !== NbtType.compound) return;
    let at = list.first;
    for (let i = 0; i < list.count; i += 1) {
      for (;;) {
        const type = view.getUint8(at);
        if (type === NbtType.end) {
          at += 1;
          break;
        }
        const length = view.getUint16(at + 1);
        const inner = at + 3 + length;
        const name = type === NbtType.compound ? textAt(nbt, at + 3, length) : '';
        if (name === 'block_states') at = this.container(nbt, inner, blocks, true);
        else if (name === 'biomes') at = this.container(nbt, inner, biomes, false);
        else at = skipPayload(nbt, inner, type);
      }
    }
  }

  // A paletted container: its palette's names and its packed data, tallied. Returns the offset after it.
  private container(nbt: NbtBytes, payload: number, into: Tally, isBlocks: boolean): number {
    const { view } = nbt;
    const names: string[] = [];
    let data = -1;
    let longs = 0;
    let at = payload;
    for (;;) {
      const type = view.getUint8(at);
      if (type === NbtType.end) {
        at += 1;
        break;
      }
      const length = view.getUint16(at + 1);
      const inner = at + 3 + length;
      const key = textAt(nbt, at + 3, length);
      if (type === NbtType.list && key === 'palette') {
        at = this.palette(nbt, inner, names, isBlocks);
      } else if (type === NbtType.longArray && key === 'data') {
        longs = view.getInt32(inner);
        data = inner + 4;
        at = skipPayload(nbt, inner, type);
      } else at = skipPayload(nbt, inner, type);
    }
    if (names.length === 0) return at;
    if (names.length === 1 || data < 0) {
      bump(into, names[0] as string, SECTION_BLOCKS);
      return at;
    }
    const least = 32 - Math.clz32(names.length - 1);
    let size = SECTION_BLOCKS;
    let bits = Math.max(4, least);
    if (!isBlocks) {
      // Biomes: the entry width is the one whose packing gives this many longs, for the facts'
      // storage first and the other one after it.
      const declared = this.facts.biomeStorage === 'blocks' ? SECTION_BLOCKS : SECTION_CELLS;
      bits = 0;
      for (const tried of [declared, declared === SECTION_CELLS ? SECTION_BLOCKS : SECTION_CELLS]) {
        for (let width = least; width <= 32 && bits === 0; width += 1) {
          if (Math.ceil(tried / Math.floor(64 / width)) === longs) bits = width;
        }
        if (bits !== 0) {
          size = tried;
          break;
        }
      }
    }
    const perLong = bits === 0 ? 0 : Math.floor(64 / bits);
    if (perLong === 0 || longs < Math.ceil(size / perLong)) {
      throw new Error('A section has a palette and data of another length.');
    }
    const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
    const tally = this.scratch;
    const limit = Math.min(names.length, tally.length);
    tally.fill(0, 0, limit);
    let left = size;
    for (let long = 0; left > 0; long += 1) {
      const hi = view.getUint32(data + 8 * long);
      const lo = view.getUint32(data + 8 * long + 4);
      const n = Math.min(perLong, left);
      for (let j = 0, shift = 0; j < n; j += 1, shift += bits) {
        const index =
          shift + bits <= 32
            ? (lo >>> shift) & mask
            : shift >= 32
              ? (hi >>> (shift - 32)) & mask
              : ((lo >>> shift) | (hi << (32 - shift))) & mask;
        // An index past the palette is damage: counted under the first entry, as air would be.
        tally[index < limit ? index : 0] = (tally[index < limit ? index : 0] as number) + 1;
      }
      left -= n;
    }
    const weight = SECTION_BLOCKS / size;
    for (let i = 0; i < limit; i += 1) {
      const n = tally[i] as number;
      if (n !== 0) bump(into, names[i] as string, n * weight);
    }
    return at;
  }

  // A palette: a list of strings, or of compounds that name the block under `id`, `Name` or `""`.
  private palette(nbt: NbtBytes, payload: number, names: string[], isBlocks: boolean): number {
    const { view } = nbt;
    const list = listAt(nbt, payload);
    let at = list.first;
    const name = (raw: string): string =>
      isBlocks ? this.blockName(raw) : raw.includes(':') ? raw : `minecraft:${raw}`;
    if (list.item === NbtType.string) {
      for (let i = 0; i < list.count; i += 1) {
        names.push(name(stringAt(nbt, at)));
        at += 2 + view.getUint16(at);
      }
      return at;
    }
    if (list.item !== NbtType.compound) return skipPayload(nbt, payload, NbtType.list);
    for (let i = 0; i < list.count; i += 1) {
      let raw = '';
      for (;;) {
        const type = view.getUint8(at);
        if (type === NbtType.end) {
          at += 1;
          break;
        }
        const length = view.getUint16(at + 1);
        const inner = at + 3 + length;
        if (type === NbtType.string && length <= 4) {
          const key = textAt(nbt, at + 3, length);
          // `Name` first, then `id`, then the empty name, as the tag-building reader takes them.
          if (key === 'Name' || (key === 'id' && raw === '') || (key === '' && raw === '')) {
            const value = stringAt(nbt, inner);
            if (value !== '') raw = value;
          }
        }
        at = skipPayload(nbt, inner, type);
      }
      names.push(name(raw));
    }
    return at;
  }

  // The ids of a list of compounds (block entities; entities with their passengers).
  ids(nbt: NbtBytes, payload: number, into: Tally, passengers: boolean, depth = 0): void {
    const { view } = nbt;
    const list = listAt(nbt, payload);
    if (list.item !== NbtType.compound) return;
    let at = list.first;
    for (let i = 0; i < list.count; i += 1) {
      let id = '';
      for (;;) {
        const type = view.getUint8(at);
        if (type === NbtType.end) {
          at += 1;
          break;
        }
        const length = view.getUint16(at + 1);
        const inner = at + 3 + length;
        if (type === NbtType.string && length === 2 && textAt(nbt, at + 3, 2) === 'id') {
          id = stringAt(nbt, inner);
        } else if (
          passengers &&
          depth < 16 &&
          type === NbtType.list &&
          length === 10 &&
          textAt(nbt, at + 3, 10) === 'Passengers'
        ) {
          this.ids(nbt, inner, into, true, depth + 1);
        }
        at = skipPayload(nbt, inner, type);
      }
      bump(into, id, 1);
    }
  }
}

function regionCoordinates(name: string): [number, number] | null {
  const match = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(name);
  return match === null ? null : [Number(match[1]), Number(match[2])];
}

// Calls `each` with every stored chunk of a region file as uncompressed NBT, or `null` for one that cannot be read.
async function eachChunk(
  files: JavaWorldFiles,
  folder: string,
  name: string,
  inflate: Inflate,
  wanted: ((x: number, z: number) => boolean) | null,
  each: (x: number, z: number, nbt: Uint8Array | null) => void,
): Promise<void> {
  const origin = regionCoordinates(name);
  const region = await files.read(`${folder}/${name}`);
  if (origin === null || region === null || region.length < REGION_HEADER_BYTES) return;
  const view = new DataView(region.buffer, region.byteOffset, region.byteLength);
  for (let i = 0; i < 1024; i += 1) {
    const location = view.getUint32(i * 4);
    if (location === 0) continue;
    const x = origin[0] * 32 + (i & 31);
    const z = origin[1] * 32 + (i >> 5);
    if (wanted !== null && !wanted(x, z)) continue;
    let nbt: Uint8Array | null = null;
    try {
      const start = (location >>> 8) * REGION_SECTOR_BYTES;
      const length = view.getUint32(start);
      if (length === 0) continue;
      const type = view.getUint8(start + 4);
      let payload: Uint8Array | null = region.subarray(start + 5, start + 4 + length);
      if ((type & EXTERNAL_CHUNK_FLAG) !== 0)
        payload = await files.read(`${folder}/c.${x}.${z}.mcc`);
      else if (start + 4 + length > region.length) payload = null;
      if (payload !== null)
        nbt = decompressChunk(type & ~EXTERNAL_CHUNK_FLAG & 0xff, payload, inflate);
    } catch {
      nbt = null;
    }
    each(x, z, nbt);
  }
}

async function regionFiles(files: JavaWorldFiles, folder: string): Promise<string[]> {
  return (await files.list(folder)).filter((name) => regionCoordinates(name) !== null).sort();
}

// Whether a scoreboard file holds an objective, a team or a score. A file that cannot be read counts as one that does.
function scoreboardInUse(bytes: Uint8Array, inflate: Inflate): boolean {
  try {
    const nbt = nbtBytes(bytes[0] === 0x1f ? inflate(bytes, 'gzip') : bytes);
    const { view } = nbt;
    let used = false;
    const walk = (payload: number, depth: number): void => {
      let at = payload;
      for (;;) {
        const type = view.getUint8(at);
        if (type === NbtType.end) return;
        const inner = at + 3 + view.getUint16(at + 1);
        if (type === NbtType.list && listAt(nbt, inner).count > 0) used = true;
        else if (type === NbtType.compound && depth === 0) walk(inner, 1);
        at = skipPayload(nbt, inner, type);
      }
    };
    walk(rootPayload(nbt), 0);
    return used;
  } catch {
    return true;
  }
}

function positionKey(x: number, z: number): string {
  return `${x},${z}`;
}

async function count(
  files: JavaWorldFiles,
  facts: JavaCountFacts,
  options: CountJavaWorldOptions,
): Promise<{ counts: WorldCounts; positions: ChunkPosition[] | null }> {
  const inflate = options.inflate ?? fflateInflate;
  const side = options.sideFiles ?? JAVA_SIDE_FILES;
  const reader = new Reader(facts);
  const stop = (): void => {
    if (options.signal?.aborted === true) throw new Cancelled();
  };

  // Each dimension's folders: the first candidate inside the world that has a region file.
  const dimensions: {
    id: string;
    tally: DimensionTally;
    region: string;
    entities: string;
    names: string[];
  }[] = [];
  let totalFiles = 0;
  for (const [id, candidates] of Object.entries(facts.dimensions)) {
    let chosen = { region: '', entities: '', names: [] as string[] };
    for (const candidate of candidates) {
      if (candidate.worldSuffix !== undefined) continue;
      const names = await regionFiles(files, candidate.region);
      if (names.length === 0) continue;
      chosen = { region: candidate.region, entities: candidate.entities, names };
      break;
    }
    totalFiles += chosen.names.length;
    dimensions.push({ id, tally: new DimensionTally(), ...chosen });
  }

  // The chunks whose contents are counted: all of them, or the positions given.
  const only: { wanted: Map<string, Set<string>> | null } = { wanted: null };
  const want = (positions: readonly ChunkPosition[]): void => {
    const wanted = new Map<string, Set<string>>();
    for (const position of positions) {
      let set = wanted.get(position.dimension);
      if (set === undefined) {
        set = new Set();
        wanted.set(position.dimension, set);
      }
      set.add(positionKey(position.x, position.z));
    }
    only.wanted = wanted;
  };
  if (options.positions !== undefined) want(options.positions);
  const sample = options.positions === undefined ? options.sample : undefined;

  let chunksSeen = 0;
  let filesDone = 0;
  let finished = 0;
  let overLimit = false;
  // One pass over every chunk. `second` is the pass over a sample's chunks alone: it counts
  // contents and nothing else, since the first pass counted the chunks.
  const pass = async (second: boolean): Promise<void> => {
    for (const dimension of dimensions) {
      const { tally } = dimension;
      const here =
        only.wanted === null ? null : (only.wanted.get(dimension.id) ?? new Set<string>());
      for (const name of dimension.names) {
        stop();
        const chunkBlocks: Tally = new Map();
        const chunkBiomes: Tally = new Map();
        const chunkBlockEntities: Tally = new Map();
        await eachChunk(
          files,
          dimension.region,
          name,
          inflate,
          second && here !== null ? (x, z) => here.has(positionKey(x, z)) : null,
          (x, z, bytes) => {
            chunksSeen += 1;
            let root: ChunkRoot | null = null;
            let nbt: NbtBytes | null = null;
            try {
              if (bytes !== null) {
                nbt = nbtBytes(bytes);
                root = reader.root(nbt);
              }
            } catch {
              root = null;
            }
            // A chunk that cannot be read at all is still a chunk the converter is handed.
            if (root !== null && reader.isSkipped(root.status)) {
              if (!second) tally.unfinished += 1;
              return;
            }
            if (!second) {
              tally.chunks += 1;
              finished += 1;
              if (root !== null) tally.starts += root.starts;
              if (sample !== undefined) {
                tally.finished.push(x, z);
                if (finished > sample.limit) overLimit = true;
              }
            }
            if (overLimit && !second) return;
            if (here !== null && !here.has(positionKey(x, z))) return;
            tally.compared += 1;
            if (root === null || nbt === null || root.old) {
              tally.unread += 1;
              return;
            }
            chunkBlocks.clear();
            chunkBiomes.clear();
            chunkBlockEntities.clear();
            try {
              if (root.sections >= 0) reader.sections(nbt, root.sections, chunkBlocks, chunkBiomes);
              if (root.blockEntities >= 0) {
                reader.ids(nbt, root.blockEntities, chunkBlockEntities, false);
              }
            } catch {
              tally.unread += 1;
              return;
            }
            for (const [key, n] of chunkBlocks) bump(tally.blocks, key, n);
            for (const [key, n] of chunkBiomes) bump(tally.biomes, key, n);
            for (const [key, n] of chunkBlockEntities) bump(tally.blockEntities, key, n);
          },
        );
        filesDone += 1;
        options.onProgress?.({ chunks: chunksSeen, files: filesDone, totalFiles });
      }
    }
  };

  await pass(false);
  let positions: ChunkPosition[] | null = null;
  if (overLimit && sample !== undefined) {
    // More finished chunks than are all compared: count again over a sample of them.
    const all: ChunkPosition[] = [];
    for (const { id, tally } of dimensions) {
      for (let i = 0; i < tally.finished.length; i += 2) {
        all.push({
          dimension: id,
          x: tally.finished[i] as number,
          z: tally.finished[i + 1] as number,
        });
      }
      tally.dropContents();
    }
    positions = sampleChunkPositions(all, sample.size);
    want(positions);
    totalFiles *= 2;
    await pass(true);
  }
  for (const { tally } of dimensions) tally.finished = [];

  // Entities: their own region files, every chunk.
  for (const dimension of dimensions) {
    if (dimension.entities === '') continue;
    for (const name of await regionFiles(files, dimension.entities)) {
      stop();
      await eachChunk(files, dimension.entities, name, inflate, null, (_x, _z, bytes) => {
        if (bytes === null) return;
        try {
          const nbt = nbtBytes(bytes);
          const { view } = nbt;
          let at = rootPayload(nbt);
          for (;;) {
            const type = view.getUint8(at);
            if (type === NbtType.end) break;
            const length = view.getUint16(at + 1);
            const inner = at + 3 + length;
            if (type === NbtType.list && length === 8 && textAt(nbt, at + 3, 8) === 'Entities') {
              reader.ids(nbt, inner, dimension.tally.entities, true);
            }
            at = skipPayload(nbt, inner, type);
          }
        } catch {
          // A damaged entity chunk has no entities to count.
        }
      });
    }
  }

  stop();
  const players = new Set<string>();
  for (const folder of side.playerFolders) {
    for (const name of await files.list(folder)) {
      if (/^[0-9a-f-]{32,36}\.dat$/i.test(name)) players.add(name.toLowerCase());
    }
  }
  let maps = 0;
  for (const { folder, pattern } of side.mapFolders) {
    for (const name of await files.list(folder)) if (pattern.test(name)) maps += 1;
  }
  let scoreboard = false;
  for (const path of side.scoreboards) {
    const bytes = await files.read(path);
    if (bytes !== null && scoreboardInUse(bytes, inflate)) scoreboard = true;
  }
  const datapacks = (await files.list(side.datapacks)).length > 0;

  let compared = 0;
  let starts = 0;
  const out: DimensionCounts[] = dimensions.map(({ id, tally }) => {
    compared += tally.compared;
    starts += tally.starts;
    return {
      dimension: id,
      chunks: tally.chunks,
      unfinishedChunks: tally.unfinished,
      unreadChunks: tally.unread,
      comparedChunks: tally.compared,
      blocks: sorted(tally.blocks),
      bedrockNames: {},
      secondLayer: {},
      biomes: sorted(tally.biomes),
      blockEntities: sorted(tally.blockEntities),
      entities: sorted(tally.entities),
      structureStarts: tally.starts,
    };
  });
  return {
    counts: {
      edition: 'java',
      dimensions: out,
      players: players.size,
      maps,
      otherEntities: {},
      has: { datapacks, scoreboard, structureStarts: starts > 0 },
      sampled: only.wanted === null ? null : { chunks: compared, of: finished },
    },
    positions,
  };
}

/**
 * Counts what a Java world holds.
 *
 * @param files - The world folder's files; they are only read.
 * @returns The counts, or `cancelled` when the signal fired, or `read-failed` when a file could
 *   not be read. A chunk that cannot be read is counted as unread, never a failure. Never throws.
 */
export async function countJavaWorld(
  files: JavaWorldFiles,
  facts: JavaCountFacts,
  options: CountJavaWorldOptions = {},
): Promise<JavaCountResult> {
  try {
    return { ok: true, ...(await count(files, facts, options)) };
  } catch (thrown) {
    if (thrown instanceof Cancelled) {
      return { ok: false, code: 'cancelled', message: 'The count was stopped.' };
    }
    return {
      ok: false,
      code: 'read-failed',
      message: `The world could not be read: ${thrown instanceof Error ? thrown.message : String(thrown)}`,
    };
  }
}

/** A {@link JavaWorldFiles} over an install file system and a world folder. */
export function javaWorldFiles(
  fs: {
    exists(absPath: string): Promise<boolean>;
    readDir(absPath: string): Promise<{ name: string; kind: 'file' | 'directory' }[]>;
    readFile(absPath: string): Promise<Uint8Array>;
  },
  worldDir: string,
): JavaWorldFiles {
  const under = (path: string): string => `${worldDir.replace(/[/\\]+$/, '')}/${path}`;
  return {
    async list(folder) {
      const dir = under(folder);
      if (!(await fs.exists(dir))) return [];
      return (await fs.readDir(dir)).map((entry) => entry.name);
    },
    async read(path) {
      const file = under(path);
      return (await fs.exists(file)) ? fs.readFile(file) : null;
    },
  };
}
