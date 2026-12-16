/**
 * Try it's worlds (ADR 0087, widened by ADR 0147 D10): lists the saves Try it can copy an area
 * from, with each save's seed (`@msm/interop`'s `readWorldSeed`; ADR 0119, for "Seed of one of
 * my worlds"), its dimensions and its single player, and reads an area of any dimension through
 * Copy a building's `readWorldBox` (ADR 0145 D4), with Node's zlib and MSM's own LZ4 decoder:
 * the blocks, the block entities (chests' items, signs, banners, command blocks), and the item
 * frames, armour stands, paintings and mobs inside.
 *
 * Read-only (D2): nothing here writes. Reads are limited to the `saves/` folders of the game
 * folders the app already knows (every discovered location, which includes the selected one and
 * the launcher instances, plus the managed Play instance when Play has seen it). Every file is
 * resolved through its real path and must lie inside the real world folder, which must lie
 * inside the real `saves/` folder, which must lie inside the real game folder (and, for an
 * instance, the game folder inside the instance folder). A dimension a server keeps in a folder
 * beside the world's (`<world>_nether`) lies outside it, so it reads as not there. The renderer
 * names a world only by the id this service gave it; paths never come from the renderer.
 *
 * @packageDocumentation
 */

import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, normalize } from 'node:path';
import { gunzipSync, inflateSync } from 'node:zlib';
import {
  blockIdOf,
  dimensionFolders,
  FIRST_FLAT_CHUNK_DATA_VERSION,
  type Inflate,
  isPathInside,
  isSafeSegment,
  type LevelSummary,
  locationPathKey,
  readLevelSummary,
  readSinglePlayer,
  readWorldBox,
  readWorldSeed,
  type SinglePlayer,
  WORLD_AREA_BELOW_TOP,
  WORLD_AREA_SIZE,
  WorldBoxError,
  type WorldBoxRead,
  type WorldFacts,
  type WorldFileReader,
} from '@msm/interop';
import type { Json } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { NbtFile } from 'deepslate/nbt';
import {
  TRYIT_AREA_BLOCK_ENTITIES_MAX,
  TRYIT_AREA_ENTITIES_MAX,
  TRYIT_DIMENSIONS_MAX,
  TRYIT_ICON_MAX_BYTES,
  TRYIT_WORLDS_MAX,
} from '../../shared/ipc-contract';
import type {
  TryItAreaBlockEntity,
  TryItAreaEntity,
  TryItAreaRequest,
  TryItWorldArea,
  TryItWorldInfo,
  TryItWorldsPlatform,
} from '../../shared/platform';
import type { LocationResolver } from './locations';

/** The largest `level.dat` read, in bytes. */
export const LEVEL_DAT_MAX_BYTES = 16 * 1024 * 1024;

/** The game folder id of the managed Play instance when discovery did not already list it. */
export const MANAGED_GAME_FOLDER_ID = 'msm-play';

/** Node's zlib as the world reader's inflate. */
export const nodeInflate: Inflate = (data, format) =>
  format === 'gzip' ? gunzipSync(data) : inflateSync(data);

const OVERWORLD = 'minecraft:overworld';
const NETHER = 'minecraft:the_nether';
const END = 'minecraft:the_end';
const BEDROCK = 'minecraft:bedrock';

/** The dimensions listed first, in this order; a data pack's own follow by id. */
const FIRST_DIMENSIONS: readonly string[] = [OVERWORLD, NETHER, END];

/** Item frames, which hang on the redstone engine (ADR 0138 D13). */
const FRAME_IDS: ReadonlySet<string> = new Set([
  'minecraft:item_frame',
  'minecraft:glow_item_frame',
]);

/** Armour stands and paintings: read, counted and said, not placed. */
const STAND_IDS: ReadonlySet<string> = new Set(['minecraft:armor_stand', 'minecraft:painting']);

/** Every entity id: the area takes them all and sorts them here. */
class EveryEntity extends Set<string> {
  override has(_id: string): boolean {
    return true;
  }
}
const EVERY_ENTITY: ReadonlySet<string> = new EveryEntity();
const NO_ENTITY: ReadonlySet<string> = new Set();

