/**
 * What a world holds, in one shape for both editions (ADR 0146 D6, A6): the counts a
 * conversion's report compares. A Java world is counted by `count-java.ts`; a Bedrock world by
 * `bedrock/count.ts` and turned into this shape here, through the tables of the target's
 * conversion facts. Nothing here names a version: tables and limits are arguments.
 *
 * @packageDocumentation
 */

import type { BedrockWorldCounts } from '../bedrock/count';
import type { WorldEdition } from './mapping';

/** Air, the one name every kind of air is counted under. */
export const COUNT_AIR = 'minecraft:air';

/** A chunk's place: its dimension's namespaced id and its chunk coordinates. */
export interface ChunkPosition {
  dimension: string;
  x: number;
  z: number;
}

/** What one dimension of a world holds. */
export interface DimensionCounts {
  /** The dimension's namespaced id. */
  dimension: string;
  /** Finished chunks, over the whole world: the ones a conversion carries. */
  chunks: number;
  /** Chunks the converter leaves out (a Java status of the facts' list; a Bedrock chunk not done). */
  unfinishedChunks: number;
  /** Finished chunks whose blocks could not be read (damage, an older layout): not compared. */
  unreadChunks: number;
  /** The finished chunks the blocks, biomes and block entities below were counted over. */
  comparedChunks: number;
  /** Blocks by Java name; every kind of air under {@link COUNT_AIR}. */
  blocks: Record<string, number>;
  /**
   * For a Bedrock world: the blocks counted under a Java name that Bedrock calls something
   * else, by Java name and then Bedrock name. Empty for a Java world.
   */
  bedrockNames: Record<string, Record<string, number>>;
  /** A Bedrock world's second layer (the water in a waterlogged block), counted apart. */
  secondLayer: Record<string, number>;
  /** Block positions by biome. A cell of 4 by 4 by 4 counts 64; a column its whole height. */
  biomes: Record<string, number>;
  /** Block entities by the edition's own id. */
  blockEntities: Record<string, number>;
  /** Entities by the edition's own id, passengers included, over the whole world. */
  entities: Record<string, number>;
  /** Structure starts the chunks know of (Java only). */
  structureStarts: number;
}

/** What a world holds. */
export interface WorldCounts {
  edition: WorldEdition;
  /** The dimensions, in the order they were asked for. */
  dimensions: DimensionCounts[];
  /** Players: files in a Java world; the local player and those who joined in a Bedrock one. */
  players: number;
  /** Maps: files or keys. */
  maps: number;
  /** Entities outside every chunk (a Bedrock world's actors no chunk lists). */
  otherEntities: Record<string, number>;
  /** What the world has of the things a conversion never carries. */
  has: { datapacks: boolean; scoreboard: boolean; structureStarts: boolean };
  /**
   * When blocks, biomes and block entities were counted over a sample: how many finished
   * chunks that was, of how many. `null` when every finished chunk was counted.
   */
  sampled: { chunks: number; of: number } | null;
}

/** An empty dimension. */
export function emptyDimensionCounts(dimension: string): DimensionCounts {
  return {
    dimension,
    chunks: 0,
    unfinishedChunks: 0,
    unreadChunks: 0,
    comparedChunks: 0,
    blocks: {},
    bedrockNames: {},
    secondLayer: {},
    biomes: {},
    blockEntities: {},
    entities: {},
    structureStarts: 0,
  };
}

