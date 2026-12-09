/**
 * The region writer (ADR 0145 D11, A1): {@link writeWorldBox} puts a {@link WorldBox} straight
 * into a closed save. It writes the way `place template` does: every entry of the box is set,
 * an air entry sets air, and a place the box has no entry for keeps the world's block.
 *
 * A write is refused unless every chunk under the box is in the save, finished and last saved
 * by the target's version. In each chunk it touches it changes exactly ADR 0145 A1's list, read
 * from the target's facts: the touched sections' palettes and data; the light arrays of every
 * section and the light flag; the height maps; the touched sections' point-of-interest flag;
 * the block entities under the written blocks; the entities it adds. Nothing in a neighbour,
 * unless `relightBeside` asks for the chunks beside the box to be lit again (Take it back out).
 * Each region file is written to a temporary file and moved into place in one step.
 *
 * Pure over an injected file system, like the readers. It never checks whether the game has
 * the world open (`lock.ts`) and makes no backup: both are the caller's to do first.
 *
 * @packageDocumentation
 */

import { zlibSync } from 'fflate';
import {
  blockEntitiesOf,
  blockEntityNbt,
  chunkStateOf,
  chunkStateOfError,
  chunksUnder,
  type DefaultStates,
  expandState,
  readPalette,
  SaveReader,
  type ScannedChunk,
  scanChunk,
  sectionRange,
  unpackSection,
  type WorldBox,
  WorldBoxError,
  type WorldChunkState,
  type WorldFacts,
  type WorldWriteFacts,
  walking,
} from './box';
import { bitsForPalette, longsForBits } from './chunk';
import {
  entityChunkDataVersion,
  newEntityUuid,
  type RandomBytes,
  rebuildEntityChunk,
  webCryptoRandomBytes,
  writeEntity,
} from './entities';
import {
  copyCompound,
  type EntryRule,
  listAt,
  NbtSink,
  NbtType,
  nbtBytes,
  rootPayload,
  walkCompound,
  walkCompoundList,
} from './nbt-bytes';
import {
  ChunkCompression,
  EXTERNAL_CHUNK_FLAG,
  externalChunkFileName,
  type Inflate,
  REGION_HEADER_BYTES,
  REGION_SECTOR_BYTES,
} from './region';

/** The file system a write goes through; paths use `/` under the world folder given. */
export interface WorldFileSystem {
  /** Reads a whole file; resolves `null` when it does not exist. */
  readFile(path: string): Promise<Uint8Array | null>;
  /** Writes a file, replacing one that is there. Its folder exists. */
  writeFile(path: string, data: Uint8Array): Promise<void>;
  /** Moves `from` onto `to` in one step, replacing a file that is there. */
  rename(from: string, to: string): Promise<void>;
  /** Removes a file; succeeds when there is none. */
  remove(path: string): Promise<void>;
  /** Creates a folder and any missing parents. */
  mkdirp(path: string): Promise<void>;
}

/** Compresses a chunk into the zlib format. */
export type Deflate = (data: Uint8Array) => Uint8Array;

/** Why a chunk refuses a write: a chunk state other than `ok`, or a box past the dimension's height. */
export type WorldWriteRefusalReason = Exclude<WorldChunkState, 'ok'> | 'outside_height';

/** A chunk that refuses a write, by chunk coordinates. */
export interface WorldChunkRefusal {
  x: number;
  z: number;
  reason: WorldWriteRefusalReason;
}

/** Options of {@link writeWorldBox}. */
export interface WriteWorldBoxOptions {
  /** The dimension's id. */
  dimension: string;
  /** The world block the box's cell (0, 0, 0) lands on. */
  at: { x: number; y: number; z: number };
  /** The target's building facts (`BuildingFacts` of the plugin API fits; only `save` is read). */
  facts: WorldFacts;
  /** The target's data version (`target.dataVersion`): every chunk under the box must carry it. */
  dataVersion: number;
  /**
   * The target's default block states. With them a state is completed with its block's default
   * properties and a default state is written by its bare name, as the game writes it; without
   * them every state is written as `{ id, properties }` as given, which the game also reads.
   */
  defaultStates?: DefaultStates;
  /**
   * Entities to take out, by the four ints of their `UUID`: the `addedEntities` of the write
   * that is being undone. They are looked for in the chunks under the box.
   */
  removeEntities?: ArrayLike<number>;
  /**
   * Called with the covered box when every check has passed and before any file is changed, so
   * the caller can save it. A rejection stops the write with nothing changed.
   */
  beforeWrite?: (covered: WorldBox) => void | Promise<void>;
  /** Decompression; defaults to `fflate`. */
  inflate?: Inflate;
  /** Compression of the chunks written; defaults to `fflate`'s zlib. */
  deflate?: Deflate;
  /** Random bytes for the new entities' UUIDs; defaults to Web Crypto. */
  randomBytes?: RandomBytes;
  /** The time stamped on the chunks written, in milliseconds since 1970; defaults to now. */
  now?: () => number;
  /**
   * Also marks the chunks beside the box for the game to light again (B1130b, finding F6): every
   * chunk within one chunk of the box's that the write does not change itself, that is in the
   * save, finished and of the target's data version, loses its light arrays and gets the light
   * flag at 0, as a touched chunk does; its blocks, height maps and everything else stay. Block
   * light reaches at most 15 blocks, so a light the box held or takes away can only have reached
   * these. A neighbour that is not fit is left as it is and refuses nothing. For Take it back
   * out, which takes the building's lights away again; off by default, when nothing in a
   * neighbour changes.
   */
  relightBeside?: boolean;
}