/**
 * No default states: a 26.x palette's bare name reads as the bare id, and Try it's block
 * catalogue fills the block's defaults (ADR 0087 findings, "Loading").
 */
const NO_DEFAULTS: ReadonlyMap<string, string> = new Map();

/** A column from the lowest to the highest Y a dimension type allows. */
const COLUMN = { minY: -2048, maxY: 2047 } as const;

/** The save facts and the data version a world is read with. */
export interface TryItWorldReadFacts {
  facts: WorldFacts;
  dataVersion: number;
}

/**
 * The built-in target nearest a world's data version among those with building facts: the
 * oldest that is not older than the world, else the newest. Its building facts give the save's
 * folder layouts and keys. An older target without them (ADR 0158 D9) is never chosen.
 */
async function defaultReadFacts(worldDataVersion: number | null): Promise<TryItWorldReadFacts> {
  const sorted = builtInTargets
    .filter((candidate) => candidate.target.loadBuildingFacts !== undefined)
    .sort((a, b) => a.target.dataVersion - b.target.dataVersion);
  const bundle =
    sorted.find(
      (candidate) => worldDataVersion !== null && candidate.target.dataVersion >= worldDataVersion,
    ) ?? sorted.at(-1);
  const load = bundle?.target.loadBuildingFacts;
  if (bundle === undefined || load === undefined) {
    throw new TryItWorldError('read-failed', 'MSM has no facts to read a world with.');
  }
  return { facts: await load(), dataVersion: bundle.target.dataVersion };
}

/** A save's NBT compound (binary, unnamed root) as plain JSON. */
function nbtJson(bytes: Uint8Array): Record<string, Json> | null {
  try {
    const json = NbtFile.read(bytes, { compression: 'none' }).root.toSimplifiedJson();
    return typeof json === 'object' && json !== null && !Array.isArray(json)
      ? (json as Record<string, Json>)
      : null;
  } catch {
    return null;
  }
}

/** The first number of a JSON list, or 0. */
function firstNumber(value: Json | undefined): number {
  const first = Array.isArray(value) ? value[0] : undefined;
  return typeof first === 'number' && Number.isFinite(first) ? first : 0;
}

/** The plain words of a dimension for a sentence. */
function dimensionWords(dimension: string): string {
  if (dimension === OVERWORLD) return 'the Overworld';
  if (dimension === NETHER) return 'the Nether';
  if (dimension === END) return 'the End';
  return dimension;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The service's codes for the world box reader's refusals. */
const BOX_CODES: Readonly<Record<string, string>> = {
  'world.no-level-dat': 'no-level-dat',
  'world.unreadable-level-dat': 'unreadable-level-dat',
  'world.too-old': 'old-format',
  'world.read-failed': 'read-failed',
  'world.too-new': 'too-new',
  'world.unreadable': 'unreadable',
};

/**
 * The Y an area starts at from a column's blocks: 8 below the highest block, or, when the
 * column is topped by bedrock (the Nether's roof), 8 below the highest block under the roof's
 * gap. About right: a roof of another block, or a column of air, starts the area at `fallback`.
 */
export function areaBottomOf(
  column: WorldBoxRead,
  fallback: number,
): { y: number; empty: boolean } {
  const count = column.blocks.length / 4;
  if (count === 0) return { y: fallback - WORLD_AREA_BELOW_TOP, empty: true };
  const yAt = (i: number): number => (column.blocks[i * 4 + 1] as number) + column.report.origin.y;
  let top = count - 1;
  const state = column.palette[column.blocks[top * 4 + 3] as number] ?? '';
  if (blockIdOf(state) === BEDROCK) {
    let under = top;
    while (under > 0 && yAt(under - 1) === yAt(under) - 1) under -= 1;
    if (under > 0) top = under - 1;
  }
  const lowest = yAt(0);
  return { y: Math.max(lowest, yAt(top) - WORLD_AREA_BELOW_TOP), empty: false };
}

/** A game folder whose `saves/` Try it may read. */
interface GameFolder {
  id: string;
  name: string;
  gameDir: string;
  instanceDir: string | null;
  selected: boolean;
}

/** The service the IPC layer serves `tryit:*` from. */
export type TryItWorldsService = TryItWorldsPlatform;

/** What the service needs from its host. */
export interface TryItWorldsDeps {
  /** Discovers game locations (ADR 0019). */
  locations: Pick<LocationResolver, 'resolve'>;
  /** The managed Play instance's game folder, when Play has reported it (ADR 0084). */
  managedGameDir?(): string | null;
  /** Decompression for chunks; Node's zlib by default. */
  inflate?: Inflate;
  /** The save facts a world of a data version is read with; the nearest built-in target's by default. */
  readFacts?(worldDataVersion: number | null): Promise<TryItWorldReadFacts>;
}

/** Whether `child` is `parent` or inside it (both real paths). */
function isSameOrInside(parent: string, child: string): boolean {
  return locationPathKey(parent) === locationPathKey(child) || isPathInside(parent, child);
}

async function realOrNull(path: string): Promise<string | null> {
  try {
    return await realpath(normalize(path));
  } catch {
    return null;
  }
}

function isMissing(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR')
  );
}