/** A tally as a record sorted by key. */
export function sortedCounts(tally: Iterable<[string, number]>): Record<string, number> {
  return Object.fromEntries([...tally].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * The chunk positions a large world is compared over (A6): `size` of them, taken from the
 * sorted list by a fixed step, so the same world always gives the same sample. The whole list,
 * sorted, when it has no more than `size`.
 */
export function sampleChunkPositions(
  positions: readonly ChunkPosition[],
  size: number,
): ChunkPosition[] {
  const sorted = [...positions].sort(
    (a, b) =>
      (a.dimension < b.dimension ? -1 : a.dimension > b.dimension ? 1 : 0) ||
      a.x - b.x ||
      a.z - b.z,
  );
  if (size <= 0 || sorted.length <= size) return sorted;
  const picked: ChunkPosition[] = [];
  for (let i = 0; i < size; i += 1) {
    picked.push(sorted[Math.floor((i * sorted.length) / size)] as ChunkPosition);
  }
  return picked;
}

// ---------------------------------------------------------------------------------------------
// Block names between the editions
// ---------------------------------------------------------------------------------------------

/** Which block names of one edition stand for which of the other, from the measured tables. */
export interface BlockNameTable {
  /** A Bedrock block name to the one Java name it is counted under, where the two differ. */
  toJava: Readonly<Record<string, string>>;
  /** A Java block name to the Bedrock names its states become, sorted. */
  toBedrock: Readonly<Record<string, readonly string[]>>;
}

/** A table that knows no names: every block keeps its name. */
export const NO_BLOCK_NAMES: BlockNameTable = { toJava: {}, toBedrock: {} };

function nameOf(state: string): string {
  const bracket = state.indexOf('[');
  return bracket === -1 ? state : state.slice(0, bracket);
}

/**
 * The name table of a target's measured block tables (the facts' `bedrock.loadBlockTables()`).
 * A Bedrock name is counted under a Java name when every state of it came back as that one
 * Java block; a Bedrock name whose states came back as several Java blocks keeps its own name
 * (the report then says which block became which from `toBedrock`).
 */
export function blockNameTable(tables: {
  toBedrock: Readonly<Record<string, { name: string }>>;
  toJava: Readonly<Record<string, string>>;
}): BlockNameTable {
  const java = new Map<string, Set<string>>();
  for (const [key, state] of Object.entries(tables.toJava)) {
    const name = nameOf(key);
    let names = java.get(name);
    if (names === undefined) {
      names = new Set();
      java.set(name, names);
    }
    names.add(nameOf(state));
  }
  const toJava: Record<string, string> = {};
  for (const [name, names] of [...java].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [only] = names;
    if (names.size === 1 && only !== undefined && only !== name) toJava[name] = only;
  }
  const bedrock = new Map<string, Set<string>>();
  for (const [state, to] of Object.entries(tables.toBedrock)) {
    const name = nameOf(state);
    let names = bedrock.get(name);
    if (names === undefined) {
      names = new Set();
      bedrock.set(name, names);
    }
    names.add(to.name);
  }
  const toBedrock: Record<string, string[]> = {};
  for (const [name, names] of [...bedrock].sort(([a], [b]) => (a < b ? -1 : 1))) {
    toBedrock[name] = [...names].sort();
  }
  return { toJava, toBedrock };
}

// ---------------------------------------------------------------------------------------------
// A Bedrock world's counts in the shared shape
// ---------------------------------------------------------------------------------------------

/** What {@link bedrockWorldCounts} needs of the facts' `bedrock` and `leftOut`. */
export interface BedrockCountTables {
  /** The Overworld's id; the Bedrock dimension no entry of `dimensions` names. */
  overworld: string;
  /** The other dimensions' numbers by namespaced id (the facts' `bedrock.dimensions`). */
  dimensions: Readonly<Record<string, number>>;
  /** How many sub-chunks a column has, by dimension id (the facts' `bedrock.sections`). */
  sections: Readonly<Record<string, { count: number }>>;
  /** The Bedrock biome number of each Java biome (the facts' `bedrock.biomeIds`). */
  biomeIds: Readonly<Record<string, number>>;
  /** The block names; {@link NO_BLOCK_NAMES} until the tables are measured. */
  names?: BlockNameTable;
  /** The Java blocks counted as air (the facts' `leftOut.countedAsAir`). */
  countedAsAir?: readonly string[];
}

function add(tally: Map<string, number>, key: string, by: number): void {
  tally.set(key, (tally.get(key) ?? 0) + by);
}

/**
 * A Bedrock world's counts (`countBedrockWorld`) in the shared shape: dimensions by their Java
 * id, blocks under their Java names where the table has one, biomes by Java id (a number no
 * Java biome has stays as `bedrock:biome_<number>`), a column's biome counted over the
 * dimension's whole height.
 *
 * @param has - What the caller knows of the things never carried; a Bedrock world's keys do
 *   not say.
 */
export function bedrockWorldCounts(
  counts: BedrockWorldCounts,
  tables: BedrockCountTables,
  has: Partial<WorldCounts['has']> = {},
): WorldCounts {
  const names = tables.names ?? NO_BLOCK_NAMES;
  const air = new Set([COUNT_AIR, ...(tables.countedAsAir ?? [])]);
  const dimensionIds = new Map<number, string>([[0, tables.overworld]]);
  for (const [id, number] of Object.entries(tables.dimensions)) dimensionIds.set(number, id);
  const biomeNames = new Map<string, string>();
  for (const [id, number] of Object.entries(tables.biomeIds)) biomeNames.set(String(number), id);
  const biome = (number: string): string => biomeNames.get(number) ?? `bedrock:biome_${number}`;

  let compared = 0;
  let finished = 0;
  const dimensions = counts.dimensions.map((from) => {
    const id = dimensionIds.get(from.dimension) ?? `bedrock:dimension_${from.dimension}`;
    const out = emptyDimensionCounts(id);
    out.chunks = from.chunks;
    out.unfinishedChunks = from.unfinishedChunks;
    out.comparedChunks = from.chunks;
    finished += from.chunks;
    const blocks = new Map<string, number>();
    for (const [name, n] of Object.entries(from.blocks)) {
      const java = names.toJava[name] ?? name;
      const counted = air.has(java) ? COUNT_AIR : java;
      add(blocks, counted, n);
      if (counted !== name && counted !== COUNT_AIR) {
        const under = out.bedrockNames[counted] ?? {};
        out.bedrockNames[counted] = under;
        under[name] = (under[name] ?? 0) + n;
      }
    }
    out.blocks = sortedCounts(blocks);
    out.bedrockNames = Object.fromEntries(
      Object.entries(out.bedrockNames).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
    out.secondLayer = { ...from.secondLayer };
    const biomes = new Map<string, number>();
    for (const [number, n] of Object.entries(from.biomeBlocks)) add(biomes, biome(number), n);
    const height = (tables.sections[id]?.count ?? 0) * 16;
    for (const [number, n] of Object.entries(from.biomeColumns)) {
      add(biomes, biome(number), n * height);
    }
    out.biomes = sortedCounts(biomes);
    out.blockEntities = { ...from.blockEntities };
    out.entities = { ...from.entities };
    return out;
  });
  if (counts.sampledChunks !== null) {
    // The reader says how many chunks of the sample it found, not which dimension each was in.
    compared = counts.sampledChunks;
    for (const dimension of dimensions) dimension.comparedChunks = 0;
    const [first] = dimensions;
    if (first !== undefined && dimensions.length === 1) first.comparedChunks = compared;
  }
  return {
    edition: 'bedrock',
    dimensions,
    players: counts.players.local + counts.players.others,
    maps: counts.maps,
    otherEntities: { ...counts.entitiesOutsideChunks },
    has: { datapacks: false, scoreboard: false, structureStarts: false, ...has },
    sampled: counts.sampledChunks === null ? null : { chunks: compared, of: finished },
  };
}
