/**
 * What a Bedrock world holds, counted in one pass over its database (ADR 0146 A6, A7): finished
 * chunks, blocks by name with the second layer apart, biomes by numeric id, block entities by
 * `id`, entities by `identifier` from both storages, players and maps by key, a dimension at a
 * time. Memory stays at the counts, one open chunk and one small entry an actor.
 *
 * The counting rules:
 * - a chunk is one with a version record; one whose finalized-state record is below the facts'
 *   "done" is counted apart as unfinished;
 * - a block is counted from the first layer; the second layer (the water in a waterlogged
 *   block) is counted apart and its air is not counted at all;
 * - a sub-chunk outside the dimension's height is ignored and counted as ignored; a sub-chunk
 *   that is not stored is not counted (it is air: the caller works air out from the chunk
 *   count when it needs it);
 * - a sub-chunk in a layout this reader does not know is counted as unread, not refused, since
 *   a world keeps chunks the game has not opened for years; network runtime ids are refused;
 * - with `positions`, blocks, biomes and block entities are counted for those chunks only;
 *   chunks, entities, players and maps always cover the whole world.
 *
 * @packageDocumentation
 */

import {
  type BedrockChunkPosition,
  readBedrockBiomeSections,
  readBedrockColumnBiomes,
  readBedrockSubChunkLayers,
  tallyBedrockIndices,
} from './chunk';
import {
  BedrockReadError,
  type BedrockResult,
  type BedrockStopSignal,
  bedrockAttempt,
  checkStop,
} from './errors';
import {
  BEDROCK_KEY_FAMILY,
  type BedrockDimensionFacts,
  type BedrockLayoutFacts,
  bedrockSubChunkShift,
  classifyBedrockKey,
} from './keys';
import type { LevelDb } from './leveldb';
import { nbtString, readNbt, readNbtSequence } from './nbt';

/** What one dimension of a Bedrock world holds. */
export interface BedrockDimensionCounts {
  /** The dimension's number in the keys. */
  dimension: number;
  /** Chunks with a version record that the game had finished (or that say nothing about it). */
  chunks: number;
  /** Chunks whose finalized-state record is below the facts' "done". */
  unfinishedChunks: number;
  /** Sub-chunks stored inside the dimension's height and counted. */
  subChunks: number;
  /** Sub-chunks stored outside the dimension's height: never counted. */
  ignoredSubChunks: number;
  /** Sub-chunks in a layout this reader does not know: their blocks are not in the counts. */
  unreadSubChunks: number;
  /** First-layer blocks by name, air included where a sub-chunk is stored. */
  blocks: Record<string, number>;
  /** Second-layer blocks by name (the water in a waterlogged block); its air is left out. */
  secondLayer: Record<string, number>;
  /** Block positions by numeric biome id, from chunks with a biome section a sub-chunk. */
  biomeBlocks: Record<string, number>;
  /** Columns by numeric biome id, from chunks with the older store of one biome a column. */
  biomeColumns: Record<string, number>;
  /** Block entities by their `id`. */
  blockEntities: Record<string, number>;
  /** Entities by their `identifier`, from the older record and from the chunks' digests. */
  entities: Record<string, number>;
  /** Chunks by format version. */
  chunkVersions: Record<string, number>;
}

/** What {@link countBedrockWorld} answers. */
export interface BedrockWorldCounts {
  /** One entry a dimension of the facts, in the facts' order. */
  dimensions: BedrockDimensionCounts[];
  players: {
    /** The single-player world's own player: 0 or 1. */
    local: number;
    /** The data of players who joined. */
    others: number;
    /** Account pointer keys: not players of their own. */
    accounts: number;
  };
  maps: number;
  /** Actors no chunk's digest lists, by `identifier`. */
  entitiesOutsideChunks: Record<string, number>;
  /** Ids a digest lists that have no actor record. */
  digestIdsWithoutActor: number;
  keys: {
    total: number;
    chunkRecords: number;
    actors: number;
    /** Text keys by family. */
    text: Record<string, number>;
    /** Keys the classifier could not place: counted, never decoded. */
    unknown: number;
  };
  /** Chunk records that could not be decoded and were left out of the counts. */
  brokenRecords: number;
  /**
   * With `positions`: how many of them are finished chunks of this world, the ones blocks,
   * biomes and block entities were counted over. `null` when every chunk was counted.
   */
  sampledChunks: number | null;
}