/** What {@link writeWorldBox} answers. */
export type WriteWorldBoxResult =
  | {
      ok: true;
      /**
       * What the write replaced: one entry for every entry of the box written, holding the
       * state that was there, `minecraft:air` included, with the block entities under them. It
       * carries air entries, unlike a box that is a source: written back at the same place
       * with `removeEntities` set to {@link addedEntities}, it takes the building out again.
       * A reader that leaves air out (the formats' readers do) must not be used to store it;
       * `worldBoxToNbt` keeps it whole.
       */
      covered: WorldBox;
      /** Chunks changed in the block region files. */
      chunks: number;
      /** The `UUID`s given to the entities added, four ints each. */
      addedEntities: Int32Array;
      /** The files written, as full paths. */
      files: string[];
    }
  | {
      ok: false;
      reason: 'chunks';
      /** Every chunk under the box that refuses the write. Nothing was written. */
      chunks: WorldChunkRefusal[];
    }
  | {
      ok: false;
      /**
       * The box holds block entities or entities saved by another version than the target's.
       * Written as they are they would lose their contents, so nothing was written; placing in
       * the game upgrades them.
       */
      reason: 'other_data_version';
      dataVersion: number;
    };

const AIR = 'minecraft:air';
const TEMPORARY_SUFFIX = '.msm-tmp';
/** The most sectors a chunk may take inside a region file; a larger one goes to its own file. */
const MAX_CHUNK_SECTORS = 255;

// ---------------------------------------------------------------------------------------------
// Block states
// ---------------------------------------------------------------------------------------------

function parseState(state: string): { id: string; properties: [string, string][] } {
  const bracket = state.indexOf('[');
  if (bracket === -1) return { id: state, properties: [] };
  const properties: [string, string][] = [];
  for (const pair of state.slice(bracket + 1, -1).split(',')) {
    const equals = pair.indexOf('=');
    if (equals > 0) properties.push([pair.slice(0, equals), pair.slice(equals + 1)]);
  }
  return { id: state.slice(0, bracket), properties };
}

/**
 * A state as the writer compares and writes it: namespaced, properties sorted and, when the
 * defaults know the block, completed with the default value of every property it leaves out.
 */
function canonicalState(state: string, defaults: DefaultStates | undefined): string {
  const expanded = expandState(state, defaults);
  if (defaults === undefined) return expanded;
  const { id, properties } = parseState(expanded);
  const standard = defaults.get(id);
  if (standard === undefined || properties.length === 0) return expanded;
  const merged = new Map(parseState(standard).properties);
  for (const [key, value] of properties) merged.set(key, value);
  const pairs = [...merged].map(([key, value]) => `${key}=${value}`).sort();
  return `${id}[${pairs.join(',')}]`;
}

/**
 * One palette entry's compound payload in the 26.x form (B1112, CQ4): a bare name, wrapped as
 * `{ "": name }`, for a block's default state; `{ id, properties }` otherwise.
 */
function writePaletteEntry(
  sink: NbtSink,
  state: string,
  defaults: DefaultStates | undefined,
): void {
  const { id, properties } = parseState(state);
  if (defaults !== undefined && defaults.get(id) === state) {
    sink.stringEntry('', id);
  } else {
    sink.stringEntry('id', id);
    if (properties.length > 0) {
      sink.head(NbtType.compound, 'properties');
      for (const [key, value] of properties) sink.stringEntry(key, value);
      sink.u8(NbtType.end);
    }
  }
  sink.u8(NbtType.end);
}

// ---------------------------------------------------------------------------------------------
// One chunk
// ---------------------------------------------------------------------------------------------

/** The covered box while it is filled: the states found, by first use. */
class CoveredStates {
  readonly palette: string[] = [];
  private readonly index = new Map<string, number>();
  of(state: string): number {
    let index = this.index.get(state);
    if (index === undefined) {
      index = this.palette.length;
      this.palette.push(state);
      this.index.set(state, index);
    }
    return index;
  }
}

interface ChunkJob {
  chunk: ScannedChunk;
  box: WorldBox;
  at: { x: number; y: number; z: number };
  /** The box's palette as the writer writes it. */
  states: readonly string[];
  /** Indexes into the box's blocks (not times four) that lie in this chunk, in the box's order. */
  blocks: Int32Array;
  /** Indexes into the box's block entities that lie in this chunk. */
  blockEntities: readonly number[];
  write: WorldWriteFacts;
  defaults: DefaultStates | undefined;
  covered: { blocks: Int32Array; states: CoveredStates; blockEntities: WorldBox['blockEntities'] };
}

