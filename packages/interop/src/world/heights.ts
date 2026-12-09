/**
 * The top-down map of a save (ADR 0145 D4, D11): {@link readWorldHeights} gives the highest
 * block and its height for every column around a spot, from the chunks' height maps, and says
 * what each chunk is, so the map can mark land that is not made, not finished or last saved by
 * another version (the chunks a straight write refuses, ADR 0145 A1).
 *
 * @packageDocumentation
 */

import { blockIdOf, type WorldFileReader } from './area';
import {
  chunkStateOf,
  chunkStateOfError,
  type DefaultStates,
  readPalette,
  SaveReader,
  type ScannedChunk,
  type ScannedSection,
  scanChunk,
  sectionRange,
  unpackSection,
  WorldBoxError,
  type WorldChunkState,
  type WorldFacts,
  walking,
} from './box';
import { AIR_IDS, bitsForPalette } from './chunk';
import { NbtType, walkCompound } from './nbt-bytes';
import type { Inflate } from './region';

/** The height of a column that has no block, or whose chunk gave none. */
export const WORLD_HEIGHT_NONE = -32768;

/**
 * The height map the top-down map reads: the highest block that is not air. A name of the save
 * format, like `Heightmaps` itself; it is read only when the target's save facts list it.
 */
const SURFACE_HEIGHTMAP = 'WORLD_SURFACE';

/** The largest radius a map is read for, in blocks. */
export const WORLD_HEIGHTS_MAX_RADIUS = 256;

/** Options of {@link readWorldHeights}. */
export interface ReadWorldHeightsOptions {
  /** The dimension's id. */
  dimension: string;
  /** The block the map is centred on. */
  centre: { x: number; z: number };
  /** How far the map reaches from the centre, in blocks (at most {@link WORLD_HEIGHTS_MAX_RADIUS}). */
  radius: number;
  /** The target's building facts (`BuildingFacts` of the plugin API fits; only `save` is read). */
  facts: WorldFacts;
  /** The target's data version (`target.dataVersion`), for each chunk's state. */
  dataVersion: number;
  /** The target's default block states; without them a 26.x bare name reads as the bare id. */
  defaultStates?: DefaultStates;
  /** Decompression; defaults to `fflate`. */
  inflate?: Inflate;
}

/** The top-down map of whole chunks around a spot. */
export interface WorldHeights {
  /** The world X and Z of column (0, 0), a chunk's corner. */
  origin: { x: number; z: number };
  /** Columns along X and Z, sixteen a chunk. */
  size: { x: number; z: number };
  /** The Y of each column's highest block, indexed `z * size.x + x`; {@link WORLD_HEIGHT_NONE} where there is none. */
  heights: Int16Array;
  /** The states of the highest blocks; `palette[0]` is `minecraft:air`, a column without one. */
  palette: string[];
  /** The palette index of each column's highest block, indexed as `heights`. */
  top: Uint16Array;
  /** The chunks of the map: the first one's chunk coordinates, how many along X and Z, and each one's state, indexed `z * countX + x`. */
  chunks: { x: number; z: number; countX: number; countZ: number; states: WorldChunkState[] };
}

/** A chunk's sections, read as they are asked for. */
class ChunkColumns {
  private readonly palettes = new Map<number, { states: string[]; air: boolean[] }>();
  private readonly unpacked = new Map<number, Uint16Array>();
  private readonly chunk: ScannedChunk;
  private readonly defaults: DefaultStates | undefined;
  constructor(chunk: ScannedChunk, defaults: DefaultStates | undefined) {
    this.chunk = chunk;
    this.defaults = defaults;
  }

  private palette(section: ScannedSection): { states: string[]; air: boolean[] } {
    let palette = this.palettes.get(section.y);
    if (palette === undefined) {
      const { states } = readPalette(this.chunk.nbt, section.palette, this.defaults);
      palette = { states, air: states.map((state) => AIR_IDS.has(blockIdOf(state))) };
      this.palettes.set(section.y, palette);
    }
    return palette;
  }

  /** The state at chunk-local `x`, `z` and world `y`, or `null` for air and outside the chunk. */
  stateAt(x: number, y: number, z: number): string | null {
    const section = this.chunk.sections.get(y >> 4);
    if (section === undefined) return null;
    const palette = this.palette(section);
    if (palette.states.length === 0) return null;
    let index = 0;
    if (bitsForPalette(palette.states.length) > 0) {
      let unpacked = this.unpacked.get(section.y);
      if (unpacked === undefined) {
        unpacked = new Uint16Array(4096);
        unpackSection(this.chunk.nbt, section.data, palette.states.length, unpacked);
        this.unpacked.set(section.y, unpacked);
      }
      index = unpacked[((y & 15) << 8) | (z << 4) | x] as number;
    }
    return palette.air[index] === false ? (palette.states[index] as string) : null;
  }
}

/**
 * A chunk's height map by name as 256 heights above the chunk's lowest block (0: no block), or
 * `null` when the chunk saved none under that name or its length does not fit the chunk.
 */
function heightmapOf(chunk: ScannedChunk, name: string, height: number): Uint16Array | null {
  if (chunk.heightmaps === -1) return null;
  const { nbt } = chunk;
  let data = -1;
  walkCompound(nbt, chunk.heightmaps, (key, type, payload) => {
    if (key === name && type === NbtType.longArray) data = payload;
  });
  if (data === -1) return null;
  const bits = Math.max(1, Math.ceil(Math.log2(height + 1)));
  const perLong = Math.floor(64 / bits);
  const longs = nbt.view.getInt32(data);
  if (longs !== Math.ceil(256 / perLong) || data + 4 + longs * 8 > nbt.bytes.length) return null;
  const mask = 2 ** bits - 1;
  const out = new Uint16Array(256);
  let i = 0;
  for (let long = 0, at = data + 4; long < longs; long += 1, at += 8) {
    const hi = nbt.view.getInt32(at);
    const lo = nbt.view.getInt32(at + 4);
    for (let shift = 0, n = 0; n < perLong && i < 256; n += 1, shift += bits, i += 1) {
      let value: number;
      if (shift >= 32) value = hi >>> (shift - 32);
      else if (shift + bits <= 32) value = lo >>> shift;
      else value = (lo >>> shift) | (hi << (32 - shift));
      out[i] = value & mask;
    }
  }
  return out;
}

