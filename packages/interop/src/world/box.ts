/**
 * A box out of a save (ADR 0145 D4, A1, A5): {@link readWorldBox} reads the blocks, block
 * entities and the copied kinds of entity of any box of any dimension into a {@link WorldBox},
 * the shape every source of Copy a building ends in. This file also holds what the heights map
 * (`heights.ts`) and the region writer (`write.ts`) share with it: where a dimension's files
 * are, a chunk scanned as bytes, palettes and packed section data.
 *
 * Pure and read-only: the caller hands over a reader of whole files; nothing here touches a
 * disk. Chunks are never turned into an NBT tree (`nbt-bytes.ts`).
 *
 * @packageDocumentation
 */

import { blockIdOf, type WorldFileReader } from './area';
import {
  AIR_IDS,
  bitsForPalette,
  ChunkFormatError,
  FIRST_FLAT_CHUNK_DATA_VERSION,
  isFullChunk,
  longsForBits,
} from './chunk';
import { boxEntities, WORLD_BOX_ENTITY_IDS } from './entities';
import { type LevelSummary, readLevelSummary } from './level';
import {
  copyCompound,
  type EntryRule,
  type NbtBytes,
  NbtBytesError,
  NbtSink,
  NbtType,
  nbtBytes,
  ROOT_HEAD,
  rootPayload,
  stringAt,
  walkCompound,
  walkCompoundList,
} from './nbt-bytes';
import {
  decompressChunk,
  externalChunkFileName,
  fflateInflate,
  type Inflate,
  locateChunk,
  RegionFormatError,
  regionFileName,
} from './region';

/**
 * The shape every source of Copy a building ends in (ADR 0145 A5). It is `CopiedBlocks` of
 * `@msm/plugin-structures/formats`, word for word, under interop's own name: interop may not
 * import a plugin, and a type test in the app pins the two together.
 */
export interface WorldBox {
  /** Box size in blocks: x, y, z. */
  size: [number, number, number];
  /** Block states as strings (`minecraft:oak_stairs[facing=east,half=bottom]`), properties sorted by name; no air entry. */
  palette: string[];
  /** Four ints a block: x, y, z, palette index. Air is left out. Sorted by y, then z, then x. */
  blocks: Int32Array;
  /** Block entities: position in the box and the compound as binary NBT (uncompressed, unnamed root), without x, y, z. */
  blockEntities: { pos: [number, number, number]; nbt: Uint8Array }[];
  /** Entities: position in the box (fractions kept) and the compound as binary NBT, without `Pos` and `UUID`. */
  entities: { pos: [number, number, number]; nbt: Uint8Array }[];
  /** The source's data version, when it carries one. */
  dataVersion?: number;
  name?: string;
  author?: string;
}

/**
 * The folders of one dimension inside a world folder, with `/` between the parts
 * (`SaveDimensionFolders` of the plugin API).
 */
export interface WorldDimensionFolders {
  /**
   * What is added to the world folder's name to find the folder these paths start from, on a
   * server that keeps each dimension in a world folder of its own (`_nether`). Absent when the
   * paths start from the world folder itself.
   */
  worldSuffix?: string;
  /** The region files of the chunks. */
  region: string;
  /** The region files of the entities. */
  entities: string;
  /** The region files of the points of interest. */
  poi: string;
}

/** One way a world folder is laid out: the folders of each dimension, by dimension id. */
export type WorldFolderLayout = Readonly<Record<string, WorldDimensionFolders>>;

/**
 * What a write changes in a chunk besides its blocks (ADR 0145 A1), as data: the writer holds
 * none of these keys itself (`SaveWriteFacts` of the plugin API).
 */
export interface WorldWriteFacts {
  /** The keys removed from every section of a touched chunk (the light arrays). */
  removedFromEverySection: readonly string[];
  /** The keys removed from a touched chunk (the height maps, which the game rebuilds). */
  removedFromChunk: readonly string[];
  /** The byte members set in a touched chunk, by key (the light flag, to 0). */
  chunkBytes: Readonly<Record<string, number>>;
  /** The key of the sections compound of a chunk in the points of interest files. */
  poiSectionsKey: string;
  /** The byte members set in the points of interest entry of every touched section. */
  poiSectionBytes: Readonly<Record<string, number>>;
  /** The chunk's list of block entities, replaced within the written box. */
  blockEntitiesKey: string;
  /** The list of entities in a chunk of the entity files, replaced within the written box. */
  entitiesKey: string;
  /** The members the game writes in every block entity besides its id, place and own fields. */
  blockEntity: {
    /** Keys written as an empty compound. */
    emptyCompounds: readonly string[];
    /** Keys written as a byte, with the value. */
    bytes: Readonly<Record<string, number>>;
  };
}

/**
 * The save facts the world box reader, the heights map and the region writer use. It is
 * `BuildingFacts.save` of the plugin API (1.44.0, ADR 0145 D8 and A1) member for member,
 * declared here by structure, so a target's building facts are handed over as they are and
 * this package names no version fact itself.
 */
export interface WorldSaveFacts {
  /** The ways a world folder is laid out. They are tried in this order. */
  folders: {
    /** The layout the target's game writes. */
    current: WorldFolderLayout;
    /** The layout of older releases. */
    older: WorldFolderLayout;
    /** The older layout on servers that keep each dimension in a world folder of its own. */
    bukkit: WorldFolderLayout;
  };
  /** The oldest chunk data version read (the 1.18 layout's start). */
  oldestDataVersion: number;
  /** The key the target's game saves a chunk's status under (`Status` or `status`). */
  statusKey: string;
  /** The status of a finished chunk as the target writes it (`minecraft:full`). */
  fullStatus: string;
  /** The names of the height maps a finished chunk saves. */
  heightmaps: readonly string[];
  write: WorldWriteFacts;
}