/** One section's new `block_states` entry, and which of its cells were written. */
interface SectionEdit {
  entry: Uint8Array;
  written: Uint8Array;
}

function editSection(job: ChunkJob, sectionY: number, from: number, to: number): SectionEdit {
  const { chunk, box, at } = job;
  const section = chunk.sections.get(sectionY);
  if (section === undefined) throw new Error(`Section ${sectionY} is outside the chunk.`);
  const palette = readPalette(chunk.nbt, section.palette, job.defaults);
  const before = new Uint16Array(4096);
  unpackSection(chunk.nbt, section.data, palette.states.length, before);
  const after = before.slice();
  const written = new Uint8Array(4096);
  const states = palette.states.length === 0 ? [AIR] : palette.states.slice();
  const lookup = new Map<string, number>();
  for (let i = states.length - 1; i >= 0; i -= 1) lookup.set(states[i] as string, i);

  for (let n = from; n < to; n += 1) {
    const i = (job.blocks[n] as number) * 4;
    const x = at.x + (box.blocks[i] as number);
    const y = at.y + (box.blocks[i + 1] as number);
    const z = at.z + (box.blocks[i + 2] as number);
    const cell = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
    job.covered.blocks[i + 3] = job.covered.states.of(states[before[cell] as number] ?? AIR);
    const state = job.states[box.blocks[i + 3] as number] ?? AIR;
    let index = lookup.get(state);
    if (index === undefined) {
      index = states.length;
      states.push(state);
      lookup.set(state, index);
    }
    after[cell] = index;
    written[cell] = 1;
  }

  // Keep the entries still in use, the chunk's own byte for byte, and add the new ones.
  const renumbered = new Int32Array(states.length).fill(-1);
  const kept: number[] = [];
  for (let cell = 0; cell < 4096; cell += 1) {
    const index = after[cell] as number;
    if (index < states.length && renumbered[index] === -1) renumbered[index] = 0;
  }
  for (let index = 0; index < states.length; index += 1) {
    if (renumbered[index] === -1) continue;
    renumbered[index] = kept.length;
    kept.push(index);
  }
  if (kept.length === 0) kept.push(0);

  const sink = new NbtSink(4096);
  sink.head(NbtType.compound, 'block_states');
  sink.head(NbtType.list, 'palette');
  sink.list(NbtType.compound, kept.length);
  for (const index of kept) {
    if (palette.ranges !== null && index < palette.states.length) {
      sink.copy(
        chunk.nbt.bytes,
        palette.ranges[index * 2] as number,
        palette.ranges[index * 2 + 1] as number,
      );
    } else {
      writePaletteEntry(sink, states[index] ?? AIR, job.defaults);
    }
  }
  const bits = bitsForPalette(kept.length);
  if (bits > 0) {
    const longs = longsForBits(bits);
    const perLong = Math.floor(64 / bits);
    sink.head(NbtType.longArray, 'data');
    sink.i32(longs);
    let cell = 0;
    for (let long = 0; long < longs; long += 1) {
      let hi = 0;
      let lo = 0;
      for (let n = 0, shift = 0; n < perLong && cell < 4096; n += 1, shift += bits, cell += 1) {
        const value = Math.max(0, renumbered[after[cell] as number] ?? 0);
        if (shift >= 32) hi |= value << (shift - 32);
        else {
          lo |= value << shift;
          if (shift + bits > 32) hi |= value >>> (32 - shift);
        }
      }
      sink.i32(hi);
      sink.i32(lo);
    }
  }
  sink.u8(NbtType.end);
  return { entry: sink.finish(), written };
}

/** A block entity as a chunk holds it: the copied compound, its place, and the game's own keys. */
function writeBlockEntity(
  sink: NbtSink,
  entity: WorldBox['blockEntities'][number],
  at: { x: number; y: number; z: number },
  write: WorldWriteFacts,
): void {
  const nbt = nbtBytes(entity.nbt);
  const seen = new Set<string>();
  const drop = new Map<string, EntryRule>([
    ['x', 'drop'],
    ['y', 'drop'],
    ['z', 'drop'],
  ]);
  const root = rootPayload(nbt);
  walkCompound(nbt, root, (name) => {
    seen.add(name);
  });
  copyCompound(nbt, root, sink, drop);
  sink.intEntry('x', at.x + entity.pos[0]);
  sink.intEntry('y', at.y + entity.pos[1]);
  sink.intEntry('z', at.z + entity.pos[2]);
  for (const key of write.blockEntity.emptyCompounds) {
    if (seen.has(key)) continue;
    sink.head(NbtType.compound, key);
    sink.u8(NbtType.end);
  }
  for (const [key, value] of Object.entries(write.blockEntity.bytes)) {
    if (!seen.has(key)) sink.byteEntry(key, value);
  }
  sink.u8(NbtType.end);
}