/**
 * Reads the top-down map around a spot (ADR 0145 D4): for every column of the chunks within
 * `radius` blocks of `centre`, the height of the highest block and that block, from the chunk's
 * surface height map; and each chunk's state. A finished chunk without a height map (one MSM
 * wrote into and the game has not opened since) is read from its blocks instead. Chunks that
 * are missing, not finished, newer than the target or unreadable give no heights; a chunk last
 * saved by an older version gives them when its layout can be read.
 *
 * @param readFile - Reads one whole file of the save; `null` when it does not exist.
 * @param worldDir - The world folder (the one that holds `level.dat`).
 * @throws WorldBoxError when the folder is not a world, the world was last saved before the
 *   oldest data version read, or a file exists but cannot be read.
 */
export async function readWorldHeights(
  readFile: WorldFileReader,
  worldDir: string,
  options: ReadWorldHeightsOptions,
): Promise<WorldHeights> {
  const { facts, dataVersion } = options;
  const save = new SaveReader(readFile, worldDir, options.dimension, facts.save, options.inflate);
  await save.level(facts.save.oldestDataVersion);
  const radius = Math.max(0, Math.min(WORLD_HEIGHTS_MAX_RADIUS, Math.floor(options.radius)));
  const centreX = Math.floor(options.centre.x);
  const centreZ = Math.floor(options.centre.z);
  const chunkX = (centreX - radius) >> 4;
  const chunkZ = (centreZ - radius) >> 4;
  const countX = ((centreX + radius) >> 4) - chunkX + 1;
  const countZ = ((centreZ + radius) >> 4) - chunkZ + 1;
  const size = { x: countX * 16, z: countZ * 16 };
  const heights = new Int16Array(size.x * size.z).fill(WORLD_HEIGHT_NONE);
  const top = new Uint16Array(size.x * size.z);
  const palette: string[] = ['minecraft:air'];
  const paletteIndex = new Map<string, number>();
  const states: WorldChunkState[] = [];
  const surface = facts.save.heightmaps.includes(SURFACE_HEIGHTMAP) ? SURFACE_HEIGHTMAP : undefined;

  for (let cz = 0; cz < countZ; cz += 1) {
    for (let cx = 0; cx < countX; cx += 1) {
      let state: WorldChunkState;
      try {
        const bytes = await save.chunk('region', chunkX + cx, chunkZ + cz);
        if (bytes === null) {
          states.push('missing');
          continue;
        }
        const chunk = scanChunk(bytes, facts.save.write.blockEntitiesKey);
        state = chunkStateOf(chunk, facts.save, dataVersion, true);
        const range = sectionRange(chunk);
        if (
          (state === 'ok' || state === 'old_version') &&
          chunk.dataVersion >= facts.save.oldestDataVersion &&
          range !== null
        ) {
          const minY = range.min * 16;
          const height = (range.max - range.min + 1) * 16;
          const columns = new ChunkColumns(chunk, options.defaultStates);
          const map = walking('A chunk’s height maps', () =>
            surface === undefined ? null : heightmapOf(chunk, surface, height),
          );
          // Kept aside until the whole chunk has read, so a damaged chunk leaves no half of it.
          const chunkHeights = new Int16Array(256).fill(WORLD_HEIGHT_NONE);
          const chunkBlocks: (string | null)[] = new Array(256).fill(null);
          for (let z = 0; z < 16; z += 1) {
            for (let x = 0; x < 16; x += 1) {
              let y = WORLD_HEIGHT_NONE;
              let block: string | null = null;
              if (map !== null) {
                const above = map[(z << 4) | x] as number;
                if (above > 0) {
                  y = minY + above - 1;
                  block = walking('A section', () => columns.stateAt(x, y, z));
                }
              }
              // No height map, or one that points at air: find the top from the blocks.
              if (block === null) {
                y = WORLD_HEIGHT_NONE;
                for (let scan = minY + height - 1; scan >= minY && block === null; scan -= 1) {
                  block = walking('A section', () => columns.stateAt(x, scan, z));
                  if (block !== null) y = scan;
                }
              }
              chunkHeights[(z << 4) | x] = y;
              chunkBlocks[(z << 4) | x] = block;
            }
          }
          for (let i = 0; i < 256; i += 1) {
            const block = chunkBlocks[i];
            if (block === null || block === undefined) continue;
            const column = (cz * 16 + (i >> 4)) * size.x + cx * 16 + (i & 15);
            let index = paletteIndex.get(block);
            if (index === undefined) {
              index = palette.length;
              palette.push(block);
              paletteIndex.set(block, index);
            }
            heights[column] = chunkHeights[i] as number;
            top[column] = index;
          }
        }
      } catch (error) {
        if (error instanceof WorldBoxError) throw error;
        state = chunkStateOfError(error);
      }
      states.push(state);
    }
  }
  return {
    origin: { x: chunkX * 16, z: chunkZ * 16 },
    size,
    heights,
    palette,
    top,
    chunks: { x: chunkX, z: chunkZ, countX, countZ, states },
  };
}