/** Options of {@link countBedrockWorld}. */
export interface CountBedrockWorldOptions {
  /** Count blocks, biomes and block entities over these chunks only (the sample of a large world). */
  positions?: readonly BedrockChunkPosition[];
  /** Leave the contents of unfinished chunks out of the counts. */
  skipUnfinished?: boolean;
  /** Called now and then with how far the pass is. */
  onProgress?: (progress: { keys: number; chunks: number }) => void;
  signal?: BedrockStopSignal;
}

type Tally = Map<string, number>;

function bump(tally: Tally, key: string, by = 1): void {
  tally.set(key, (tally.get(key) ?? 0) + by);
}

function sorted(tally: Tally): Record<string, number> {
  return Object.fromEntries([...tally].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

class DimensionTally {
  chunks = 0;
  unfinishedChunks = 0;
  subChunks = 0;
  ignoredSubChunks = 0;
  unreadSubChunks = 0;
  readonly blocks: Tally = new Map();
  readonly secondLayer: Tally = new Map();
  readonly biomeBlocks: Tally = new Map();
  readonly biomeColumns: Tally = new Map();
  readonly blockEntities: Tally = new Map();
  readonly entities: Tally = new Map();
  readonly chunkVersions: Tally = new Map();
  readonly facts: BedrockDimensionFacts;
  constructor(facts: BedrockDimensionFacts) {
    this.facts = facts;
  }
}

/** The chunk whose records the pass is in: tallied here, added to the dimension when it ends. */
interface OpenChunk {
  x: number;
  z: number;
  dimension: DimensionTally;
  /** Whether blocks, biomes and block entities of this chunk are counted. */
  sampled: boolean;
  version: number | null;
  legacyVersion: number | null;
  finalizedState: number | null;
  subChunks: { keyIndex: number; first: Tally; second: Tally }[];
  unreadSubChunks: number;
  biomeBlocks: Tally;
  biomeColumns: Tally;
  blockEntities: Tally;
  entities: Tally;
}

function positionKey(dimension: number, x: number, z: number): string {
  return `${dimension}/${x}/${z}`;
}

function latin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i] as number);
  return out;
}