/** The facts of the target a world is read or written for. */
export interface WorldFacts {
  save: WorldSaveFacts;
}

/**
 * The default state of each block of the target, by block id, as a state string with every
 * property (`minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]`;
 * the bare id for a block without properties). 26.x saves name a block in its default state by
 * its bare id, so a reader needs this to know which state that is. A `Map` fits.
 */
export interface DefaultStates {
  get(block: string): string | undefined;
}

/** The limits of a copy (ADR 0145 D9), which the reader keeps to unless told others. */
export const WORLD_BOX_LIMITS = { size: [512, 384, 512], blocks: 500_000 } as const;

/** Why a box cannot be read. */
export type WorldBoxErrorCode =
  | 'world.no-level-dat'
  | 'world.unreadable-level-dat'
  | 'world.read-failed'
  | 'world.too-old'
  | 'world.too-new'
  | 'world.unreadable'
  | 'world.box-too-large'
  | 'world.too-many-blocks';

/** A refusal of {@link readWorldBox}; `message` is a plain sentence for the user. */
export class WorldBoxError extends Error {
  readonly code: WorldBoxErrorCode;
  /** The chunks the refusal is about (chunk coordinates), when it is about chunks. */
  readonly chunks: readonly (readonly [number, number])[];
  /** The count the refusal is about: the blocks found for `world.too-many-blocks`. */
  readonly count: number | undefined;
  constructor(
    code: WorldBoxErrorCode,
    message: string,
    detail: { chunks?: readonly (readonly [number, number])[]; count?: number } = {},
  ) {
    super(message);
    this.name = 'WorldBoxError';
    this.code = code;
    this.chunks = detail.chunks ?? [];
    this.count = detail.count;
  }
}

/** What a chunk under a box or a map is, for reading it and for writing into it. */
export type WorldChunkState =
  /** Finished and last saved by the target's version: a write is allowed. */
  | 'ok'
  /** Not in the save: the land is not made yet. */
  | 'missing'
  /** In the save but not finished (a status below full). */
  | 'not_full'
  /** Last saved by an older version than the target. */
  | 'old_version'
  /** Last saved by a newer version than the target. */
  | 'newer_version'
  /** Damaged, or stored in a way MSM cannot read. */
  | 'unreadable';

const AIR = 'minecraft:air';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------------------------
// Where a dimension's files are
// ---------------------------------------------------------------------------------------------

/** The three region folders of a dimension. */
export type RegionKind = 'region' | 'entities' | 'poi';

function trimSlashes(dir: string): string {
  return dir.replace(/[/\\]+$/, '');
}

/** `relative` under the world folder `dir`. */
export function worldPath(dir: string, relative: string): string {
  return `${trimSlashes(dir)}/${relative}`;
}

/**
 * The folders a dimension's region files may be in, in the order they are tried: the target's
 * own layout, the older one, the server-style one. A dimension no layout lists (a data pack's
 * own) is kept in `dimensions/<namespace>/<path>` by every release that has such dimensions.
 */
export function dimensionFolders(
  facts: WorldSaveFacts,
  dimension: string,
): readonly WorldDimensionFolders[] {
  const found: WorldDimensionFolders[] = [];
  for (const layout of [facts.folders.current, facts.folders.older, facts.folders.bukkit]) {
    const folders = layout[dimension];
    if (folders === undefined) continue;
    const same = found.some(
      (other) =>
        (other.worldSuffix ?? '') === (folders.worldSuffix ?? '') &&
        other.region === folders.region &&
        other.entities === folders.entities &&
        other.poi === folders.poi,
    );
    if (!same) found.push(folders);
  }
  if (found.length > 0) return found;
  const colon = dimension.indexOf(':');
  const namespace = colon === -1 ? 'minecraft' : dimension.slice(0, colon);
  const root = `dimensions/${namespace}/${colon === -1 ? dimension : dimension.slice(colon + 1)}`;
  return [{ region: `${root}/region`, entities: `${root}/entities`, poi: `${root}/poi` }];
}

/** A region file of a save: its path and its bytes as they are on disk. */
export interface RegionFile {
  path: string;
  bytes: Uint8Array;
}

/**
 * Reads one dimension of a save: `level.dat`, region files (each read once) and chunks as
 * uncompressed NBT bytes. The dimension's folder is the first of the facts' candidates that
 * holds one of the region files asked for.
 */
export class SaveReader {
  readonly dir: string;
  private readonly files = new Map<string, Promise<Uint8Array | null>>();
  private readonly candidates: readonly WorldDimensionFolders[];
  private readonly readFile: WorldFileReader;
  private readonly inflate: Inflate;
  private base: WorldDimensionFolders | undefined;

  constructor(
    readFile: WorldFileReader,
    worldDir: string,
    dimension: string,
    facts: WorldSaveFacts,
    inflate: Inflate = fflateInflate,
  ) {
    this.readFile = readFile;
    this.inflate = inflate;
    this.dir = trimSlashes(worldDir);
    this.candidates = dimensionFolders(facts, dimension);
  }

  /** One file of the save by its full path; `null` when it is not there. */
  read(path: string): Promise<Uint8Array | null> {
    let pending = this.files.get(path);
    if (pending === undefined) {
      pending = this.readFile(path).catch((error: unknown) => {
        throw new WorldBoxError(
          'world.read-failed',
          `Could not read ${path}: ${messageOf(error)}. The file may be damaged or held by another program.`,
        );
      });
      this.files.set(path, pending);
    }
    return pending;
  }