/** A chunk's NBT with the job's blocks and block entities written, and the sections touched. */
function editChunk(job: ChunkJob): { nbt: Uint8Array; sections: number[] } {
  const { chunk, box, at, write } = job;
  const { nbt } = chunk;

  // The box's order is y first, so a section's blocks lie together.
  const edits = new Map<number, SectionEdit>();
  for (let from = 0; from < job.blocks.length; ) {
    const sectionY = (at.y + (box.blocks[(job.blocks[from] as number) * 4 + 1] as number)) >> 4;
    let to = from + 1;
    while (
      to < job.blocks.length &&
      (at.y + (box.blocks[(job.blocks[to] as number) * 4 + 1] as number)) >> 4 === sectionY
    ) {
      to += 1;
    }
    edits.set(sectionY, editSection(job, sectionY, from, to));
    from = to;
  }
  const editByStart = new Map<number, Uint8Array>();
  for (const [sectionY, edit] of edits) {
    const section = chunk.sections.get(sectionY);
    if (section !== undefined) editByStart.set(section.start, edit.entry);
  }

  // Block entities: the ones under a written block or a new block entity go; the rest stay.
  const replaced = new Set<string>();
  for (const index of job.blockEntities) {
    const pos = (box.blockEntities[index] as WorldBox['blockEntities'][number]).pos;
    replaced.add(`${at.x + pos[0]},${at.y + pos[1]},${at.z + pos[2]}`);
  }
  const keptEntities: [number, number][] = [];
  for (const entity of blockEntitiesOf(chunk)) {
    const cell = ((entity.y & 15) << 8) | ((entity.z & 15) << 4) | (entity.x & 15);
    const under =
      edits.get(entity.y >> 4)?.written[cell] === 1 ||
      replaced.has(`${entity.x},${entity.y},${entity.z}`);
    if (!under) {
      keptEntities.push([entity.start, entity.end]);
      continue;
    }
    job.covered.blockEntities.push({
      pos: [entity.x - at.x, entity.y - at.y, entity.z - at.z],
      nbt: blockEntityNbt(nbt, entity.start),
    });
  }

  const lightRules = new Map<string, EntryRule>();
  for (const key of write.removedFromEverySection) lightRules.set(key, 'drop');
  const bytesWritten = new Set<string>();
  let entitiesWritten = false;
  const writeBlockEntities = (sink: NbtSink): void => {
    entitiesWritten = true;
    sink.head(NbtType.list, write.blockEntitiesKey);
    sink.list(NbtType.compound, keptEntities.length + job.blockEntities.length);
    for (const [start, end] of keptEntities) sink.copy(nbt.bytes, start, end);
    for (const index of job.blockEntities) {
      writeBlockEntity(
        sink,
        box.blockEntities[index] as WorldBox['blockEntities'][number],
        at,
        write,
      );
    }
  };
  const rules = new Map<string, EntryRule>();
  for (const key of write.removedFromChunk) rules.set(key, 'drop');
  for (const [key, value] of Object.entries(write.chunkBytes)) {
    rules.set(key, (sink) => {
      bytesWritten.add(key);
      sink.byteEntry(key, value);
    });
  }
  rules.set(write.blockEntitiesKey, writeBlockEntities);
  rules.set('sections', (sink, type, payload, start, end) => {
    if (type !== NbtType.list || listAt(nbt, payload).item !== NbtType.compound) {
      sink.copy(nbt.bytes, start, end);
      return;
    }
    sink.head(NbtType.list, 'sections');
    sink.list(NbtType.compound, listAt(nbt, payload).count);
    walkCompoundList(nbt, payload, (item) => {
      const entry = editByStart.get(item);
      let sectionRules = lightRules;
      if (entry !== undefined) {
        sectionRules = new Map(lightRules);
        sectionRules.set('block_states', (out) => out.copy(entry));
      }
      const after = copyCompound(nbt, item, sink, sectionRules);
      sink.u8(NbtType.end);
      return after;
    });
  });

  const sink = new NbtSink(nbt.bytes.length);
  const root = rootPayload(nbt);
  sink.copy(nbt.bytes, 0, root);
  copyCompound(nbt, root, sink, rules);
  for (const [key, value] of Object.entries(write.chunkBytes)) {
    if (!bytesWritten.has(key)) sink.byteEntry(key, value);
  }
  if (!entitiesWritten) writeBlockEntities(sink);
  sink.u8(NbtType.end);
  return { nbt: sink.finish(), sections: [...edits.keys()] };
}

/**
 * A chunk with only its light taken away: the light arrays of every section dropped and the
 * facts' byte members (the light flag) set, as {@link editChunk} does to a touched chunk, so the
 * game lights it again when it loads it. Blocks, height maps and the rest are copied as they are.
 */