async function count(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  options: CountBedrockWorldOptions,
): Promise<BedrockWorldCounts> {
  const { chunkTags, air } = facts;
  const dimensions = new Map<number, DimensionTally>();
  for (const dimension of facts.dimensions) {
    dimensions.set(dimension.id, new DimensionTally(dimension));
  }
  const sample =
    options.positions === undefined
      ? null
      : new Set(options.positions.map((pos) => positionKey(pos.dimension, pos.x, pos.z)));
  const text: Tally = new Map();
  const outside: Tally = new Map();
  // Actor records come before the digests in key order: each waits here for its chunk.
  const actors = new Map<string, number>();
  const identifiers: string[] = [];
  const identifierSlots = new Map<string, number>();
  let total = 0;
  let chunkRecords = 0;
  let actorRecords = 0;
  let unknown = 0;
  let broken = 0;
  let digestIdsWithoutActor = 0;
  let sampledChunks = 0;
  let chunksSeen = 0;
  let open: OpenChunk | undefined;

  const close = (): void => {
    const chunk = open;
    open = undefined;
    if (chunk === undefined) return;
    const into = chunk.dimension;
    const version = chunk.version ?? chunk.legacyVersion;
    // Records without a version record are not a chunk the game would load.
    if (version === null) return;
    const finished = chunk.finalizedState === null || chunk.finalizedState >= facts.finalizedDone;
    if (finished) into.chunks += 1;
    else into.unfinishedChunks += 1;
    chunksSeen += 1;
    bump(into.chunkVersions, String(version));
    if (!finished && options.skipUnfinished === true) return;
    for (const [identifier, n] of chunk.entities) bump(into.entities, identifier, n);
    if (!chunk.sampled) return;
    if (finished && sample !== null) sampledChunks += 1;
    let highest: number | null = null;
    for (const sub of chunk.subChunks) {
      if (highest === null || sub.keyIndex > highest) highest = sub.keyIndex;
    }
    const shift = bedrockSubChunkShift(facts, into.facts, version, highest);
    const top = into.facts.minSubChunk + into.facts.subChunks;
    for (const sub of chunk.subChunks) {
      const real = sub.keyIndex - shift;
      if (real < into.facts.minSubChunk || real >= top) {
        into.ignoredSubChunks += 1;
        continue;
      }
      into.subChunks += 1;
      for (const [name, n] of sub.first) bump(into.blocks, name, n);
      for (const [name, n] of sub.second) bump(into.secondLayer, name, n);
    }
    into.unreadSubChunks += chunk.unreadSubChunks;
    for (const [id, n] of chunk.biomeBlocks) bump(into.biomeBlocks, id, n);
    for (const [id, n] of chunk.biomeColumns) bump(into.biomeColumns, id, n);
    for (const [id, n] of chunk.blockEntities) bump(into.blockEntities, id, n);
  };

  const subChunk = (chunk: OpenChunk, keyIndex: number, value: Uint8Array): void => {
    const raw = readBedrockSubChunkLayers(value, facts);
    const first: Tally = new Map();
    const second: Tally = new Map();
    raw.layers.forEach((layer, at) => {
      const counts = new Uint32Array(layer.palette.length);
      tallyBedrockIndices(value, layer.wordsAt, layer.bits, counts);
      layer.palette.forEach((entry, index) => {
        const n = counts[index] as number;
        if (n === 0) return;
        const name = nbtString(entry, 'name') ?? '';
        if (at === 0) bump(first, name, n);
        else if (name !== air) bump(second, name, n);
      });
    });
    chunk.subChunks.push({ keyIndex, first, second });
  };

  const biomeSections = (chunk: OpenChunk, value: Uint8Array): void => {
    const sections = readBedrockBiomeSections(value, chunk.dimension.facts.subChunks);
    let below: Tally = new Map();
    for (const section of sections) {
      if (section !== 'same') {
        below = new Map();
        const counts = new Uint32Array(section.palette.length);
        tallyBedrockIndices(value, section.wordsAt, section.bits, counts);
        section.palette.forEach((id, index) => {
          const n = counts[index] as number;
          if (n !== 0) bump(below, String(id), n);
        });
      }
      for (const [id, n] of below) bump(chunk.biomeBlocks, id, n);
    }
  };

  for await (const [key, value] of db.entries(options.signal)) {
    total += 1;
    if (total % 2048 === 0) {
      checkStop(options.signal);
      options.onProgress?.({ keys: total, chunks: chunksSeen });
    }
    const parsed = classifyBedrockKey(key, facts);
    if (parsed.kind === 'text') {
      bump(text, parsed.family);
      continue;
    }
    if (parsed.kind === 'unknown') {
      unknown += 1;
      continue;
    }
    if (parsed.kind === 'actor') {
      actorRecords += 1;
      let identifier = '';
      try {
        identifier = nbtString(readNbt(value).root, 'identifier') ?? '';
      } catch {
        broken += 1;
        continue;
      }
      let slot = identifierSlots.get(identifier);
      if (slot === undefined) {
        slot = identifiers.length;
        identifiers.push(identifier);
        identifierSlots.set(identifier, slot);
      }
      actors.set(latin1(parsed.id), slot);
      continue;
    }
    if (parsed.kind === 'digest') {
      const into = dimensions.get(parsed.dimension);
      for (let at = 0; at + 8 <= value.length; at += 8) {
        const id = latin1(value.subarray(at, at + 8));
        const slot = actors.get(id);
        if (slot === undefined) {
          digestIdsWithoutActor += 1;
          continue;
        }
        actors.delete(id);
        if (into !== undefined) bump(into.entities, identifiers[slot] as string);
      }
      continue;
    }
    chunkRecords += 1;
    if (
      open === undefined ||
      open.x !== parsed.x ||
      open.z !== parsed.z ||
      open.dimension.facts.id !== parsed.dimension
    ) {
      close();
      const dimension = dimensions.get(parsed.dimension);
      if (dimension === undefined) continue;
      open = {
        x: parsed.x,
        z: parsed.z,
        dimension,
        sampled: sample === null || sample.has(positionKey(parsed.dimension, parsed.x, parsed.z)),
        version: null,
        legacyVersion: null,
        finalizedState: null,
        subChunks: [],
        unreadSubChunks: 0,
        biomeBlocks: new Map(),
        biomeColumns: new Map(),
        blockEntities: new Map(),
        entities: new Map(),
      };
    }
    const chunk = open;
    const { tag } = parsed;
    try {
      if (tag === chunkTags.version) chunk.version = value[0] ?? null;
      else if (tag === chunkTags.legacyVersion) chunk.legacyVersion = value[0] ?? null;
      else if (tag === chunkTags.finalizedState) {
        if (value.length >= 4) {
          chunk.finalizedState = new DataView(
            value.buffer,
            value.byteOffset,
            value.byteLength,
          ).getInt32(0, true);
        }
      } else if (tag === chunkTags.entity) {
        for (const entity of readNbtSequence(value)) {
          bump(chunk.entities, nbtString(entity, 'identifier') ?? '');
        }
      } else if (!chunk.sampled) {
        // Outside the sample: its blocks, biomes and block entities are not read.
      } else if (tag === chunkTags.subChunk) {
        subChunk(chunk, parsed.subChunk ?? 0, value);
      } else if (tag === chunkTags.data3d) biomeSections(chunk, value);
      else if (tag === chunkTags.data2d) {
        for (const id of readBedrockColumnBiomes(value)) bump(chunk.biomeColumns, String(id));
      } else if (tag === chunkTags.blockEntity) {
        for (const blockEntity of readNbtSequence(value)) {
          bump(chunk.blockEntities, nbtString(blockEntity, 'id') ?? '');
        }
      }
    } catch (thrown) {
      if (!(thrown instanceof BedrockReadError)) throw thrown;
      if (thrown.code === 'sub-chunk-version') chunk.unreadSubChunks += 1;
      else if (thrown.code === 'bad-chunk' || thrown.code === 'bad-nbt') broken += 1;
      else throw thrown;
    }
  }
  close();
  for (const slot of actors.values()) bump(outside, identifiers[slot] as string);
  options.onProgress?.({ keys: total, chunks: chunksSeen });

  return {
    dimensions: facts.dimensions.map((dimension) => {
      const tally = dimensions.get(dimension.id) as DimensionTally;
      return {
        dimension: dimension.id,
        chunks: tally.chunks,
        unfinishedChunks: tally.unfinishedChunks,
        subChunks: tally.subChunks,
        ignoredSubChunks: tally.ignoredSubChunks,
        unreadSubChunks: tally.unreadSubChunks,
        blocks: sorted(tally.blocks),
        secondLayer: sorted(tally.secondLayer),
        biomeBlocks: sorted(tally.biomeBlocks),
        biomeColumns: sorted(tally.biomeColumns),
        blockEntities: sorted(tally.blockEntities),
        entities: sorted(tally.entities),
        chunkVersions: sorted(tally.chunkVersions),
      };
    }),
    players: {
      local: text.get(BEDROCK_KEY_FAMILY.localPlayer) ?? 0,
      others: text.get(BEDROCK_KEY_FAMILY.player) ?? 0,
      accounts: text.get(BEDROCK_KEY_FAMILY.account) ?? 0,
    },
    maps: text.get(BEDROCK_KEY_FAMILY.map) ?? 0,
    entitiesOutsideChunks: sorted(outside),
    digestIdsWithoutActor,
    keys: { total, chunkRecords, actors: actorRecords, text: sorted(text), unknown },
    brokenRecords: broken,
    sampledChunks: sample === null ? null : sampledChunks,
  };
}

/**
 * Counts what a Bedrock world holds in one pass over its database.
 *
 * @returns The counts, or why the database cannot be read (`cancelled` when the signal fired).
 *   Never throws.
 */
export function countBedrockWorld(
  db: LevelDb,
  facts: BedrockLayoutFacts,
  options: CountBedrockWorldOptions = {},
): Promise<BedrockResult<BedrockWorldCounts>> {
  return bedrockAttempt(() => count(db, facts, options));
}
