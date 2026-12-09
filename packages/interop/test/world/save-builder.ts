/**
 * Test worlds for the world box reader, the heights map and the region writer (B1117): chunks
 * as the game writes them (light arrays, height maps, the light flag, block entities, both
 * palette forms, either status key), entity and point-of-interest chunks, an in-memory file
 * system that records what is done to it, and an independent reading of the result through
 * deepslate's tree. No save data of the game is committed; every byte is made here.
 */
import {
  NbtByte,
  NbtByteArray,
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtLongArray,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import {
  decompressChunk,
  locateChunk,
  type ParsedChunk,
  parseChunk,
  sectionIndexAt,
  type WorldBox,
  type WorldDimensionFolders,
  type WorldFacts,
  type WorldFileSystem,
} from '../../src/index';
import { buildRegion, levelDat, packIndexes, type StoredSpec } from './encoder';

/** The data version the tests' target carries (a made-up one). */
export const TARGET = 5000;

function folders(root: string, worldSuffix?: string): WorldDimensionFolders {
  const under = (folder: string): string => (root === '' ? folder : `${root}/${folder}`);
  return {
    ...(worldSuffix === undefined ? {} : { worldSuffix }),
    region: under('region'),
    entities: under('entities'),
    poi: under('poi'),
  };
}

/** Save facts in the shape a target gives them (`BuildingFacts.save`), written out for the tests. */
export const FACTS: WorldFacts = {
  save: {
    folders: {
      current: {
        'minecraft:overworld': folders('dimensions/minecraft/overworld'),
        'minecraft:the_nether': folders('dimensions/minecraft/the_nether'),
        'minecraft:the_end': folders('dimensions/minecraft/the_end'),
      },
      older: {
        'minecraft:overworld': folders(''),
        'minecraft:the_nether': folders('DIM-1'),
        'minecraft:the_end': folders('DIM1'),
      },
      bukkit: {
        'minecraft:overworld': folders(''),
        'minecraft:the_nether': folders('DIM-1', '_nether'),
        'minecraft:the_end': folders('DIM1', '_the_end'),
      },
    },
    oldestDataVersion: 2844,
    statusKey: 'Status',
    fullStatus: 'minecraft:full',
    heightmaps: ['MOTION_BLOCKING', 'MOTION_BLOCKING_NO_LEAVES', 'OCEAN_FLOOR', 'WORLD_SURFACE'],
    write: {
      removedFromEverySection: ['BlockLight', 'SkyLight'],
      removedFromChunk: ['Heightmaps'],
      chunkBytes: { isLightOn: 0 },
      poiSectionsKey: 'Sections',
      poiSectionBytes: { Valid: 0 },
      blockEntitiesKey: 'block_entities',
      entitiesKey: 'Entities',
      blockEntity: { emptyCompounds: ['components'], bytes: { keepPacked: 0 } },
    },
  },
};

export const AIR = 'minecraft:air';
export const STONE = 'minecraft:stone';
export const GRASS = 'minecraft:grass_block[snowy=false]';
export const STAIRS_DEFAULT =
  'minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]';
export const STAIRS_EAST =
  'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]';
export const CHEST = 'minecraft:chest[facing=south,type=single,waterlogged=false]';
export const CHEST_DEFAULT = 'minecraft:chest[facing=north,type=single,waterlogged=false]';
export const SIGN = 'minecraft:oak_sign[rotation=8,waterlogged=false]';
export const SIGN_DEFAULT = 'minecraft:oak_sign[rotation=0,waterlogged=false]';
export const PLANKS = 'minecraft:oak_planks';
export const GLASS = 'minecraft:glass';
export const BED = 'minecraft:red_bed[facing=south,occupied=false,part=foot]';

/** The default state of each block the tests use. */
export const DEFAULTS: ReadonlyMap<string, string> = new Map([
  ['minecraft:air', AIR],
  ['minecraft:cave_air', 'minecraft:cave_air'],
  ['minecraft:stone', STONE],
  ['minecraft:grass_block', GRASS],
  ['minecraft:oak_stairs', STAIRS_DEFAULT],
  ['minecraft:chest', CHEST_DEFAULT],
  ['minecraft:oak_sign', SIGN_DEFAULT],
  ['minecraft:oak_planks', PLANKS],
  ['minecraft:glass', GLASS],
  ['minecraft:gold_block', 'minecraft:gold_block'],
  ['minecraft:red_bed', 'minecraft:red_bed[facing=north,occupied=false,part=foot]'],
]);

/** How a chunk's palette entries are written. */
export type PaletteStyle =
  /** 26.x: a bare name wrapped as `{ "": name }` for a default state, `{ id, properties }` otherwise. */
  | 'modern'
  /** Before 26.x: `{ Name, Properties }`. */
  | 'named'
  /** Some tools: a list of plain strings. */
  | 'string';

function properties(state: string): [string, [string, string][]] {
  const bracket = state.indexOf('[');
  if (bracket === -1) return [state, []];
  return [
    state.slice(0, bracket),
    state
      .slice(bracket + 1, -1)
      .split(',')
      .map((pair) => pair.split('=') as [string, string]),
  ];
}

function paletteEntry(state: string, style: PaletteStyle): NbtTag {
  if (style === 'string') return new NbtString(state);
  const [id, pairs] = properties(state);
  if (style === 'modern' && DEFAULTS.get(id) === state) {
    return new NbtCompound().set('', new NbtString(id));
  }
  const entry = new NbtCompound().set(style === 'modern' ? 'id' : 'Name', new NbtString(id));
  if (pairs.length > 0) {
    const compound = new NbtCompound();
    for (const [key, value] of pairs) compound.set(key, new NbtString(value));
    entry.set(style === 'modern' ? 'properties' : 'Properties', compound);
  }
  return entry;
}

/** The block state at a world position. */
export type StateAt = (x: number, y: number, z: number) => string;

/** A flat land: stone below `ground`, grass at it, air above. */
export const flat =
  (ground = 63): StateAt =>
  (_x, y) =>
    y < ground ? STONE : y === ground ? GRASS : AIR;

/** `base` with single blocks set, keyed `"x,y,z"`. */
export function withBlocks(base: StateAt, blocks: ReadonlyMap<string, string>): StateAt {
  return (x, y, z) => blocks.get(`${x},${y},${z}`) ?? base(x, y, z);
}

/** A block entity as a chunk holds it. */
export function blockEntityTag(
  id: string,
  x: number,
  y: number,
  z: number,
  extra: Record<string, NbtTag> = {},
  game = true,
): NbtCompound {
  const tag = new NbtCompound()
    .set('id', new NbtString(id))
    .set('x', new NbtInt(x))
    .set('y', new NbtInt(y))
    .set('z', new NbtInt(z));
  if (game) tag.set('components', new NbtCompound()).set('keepPacked', new NbtByte(0));
  for (const [key, value] of Object.entries(extra)) tag.set(key, value);
  return tag;
}

/** A chest's items: three diamonds in the first slot. */
export function chestItems(): NbtList<NbtTag> {
  return new NbtList<NbtTag>([
    new NbtCompound()
      .set('Slot', new NbtByte(0))
      .set('id', new NbtString('minecraft:diamond'))
      .set('count', new NbtInt(3)),
  ]);
}

/** What {@link chunkBytes} writes besides the blocks. */
export interface ChunkOptions {
  dataVersion?: number;
  status?: string;
  /** The key of the status; `null` writes none. */
  statusKey?: 'Status' | 'status' | null;
  style?: PaletteStyle;
  minSection?: number;
  maxSection?: number;
  /** Leave the height maps out. */
  noHeightmaps?: boolean;
  /** Write height maps that say every column is empty. */
  staleHeightmaps?: boolean;
  blockEntities?: NbtCompound[];
  /** Wrap everything in the pre-1.18 `Level` compound. */
  oldLayout?: boolean;
}

/** Packs 256 heights the way the game does: `bits` wide, none spanning two longs. */
function packHeights(heights: ArrayLike<number>, bits: number): bigint[] {
  const perLong = Math.floor(64 / bits);
  const longs: bigint[] = [];
  for (let start = 0; start < 256; start += perLong) {
    let value = 0n;
    for (let j = 0; j < perLong && start + j < 256; j += 1) {
      value |= BigInt(heights[start + j] ?? 0) << BigInt(j * bits);
    }
    longs.push(BigInt.asIntN(64, value));
  }
  return longs;
}

/** A chunk's uncompressed NBT as the game writes it. */
export function chunkBytes(
  cx: number,
  cz: number,
  stateAt: StateAt,
  options: ChunkOptions = {},
): Uint8Array {
  const style = options.style ?? 'modern';
  const minSection = options.minSection ?? -4;
  const maxSection = options.maxSection ?? 19;
  const height = (maxSection - minSection + 1) * 16;
  const surface = new Uint16Array(256);
  const sections = new NbtList<NbtTag>();
  for (let sy = minSection; sy <= maxSection; sy += 1) {
    const palette: string[] = [];
    const lookup = new Map<string, number>();
    const indexes = new Uint16Array(4096);
    for (let y = 0; y < 16; y += 1) {
      for (let z = 0; z < 16; z += 1) {
        for (let x = 0; x < 16; x += 1) {
          const wy = sy * 16 + y;
          const state = stateAt(cx * 16 + x, wy, cz * 16 + z);
          let index = lookup.get(state);
          if (index === undefined) {
            index = palette.length;
            palette.push(state);
            lookup.set(state, index);
          }
          indexes[(y << 8) | (z << 4) | x] = index;
          if (state !== AIR) surface[(z << 4) | x] = wy - minSection * 16 + 1;
        }
      }
    }
    const states = new NbtCompound().set(
      'palette',
      new NbtList<NbtTag>(palette.map((state) => paletteEntry(state, style))),
    );
    if (palette.length > 1) {
      const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
      states.set('data', new NbtLongArray(packIndexes(indexes, bits)));
    }
    sections.add(
      new NbtCompound()
        .set('Y', new NbtByte(sy))
        .set('block_states', states)
        .set(
          'biomes',
          new NbtCompound().set('palette', new NbtList([new NbtString('minecraft:plains')])),
        )
        .set('SkyLight', new NbtByteArray(new Uint8Array(2048).fill(sy & 15)))
        .set('BlockLight', new NbtByteArray(new Uint8Array(2048))),
    );
  }
  const body = new NbtCompound()
    .set('xPos', new NbtInt(cx))
    .set('zPos', new NbtInt(cz))
    .set('yPos', new NbtInt(minSection))
    .set('LastUpdate', new NbtLong(1234n))
    .set('isLightOn', new NbtByte(1))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>(options.blockEntities ?? []))
    .set('msm_test_keep', new NbtString(`chunk ${cx} ${cz}`));
  if (options.noHeightmaps !== true) {
    const bits = Math.ceil(Math.log2(height + 1));
    const packed = () =>
      new NbtLongArray(
        packHeights(options.staleHeightmaps === true ? new Uint16Array(256) : surface, bits),
      );
    const maps = new NbtCompound();
    for (const name of FACTS.save.heightmaps) maps.set(name, packed());
    body.set('Heightmaps', maps);
  }
  const statusKey = options.statusKey === undefined ? 'Status' : options.statusKey;
  if (statusKey !== null) body.set(statusKey, new NbtString(options.status ?? 'minecraft:full'));
  const root = options.oldLayout
    ? new NbtCompound().set('Level', body).set('DataVersion', new NbtInt(2730))
    : body.set('DataVersion', new NbtInt(options.dataVersion ?? TARGET));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** An entity as an entity chunk holds it. */
export function entityTag(
  id: string,
  pos: [number, number, number],
  extra: Record<string, NbtTag> = {},
  uuid: [number, number, number, number] = [1, 2, 3, 4],
): NbtCompound {
  const tag = new NbtCompound()
    .set('id', new NbtString(id))
    .set('Pos', new NbtList(pos.map((value) => new NbtDouble(value))))
    .set('UUID', new NbtIntArray(uuid));
  for (const [key, value] of Object.entries(extra)) tag.set(key, value);
  return tag;
}

/** An entity chunk's uncompressed NBT. */
export function entityChunkBytes(
  cx: number,
  cz: number,
  entities: NbtCompound[],
  dataVersion = TARGET,
): Uint8Array {
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(dataVersion))
    .set('Position', new NbtIntArray([cx, cz]))
    .set('Entities', new NbtList<NbtTag>(entities));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** A point-of-interest chunk with a valid, empty record list for each section given. */
export function poiChunkBytes(sections: number[]): Uint8Array {
  const all = new NbtCompound();
  for (const y of sections) {
    all.set(
      String(y),
      new NbtCompound().set('Valid', new NbtByte(1)).set('Records', new NbtList<NbtTag>([])),
    );
  }
  const root = new NbtCompound().set('DataVersion', new NbtInt(TARGET)).set('Sections', all);
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** One step of what was done to a {@link MemoryWorld}. */
export type FileStep =
  | { op: 'write'; path: string }
  | { op: 'rename'; from: string; to: string }
  | { op: 'remove'; path: string }
  | { op: 'mkdirp'; path: string };

/** A world in memory: files by full path, and a file system that records every change. */
export class MemoryWorld implements WorldFileSystem {
  readonly files = new Map<string, Uint8Array>();
  readonly steps: FileStep[] = [];
  readonly dir: string;
  /** A path whose rename fails, for the failure tests. */
  failRenameTo: string | null = null;

  constructor(dir = '/saves/world', level: Parameters<typeof levelDat>[0] = {}) {
    this.dir = dir;
    this.files.set(`${dir}/level.dat`, levelDat({ dataVersion: TARGET, ...level }));
  }

  /** Stores chunks (keyed `"cx,cz"`) in region files under `folder`, relative to the world. */
  addChunks(folder: string, chunks: Map<string, Uint8Array | StoredSpec>): void {
    const byRegion = new Map<string, Map<string, StoredSpec>>();
    for (const [key, value] of chunks) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      const name = `r.${cx >> 5}.${cz >> 5}.mca`;
      const group = byRegion.get(name) ?? new Map<string, StoredSpec>();
      group.set(key, value instanceof Uint8Array ? { nbt: value } : value);
      byRegion.set(name, group);
    }
    const base = folder.startsWith('/') ? folder : `${this.dir}/${folder}`;
    for (const [name, group] of byRegion) {
      const { region, external } = buildRegion(group);
      this.files.set(`${base}/${name}`, region);
      for (const [file, bytes] of external) this.files.set(`${base}/${file}`, bytes);
    }
  }

  /** A square of chunks of one land, stored under `folder`. */
  addLand(
    folder: string,
    from: [number, number],
    to: [number, number],
    stateAt: StateAt,
    options: ChunkOptions | ((cx: number, cz: number) => ChunkOptions) = {},
  ): void {
    const chunks = new Map<string, Uint8Array>();
    for (let cz = from[1]; cz <= to[1]; cz += 1) {
      for (let cx = from[0]; cx <= to[0]; cx += 1) {
        const chunkOptions = typeof options === 'function' ? options(cx, cz) : options;
        chunks.set(`${cx},${cz}`, chunkBytes(cx, cz, stateAt, chunkOptions));
      }
    }
    this.addChunks(folder, chunks);
  }

  readonly reader = async (path: string): Promise<Uint8Array | null> =>
    this.files.get(path) ?? null;

  async readFile(path: string): Promise<Uint8Array | null> {
    return this.files.get(path) ?? null;
  }

  async writeFile(path: string, data: Uint8Array): Promise<void> {
    this.steps.push({ op: 'write', path });
    this.files.set(path, data.slice());
  }

  async rename(from: string, to: string): Promise<void> {
    if (to === this.failRenameTo) throw new Error(`rename refused: ${to}`);
    const bytes = this.files.get(from);
    if (bytes === undefined) throw new Error(`rename of a missing file: ${from}`);
    this.steps.push({ op: 'rename', from, to });
    this.files.delete(from);
    this.files.set(to, bytes);
  }

  async remove(path: string): Promise<void> {
    this.steps.push({ op: 'remove', path });
    this.files.delete(path);
  }

  async mkdirp(path: string): Promise<void> {
    this.steps.push({ op: 'mkdirp', path });
  }

  /** A chunk's uncompressed NBT from a region folder (a full path, or relative to the world). */
  chunkNbt(folder: string, cx: number, cz: number): Uint8Array | null {
    const base = folder.startsWith('/') ? folder : `${this.dir}/${folder}`;
    const region = this.files.get(`${base}/r.${cx >> 5}.${cz >> 5}.mca`);
    if (region === undefined) return null;
    const stored = locateChunk(region, cx, cz);
    return stored === null ? null : decompressChunk(stored.compression, stored.payload);
  }

  /** A chunk read into deepslate's tree: the tests' second opinion on what was written. */
  chunkTree(folder: string, cx: number, cz: number): NbtCompound | null {
    const nbt = this.chunkNbt(folder, cx, cz);
    return nbt === null ? null : NbtFile.read(nbt, { compression: 'none' }).root;
  }
}

/** The state of a block of a box at a place in the box, or `undefined` where it has none. */
export function boxStateAt(box: WorldBox, x: number, y: number, z: number): string | undefined {
  for (let i = 0; i < box.blocks.length; i += 4) {
    if (box.blocks[i] === x && box.blocks[i + 1] === y && box.blocks[i + 2] === z) {
      return box.palette[box.blocks[i + 3] as number];
    }
  }
  return undefined;
}

/** A box from blocks given in any order: sorted by y, z, x, the palette by first use. */
export function boxOf(
  size: [number, number, number],
  cells: readonly (readonly [number, number, number, string])[],
  rest: Partial<WorldBox> = {},
): WorldBox {
  const sorted = [...cells].sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  const palette: string[] = [];
  const blocks = new Int32Array(sorted.length * 4);
  sorted.forEach(([x, y, z, state], i) => {
    let index = palette.indexOf(state);
    if (index === -1) {
      index = palette.length;
      palette.push(state);
    }
    blocks.set([x, y, z, index], i * 4);
  });
  return { size, palette, blocks, blockEntities: [], entities: [], ...rest };
}

/** A compound as the binary NBT a box holds: uncompressed, the root unnamed. */
export function nbtOf(tag: NbtCompound): Uint8Array {
  return new NbtFile('', tag, 'none', false, undefined).write();
}

/** Binary NBT read back into a tree. */
export function treeOf(nbt: Uint8Array): NbtCompound {
  return NbtFile.read(nbt, { compression: 'none' }).root;
}

/**
 * Reads block states of a world through the tree-based chunk parser (`parseChunk`), which
 * shares no code with the byte readers: the tests' second opinion on a write. A bare name is
 * completed from {@link DEFAULTS}.
 */
export function treeStates(world: MemoryWorld, folder: string): StateAt {
  const chunks = new Map<string, ParsedChunk | null>();
  return (x, y, z) => {
    const key = `${x >> 4},${z >> 4}`;
    let chunk = chunks.get(key);
    if (chunk === undefined) {
      const nbt = world.chunkNbt(folder, x >> 4, z >> 4);
      chunk = nbt === null ? null : parseChunk(nbt);
      chunks.set(key, chunk);
    }
    const section = chunk?.sections.get(y >> 4);
    if (section === undefined) return AIR;
    const state = section.palette[sectionIndexAt(section, x & 15, y & 15, z & 15)] ?? AIR;
    return state.includes('[') ? state : (DEFAULTS.get(state) ?? state);
  };
}
