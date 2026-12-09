/**
 * B1139 spike, throwaway: block and biome lookups in a Bedrock world through point reads
 * (`LevelDb.get`), the way a box reader or a map would use the reader.
 */
import {
  type BlockLayer,
  chunkKey,
  type Data3d,
  decodeData2d,
  decodeData3d,
  decodeSubChunk,
  lowestSubChunk,
  type PaletteBlock,
  TAG_DATA2D,
  TAG_DATA3D,
  TAG_SUBCHUNK,
} from './bedrock.ts';
import type { LevelDb } from './leveldb.ts';

export class BedrockWorld {
  readonly db: LevelDb;
  private readonly subChunks = new Map<string, BlockLayer[] | null>();
  private readonly biomes = new Map<string, Data3d | null>();
  /** Added to an Overworld sub-chunk's index to get the key's index (4 for Chunker's 1.17 tall worlds). */
  subChunkShift = 0;

  constructor(db: LevelDb) {
    this.db = db;
  }

  layers(dimension: number, cx: number, cy: number, cz: number): BlockLayer[] | null {
    const id = `${dimension}/${cx}/${cy}/${cz}`;
    let layers = this.subChunks.get(id);
    if (layers === undefined) {
      const value = this.db.get(chunkKey(cx, cz, dimension, TAG_SUBCHUNK, cy + (dimension === 0 ? this.subChunkShift : 0)));
      layers = value === undefined ? null : decodeSubChunk(value).layers;
      this.subChunks.set(id, layers);
    }
    return layers;
  }

  /** The block of a layer at a world position, or `undefined` where no sub-chunk is stored (air). */
  block(dimension: number, x: number, y: number, z: number, layer = 0): PaletteBlock | undefined {
    const storage = this.layers(dimension, x >> 4, y >> 4, z >> 4)?.[layer];
    if (storage === undefined) return undefined;
    return storage.palette[storage.indices[((x & 15) << 8) | ((z & 15) << 4) | (y & 15)]];
  }

  /** The numeric biome id at a world position (3D since 1.18, a column before). */
  biome(dimension: number, x: number, y: number, z: number): number | undefined {
    const id = `${dimension}/${x >> 4}/${z >> 4}`;
    let data = this.biomes.get(id);
    if (data === undefined) {
      const value = this.db.get(chunkKey(x >> 4, z >> 4, dimension, TAG_DATA3D));
      if (value !== undefined) data = decodeData3d(value);
      else {
        const flat = this.db.get(chunkKey(x >> 4, z >> 4, dimension, TAG_DATA2D));
        if (flat === undefined) data = null;
        else {
          const { heights, biomes } = decodeData2d(flat);
          const indices = new Uint16Array(4096);
          const palette = [...new Set(biomes)];
          for (let lx = 0; lx < 16; lx += 1) {
            for (let lz = 0; lz < 16; lz += 1) {
              const index = palette.indexOf(biomes[lz * 16 + lx]);
              for (let ly = 0; ly < 16; ly += 1) indices[(lx << 8) | (lz << 4) | ly] = index;
            }
          }
          // One section stands for the whole column.
          data = { heights, sections: [{ bitsPerBlock: 8, palette, indices, repeated: false }], bytesLeft: 0 };
        }
      }
      this.biomes.set(id, data);
    }
    if (data === null) return undefined;
    const section =
      data.sections.length === 1
        ? data.sections[0]
        : data.sections[(y >> 4) - lowestSubChunk(dimension)];
    if (section === undefined) return undefined;
    return section.palette[section.indices[((x & 15) << 8) | ((z & 15) << 4) | (y & 15)]];
  }
}

export function bedrockState(block: PaletteBlock): string {
  const keys = Object.keys(block.states).sort();
  return keys.length === 0
    ? block.name
    : `${block.name}[${keys.map((key) => `${key}=${block.states[key]}`).join(',')}]`;
}

/** As `bedrockState`, with each value's NBT type shown: `1b` a byte, `1` an int, `"x"` a string. */
export function bedrockStateTyped(block: PaletteBlock): string {
  const keys = Object.keys(block.states).sort();
  if (keys.length === 0) return block.name;
  const value = (key: string): string =>
    block.stateTypes[key] === 1
      ? `${block.states[key]}b`
      : block.stateTypes[key] === 8
        ? `"${block.states[key]}"`
        : String(block.states[key]);
  return `${block.name}[${keys.map((key) => `${key}=${value(key)}`).join(',')}]`;
}
