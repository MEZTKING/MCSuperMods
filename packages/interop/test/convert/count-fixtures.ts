/**
 * Test only: Java worlds for the skipping counter and the report (B1144), written here byte by
 * byte through deepslate's tags, and a count of the same worlds that builds every tag (through
 * `world/`'s chunk reader) to hold the skipping counter against. No save of the game is
 * committed. Every fact value is made up or the tests' own.
 */

import {
  NbtByte,
  NbtByteArray,
  NbtCompound,
  NbtFile,
  NbtInt,
  NbtList,
  NbtLongArray,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { gzipSync } from 'fflate';
import type { JavaCountFacts, JavaWorldFiles } from '../../src/convert/count-java';
import { decompressChunk, isFullChunk, parseChunk, sectionIndexAt } from '../../src/index';
import { buildRegion, packIndexes, type StoredSpec } from '../world/encoder';

export const OVERWORLD = 'minecraft:overworld';
export const NETHER = 'minecraft:the_nether';
export const END = 'minecraft:the_end';

/** Made-up statuses a converter leaves out. */
export const SKIPPED = ['empty', 'noise', 'surface', 'carvers'];

/** Counting facts in the shape a target's facts give them, with the 26.x folders first. */
export function countFacts(overrides: Partial<JavaCountFacts> = {}): JavaCountFacts {
  const folders = (current: string, older: string) => [
    { region: `${current}/region`, entities: `${current}/entities` },
    {
      region: older === '' ? 'region' : `${older}/region`,
      entities: older === '' ? 'entities' : `${older}/entities`,
    },
    { region: 'region', entities: 'entities', worldSuffix: '_elsewhere' },
  ];
  return {
    statusKeys: ['Status', 'status'],
    skippedStatuses: SKIPPED,
    biomeStorage: 'cells',
    countedAsAir: ['minecraft:cave_air', 'minecraft:void_air'],
    dimensions: {
      [OVERWORLD]: folders('dimensions/minecraft/overworld', ''),
      [NETHER]: folders('dimensions/minecraft/the_nether', 'DIM-1'),
      [END]: folders('dimensions/minecraft/the_end', 'DIM1'),
    },
    ...overrides,
  };
}

/** How a section's palette entries are spelt. */
export type Spelling =
  /** A list of plain strings. */
  | 'string'
  /** 26.x: `{ "": name }` for a bare name, `{ id, properties }` for a state. */
  | 'modern'
  /** Before 26.x: `{ Name, Properties }`. */
  | 'named';

function paletteEntry(state: string, spelling: Spelling): NbtTag {
  if (spelling === 'string') return new NbtString(state);
  const bracket = state.indexOf('[');
  const id = bracket === -1 ? state : state.slice(0, bracket);
  if (spelling === 'modern' && bracket === -1) return new NbtCompound().set('', new NbtString(id));
  const entry = new NbtCompound().set(spelling === 'modern' ? 'id' : 'Name', new NbtString(id));
  if (bracket !== -1) {
    const properties = new NbtCompound();
    for (const pair of state.slice(bracket + 1, -1).split(',')) {
      const [key, value] = pair.split('=') as [string, string];
      properties.set(key, new NbtString(value));
    }
    entry.set(spelling === 'modern' ? 'properties' : 'Properties', properties);
  }
  return entry;
}

/** Packs `indexes` at `bits` an entry, none spanning two longs. */
function pack(indexes: ArrayLike<number>, bits: number): bigint[] {
  const perLong = Math.floor(64 / bits);
  const longs: bigint[] = [];
  for (let start = 0; start < indexes.length; start += perLong) {
    let value = 0n;
    for (let j = 0; j < perLong && start + j < indexes.length; j += 1) {
      value |= BigInt(indexes[start + j] ?? 0) << BigInt(j * bits);
    }
    longs.push(BigInt.asIntN(64, value));
  }
  return longs;
}

/** One section of a fixture chunk. */
export interface SectionSpec {
  y: number;
  /** Block states; one entry fills the section. */
  palette: string[];
  /** A palette index a block, by `(y << 8) | (z << 4) | x`; index 0 where left out. */
  blocks?: (x: number, y: number, z: number) => number;
  /** Biomes; one entry fills the section. */
  biomes?: string[];
  /** A biome index an entry: 64 cells by `(y << 4) | (z << 2) | x`, or 4,096 blocks. */
  biomeAt?: (index: number) => number;
  /** The width of a biome entry; the least that holds the palette when left out. */
  biomeBits?: number;
}

/** A fixture chunk. */
export interface ChunkSpec {
  status?: string;
  /** The key of the status; `null` writes none. */
  statusKey?: 'Status' | 'status' | null;
  spelling?: Spelling;
  /** One biome entry a block instead of one a cell. */
  biomeBlocks?: boolean;
  sections: SectionSpec[];
  /** Block entity ids. */
  blockEntities?: string[];
  /** Structure starts by structure id; `false` writes the game's "none here" mark. */
  starts?: Record<string, boolean>;
  /** Zero-filled light arrays in every section, as a converter writes them. */
  light?: boolean;
  /** Wrap everything in the pre-1.18 `Level` compound. */
  oldLayout?: boolean;
  dataVersion?: number;
}

/** What a fixture chunk's biomes add up to, in block positions. */
export function biomeModel(spec: ChunkSpec): Record<string, number> {
  const out: Record<string, number> = {};
  const size = spec.biomeBlocks === true ? 4096 : 64;
  for (const section of spec.sections) {
    const palette = section.biomes;
    if (palette === undefined) continue;
    for (let i = 0; i < size; i += 1) {
      const name = palette[palette.length === 1 ? 0 : (section.biomeAt?.(i) ?? 0)] as string;
      out[name] = (out[name] ?? 0) + 4096 / size;
    }
  }
  return out;
}

/** A chunk's uncompressed NBT. */
export function chunkBytes(cx: number, cz: number, spec: ChunkSpec): Uint8Array {
  const spelling = spec.spelling ?? 'modern';
  const sections = new NbtList<NbtTag>();
  for (const section of spec.sections) {
    const states = new NbtCompound().set(
      'palette',
      new NbtList<NbtTag>(section.palette.map((state) => paletteEntry(state, spelling))),
    );
    if (section.palette.length > 1) {
      const indexes = new Uint16Array(4096);
      for (let y = 0; y < 16; y += 1) {
        for (let z = 0; z < 16; z += 1) {
          for (let x = 0; x < 16; x += 1) {
            indexes[(y << 8) | (z << 4) | x] = section.blocks?.(x, y, z) ?? 0;
          }
        }
      }
      const bits = Math.max(4, Math.ceil(Math.log2(section.palette.length)));
      states.set('data', new NbtLongArray(packIndexes(indexes, bits)));
    }
    const tag = new NbtCompound().set('Y', new NbtByte(section.y)).set('block_states', states);
    if (section.biomes !== undefined) {
      const biomes = new NbtCompound().set(
        'palette',
        new NbtList<NbtTag>(section.biomes.map((name) => new NbtString(name))),
      );
      if (section.biomes.length > 1) {
        const size = spec.biomeBlocks === true ? 4096 : 64;
        const indexes = new Uint16Array(size);
        for (let i = 0; i < size; i += 1) indexes[i] = section.biomeAt?.(i) ?? 0;
        const bits = section.biomeBits ?? Math.max(1, Math.ceil(Math.log2(section.biomes.length)));
        biomes.set('data', new NbtLongArray(pack(indexes, bits)));
      }
      tag.set('biomes', biomes);
    }
    if (spec.light === true) {
      tag
        .set('SkyLight', new NbtByteArray(new Uint8Array(2048)))
        .set('BlockLight', new NbtByteArray(new Uint8Array(2048)));
    }
    sections.add(tag);
  }
  const body = new NbtCompound()
    .set('xPos', new NbtInt(cx))
    .set('zPos', new NbtInt(cz))
    .set('yPos', new NbtInt(-4))
    .set('isLightOn', new NbtByte(0))
    .set('sections', sections)
    .set(
      'block_entities',
      new NbtList<NbtTag>(
        (spec.blockEntities ?? []).map((id, i) =>
          new NbtCompound()
            .set('id', new NbtString(id))
            .set('x', new NbtInt(cx * 16 + i))
            .set('y', new NbtInt(70))
            .set('z', new NbtInt(cz * 16))
            .set(
              'Items',
              new NbtList<NbtTag>([
                new NbtCompound().set('id', new NbtString('minecraft:diamond')),
              ]),
            ),
        ),
      ),
    );
  if (spec.starts !== undefined) {
    const starts = new NbtCompound();
    for (const [id, real] of Object.entries(spec.starts)) {
      starts.set(
        id,
        real
          ? new NbtCompound().set('id', new NbtString(id)).set('ChunkX', new NbtInt(cx))
          : new NbtCompound().set('id', new NbtString('INVALID')),
      );
    }
    body.set(
      'structures',
      new NbtCompound().set('References', new NbtCompound()).set('starts', starts),
    );
  }
  const statusKey = spec.statusKey === undefined ? 'Status' : spec.statusKey;
  if (statusKey !== null) body.set(statusKey, new NbtString(spec.status ?? 'minecraft:full'));
  const root =
    spec.oldLayout === true
      ? new NbtCompound().set('Level', body).set('DataVersion', new NbtInt(2730))
      : body.set('DataVersion', new NbtInt(spec.dataVersion ?? 5000));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** An entity with its passengers. */
export interface EntitySpec {
  id: string;
  passengers?: EntitySpec[];
}

function entityTag(spec: EntitySpec): NbtCompound {
  const tag = new NbtCompound().set('id', new NbtString(spec.id)).set('Air', new NbtInt(300));
  if (spec.passengers !== undefined) {
    tag.set('Passengers', new NbtList<NbtTag>(spec.passengers.map(entityTag)));
  }
  return tag;
}

/** An entity chunk's uncompressed NBT. */
export function entityChunkBytes(entities: EntitySpec[]): Uint8Array {
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(5000))
    .set('Entities', new NbtList<NbtTag>(entities.map(entityTag)));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** A scoreboard file with `objectives` objectives. */
export function scoreboardDat(objectives: number): Uint8Array {
  const list = new NbtList<NbtTag>();
  for (let i = 0; i < objectives; i += 1) {
    list.add(new NbtCompound().set('Name', new NbtString(`goal_${i}`)));
  }
  const data = new NbtCompound().set('Objectives', list).set('Teams', new NbtList<NbtTag>());
  return gzipSync(
    new NbtFile('', new NbtCompound().set('data', data), 'none', false, undefined).write(),
  );
}

/** A Java world held in memory, by forward-slash paths under the world folder. */
export class JavaWorld implements JavaWorldFiles {
  readonly files = new Map<string, Uint8Array>();
  /** Every path read, in order. */
  readonly reads: string[] = [];
  /** Paths whose read rejects. */
  readonly broken = new Set<string>();

  /** Adds the region files that hold these chunks, keyed `"cx,cz"`, in `folder`. */
  addChunks(folder: string, chunks: Map<string, StoredSpec>): this {
    const byRegion = new Map<string, Map<string, StoredSpec>>();
    for (const [key, stored] of chunks) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      const name = `r.${cx >> 5}.${cz >> 5}.mca`;
      const group = byRegion.get(name) ?? new Map<string, StoredSpec>();
      group.set(key, stored);
      byRegion.set(name, group);
    }
    for (const [name, group] of byRegion) {
      const { region, external } = buildRegion(group);
      this.files.set(`${folder}/${name}`, region);
      for (const [file, bytes] of external) this.files.set(`${folder}/${file}`, bytes);
    }
    return this;
  }

  set(path: string, bytes: Uint8Array = Uint8Array.of(1)): this {
    this.files.set(path, bytes);
    return this;
  }

  async list(folder: string): Promise<string[]> {
    const names = new Set<string>();
    for (const path of this.files.keys()) {
      if (path.startsWith(`${folder}/`))
        names.add(path.slice(folder.length + 1).split('/')[0] as string);
    }
    return [...names];
  }

  async read(path: string): Promise<Uint8Array | null> {
    this.reads.push(path);
    if (this.broken.has(path)) throw new Error(`EIO: ${path}`);
    return this.files.get(path) ?? null;
  }
}

/** What the tag-building count finds in one dimension. */
export interface TreeCounts {
  chunks: number;
  unfinishedChunks: number;
  blocks: Record<string, number>;
  blockEntities: Record<string, number>;
  entities: Record<string, number>;
}

function bump(tally: Record<string, number>, key: string, by = 1): void {
  tally[key] = (tally[key] ?? 0) + by;
}

function sorted(tally: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(tally).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function treeEntities(list: NbtTag | undefined, into: Record<string, number>): void {
  if (list === undefined || !list.isList()) return;
  for (const item of list.getItems()) {
    if (!item.isCompound()) continue;
    bump(into, item.getString('id'));
    treeEntities(item.get('Passengers'), into);
  }
}

/**
 * Counts a dimension by building every tag: `world/`'s `parseChunk` for the status and the
 * blocks (every one of a section's 4,096 positions looked up), deepslate's tree for the block
 * entities' ids and the entities. Only chunks that reader reads are counted.
 */
export async function treeCount(
  world: JavaWorld,
  regionFolder: string,
  entitiesFolder: string,
  facts: JavaCountFacts,
): Promise<TreeCounts> {
  const out: TreeCounts = {
    chunks: 0,
    unfinishedChunks: 0,
    blocks: {},
    blockEntities: {},
    entities: {},
  };
  const air = new Set(['minecraft:air', ...facts.countedAsAir]);
  const chunksOf = (region: Uint8Array): Uint8Array[] => {
    const view = new DataView(region.buffer, region.byteOffset, region.byteLength);
    const chunks: Uint8Array[] = [];
    for (let i = 0; i < 1024; i += 1) {
      const location = view.getUint32(i * 4);
      if (location === 0) continue;
      const start = (location >>> 8) * 4096;
      const type = view.getUint8(start + 4);
      if ((type & 128) !== 0) continue;
      chunks.push(
        decompressChunk(type, region.subarray(start + 5, start + 4 + view.getUint32(start))),
      );
    }
    return chunks;
  };
  for (const [path, region] of world.files) {
    if (!path.startsWith(`${regionFolder}/`) || !path.endsWith('.mca')) continue;
    for (const nbt of chunksOf(region)) {
      const chunk = parseChunk(nbt);
      const status = chunk.status.replace(/^minecraft:/, '');
      if (facts.skippedStatuses.includes(status)) {
        out.unfinishedChunks += 1;
        continue;
      }
      out.chunks += 1;
      // The chunk reader's own word for a finished chunk agrees on every fixture status.
      if (!isFullChunk(chunk.status) && status !== 'features') throw new Error(`status ${status}`);
      for (const section of chunk.sections.values()) {
        for (let y = 0; y < 16; y += 1) {
          for (let z = 0; z < 16; z += 1) {
            for (let x = 0; x < 16; x += 1) {
              const state = section.palette[sectionIndexAt(section, x, y, z)] as string;
              const bracket = state.indexOf('[');
              const name = bracket === -1 ? state : state.slice(0, bracket);
              bump(out.blocks, air.has(name) ? 'minecraft:air' : name);
            }
          }
        }
      }
      const root = NbtFile.read(nbt, { compression: 'none' }).root;
      const list = root.get('block_entities');
      if (list?.isList()) {
        for (const item of list.getItems())
          if (item.isCompound()) bump(out.blockEntities, item.getString('id'));
      }
    }
  }
  for (const [path, region] of world.files) {
    if (!path.startsWith(`${entitiesFolder}/`) || !path.endsWith('.mca')) continue;
    for (const nbt of chunksOf(region)) {
      treeEntities(NbtFile.read(nbt, { compression: 'none' }).root.get('Entities'), out.entities);
    }
  }
  out.blocks = sorted(out.blocks);
  out.blockEntities = sorted(out.blockEntities);
  out.entities = sorted(out.entities);
  return out;
}

const STONE = 'minecraft:stone';
const AIR = 'minecraft:air';

/** A column of land: bedrock, stone, dirt and grass, air above; `extra` adds a section of its own. */
export function land(
  extra: SectionSpec[] = [],
  biomes: string[] = ['minecraft:plains'],
): SectionSpec[] {
  const sections: SectionSpec[] = [
    {
      y: -4,
      palette: ['minecraft:bedrock', 'minecraft:deepslate[axis=y]'],
      blocks: (_x, y) => (y === 0 ? 0 : 1),
      biomes,
    },
    { y: -3, palette: [STONE], biomes },
    {
      y: 3,
      palette: [
        STONE,
        'minecraft:dirt',
        'minecraft:grass_block[snowy=false]',
        AIR,
        'minecraft:cave_air',
      ],
      blocks: (x, y, z) => (y < 8 ? (x === 3 && z === 3 ? 4 : 0) : y < 11 ? 1 : y === 11 ? 2 : 3),
      biomes,
    },
    { y: 4, palette: [AIR], biomes },
  ];
  return [...sections, ...extra];
}

/** A chunk stored with zlib. */
export function stored(
  cx: number,
  cz: number,
  spec: ChunkSpec,
  more: Partial<StoredSpec> = {},
): [string, StoredSpec] {
  return [`${cx},${cz}`, { nbt: chunkBytes(cx, cz, spec), ...more }];
}