function relightChunk(bytes: Uint8Array, write: WorldWriteFacts): Uint8Array {
  const nbt = nbtBytes(bytes);
  const lightRules = new Map<string, EntryRule>();
  for (const key of write.removedFromEverySection) lightRules.set(key, 'drop');
  const bytesWritten = new Set<string>();
  const rules = new Map<string, EntryRule>();
  for (const [key, value] of Object.entries(write.chunkBytes)) {
    rules.set(key, (sink) => {
      bytesWritten.add(key);
      sink.byteEntry(key, value);
    });
  }
  rules.set('sections', (sink, type, payload, start, end) => {
    if (type !== NbtType.list || listAt(nbt, payload).item !== NbtType.compound) {
      sink.copy(nbt.bytes, start, end);
      return;
    }
    sink.head(NbtType.list, 'sections');
    sink.list(NbtType.compound, listAt(nbt, payload).count);
    walkCompoundList(nbt, payload, (item) => {
      const after = copyCompound(nbt, item, sink, lightRules);
      sink.u8(NbtType.end);
      return after;
    });
  });
  const sink = new NbtSink(nbt.bytes.length);
  const root = rootPayload(nbt);
  sink.copy(nbt.bytes, 0, root);
  copyCompound(nbt, root, sink, rules);
  for (const [key, value] of Object.entries(write.chunkBytes)) {
    if (!bytesWritten.has(key)) sink.byteEntry(key, value);
  }
  sink.u8(NbtType.end);
  return sink.finish();
}

/**
 * A point-of-interest chunk with the facts' byte members set in the given sections (their
 * `Valid` flag to 0), or `null` when none of them is in the chunk or all are set already. The
 * game then rebuilds those sections' records from the blocks (B1112, CQ6).
 */