/** A file's bytes when it is a regular file of at most `max` bytes, else `null`. */
async function readSmallFile(path: string, max: number): Promise<Uint8Array | null> {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > max) return null;
    return new Uint8Array(await readFile(path));
  } catch {
    return null;
  }
}

/** The error the renderer sees: `tryit.<code>: <plain sentence>`. */
export class TryItWorldError extends Error {
  constructor(code: string, message: string) {
    super(`tryit.${code}: ${message}`);
    this.name = 'TryItWorldError';
  }
}

/** Creates the Try it worlds service. */
export function createTryItWorldsService(deps: TryItWorldsDeps): TryItWorldsService {
  const inflate = deps.inflate ?? nodeInflate;
  const factsCache = new Map<number | null, Promise<TryItWorldReadFacts>>();
  const readFactsFor = (worldDataVersion: number | null): Promise<TryItWorldReadFacts> => {
    let pending = factsCache.get(worldDataVersion);
    if (pending === undefined) {
      pending = (deps.readFacts ?? defaultReadFacts)(worldDataVersion);
      pending.catch(() => factsCache.delete(worldDataVersion));
      factsCache.set(worldDataVersion, pending);
    }
    return pending;
  };

  /** Every known game folder once (by real path), discovery order, the managed one last. */
  const gameFolders = async (): Promise<GameFolder[]> => {
    const { locations, selected } = await deps.locations.resolve();
    const folders: GameFolder[] = locations.map((location) => ({
      id: location.id,
      name: location.displayName,
      gameDir: normalize(location.gameDir),
      instanceDir: location.instanceDir === null ? null : normalize(location.instanceDir),
      selected: selected !== null && selected.id === location.id,
    }));
    const managed = deps.managedGameDir?.() ?? null;
    if (managed !== null) {
      const instanceDir = dirname(normalize(managed));
      folders.push({
        id: MANAGED_GAME_FOLDER_ID,
        name: basename(instanceDir),
        gameDir: normalize(managed),
        instanceDir,
        selected: false,
      });
    }
    const seen = new Set<string>();
    const out: GameFolder[] = [];
    for (const folder of folders) {
      const real = await realOrNull(folder.gameDir);
      const key = locationPathKey(real ?? folder.gameDir);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(folder);
    }
    return out;
  };

  /**
   * The real `saves/` folder of a game folder after the containment checks, or `null` when it
   * does not exist or resolves where it should not.
   */
  const realSaves = async (folder: GameFolder): Promise<string | null> => {
    const realGame = await realOrNull(folder.gameDir);
    if (realGame === null) return null;
    if (folder.instanceDir !== null) {
      const realInstance = await realOrNull(folder.instanceDir);
      if (realInstance === null || !isSameOrInside(realInstance, realGame)) return null;
    }
    const saves = await realOrNull(join(folder.gameDir, 'saves'));
    if (saves === null || !isPathInside(realGame, saves)) return null;
    return saves;
  };

  /** The real world folder of `<saves>/<folder>`, or `null` when it is not inside `saves`. */
  const realWorld = async (saves: string, folder: string): Promise<string | null> => {
    if (!isSafeSegment(folder)) return null;
    const real = await realOrNull(join(saves, folder));
    return real !== null && isPathInside(saves, real) ? real : null;
  };

  /**
   * Reads a file of the world; `null` when missing or when the path names a place outside the
   * world folder (a server's `<world>_nether` beside it); throws when a file inside resolves out
   * of the world folder (a symlink).
   */
  const containedReader =
    (world: string) =>
    async (path: string): Promise<Uint8Array | null> => {
      if (!isPathInside(world, normalize(path))) return null;
      let real: string;
      try {
        real = await realpath(normalize(path));
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
      if (!isPathInside(world, real)) {
        throw new Error('the file resolves outside the world folder, so MSM does not read it');
      }
      return new Uint8Array(await readFile(real));
    };

  /** The same reader, each file read once (a column and its area share their region files). */
  const cachedReader = (world: string): WorldFileReader => {
    const read = containedReader(world);
    const files = new Map<string, Promise<Uint8Array | null>>();
    return (path) => {
      let pending = files.get(path);
      if (pending === undefined) {
        pending = read(path);
        files.set(path, pending);
      }
      return pending;
    };
  };

  /** Whether one of a dimension's region folders inside the world holds a region file. */
  const hasRegionFiles = async (world: string, folder: string): Promise<boolean> => {
    const real = await realOrNull(join(world, folder));
    if (real === null || !isPathInside(world, real)) return false;
    try {
      return (await readdir(real)).some((name) => /^r\.-?\d+\.-?\d+\.mca$/.test(name));
    } catch {
      return false;
    }
  };

  /**
   * The save's dimensions with land: the facts' own (the Overworld, the Nether and the End in
   * both layouts) and a data pack's under `dimensions/<namespace>/<path>/`. The Overworld is
   * always listed; the others only with a region file.
   */
  const dimensionsOf = async (world: string, facts: WorldFacts): Promise<string[]> => {
    const ids = new Set<string>([
      ...Object.keys(facts.save.folders.current),
      ...Object.keys(facts.save.folders.older),
    ]);
    const walk = async (folder: string, parts: string[]): Promise<void> => {
      if (parts.length > 6 || ids.size >= TRYIT_DIMENSIONS_MAX) return;
      const real = await realOrNull(folder);
      if (real === null || !isPathInside(world, real)) return;
      let entries: { name: string; isDirectory(): boolean }[];
      try {
        entries = await readdir(real, { withFileTypes: true });
      } catch {
        return;
      }
      if (parts.length >= 2 && entries.some((entry) => entry.name === 'region')) {
        const [namespace, ...path] = parts;
        ids.add(`${namespace}:${path.join('/')}`);
      }
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'region' || !/^[a-z0-9_.-]+$/.test(entry.name)) {
          continue;
        }
        if (parts.length >= 2 && ['entities', 'poi', 'data'].includes(entry.name)) continue;
        await walk(join(folder, entry.name), [...parts, entry.name]);
      }
    };
    await walk(join(world, 'dimensions'), []);
    const found: string[] = [];
    for (const id of ids) {
      if (id === OVERWORLD) continue;
      for (const folders of dimensionFolders(facts.save, id)) {
        if (folders.worldSuffix !== undefined) continue;
        if (await hasRegionFiles(world, folders.region)) {
          found.push(id);
          break;
        }
      }
    }
    const rank = (id: string): number => {
      const at = FIRST_DIMENSIONS.indexOf(id);
      return at === -1 ? FIRST_DIMENSIONS.length : at;
    };
    found.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
    return [OVERWORLD, ...found].slice(0, TRYIT_DIMENSIONS_MAX);
  };

  /** A world folder named by the renderer's id, after the containment checks; throws when gone. */
  const worldOf = async (worldId: string): Promise<string> => {
    const slash = worldId.lastIndexOf('/');
    const folderId = worldId.slice(0, slash);
    const name = worldId.slice(slash + 1);
    if (slash <= 0 || !isSafeSegment(name)) {
      throw new TryItWorldError('unknown-world', 'That world is not in the list.');
    }
    const folder = (await gameFolders()).find((candidate) => candidate.id === folderId);
    const saves = folder === undefined ? null : await realSaves(folder);
    const world = saves === null ? null : await realWorld(saves, name);
    if (world === null) {
      throw new TryItWorldError(
        'unknown-world',
        'That world is no longer there. Pick it again from the list.',
      );
    }
    return world;
  };

  /** `level.dat`, read and checked as ADR 0087 D3 says. */
  const levelOf = async (
    read: WorldFileReader,
    world: string,
  ): Promise<{ bytes: Uint8Array; level: LevelSummary }> => {
    let bytes: Uint8Array | null;
    try {
      bytes = await read(join(world, 'level.dat'));
    } catch (error) {
      throw new TryItWorldError(
        'read-failed',
        `Could not read level.dat: ${error instanceof Error ? error.message : String(error)}.`,
      );
    }
    if (bytes === null) {
      throw new TryItWorldError(
        'no-level-dat',
        'This folder has no level.dat, so it is not a world.',
      );
    }
    const level = readLevelSummary(bytes);
    if (level === null) {
      throw new TryItWorldError('unreadable-level-dat', 'The world’s level.dat cannot be read.');
    }
    if (level.dataVersion !== null && level.dataVersion < FIRST_FLAT_CHUNK_DATA_VERSION) {
      throw new TryItWorldError(
        'old-format',
        `This world was last saved by Minecraft ${level.versionName ?? 'before 1.18'}. Open it once in Minecraft 1.18 or later, then try again.`,
      );
    }
    return { bytes, level };
  };

  /** The area of a request, read through `readWorldBox` (ADR 0147 D10). */
  const readAreaOf = async (
    world: string,
    read: WorldFileReader,
    request: TryItAreaRequest,
  ): Promise<TryItWorldArea> => {
    const { bytes: levelBytes, level } = await levelOf(read, world);
    const { facts, dataVersion: targetVersion } = await readFactsFor(level.dataVersion);
    // A world newer than every target is still read: its unknown blocks are left out later.
    const dataVersion = Math.max(targetVersion, level.dataVersion ?? 0);
    const warnings: string[] = [];

    let player: SinglePlayer | null = null;
    if (request.centre === 'lastStood') {
      player = await readSinglePlayer(read, world, levelBytes);
      if (player?.place == null) {
        throw new TryItWorldError(
          'no-player',
          'This world has no single player: use its spawn or type where.',
        );
      }
    }
    const place = player?.place ?? null;
    const dimension = request.dimension ?? place?.dimension ?? OVERWORLD;

    // The centre column, and where a known height starts the area.
    let centreX = 0;
    let centreZ = 0;
    let standingY: number | null = null;
    if (request.centre === 'spawn') {
      if (level.spawn === null) {
        warnings.push('The world has no spawn point; the area is centred on X 0, Z 0.');
      } else if (level.spawn.dimension !== dimension) {
        warnings.push(
          `The world spawn is in ${dimensionWords(level.spawn.dimension)}, so the area of ${dimensionWords(dimension)} is centred on X 0, Z 0.`,
        );
      } else {
        centreX = Math.floor(level.spawn.x);
        centreZ = Math.floor(level.spawn.z);
      }
    } else if (request.centre === 'lastStood' && place !== null) {
      if (place.dimension !== dimension) {
        warnings.push(
          `You last stood in ${dimensionWords(place.dimension)}, so the area of ${dimensionWords(dimension)} is centred on X 0, Z 0.`,
        );
      } else {
        centreX = Math.floor(place.x);
        centreZ = Math.floor(place.z);
        standingY = Math.floor(place.y);
      }
    } else if (typeof request.centre === 'object') {
      centreX = Math.floor(request.centre.x);
      centreZ = Math.floor(request.centre.z);
    }
    const size: TryItWorldArea['size'] = {
      x: WORLD_AREA_SIZE.x,
      y: WORLD_AREA_SIZE.y,
      z: WORLD_AREA_SIZE.z,
    };
    const originX = centreX - Math.floor(size.x / 2);
    const originZ = centreZ - Math.floor(size.z / 2);
    let originY: number;
    if (standingY !== null) {
      // The player's feet stand on the block below; that block is 8 above the area's floor.
      originY = standingY - 1 - WORLD_AREA_BELOW_TOP;
    } else {
      const column = await readWorldBox(read, world, {
        dimension,
        from: { x: centreX, y: COLUMN.minY, z: centreZ },
        to: { x: centreX, y: COLUMN.maxY, z: centreZ },
        facts,
        dataVersion,
        defaultStates: NO_DEFAULTS,
        limits: { size: [1, COLUMN.maxY - COLUMN.minY + 1, 1], blocks: 4096 },
        entityIds: NO_ENTITY,
        inflate,
      });
      const bottom = areaBottomOf(column, 63);
      originY = bottom.y;
      if (bottom.empty && column.report.chunks.read > 0) {
        warnings.push('The centre column is all air; the area starts near sea level.');
      }
    }

    const box = await readWorldBox(read, world, {
      dimension,
      from: { x: originX, y: originY, z: originZ },
      to: { x: originX + size.x - 1, y: originY + size.y - 1, z: originZ + size.z - 1 },
      facts,
      dataVersion,
      defaultStates: NO_DEFAULTS,
      limits: { size: [size.x, size.y, size.z], blocks: size.x * size.y * size.z },
      entityIds: EVERY_ENTITY,
      inflate,
    });

    // The blocks as the dense grid of ADR 0087 D5.
    if (box.palette.length + 1 > 0xffff) {
      throw new TryItWorldError(
        'too-many-states',
        'The area holds more block states than MSM can show.',
      );
    }
    const blocks = new Uint16Array(size.x * size.y * size.z);
    for (let i = 0; i < box.blocks.length; i += 4) {
      const x = box.blocks[i] as number;
      const y = box.blocks[i + 1] as number;
      const z = box.blocks[i + 2] as number;
      blocks[(y * size.z + z) * size.x + x] = (box.blocks[i + 3] as number) + 1;
    }

    let skippedBlockEntities = 0;
    const blockEntities: TryItAreaBlockEntity[] = [];
    for (const one of box.blockEntities) {
      const data = nbtJson(one.nbt);
      if (data === null || blockEntities.length >= TRYIT_AREA_BLOCK_ENTITIES_MAX) {
        skippedBlockEntities += 1;
        continue;
      }
      blockEntities.push({ pos: [one.pos[0], one.pos[1], one.pos[2]], data });
    }

    let skippedEntities = box.report.entitiesLeft;
    const entities: TryItAreaEntity[] = [];
    for (const one of box.entities) {
      const data = nbtJson(one.nbt);
      const id = typeof data?.id === 'string' ? data.id : '';
      const kind: TryItAreaEntity['kind'] | null = FRAME_IDS.has(id)
        ? 'frame'
        : STAND_IDS.has(id)
          ? 'stand'
          : typeof data?.Health === 'number'
            ? 'mob'
            : null;
      if (data === null || kind === null || entities.length >= TRYIT_AREA_ENTITIES_MAX) {
        skippedEntities += 1;
        continue;
      }
      // A frame's data hangs it; a mob's travels only when it may be a project's own.
      const keep = kind === 'frame' || (kind === 'mob' && !id.startsWith('minecraft:'));
      entities.push({
        id,
        pos: [one.pos[0], one.pos[1], one.pos[2]],
        yaw: firstNumber(data.Rotation),
        kind,
        ...(keep ? { data } : {}),
      });
    }

    const missing = box.report.chunks.missing.length + box.report.chunks.notFull.length;
    if (missing > 0) {
      warnings.push(
        `${plural(missing, 'chunk', 'chunks')} of the area ${missing === 1 ? 'is' : 'are'} not generated yet and read as air. Visit the place in Minecraft first to fill ${missing === 1 ? 'it' : 'them'} in.`,
      );
    }
    return {
      format: 1,
      world: level.name ?? basename(world),
      dataVersion: level.dataVersion ?? box.dataVersion ?? 0,
      dimension,
      origin: { x: originX, y: originY, z: originZ },
      size,
      palette: ['minecraft:air', ...box.palette],
      blocks,
      blockEntities,
      entities,
      skipped: {
        blockEntities: skippedBlockEntities,
        entities: skippedEntities,
        missingChunks: missing,
      },
      warnings,
    };
  };

  return {
    async listWorlds() {
      const worlds: TryItWorldInfo[] = [];
      for (const folder of await gameFolders()) {
        const saves = await realSaves(folder);
        if (saves === null) continue;
        let entries: string[];
        try {
          entries = (await readdir(saves, { withFileTypes: true }))
            .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
            .map((entry) => entry.name);
        } catch {
          continue;
        }
        for (const name of entries) {
          const world = await realWorld(saves, name);
          if (world === null) continue;
          const levelPath = join(world, 'level.dat');
          const level = await readSmallFile(levelPath, LEVEL_DAT_MAX_BYTES);
          if (level === null) continue;
          const summary = readLevelSummary(level);
          let lastPlayed: string | null = null;
          const played = summary?.lastPlayed ?? null;
          if (played !== null && played > 0) {
            lastPlayed = new Date(played).toISOString();
          } else {
            try {
              lastPlayed = (await stat(levelPath)).mtime.toISOString();
            } catch {
              lastPlayed = null;
            }
          }
          const iconPath = await realOrNull(join(world, 'icon.png'));
          const icon =
            iconPath !== null && isPathInside(world, iconPath)
              ? await readSmallFile(iconPath, TRYIT_ICON_MAX_BYTES)
              : null;
          const dataVersion = summary?.dataVersion ?? null;
          // The seed lives in data/minecraft/world_gen_settings.dat (B574 WS17), read through
          // the same containment as the area.
          const seed = await readWorldSeed(containedReader(world), world);
          const readable =
            summary !== null &&
            (dataVersion === null || dataVersion >= FIRST_FLAT_CHUNK_DATA_VERSION);
          // ADR 0147 D10: the save's dimensions and where its single player last stood.
          let dimensions: string[] = [OVERWORLD];
          let singlePlayer: { dimension: string } | null = null;
          if (readable) {
            try {
              dimensions = await dimensionsOf(world, (await readFactsFor(dataVersion)).facts);
            } catch {
              dimensions = [OVERWORLD];
            }
            try {
              const player = await readSinglePlayer(containedReader(world), world, level);
              if (player?.place != null) singlePlayer = { dimension: player.place.dimension };
            } catch {
              singlePlayer = null;
            }
          }
          worlds.push({
            id: `${folder.id}/${name}`,
            name: summary?.name ?? name,
            folder: name,
            gameFolder: { id: folder.id, name: folder.name, selected: folder.selected },
            lastPlayed,
            versionName: summary?.versionName ?? null,
            dataVersion,
            readable,
            icon,
            seed: seed === null ? null : seed.toString(),
            dimensions,
            singlePlayer,
          });
          if (worlds.length >= TRYIT_WORLDS_MAX) break;
        }
        if (worlds.length >= TRYIT_WORLDS_MAX) break;
      }
      // Most recently played first; ties by name.
      return worlds.sort((a, b) => {
        const left = a.lastPlayed ?? '';
        const right = b.lastPlayed ?? '';
        if (left !== right) return left < right ? 1 : -1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
    },

    async readArea(request: TryItAreaRequest): Promise<TryItWorldArea> {
      const world = await worldOf(request.worldId);
      const read = cachedReader(world);
      try {
        return await readAreaOf(world, read, request);
      } catch (error) {
        if (error instanceof TryItWorldError) throw error;
        if (error instanceof WorldBoxError) {
          throw new TryItWorldError(BOX_CODES[error.code] ?? 'read-failed', error.message);
        }
        throw new TryItWorldError(
          'read-failed',
          error instanceof Error ? error.message : String(error),
        );
      }
    },
  };
}