  /**
   * `level.dat`, read and checked.
   *
   * @throws WorldBoxError `world.no-level-dat`, `world.unreadable-level-dat`, or
   *   `world.too-old` for a world last saved before `oldestDataVersion`.
   */
  async level(oldestDataVersion: number): Promise<LevelSummary> {
    const bytes = await this.read(worldPath(this.dir, 'level.dat'));
    if (bytes === null) {
      throw new WorldBoxError(
        'world.no-level-dat',
        'This folder has no level.dat, so it is not a world.',
      );
    }
    const level = readLevelSummary(bytes);
    if (level === null) {
      throw new WorldBoxError(
        'world.unreadable-level-dat',
        'The world’s level.dat cannot be read.',
      );
    }
    if (level.dataVersion !== null && level.dataVersion < oldestDataVersion) {
      throw new WorldBoxError(
        'world.too-old',
        `This world was last saved by Minecraft ${level.versionName ?? 'before 1.18'}. Open this world in Minecraft 1.18 or newer once, then copy from it.`,
      );
    }
    return level;
  }

  /** The path of the region file of `kind` for a chunk, or `null` before the dimension's folder is known. */
  async regionPath(kind: RegionKind, chunkX: number, chunkZ: number): Promise<string | null> {
    const name = regionFileName(chunkX, chunkZ);
    if (this.base === undefined) {
      for (const candidate of this.candidates) {
        if ((await this.read(this.pathIn(candidate, 'region', name))) !== null) {
          this.base = candidate;
          break;
        }
      }
    }
    return this.base === undefined ? null : this.pathIn(this.base, kind, name);
  }

  /** A file of one of a dimension's folders; a world suffix names a folder beside the world's. */
  private pathIn(folders: WorldDimensionFolders, kind: RegionKind, name: string): string {
    const folder = folders[kind];
    const root = `${this.dir}${folders.worldSuffix ?? ''}`;
    return folder === '' ? `${root}/${name}` : `${root}/${folder}/${name}`;
  }

  /** The region file of `kind` that holds a chunk, or `null` when there is none. */
  async region(kind: RegionKind, chunkX: number, chunkZ: number): Promise<RegionFile | null> {
    const path = await this.regionPath(kind, chunkX, chunkZ);
    if (path === null) return null;
    const bytes = await this.read(path);
    return bytes === null ? null : { path, bytes };
  }

  /**
   * A chunk's uncompressed NBT, or `null` when the save has none there.
   *
   * @throws RegionFormatError when the region file or the chunk's storage is damaged.
   */
  async chunk(kind: RegionKind, chunkX: number, chunkZ: number): Promise<Uint8Array | null> {
    const region = await this.region(kind, chunkX, chunkZ);
    if (region === null) return null;
    const stored = locateChunk(region.bytes, chunkX, chunkZ);
    if (stored === null) return null;
    let payload = stored.payload;
    if (stored.external) {
      const name = externalChunkFileName(chunkX, chunkZ);
      const external = await this.read(
        `${region.path.slice(0, region.path.lastIndexOf('/'))}/${name}`,
      );
      if (external === null) {
        throw new RegionFormatError(`The external chunk file ${name} is missing.`);
      }
      payload = external;
    }
    return decompressChunk(stored.compression, payload, this.inflate);
  }
}

// ---------------------------------------------------------------------------------------------
// A chunk scanned as bytes
// ---------------------------------------------------------------------------------------------

/** One section of a scanned chunk. Offsets are into the chunk's bytes; -1 means absent. */
export interface ScannedSection {
  y: number;
  /** The payload of the section's own compound. */
  start: number;
  /** The payload of the `palette` list of `block_states`. */
  palette: number;
  /** The payload of the `data` long array of `block_states` (its length, then the longs). */
  data: number;
}

/** A chunk's NBT with the places of what the readers and the writer need. */
export interface ScannedChunk {
  nbt: NbtBytes;
  dataVersion: number;
  /** `Status` or `status`; `''` when the chunk saved none. */
  status: string;
  /** The sections that hold block states, by section Y. */
  sections: Map<number, ScannedSection>;
  /** The payload of the `block_entities` list. */
  blockEntities: number;
  /** The payload of the `Heightmaps` compound. */
  heightmaps: number;
}

function numberAt(nbt: NbtBytes, type: number, payload: number): number | null {
  switch (type) {
    case NbtType.byte:
      return nbt.view.getInt8(payload);
    case NbtType.short:
      return nbt.view.getInt16(payload);
    case NbtType.int:
      return nbt.view.getInt32(payload);
    default:
      return null;
  }
}