function invalidatePoi(
  bytes: Uint8Array,
  sections: readonly number[],
  write: WorldWriteFacts,
): Uint8Array | null {
  const nbt = nbtBytes(bytes);
  const wanted = new Set(sections.map(String));
  let out: Uint8Array | null = null;
  walkCompound(nbt, rootPayload(nbt), (name, type, payload) => {
    if (name !== write.poiSectionsKey || type !== NbtType.compound) return;
    return walkCompound(nbt, payload, (key, keyType, keyPayload) => {
      if (keyType !== NbtType.compound || !wanted.has(key)) return;
      return walkCompound(nbt, keyPayload, (field, fieldType, fieldPayload) => {
        const value = write.poiSectionBytes[field];
        if (value === undefined || fieldType !== NbtType.byte) return;
        if (bytes[fieldPayload] === (value & 0xff)) return;
        out ??= bytes.slice();
        out[fieldPayload] = value & 0xff;
      });
    });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------
// Region files
// ---------------------------------------------------------------------------------------------

/**
 * A region file with some chunks replaced. Every other chunk's sectors are copied as they are
 * (an external chunk's stub included) and keep their time stamp; the file is laid out afresh.
 *
 * @param original - The file as it is, or `null` for a new one.
 * @param changes - The new chunks, zlib compressed, by index in the region (`z * 32 + x`).
 * @param seconds - The time stamp of the new chunks.
 * @returns The file, and the chunks too large for it, which go to their own `.mcc` files.
 */
export function rebuildRegion(
  original: Uint8Array | null,
  changes: ReadonlyMap<number, Uint8Array>,
  seconds: number,
): { bytes: Uint8Array; external: Map<number, Uint8Array> } {
  const old = original !== null && original.length >= REGION_HEADER_BYTES ? original : null;
  const oldView = old === null ? null : new DataView(old.buffer, old.byteOffset, old.byteLength);
  const external = new Map<number, Uint8Array>();
  const parts: { index: number; bytes: Uint8Array; sectors: number; stamp: number }[] = [];
  let total = REGION_HEADER_BYTES / REGION_SECTOR_BYTES;
  for (let index = 0; index < 1024; index += 1) {
    const change = changes.get(index);
    if (change !== undefined) {
      let stored: Uint8Array;
      if (5 + change.length > MAX_CHUNK_SECTORS * REGION_SECTOR_BYTES) {
        external.set(index, change);
        stored = new Uint8Array(5);
        new DataView(stored.buffer).setUint32(0, 1);
        stored[4] = ChunkCompression.zlib | EXTERNAL_CHUNK_FLAG;
      } else {
        stored = new Uint8Array(5 + change.length);
        new DataView(stored.buffer).setUint32(0, change.length + 1);
        stored[4] = ChunkCompression.zlib;
        stored.set(change, 5);
      }
      const sectors = Math.ceil(stored.length / REGION_SECTOR_BYTES);
      parts.push({ index, bytes: stored, sectors, stamp: seconds });
      total += sectors;
      continue;
    }
    if (old === null || oldView === null) continue;
    const location = oldView.getUint32(index * 4);
    const offset = (location >>> 8) * REGION_SECTOR_BYTES;
    const sectors = location & 0xff;
    if (offset < REGION_HEADER_BYTES || sectors === 0 || offset >= old.length) continue;
    const end = Math.min(old.length, offset + sectors * REGION_SECTOR_BYTES);
    const stamp = oldView.getUint32(REGION_SECTOR_BYTES + index * 4);
    parts.push({ index, bytes: old.subarray(offset, end), sectors, stamp });
    total += sectors;
  }
  const bytes = new Uint8Array(total * REGION_SECTOR_BYTES);
  const view = new DataView(bytes.buffer);
  let sector = REGION_HEADER_BYTES / REGION_SECTOR_BYTES;
  for (const part of parts) {
    view.setUint32(part.index * 4, (sector << 8) | part.sectors);
    view.setUint32(REGION_SECTOR_BYTES + part.index * 4, part.stamp);
    bytes.set(part.bytes, sector * REGION_SECTOR_BYTES);
    sector += part.sectors;
  }
  return { bytes, external };
}

/** The changes gathered for one region file. */
interface RegionEdit {
  path: string;
  original: Uint8Array | null;
  /** New chunks, compressed, by `"chunkX,chunkZ"`. */
  chunks: Map<string, Uint8Array>;
}

function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

// ---------------------------------------------------------------------------------------------
// writeWorldBox
// ---------------------------------------------------------------------------------------------

/**
 * Writes a box straight into a closed save (ADR 0145 D11, A1).
 *
 * First every chunk under the box is checked: it must be in the save, carry the target's full
 * status and data version, and reach as high and as low as the box's blocks. One that does not
 * refuses the whole write, and the answer lists each with its reason. Then the new chunks are
 * worked out in memory, `beforeWrite` is handed the covered box, and only then are files
 * changed: the point-of-interest files, the block files, the entity files, each through a
 * temporary file beside it and one rename.
 *
 * The block entities and entities of `blocks` must be in the target's own form; a box that
 * says it comes from another data version and holds any is refused. Entities get new UUIDs. An
 * entity that lies outside the box's chunks is not written.
 *
 * @param fs - The file system of the save.
 * @param worldDir - The world folder (the one that holds `level.dat`).
 * @param blocks - What to write; an air entry writes air.
 * @throws WorldBoxError when the folder is not a world or a file of it cannot be read; whatever
 *   `beforeWrite` or the file system rejects with, after the temporary files are removed.
 */
export async function writeWorldBox(
  fs: WorldFileSystem,
  worldDir: string,
  blocks: WorldBox,
  options: WriteWorldBoxOptions,
): Promise<WriteWorldBoxResult> {
  const { facts, dataVersion } = options;
  const write = facts.save.write;
  const deflate = options.deflate ?? ((data: Uint8Array) => zlibSync(data));
  const save = new SaveReader(
    (path) => fs.readFile(path),
    worldDir,
    options.dimension,
    facts.save,
    options.inflate,
  );
  await save.level(facts.save.oldestDataVersion);
  if (
    blocks.dataVersion !== undefined &&
    blocks.dataVersion !== dataVersion &&
    blocks.blockEntities.length + blocks.entities.length > 0
  ) {
    return { ok: false, reason: 'other_data_version', dataVersion: blocks.dataVersion };
  }

  const at = {
    x: Math.floor(options.at.x),
    y: Math.floor(options.at.y),
    z: Math.floor(options.at.z),
  };
  const size = blocks.size;
  const span = chunksUnder(at.x, at.z, Math.max(1, size[0]), Math.max(1, size[2]));
  const countX = span.x1 - span.x0 + 1;
  const countZ = span.z1 - span.z0 + 1;
  const chunkCount = countX * countZ;
  const slotOf = (x: number, z: number): number => {
    const cx = (x >> 4) - span.x0;
    const cz = (z >> 4) - span.z0;
    return cx < 0 || cz < 0 || cx >= countX || cz >= countZ ? -1 : cz * countX + cx;
  };

  // Sort the box's blocks, block entities and entities into the chunks they land in.
  const total = Math.floor(blocks.blocks.length / 4);
  const starts = new Int32Array(chunkCount + 1);
  const slots = new Int32Array(total);
  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;
  let outside = 0;
  for (let i = 0; i < total; i += 1) {
    const x = blocks.blocks[i * 4] as number;
    const y = blocks.blocks[i * 4 + 1] as number;
    const z = blocks.blocks[i * 4 + 2] as number;
    const inside = x >= 0 && y >= 0 && z >= 0 && x < size[0] && y < size[1] && z < size[2];
    const slot = inside ? slotOf(at.x + x, at.z + z) : -1;
    slots[i] = slot;
    if (slot === -1) {
      outside += 1;
      continue;
    }
    starts[slot + 1] = (starts[slot + 1] as number) + 1;
    lowest = Math.min(lowest, at.y + y);
    highest = Math.max(highest, at.y + y);
  }
  for (let slot = 0; slot < chunkCount; slot += 1) {
    starts[slot + 1] = (starts[slot + 1] as number) + (starts[slot] as number);
  }
  const order = new Int32Array(starts[chunkCount] as number);
  const cursor = starts.slice(0, chunkCount);
  for (let i = 0; i < total; i += 1) {
    const slot = slots[i] as number;
    if (slot === -1) continue;
    order[cursor[slot] as number] = i;
    cursor[slot] = (cursor[slot] as number) + 1;
  }
  const blockEntitiesBySlot = new Map<number, number[]>();
  blocks.blockEntities.forEach((entity, index) => {
    const slot = slotOf(at.x + entity.pos[0], at.z + entity.pos[2]);
    if (slot === -1) return;
    const list = blockEntitiesBySlot.get(slot) ?? [];
    list.push(index);
    blockEntitiesBySlot.set(slot, list);
    lowest = Math.min(lowest, at.y + entity.pos[1]);
    highest = Math.max(highest, at.y + entity.pos[1]);
  });
  const entitiesBySlot = new Map<number, number[]>();
  blocks.entities.forEach((entity, index) => {
    const slot = slotOf(Math.floor(at.x + entity.pos[0]), Math.floor(at.z + entity.pos[2]));
    if (slot === -1) return;
    const list = entitiesBySlot.get(slot) ?? [];
    list.push(index);
    entitiesBySlot.set(slot, list);
  });

  // Check every chunk under the box before anything else.
  const refused: WorldChunkRefusal[] = [];
  for (let slot = 0; slot < chunkCount; slot += 1) {
    const x = span.x0 + (slot % countX);
    const z = span.z0 + Math.floor(slot / countX);
    let reason: WorldChunkState | 'outside_height' = 'ok';
    try {
      const bytes = await save.chunk('region', x, z);
      if (bytes === null) reason = 'missing';
      else {
        const chunk = scanChunk(bytes, write.blockEntitiesKey);
        reason = chunkStateOf(chunk, facts.save, dataVersion, true);
        const range = sectionRange(chunk);
        const touched =
          (starts[slot + 1] as number) > (starts[slot] as number) || blockEntitiesBySlot.has(slot);
        if (
          reason === 'ok' &&
          touched &&
          (range === null || lowest >> 4 < range.min || highest >> 4 > range.max)
        ) {
          reason = 'outside_height';
        }
        if (reason === 'ok' && entitiesBySlot.has(slot)) {
          const entityBytes = await save.chunk('entities', x, z);
          if (entityBytes !== null) {
            const version = walking('An entity chunk', () => entityChunkDataVersion(entityBytes));
            if (version > dataVersion) reason = 'newer_version';
            else if (version < dataVersion) reason = 'old_version';
          }
        }
      }
    } catch (error) {
      if (error instanceof WorldBoxError) throw error;
      reason = chunkStateOfError(error);
    }
    if (reason !== 'ok') refused.push({ x, z, reason });
  }
  if (refused.length > 0) return { ok: false, reason: 'chunks', chunks: refused };

  // Work out every new chunk in memory.
  const states = blocks.palette.map((state) => canonicalState(state, options.defaultStates));
  const covered = {
    blocks: blocks.blocks.slice(),
    states: new CoveredStates(),
    blockEntities: [] as WorldBox['blockEntities'],
  };
  if (outside > 0) {
    // An entry outside the box's own size is not written; its covered entry reads air.
    const air = covered.states.of(AIR);
    for (let i = 0; i < total; i += 1) if (slots[i] === -1) covered.blocks[i * 4 + 3] = air;
  }
  const edits: Record<'region' | 'entities' | 'poi', Map<string, RegionEdit>> = {
    region: new Map(),
    entities: new Map(),
    poi: new Map(),
  };
  const editOf = async (
    kind: 'region' | 'entities' | 'poi',
    x: number,
    z: number,
  ): Promise<RegionEdit | null> => {
    const path = await save.regionPath(kind, x, z);
    if (path === null) return null;
    let edit = edits[kind].get(path);
    if (edit === undefined) {
      edit = { path, original: await save.read(path), chunks: new Map() };
      edits[kind].set(path, edit);
    }
    return edit;
  };
  const randomBytes = options.randomBytes ?? webCryptoRandomBytes;
  const added: number[] = [];
  const removing = new Set<string>();
  const removeEntities = options.removeEntities ?? [];
  for (let i = 0; i + 3 < removeEntities.length; i += 4) {
    removing.add(
      `${removeEntities[i]},${removeEntities[i + 1]},${removeEntities[i + 2]},${removeEntities[i + 3]}`,
    );
  }
  let chunksChanged = 0;
  for (let slot = 0; slot < chunkCount; slot += 1) {
    const x = span.x0 + (slot % countX);
    const z = span.z0 + Math.floor(slot / countX);
    const blockEntities = blockEntitiesBySlot.get(slot) ?? [];
    const from = starts[slot] as number;
    const to = starts[slot + 1] as number;
    if (to > from || blockEntities.length > 0) {
      const bytes = await save.chunk('region', x, z);
      const region = await editOf('region', x, z);
      if (bytes === null || region === null) throw new Error(`Chunk ${x}, ${z} is gone.`);
      const edited = walking('A chunk', () =>
        editChunk({
          chunk: scanChunk(bytes, write.blockEntitiesKey),
          box: blocks,
          at,
          states,
          blocks: order.subarray(from, to),
          blockEntities,
          write,
          defaults: options.defaultStates,
          covered,
        }),
      );
      region.chunks.set(`${x},${z}`, deflate(edited.nbt));
      chunksChanged += 1;
      if (edited.sections.length > 0) {
        const poiBytes = await save.chunk('poi', x, z);
        const invalid =
          poiBytes === null
            ? null
            : walking('A points-of-interest chunk', () =>
                invalidatePoi(poiBytes, edited.sections, write),
              );
        const poi = invalid === null ? null : await editOf('poi', x, z);
        if (invalid !== null && poi !== null) poi.chunks.set(`${x},${z}`, deflate(invalid));
      }
    }
    const adding = entitiesBySlot.get(slot) ?? [];
    if (adding.length === 0 && removing.size === 0) continue;
    const entityBytes = await save.chunk('entities', x, z);
    if (entityBytes === null && adding.length === 0) continue;
    const add = adding.map((index) => {
      const uuid = newEntityUuid(randomBytes);
      added.push(...uuid);
      const sink = new NbtSink(256);
      writeEntity(sink, blocks.entities[index] as WorldBox['entities'][number], at, uuid);
      return sink.finish();
    });
    const rebuilt = walking('An entity chunk', () =>
      rebuildEntityChunk(entityBytes, {
        chunkX: x,
        chunkZ: z,
        dataVersion,
        remove: (entity) => entity.uuid !== null && removing.has(entity.uuid),
        add,
        entitiesKey: write.entitiesKey,
      }),
    );
    const entityRegion = rebuilt === null ? null : await editOf('entities', x, z);
    if (rebuilt !== null && entityRegion !== null) {
      entityRegion.chunks.set(`${x},${z}`, deflate(rebuilt));
    }
  }

  // The chunks beside the box, lit again by the game (Take it back out, B1130b).
  if (options.relightBeside === true) {
    const changed = edits.region;
    const isChanged = (x: number, z: number): boolean => {
      for (const edit of changed.values()) if (edit.chunks.has(`${x},${z}`)) return true;
      return false;
    };
    for (let z = span.z0 - 1; z <= span.z1 + 1; z += 1) {
      for (let x = span.x0 - 1; x <= span.x1 + 1; x += 1) {
        if (isChanged(x, z)) continue;
        let bytes: Uint8Array | null;
        try {
          bytes = await save.chunk('region', x, z);
          if (bytes === null) continue;
          const chunk = scanChunk(bytes, write.blockEntitiesKey);
          if (chunkStateOf(chunk, facts.save, dataVersion, true) !== 'ok') continue;
        } catch (error) {
          if (error instanceof WorldBoxError) throw error;
          continue;
        }
        const region = await editOf('region', x, z);
        if (region === null) continue;
        const relit = walking('A chunk', () => relightChunk(bytes as Uint8Array, write));
        region.chunks.set(`${x},${z}`, deflate(relit));
      }
    }
  }

  const coveredBox: WorldBox = {
    size: [size[0], size[1], size[2]],
    palette: covered.states.palette,
    blocks: covered.blocks,
    blockEntities: covered.blockEntities.sort(
      (a, b) => a.pos[1] - b.pos[1] || a.pos[2] - b.pos[2] || a.pos[0] - b.pos[0],
    ),
    entities: [],
    dataVersion,
  };
  await options.beforeWrite?.(coveredBox);

  // Write: every temporary file first, then the renames, the block files between the others.
  const seconds = Math.floor((options.now ?? Date.now)() / 1000);
  const pending: { temporary: string; path: string }[] = [];
  const files: string[] = [];
  try {
    for (const kind of ['poi', 'region', 'entities'] as const) {
      for (const edit of edits[kind].values()) {
        if (edit.chunks.size === 0) continue;
        const changes = new Map<number, Uint8Array>();
        const coordinates = new Map<number, [number, number]>();
        for (const [key, bytes] of edit.chunks) {
          const [x, z] = key.split(',').map(Number) as [number, number];
          const index = ((z & 31) << 5) | (x & 31);
          changes.set(index, bytes);
          coordinates.set(index, [x, z]);
        }
        const rebuilt = rebuildRegion(edit.original, changes, seconds);
        const folder = folderOf(edit.path);
        if (edit.original === null) await fs.mkdirp(folder);
        for (const [index, bytes] of rebuilt.external) {
          const [x, z] = coordinates.get(index) as [number, number];
          const path = `${folder}/${externalChunkFileName(x, z)}`;
          await fs.writeFile(`${path}${TEMPORARY_SUFFIX}`, bytes);
          pending.push({ temporary: `${path}${TEMPORARY_SUFFIX}`, path });
        }
        await fs.writeFile(`${edit.path}${TEMPORARY_SUFFIX}`, rebuilt.bytes);
        pending.push({ temporary: `${edit.path}${TEMPORARY_SUFFIX}`, path: edit.path });
      }
    }
    while (pending.length > 0) {
      const next = pending[0] as { temporary: string; path: string };
      await fs.rename(next.temporary, next.path);
      files.push(next.path);
      pending.shift();
    }
  } catch (error) {
    for (const left of pending) await fs.remove(left.temporary).catch(() => undefined);
    throw error;
  }
  return {
    ok: true,
    covered: coveredBox,
    chunks: chunksChanged,
    addedEntities: Int32Array.from(added),
    files,
  };
}