/** Runs a byte walk, turning a cut-short or malformed buffer into a `damaged` chunk error. */
export function walking<T>(what: string, walk: () => T): T {
  try {
    return walk();
  } catch (error) {
    if (error instanceof NbtBytesError || error instanceof RangeError) {
      throw new ChunkFormatError('damaged', `${what} is not readable NBT: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Scans a chunk's uncompressed NBT for its data version, status, sections, block entities and
 * height maps, without reading any of the arrays.
 *
 * @throws ChunkFormatError `old-format` for a chunk saved before the 1.18 layout, `damaged`
 *   when the bytes are not NBT.
 */
export function scanChunk(bytes: Uint8Array, blockEntitiesKey = 'block_entities'): ScannedChunk {
  const nbt = nbtBytes(bytes);
  const chunk: ScannedChunk = {
    nbt,
    dataVersion: 0,
    status: '',
    sections: new Map(),
    blockEntities: -1,
    heightmaps: -1,
  };
  let oldLayout = false;
  walking('A chunk', () =>
    walkCompound(nbt, rootPayload(nbt), (name, type, payload) => {
      switch (name) {
        case 'DataVersion':
          chunk.dataVersion = numberAt(nbt, type, payload) ?? 0;
          return;
        case 'Level':
          oldLayout = true;
          return;
        case 'Status':
        case 'status':
          if (type === NbtType.string && chunk.status === '') chunk.status = stringAt(nbt, payload);
          return;
        case blockEntitiesKey:
          if (type === NbtType.list) chunk.blockEntities = payload;
          return;
        case 'Heightmaps':
          if (type === NbtType.compound) chunk.heightmaps = payload;
          return;
        case 'sections':
          if (type !== NbtType.list) return;
          return walkCompoundList(nbt, payload, (item) => {
            let y: number | null = null;
            const section: ScannedSection = { y: 0, start: item, palette: -1, data: -1 };
            const end = walkCompound(nbt, item, (key, keyType, keyPayload) => {
              if (key === 'Y') y = numberAt(nbt, keyType, keyPayload);
              if (key !== 'block_states' || keyType !== NbtType.compound) return;
              return walkCompound(nbt, keyPayload, (part, partType, partPayload) => {
                if (part === 'palette' && partType === NbtType.list) section.palette = partPayload;
                if (part === 'data' && partType === NbtType.longArray) section.data = partPayload;
              });
            });
            if (y !== null && section.palette !== -1) {
              section.y = y;
              chunk.sections.set(y, section);
            }
            return end;
          });
        default:
          return;
      }
    }),
  );
  if (oldLayout || chunk.dataVersion < FIRST_FLAT_CHUNK_DATA_VERSION) {
    throw new ChunkFormatError('old-format', 'A chunk was saved before Minecraft 1.18.');
  }
  return chunk;
}

/**
 * What a chunk is for a target at `dataVersion`. With `forWriting`, a finished chunk must carry
 * the target's own status name; for reading, the older `full` and a chunk without a status
 * (some tools write none) count as finished too.
 */
export function chunkStateOf(
  chunk: ScannedChunk,
  facts: WorldSaveFacts,
  dataVersion: number,
  forWriting: boolean,
): WorldChunkState {
  if (chunk.dataVersion > dataVersion) return 'newer_version';
  if (!isFullChunk(chunk.status)) return 'not_full';
  if (chunk.dataVersion < dataVersion) return 'old_version';
  if (forWriting && chunk.status !== facts.fullStatus) return 'not_full';
  return 'ok';
}

/** The state of a chunk that could not be scanned, from what was thrown. */
export function chunkStateOfError(error: unknown): WorldChunkState {
  return error instanceof ChunkFormatError && error.reason === 'old-format'
    ? 'old_version'
    : 'unreadable';
}

/** A section palette: its states, and where each entry's compound is (start and end offsets). */
export interface SectionPalette {
  states: string[];
  /** Two offsets an entry, or `null` when the list holds bare strings. */
  ranges: Int32Array | null;
}

/**
 * Reads a section's palette. An entry is `{ Name, Properties }` (before 26.x), `{ id,
 * properties }` or a bare name wrapped as `{ "": name }` (26.x, for a block's default state), or
 * a plain string (some tools). A name without properties is looked up in `defaults`, so a 26.x
 * bare name reads as the block's full default state; properties are sorted by name.
 */
export function readPalette(
  nbt: NbtBytes,
  payload: number,
  defaults: DefaultStates | undefined,
): SectionPalette {
  const item = nbt.view.getUint8(payload);
  const count = Math.max(0, nbt.view.getInt32(payload + 1));
  const states: string[] = [];
  let at = payload + 5;
  if (item === NbtType.string) {
    for (let i = 0; i < count; i += 1) {
      states.push(expandState(stringAt(nbt, at), defaults));
      at += 2 + nbt.view.getUint16(at);
    }
    return { states, ranges: null };
  }
  if (item !== NbtType.compound) return { states, ranges: null };
  const ranges = new Int32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    let name = '';
    const pairs: string[] = [];
    const end = walkCompound(nbt, at, (key, type, entry) => {
      if (type === NbtType.string && (key === 'Name' || key === 'id' || key === '')) {
        if (name === '') name = stringAt(nbt, entry);
        return;
      }
      if (type !== NbtType.compound || (key !== 'Properties' && key !== 'properties')) return;
      return walkCompound(nbt, entry, (property, valueType, value) => {
        pairs.push(`${property}=${valueType === NbtType.string ? stringAt(nbt, value) : ''}`);
      });
    });
    const id = name === '' ? AIR : name.includes(':') ? name : `minecraft:${name}`;
    states.push(
      pairs.length === 0 ? (defaults?.get(id) ?? id) : `${id}[${pairs.sort().join(',')}]`,
    );
    ranges[i * 2] = at;
    ranges[i * 2 + 1] = end;
    at = end;
  }
  return { states, ranges };
}

/** A state string with its namespace, its properties sorted, and a bare name's default state. */
export function expandState(state: string, defaults: DefaultStates | undefined): string {
  if (state === '') return AIR;
  const bracket = state.indexOf('[');
  const name = bracket === -1 ? state : state.slice(0, bracket);
  const id = name.includes(':') ? name : `minecraft:${name}`;
  if (bracket === -1 || bracket >= state.length - 2) return defaults?.get(id) ?? id;
  return `${id}[${state
    .slice(bracket + 1, -1)
    .split(',')
    .sort()
    .join(',')}]`;
}

/**
 * Unpacks a section's 4,096 palette indexes (YZX order) into `out`. The `data` long array packs
 * them `bits` wide, none spanning two longs.
 *
 * @throws ChunkFormatError `damaged` when the array's length does not fit the palette.
 */
export function unpackSection(
  nbt: NbtBytes,
  data: number,
  paletteSize: number,
  out: Uint16Array,
): void {
  const bits = bitsForPalette(paletteSize);
  if (bits === 0) {
    out.fill(0);
    return;
  }
  const { view } = nbt;
  const longs = data === -1 ? -1 : view.getInt32(data);
  if (longs !== longsForBits(bits) || data + 4 + longs * 8 > nbt.bytes.length) {
    throw new ChunkFormatError(
      'damaged',
      data === -1
        ? 'A section has a palette but no data.'
        : `A section has ${longs} longs of data; ${longsForBits(bits)} were expected.`,
    );
  }
  const perLong = Math.floor(64 / bits);
  const mask = (1 << bits) - 1;
  let i = 0;
  let at = data + 4;
  for (let long = 0; long < longs; long += 1, at += 8) {
    const hi = view.getInt32(at);
    const lo = view.getInt32(at + 4);
    for (let shift = 0, n = 0; n < perLong && i < 4096; n += 1, shift += bits, i += 1) {
      let value: number;
      if (shift >= 32) value = hi >>> (shift - 32);
      else if (shift + bits <= 32) value = lo >>> shift;
      else value = (lo >>> shift) | (hi << (32 - shift));
      out[i] = value & mask;
    }
  }
}

/** The chunk-wide range of section Ys that hold block states, or `null` for a chunk with none. */
export function sectionRange(chunk: ScannedChunk): { min: number; max: number } | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const y of chunk.sections.keys()) {
    if (y < min) min = y;
    if (y > max) max = y;
  }
  return Number.isFinite(min) ? { min, max } : null;
}

// ---------------------------------------------------------------------------------------------
// Block entities
// ---------------------------------------------------------------------------------------------

const DROP_POSITION: ReadonlyMap<string, EntryRule> = new Map([
  ['x', 'drop'],
  ['y', 'drop'],
  ['z', 'drop'],
]);

/** A block entity of a chunk: its world position and where its compound is. */
export interface ScannedBlockEntity {
  x: number;
  y: number;
  z: number;
  /** The compound's payload offset and the offset after it. */
  start: number;
  end: number;
}

/** The block entities of a scanned chunk that carry a position. */
export function blockEntitiesOf(chunk: ScannedChunk): ScannedBlockEntity[] {
  const out: ScannedBlockEntity[] = [];
  if (chunk.blockEntities === -1) return out;
  const { nbt } = chunk;
  walking('A chunk’s block entities', () =>
    walkCompoundList(nbt, chunk.blockEntities, (item) => {
      let x: number | null = null;
      let y: number | null = null;
      let z: number | null = null;
      const end = walkCompound(nbt, item, (key, type, payload) => {
        if (key === 'x') x = numberAt(nbt, type, payload);
        else if (key === 'y') y = numberAt(nbt, type, payload);
        else if (key === 'z') z = numberAt(nbt, type, payload);
      });
      if (x !== null && y !== null && z !== null) out.push({ x, y, z, start: item, end });
      return end;
    }),
  );
  return out;
}

/** A block entity's compound as binary NBT with an unnamed root, without `x`, `y` and `z`. */
export function blockEntityNbt(nbt: NbtBytes, payload: number): Uint8Array {
  const sink = new NbtSink(256);
  sink.copy(ROOT_HEAD);
  copyCompound(nbt, payload, sink, DROP_POSITION);
  sink.u8(NbtType.end);
  return sink.finish();
}

// ---------------------------------------------------------------------------------------------
// readWorldBox
// ---------------------------------------------------------------------------------------------

/** Options of {@link readWorldBox}. */
export interface ReadWorldBoxOptions {
  /** The dimension's id: `minecraft:overworld`, `minecraft:the_nether`, `minecraft:the_end` or a data pack's own. */
  dimension: string;
  /** One corner of the box, in blocks (inclusive). */
  from: { x: number; y: number; z: number };
  /** The opposite corner (inclusive); either corner may be the larger on any axis. */
  to: { x: number; y: number; z: number };
  /** The target's building facts (`BuildingFacts` of the plugin API fits; only `save` is read). */
  facts: WorldFacts;
  /** The target's data version (`target.dataVersion`): chunks up to it are read. */
  dataVersion: number;
  /** The target's default block states, for 26.x palettes' bare names. */
  defaultStates: DefaultStates;
  /** The largest box and block count read; ADR 0145 D9's unless given. */
  limits?: { size: readonly [number, number, number]; blocks: number };
  /** The entity ids that come along; item frames, armour stands and paintings unless given. */
  entityIds?: ReadonlySet<string>;
  /** Decompression; defaults to `fflate`. The app's main process passes Node's zlib. */
  inflate?: Inflate;
}

/** What a read found besides the box. */
export interface WorldBoxReport {
  /** The world position of the box's cell (0, 0, 0). */
  origin: { x: number; y: number; z: number };
  /** The chunks under the box: how many were read, and the ones that read as air. */
  chunks: { read: number; missing: [number, number][]; notFull: [number, number][] };
  /**
   * The oldest and newest data version among the chunks read, `null` when none was. A world
   * opened in a newer Minecraft keeps each chunk's old version until the chunk is saved again.
   */
  dataVersions: { oldest: number; newest: number } | null;
  /** Entities in the box that were left behind (mobs, dropped items and the like). */
  entitiesLeft: number;
}

/** A box read from a save: the {@link WorldBox} and what the read found. */
export interface WorldBoxRead extends WorldBox {
  report: WorldBoxReport;
}

/** The chunks a box of blocks lies over. */
export function chunksUnder(
  minX: number,
  minZ: number,
  sizeX: number,
  sizeZ: number,
): { x0: number; x1: number; z0: number; z1: number } {
  return {
    x0: minX >> 4,
    x1: (minX + sizeX - 1) >> 4,
    z0: minZ >> 4,
    z1: (minZ + sizeZ - 1) >> 4,
  };
}

function chunkList(chunks: readonly (readonly [number, number])[]): string {
  const shown = chunks.slice(0, 4).map(([x, z]) => `X ${x * 16 + 8}, Z ${z * 16 + 8}`);
  return chunks.length > 4 ? `${shown.join('; ')} and ${chunks.length - 4} more` : shown.join('; ');
}

/** 2 to the 21st: the room a palette index takes below a cell's key in a packed double. */
const INDEX_ROOM = 2_097_152;

/** The blocks of a box as they are found, kept as one double a block until they are sorted. */
class FoundBlocks {
  private packed = new Float64Array(4096);
  /** Blocks found, also past the limit. */
  count = 0;
  private readonly limit: number;
  constructor(limit: number) {
    this.limit = limit;
  }

  add(key: number, index: number): void {
    const at = this.count;
    this.count += 1;
    if (at >= this.limit) return;
    if (at === this.packed.length) {
      const grown = new Float64Array(Math.min(this.limit, at * 2));
      grown.set(this.packed);
      this.packed = grown;
    }
    this.packed[at] = key * INDEX_ROOM + index;
  }

  /** The blocks sorted by y, z, x, with the palette renumbered by first use in that order. */
  finish(size: readonly [number, number, number], states: readonly string[]) {
    const sorted = this.packed.subarray(0, Math.min(this.count, this.limit)).sort();
    const blocks = new Int32Array(sorted.length * 4);
    const renumbered = new Int32Array(states.length).fill(-1);
    const palette: string[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      const packed = sorted[i] as number;
      const old = packed % INDEX_ROOM;
      const key = (packed - old) / INDEX_ROOM;
      const x = key % size[0];
      const rest = (key - x) / size[0];
      const z = rest % size[2];
      let index = renumbered[old] as number;
      if (index === -1) {
        index = palette.length;
        renumbered[old] = index;
        palette.push(states[old] as string);
      }
      blocks[i * 4] = x;
      blocks[i * 4 + 1] = (rest - z) / size[2];
      blocks[i * 4 + 2] = z;
      blocks[i * 4 + 3] = index;
    }
    return { blocks, palette };
  }
}

/**
 * Reads the box between two corners of one dimension of a save (ADR 0145 D4).
 *
 * Read: blocks from the sections' packed long arrays straight into the box's `Int32Array`;
 * block entities; item frames, glow item frames, armour stands and paintings from the entity
 * files. Both folder layouts and the Bukkit-style one, both palette forms, either status key,
 * chunks from the facts' oldest data version up to the target's. `cave_air` and `void_air` read
 * as air. A chunk that is not in the save, or not finished, reads as air and is named in the
 * report. A world or chunk saved before the oldest data version, a chunk newer than the target
 * and a chunk that cannot be read refuse the whole box, so a copy never silently lacks a part.
 *
 * The box's `dataVersion` is the oldest among the chunks read: block entities and entities are
 * in that version's form, and a rename table applies from there. A hanging entity's `block_pos`
 * is given in the box, like its `pos`.
 *
 * @param readFile - Reads one whole file of the save; `null` when it does not exist.
 * @param worldDir - The world folder (the one that holds `level.dat`).
 * @throws WorldBoxError for every refusal; `message` is a sentence for the user.
 */
export async function readWorldBox(
  readFile: WorldFileReader,
  worldDir: string,
  options: ReadWorldBoxOptions,
): Promise<WorldBoxRead> {
  const { facts, dataVersion, defaultStates } = options;
  const limits = options.limits ?? WORLD_BOX_LIMITS;
  const entityIds = options.entityIds ?? WORLD_BOX_ENTITY_IDS;
  const save = new SaveReader(readFile, worldDir, options.dimension, facts.save, options.inflate);
  const level = await save.level(facts.save.oldestDataVersion);

  const min = {
    x: Math.floor(Math.min(options.from.x, options.to.x)),
    y: Math.floor(Math.min(options.from.y, options.to.y)),
    z: Math.floor(Math.min(options.from.z, options.to.z)),
  };
  const size: [number, number, number] = [
    Math.floor(Math.max(options.from.x, options.to.x)) - min.x + 1,
    Math.floor(Math.max(options.from.y, options.to.y)) - min.y + 1,
    Math.floor(Math.max(options.from.z, options.to.z)) - min.z + 1,
  ];
  if (
    size[0] > limits.size[0] ||
    size[1] > limits.size[1] ||
    size[2] > limits.size[2] ||
    size[0] * size[1] * size[2] >= 2 ** 32
  ) {
    throw new WorldBoxError(
      'world.box-too-large',
      `This box is ${size[0]} by ${size[1]} by ${size[2]} blocks. A copy is at most ${limits.size[0]} by ${limits.size[1]} by ${limits.size[2]}; choose a smaller box.`,
    );
  }

  const found = new FoundBlocks(limits.blocks);
  const states: string[] = [];
  const stateIndex = new Map<string, number>();
  const blockEntities: WorldBox['blockEntities'] = [];
  const entities: WorldBox['entities'] = [];
  const report: WorldBoxReport = {
    origin: min,
    chunks: { read: 0, missing: [], notFull: [] },
    dataVersions: null,
    entitiesLeft: 0,
  };
  const tooOld: [number, number][] = [];
  const tooNew: [number, number][] = [];
  const unreadable: [number, number][] = [];
  let firstProblem = '';
  const seen = (version: number): void => {
    report.dataVersions = {
      oldest: Math.min(report.dataVersions?.oldest ?? version, version),
      newest: Math.max(report.dataVersions?.newest ?? version, version),
    };
  };

  const maxY = min.y + size[1] - 1;
  const scratch = new Uint16Array(4096);
  const span = chunksUnder(min.x, min.z, size[0], size[2]);
  for (let cz = span.z0; cz <= span.z1; cz += 1) {
    for (let cx = span.x0; cx <= span.x1; cx += 1) {
      try {
        const bytes = await save.chunk('region', cx, cz);
        if (bytes === null) {
          report.chunks.missing.push([cx, cz]);
          continue;
        }
        const chunk = scanChunk(bytes, facts.save.write.blockEntitiesKey);
        if (chunk.dataVersion < facts.save.oldestDataVersion) {
          tooOld.push([cx, cz]);
          continue;
        }
        const state = chunkStateOf(chunk, facts.save, dataVersion, false);
        if (state === 'newer_version') {
          tooNew.push([cx, cz]);
          continue;
        }
        if (state === 'not_full') {
          report.chunks.notFull.push([cx, cz]);
          continue;
        }
        if (tooOld.length + tooNew.length + unreadable.length > 0) continue;
        report.chunks.read += 1;
        seen(chunk.dataVersion);

        // Blocks, a section at a time.
        const x0 = Math.max(min.x, cx * 16);
        const x1 = Math.min(min.x + size[0] - 1, cx * 16 + 15);
        const z0 = Math.max(min.z, cz * 16);
        const z1 = Math.min(min.z + size[2] - 1, cz * 16 + 15);
        for (let sy = min.y >> 4; sy <= maxY >> 4; sy += 1) {
          const section = chunk.sections.get(sy);
          if (section === undefined) continue;
          const palette = walking('A section’s palette', () =>
            readPalette(chunk.nbt, section.palette, defaultStates),
          );
          // -1: air; -2: a state not met in the box yet.
          const global = new Int32Array(palette.states.length);
          let solid = false;
          for (let i = 0; i < global.length; i += 1) {
            const air = AIR_IDS.has(blockIdOf(palette.states[i] as string));
            global[i] = air ? -1 : -2;
            solid ||= !air;
          }
          if (!solid) continue;
          unpackSection(chunk.nbt, section.data, palette.states.length, scratch);
          const y0 = Math.max(min.y, sy * 16);
          const y1 = Math.min(maxY, sy * 16 + 15);
          for (let y = y0; y <= y1; y += 1) {
            for (let z = z0; z <= z1; z += 1) {
              const row = ((y & 15) << 8) | ((z & 15) << 4);
              const rowKey = ((y - min.y) * size[2] + (z - min.z)) * size[0] - min.x;
              for (let x = x0; x <= x1; x += 1) {
                const local = scratch[row | (x & 15)] as number;
                let index = global[local];
                if (index === undefined || index === -1) continue;
                if (index === -2) {
                  const stateName = palette.states[local] as string;
                  index = stateIndex.get(stateName);
                  if (index === undefined) {
                    index = states.length;
                    states.push(stateName);
                    stateIndex.set(stateName, index);
                  }
                  global[local] = index;
                }
                found.add(rowKey + x, index);
              }
            }
          }
        }

        // Block entities.
        for (const entity of blockEntitiesOf(chunk)) {
          if (entity.x < x0 || entity.x > x1 || entity.z < z0 || entity.z > z1) continue;
          if (entity.y < min.y || entity.y > maxY) continue;
          blockEntities.push({
            pos: [entity.x - min.x, entity.y - min.y, entity.z - min.z],
            nbt: walking('A block entity', () => blockEntityNbt(chunk.nbt, entity.start)),
          });
        }

        // Entities of the copied kinds.
        const entityBytes = await save.chunk('entities', cx, cz);
        if (entityBytes !== null) {
          const inBox = walking('An entity chunk', () =>
            boxEntities(entityBytes, min, size, entityIds, facts.save.write.entitiesKey),
          );
          if (inBox.dataVersion > dataVersion) {
            tooNew.push([cx, cz]);
            continue;
          }
          if (inBox.dataVersion > 0 && inBox.entities.length > 0) seen(inBox.dataVersion);
          for (const entity of inBox.entities) entities.push(entity);
          report.entitiesLeft += inBox.left;
        }
      } catch (error) {
        if (error instanceof WorldBoxError) throw error;
        if (chunkStateOfError(error) === 'old_version') tooOld.push([cx, cz]);
        else {
          unreadable.push([cx, cz]);
          if (firstProblem === '') firstProblem = messageOf(error);
        }
      }
    }
  }

  if (tooOld.length > 0) {
    throw new WorldBoxError(
      'world.too-old',
      `Part of this box was last saved before Minecraft 1.18 (near ${chunkList(tooOld)}). Open this world in Minecraft 1.18 or newer and walk there once, then copy from it.`,
      { chunks: tooOld },
    );
  }
  if (tooNew.length > 0) {
    throw new WorldBoxError(
      'world.too-new',
      `Part of this box was saved by a newer Minecraft than this mod is made for (near ${chunkList(tooNew)}). Move the mod to that version first, or copy from a world of its own version.`,
      { chunks: tooNew },
    );
  }
  if (unreadable.length > 0) {
    throw new WorldBoxError(
      'world.unreadable',
      `Part of this box cannot be read (near ${chunkList(unreadable)}): ${firstProblem}`,
      { chunks: unreadable },
    );
  }
  if (found.count > limits.blocks) {
    throw new WorldBoxError(
      'world.too-many-blocks',
      `This box holds ${found.count.toLocaleString('en-GB')} blocks. A copy is at most ${limits.blocks.toLocaleString('en-GB')}; choose a smaller box.`,
      { count: found.count },
    );
  }

  const { blocks, palette } = found.finish(size, states);
  const byPlace = (a: { pos: number[] }, b: { pos: number[] }): number =>
    (a.pos[1] as number) - (b.pos[1] as number) ||
    (a.pos[2] as number) - (b.pos[2] as number) ||
    (a.pos[0] as number) - (b.pos[0] as number);
  blockEntities.sort(byPlace);
  entities.sort(byPlace);
  const box: WorldBoxRead = { size, palette, blocks, blockEntities, entities, report };
  if (report.dataVersions !== null) box.dataVersion = report.dataVersions.oldest;
  if (level.name !== null) box.name = level.name;
  return box;
}

// ---------------------------------------------------------------------------------------------
// A box kept whole
// ---------------------------------------------------------------------------------------------

/** The layout number {@link worldBoxToNbt} writes. */
const WORLD_BOX_NBT_FORMAT = 1;

function writeParts(
  sink: NbtSink,
  key: string,
  parts: readonly { pos: readonly [number, number, number]; nbt: Uint8Array }[],
): void {
  sink.head(NbtType.list, key);
  sink.list(NbtType.compound, parts.length);
  for (const part of parts) {
    sink.head(NbtType.list, 'pos');
    sink.list(NbtType.double, 3);
    for (const value of part.pos) sink.f64(value);
    sink.head(NbtType.byteArray, 'nbt');
    sink.i32(part.nbt.length);
    sink.copy(part.nbt);
    sink.u8(NbtType.end);
  }
}

/**
 * A box as one NBT file of MSM's own layout (uncompressed), with nothing left out: air entries
 * stay, which the covered box of a write needs to take a building back out. It is not a
 * structure file; structure formats are `@msm/plugin-structures`' (ADR 0021).
 */
export function worldBoxToNbt(box: WorldBox): Uint8Array {
  const sink = new NbtSink(256 + box.blocks.length * 4);
  sink.copy(ROOT_HEAD);
  sink.intEntry('format', WORLD_BOX_NBT_FORMAT);
  if (box.dataVersion !== undefined) sink.intEntry('DataVersion', box.dataVersion);
  if (box.name !== undefined) sink.stringEntry('name', box.name);
  if (box.author !== undefined) sink.stringEntry('author', box.author);
  sink.intArrayEntry('size', box.size);
  sink.head(NbtType.list, 'palette');
  sink.list(NbtType.string, box.palette.length);
  for (const state of box.palette) sink.text(state);
  sink.intArrayEntry('blocks', box.blocks);
  writeParts(sink, 'block_entities', box.blockEntities);
  writeParts(sink, 'entities', box.entities);
  sink.u8(NbtType.end);
  return sink.finish();
}

function readParts(nbt: NbtBytes, payload: number): WorldBox['blockEntities'] {
  const parts: WorldBox['blockEntities'] = [];
  walkCompoundList(nbt, payload, (item) => {
    const part: WorldBox['blockEntities'][number] = { pos: [0, 0, 0], nbt: new Uint8Array(0) };
    const end = walkCompound(nbt, item, (key, type, at) => {
      if (key === 'pos' && type === NbtType.list && nbt.view.getUint8(at) === NbtType.double) {
        if (nbt.view.getInt32(at + 1) !== 3) return;
        part.pos = [
          nbt.view.getFloat64(at + 5),
          nbt.view.getFloat64(at + 13),
          nbt.view.getFloat64(at + 21),
        ];
      }
      if (key === 'nbt' && type === NbtType.byteArray) {
        part.nbt = nbt.bytes.slice(at + 4, at + 4 + nbt.view.getInt32(at));
      }
    });
    parts.push(part);
    return end;
  });
  return parts;
}

/**
 * Reads what {@link worldBoxToNbt} wrote.
 *
 * @returns The box, or `null` when the bytes are not such a file.
 */
export function worldBoxFromNbt(bytes: Uint8Array): WorldBox | null {
  const nbt = nbtBytes(bytes);
  const box: WorldBox = {
    size: [0, 0, 0],
    palette: [],
    blocks: new Int32Array(0),
    blockEntities: [],
    entities: [],
  };
  let format = 0;
  try {
    walkCompound(nbt, rootPayload(nbt), (key, type, payload) => {
      if (key === 'format' && type === NbtType.int) format = nbt.view.getInt32(payload);
      if (key === 'DataVersion' && type === NbtType.int) {
        box.dataVersion = nbt.view.getInt32(payload);
      }
      if (key === 'name' && type === NbtType.string) box.name = stringAt(nbt, payload);
      if (key === 'author' && type === NbtType.string) box.author = stringAt(nbt, payload);
      if (type === NbtType.intArray && (key === 'size' || key === 'blocks')) {
        const ints = new Int32Array(nbt.view.getInt32(payload));
        for (let i = 0; i < ints.length; i += 1) ints[i] = nbt.view.getInt32(payload + 4 + i * 4);
        if (key === 'blocks') box.blocks = ints;
        else if (ints.length === 3)
          box.size = [ints[0] as number, ints[1] as number, ints[2] as number];
      }
      if (key === 'palette' && type === NbtType.list) {
        if (nbt.view.getUint8(payload) !== NbtType.string) return;
        let at = payload + 5;
        for (let i = nbt.view.getInt32(payload + 1); i > 0; i -= 1) {
          box.palette.push(stringAt(nbt, at));
          at += 2 + nbt.view.getUint16(at);
        }
      }
      if (key === 'block_entities' && type === NbtType.list) {
        box.blockEntities = readParts(nbt, payload);
      }
      if (key === 'entities' && type === NbtType.list) box.entities = readParts(nbt, payload);
    });
  } catch (error) {
    if (error instanceof NbtBytesError || error instanceof RangeError) return null;
    throw error;
  }
  return format === WORLD_BOX_NBT_FORMAT && box.blocks.length % 4 === 0 ? box : null;
}
