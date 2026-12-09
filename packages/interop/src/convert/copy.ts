/**
 * The copy a conversion works on (ADR 0146 D3, A2, A3, A5). **The source world is never
 * written**: everything MSM changes, it changes in a copy inside a scratch folder it made.
 *
 * - {@link copyWorld} copies a world folder, leaving out the game's `session.lock` and every
 *   `*.chunker.json` (the converter would load a stranger's settings from its input folder).
 *   For a source whose chunk status the converter cannot read it then forgets the unfinished
 *   chunks in the copy ({@link pruneRegion}), and when asked it names one player as the local
 *   player in the copy's `level.dat` ({@link withLocalPlayer}).
 * - {@link listPlayers} says which players a Java world has and whether its `level.dat` names
 *   a local player, for the dialog's **Which player is you?**
 *
 * Pure over an injected file system; no Node imports. Version-shaped values (the status keys,
 * the skipped statuses) are arguments from the target's conversion facts.
 *
 * @packageDocumentation
 */

import { NbtCompound, NbtFile, NbtIntArray } from 'deepslate/nbt';
import {
  isAbsoluteInstallPath,
  isPathInside,
  isSafeSegment,
  locationPathKey,
} from '../launchers/paths';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { nbtBytes, rootPayload, stringAt, walkCompound } from '../world/nbt-bytes';
import {
  ChunkCompression,
  EXTERNAL_CHUNK_FLAG,
  fflateInflate,
  type Inflate,
  REGION_HEADER_BYTES,
  REGION_SECTOR_BYTES,
} from '../world/region';
import type { ConvertAbortSignal } from './chunker';

// ---------------------------------------------------------------------------------------------
// The file system
// ---------------------------------------------------------------------------------------------

/** The file system a conversion's copy goes through: the install file system and three more calls. */
export interface ConvertFileSystem extends InstallFileSystem {
  /**
   * A file's size in bytes and when it was last changed (milliseconds since 1970, or `null`
   * when unknown); resolves `null` when there is no file at the path.
   */
  stat(absPath: string): Promise<{ size: number; modified: number | null } | null>;
  /**
   * Copies one file without holding it in memory (a Bedrock world's table can be as large as
   * the world). Optional: without it a file is read whole and written.
   */
  copyFile?(fromAbsPath: string, toAbsPath: string): Promise<void>;
  /** The free bytes on the volume that holds the path, or `null` when it cannot be told. */
  freeBytes?(absPath: string): Promise<number | null>;
}

/** The game's lock file, which belongs to a running game and never to a copy. */
const SESSION_LOCK = 'session.lock';

/** A settings file the converter would load from its input folder. */
const CONVERTER_SETTINGS = /\.chunker\.json$/i;

/** The deepest folder a copy follows. */
const MAX_COPY_DEPTH = 32;

/** The free space a conversion needs, in world sizes: the copy, the converter's working files and the result. */
export const CONVERT_SPACE_FACTOR = 3;

// ---------------------------------------------------------------------------------------------
// Unfinished chunks
// ---------------------------------------------------------------------------------------------

/** How a copy's unfinished chunks are found. */
export interface PruneFacts {
  /**
   * The keys a chunk's status may be saved under, the source target's own first (the facts'
   * `save` status key), then the one the converter reads. The first one a chunk has counts.
   */
  statusKeys: readonly string[];
  /**
   * The statuses of chunks the converter leaves out (the facts' `run` list), with or without
   * the `minecraft:` prefix.
   */
  skippedStatuses: readonly string[];
}

/** What a pruning found. */
export interface PruneCounts {
  /** Chunks left in place: finished, or of a status the converter converts. */
  kept: number;
  /** Unfinished chunks forgotten. */
  pruned: number;
  /** Chunks left in place because their status could not be read (a compression MSM cannot read, damage). */
  unread: number;
}

function plainStatus(status: string): string {
  return status.startsWith('minecraft:') ? status.slice('minecraft:'.length) : status;
}

/**
 * A chunk's status from its uncompressed NBT: the string under the first of `statusKeys` its
 * root has, without the `minecraft:` prefix; `null` when it has none (an old chunk: finished).
 *
 * @throws when the bytes are not NBT.
 */
export function chunkStatusOf(nbt: Uint8Array, statusKeys: readonly string[]): string | null {
  const bytes = nbtBytes(nbt);
  const found = new Map<string, string>();
  walkCompound(bytes, rootPayload(bytes), (name, type, payload) => {
    // 8 is the NBT string type.
    if (type === 8 && statusKeys.includes(name)) found.set(name, stringAt(bytes, payload));
  });
  for (const key of statusKeys) {
    const status = found.get(key);
    if (status !== undefined) return plainStatus(status);
  }
  return null;
}

/**
 * Forgets the unfinished chunks of one region file (A2): the header entry of every chunk whose
 * status is one of `facts.skippedStatuses` is zeroed. The chunk's bytes stay where they are and
 * nothing else is rewritten, so the file keeps its size.
 *
 * @param region - The region file's bytes. They are not changed.
 * @param external - Reads `c.<x>.<z>.mcc` beside the region for a chunk kept outside it, by the
 *   chunk's place in the region (0 to 31 each way); `null` when there is no such file.
 * @returns The counts, and the changed bytes when a chunk was forgotten (`null` when none was).
 */
export async function pruneRegion(
  region: Uint8Array,
  facts: PruneFacts,
  options: {
    inflate?: Inflate;
    external?: (localX: number, localZ: number) => Promise<Uint8Array | null>;
  } = {},
): Promise<PruneCounts & { bytes: Uint8Array | null }> {
  const counts: PruneCounts = { kept: 0, pruned: 0, unread: 0 };
  if (region.length < REGION_HEADER_BYTES) return { ...counts, bytes: null };
  const inflate = options.inflate ?? fflateInflate;
  const skipped = new Set(facts.skippedStatuses.map(plainStatus));
  const view = new DataView(region.buffer, region.byteOffset, region.byteLength);
  let out: Uint8Array | null = null;
  for (let index = 0; index < 1024; index += 1) {
    const location = view.getUint32(index * 4);
    if (location === 0) continue;
    let status: string | null;
    try {
      const start = (location >>> 8) * REGION_SECTOR_BYTES;
      if (start < REGION_HEADER_BYTES || start + 5 > region.length) throw new Error('outside');
      const length = view.getUint32(start);
      const type = view.getUint8(start + 4);
      let stored: Uint8Array | null;
      if ((type & EXTERNAL_CHUNK_FLAG) !== 0) {
        stored = (await options.external?.(index & 31, index >> 5)) ?? null;
      } else {
        if (length < 1 || start + 4 + length > region.length) throw new Error('cut short');
        stored = region.subarray(start + 5, start + 4 + length);
      }
      if (stored === null) throw new Error('missing');
      const compression = type & ~EXTERNAL_CHUNK_FLAG & 0xff;
      let nbt: Uint8Array;
      if (compression === ChunkCompression.none) nbt = stored;
      else if (compression === ChunkCompression.gzip) nbt = inflate(stored, 'gzip');
      else if (compression === ChunkCompression.zlib) nbt = inflate(stored, 'zlib');
      else throw new Error('unknown compression');
      status = chunkStatusOf(nbt, facts.statusKeys);
    } catch {
      counts.unread += 1;
      continue;
    }
    if (status !== null && skipped.has(status)) {
      out ??= region.slice();
      new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(index * 4, 0);
      counts.pruned += 1;
    } else {
      counts.kept += 1;
    }
  }
  return { ...counts, bytes: out };
}

/** A region file's name and the region it is: `r.<x>.<z>.mca`. */
const REGION_FILE = /^r\.(-?\d+)\.(-?\d+)\.mca$/;

async function pruneFolder(
  files: ConvertFileSystem,
  dir: string,
  depth: number,
  facts: PruneFacts,
  inflate: Inflate | undefined,
  counts: PruneCounts,
  signal: ConvertAbortSignal | undefined,
): Promise<void> {
  if (depth > MAX_COPY_DEPTH) return;
  const entries = await files.readDir(dir);
  for (const entry of entries) {
    if (signal?.aborted === true) throw new CancelledError();
    if (!isSafeSegment(entry.name)) continue;
    const path = joinInstallPath(dir, entry.name);
    if (entry.kind === 'directory') {
      // Chunks live in the `region` folders; the entity and point-of-interest files hold no status.
      if (entry.name === 'entities' || entry.name === 'poi') continue;
      await pruneFolder(files, path, depth + 1, facts, inflate, counts, signal);
      continue;
    }
    const region = REGION_FILE.exec(entry.name);
    if (region === null || !/(?:^|[/\\])region$/.test(dir)) continue;
    const regionX = Number(region[1]);
    const regionZ = Number(region[2]);
    const result = await pruneRegion(await files.readFile(path), facts, {
      ...(inflate === undefined ? {} : { inflate }),
      external: async (localX, localZ) => {
        const name = `c.${regionX * 32 + localX}.${regionZ * 32 + localZ}.mcc`;
        const external = joinInstallPath(dir, name);
        return (await files.exists(external)) ? files.readFile(external) : null;
      },
    });
    counts.kept += result.kept;
    counts.pruned += result.pruned;
    counts.unread += result.unread;
    if (result.bytes !== null) await files.writeFile(path, result.bytes);
  }
}

// ---------------------------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------------------------

/** How a Java world keeps its players, one entry a layout, the newest first. */
export interface JavaPlayerLayout {
  /** The folder of the players' files (`<uuid>.dat`), under the world folder, with `/`. */
  folder: string;
  /**
   * How `level.dat`'s `Data` names the local player in this layout: the player's UUID as four
   * ints under `key`, or the player's own data as a compound under `key`.
   */
  local: { kind: 'uuid' | 'embedded'; key: string };
}

/**
 * The two layouts Java worlds have had (ADR 0146 A3: the newer one's key verify at
 * implementation on a world the single-player game saved; the folders are the ones Export as a
 * Map knows).
 */
export const JAVA_PLAYER_LAYOUTS: readonly JavaPlayerLayout[] = [
  { folder: 'players/data', local: { kind: 'uuid', key: 'singleplayer_uuid' } },
  { folder: 'playerdata', local: { kind: 'embedded', key: 'Player' } },
];

/** The file a server keeps players' names in, beside its world folder. */
const USER_CACHE = 'usercache.json';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A UUID in its lower-case dashed form, from any spelling of its 32 hex digits; `null` otherwise. */
export function normaliseUuid(uuid: string): string | null {
  const hex = uuid.replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A UUID as the four signed ints the game saves. */
export function uuidInts(uuid: string): [number, number, number, number] | null {
  const hex = normaliseUuid(uuid)?.replace(/-/g, '');
  if (hex === undefined) return null;
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 8), 16) | 0;
  return [part(0), part(8), part(16), part(24)];
}

function uuidOfInts(ints: readonly number[]): string | null {
  if (ints.length !== 4) return null;
  return normaliseUuid(ints.map((int) => (int >>> 0).toString(16).padStart(8, '0')).join(''));
}

/** One player file of a world. */
export interface WorldPlayer {
  /** The player's UUID, lower-case with dashes. */
  uuid: string;
  /** The name a server's `usercache.json` gives, or `null`. */
  name: string | null;
  /** When the file was last changed (milliseconds since 1970), or `null`. */
  modified: number | null;
  /** The layout's folder the file is in. */
  folder: string;
}

/** {@link listPlayers}' answer. */
export interface WorldPlayers {
  /** The player files, newest first; without a date, by UUID. */
  players: WorldPlayer[];
  /**
   * The local player `level.dat` names: a UUID, `embedded` when the player's data is inside
   * `level.dat` itself, or `null` when it names none (a server's world). Only a world with a
   * local player has a player the converter carries.
   */
  local: { kind: 'uuid'; uuid: string; hasFile: boolean } | { kind: 'embedded' } | null;
}

function parentFolder(path: string): string | null {
  const trimmed = path.replace(/[/\\]+$/, '');
  const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return at <= 0 ? null : trimmed.slice(0, at);
}

async function userCacheNames(
  files: Pick<InstallFileSystem, 'exists' | 'readFile'>,
  worldDir: string,
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const parent = parentFolder(worldDir);
  for (const dir of [worldDir, ...(parent === null ? [] : [parent])]) {
    const path = joinInstallPath(dir, USER_CACHE);
    try {
      if (!(await files.exists(path))) continue;
      const list: unknown = JSON.parse(new TextDecoder().decode(await files.readFile(path)));
      if (!Array.isArray(list)) continue;
      for (const entry of list.slice(0, 10_000)) {
        const record = entry as { name?: unknown; uuid?: unknown } | null;
        if (typeof record?.name !== 'string' || typeof record.uuid !== 'string') continue;
        const uuid = normaliseUuid(record.uuid);
        // A player's name: letters, digits and underscores; anything else is not shown.
        if (uuid !== null && /^[A-Za-z0-9_]{1,32}$/.test(record.name) && !names.has(uuid)) {
          names.set(uuid, record.name);
        }
      }
    } catch {
      // An unreadable cache gives no names.
    }
  }
  return names;
}

function levelData(bytes: Uint8Array): { file: NbtFile; data: NbtCompound } | null {
  try {
    const file = NbtFile.read(bytes);
    const data = file.root.get('Data');
    return data?.isCompound() ? { file, data } : null;
  } catch {
    return null;
  }
}

/**
 * The players of a Java world and whether `level.dat` names a local player (A3). Read-only;
 * never throws: a world it cannot read has no players and no local player.
 *
 * Names come from `usercache.json` in the world folder or the folder above it (a server keeps
 * it beside the world); dates from the files.
 */
export async function listPlayers(
  source: string,
  deps: {
    files: Pick<ConvertFileSystem, 'exists' | 'readDir' | 'readFile' | 'stat'>;
    layouts?: readonly JavaPlayerLayout[];
  },
): Promise<WorldPlayers> {
  const { files } = deps;
  const layouts = deps.layouts ?? JAVA_PLAYER_LAYOUTS;
  const players: WorldPlayer[] = [];
  const seen = new Set<string>();
  let names: Map<string, string> | null = null;
  for (const layout of layouts) {
    const dir = joinInstallPath(source, layout.folder);
    try {
      if (!(await files.exists(dir))) continue;
      for (const entry of await files.readDir(dir)) {
        if (entry.kind !== 'file' || !entry.name.endsWith('.dat')) continue;
        const uuid = entry.name.slice(0, -'.dat'.length).toLowerCase();
        if (!UUID.test(uuid) || seen.has(uuid)) continue;
        seen.add(uuid);
        names ??= await userCacheNames(files, source);
        const stat = await files.stat(joinInstallPath(dir, entry.name)).catch(() => null);
        players.push({
          uuid,
          name: names.get(uuid) ?? null,
          modified: stat?.modified ?? null,
          folder: layout.folder,
        });
      }
    } catch {
      // A folder that cannot be listed has no players to offer.
    }
  }
  players.sort(
    (a, b) =>
      (b.modified ?? Number.NEGATIVE_INFINITY) - (a.modified ?? Number.NEGATIVE_INFINITY) ||
      (a.uuid < b.uuid ? -1 : a.uuid > b.uuid ? 1 : 0),
  );

  let local: WorldPlayers['local'] = null;
  try {
    const path = joinInstallPath(source, 'level.dat');
    const level = (await files.exists(path)) ? levelData(await files.readFile(path)) : null;
    if (level !== null) {
      for (const layout of layouts) {
        const tag = level.data.get(layout.local.key);
        if (tag === undefined) continue;
        if (layout.local.kind === 'embedded' && tag.isCompound()) {
          local = { kind: 'embedded' };
          break;
        }
        if (layout.local.kind === 'uuid' && tag.isIntArray()) {
          const uuid = uuidOfInts(tag.getItems().map((item) => item.getAsNumber()));
          if (uuid === null) continue;
          local = { kind: 'uuid', uuid, hasFile: seen.has(uuid) };
          break;
        }
      }
    }
  } catch {
    local = null;
  }
  return { players, local };
}

/**
 * A `level.dat` that names `uuid` as the local player (A3), in the way `layout` says: the UUID
 * as four ints, or the player's own data (`playerFile`, the bytes of `<uuid>.dat`) inside
 * `level.dat`. The compression of the file is kept.
 *
 * @returns The new bytes, or `null` when `level.dat` or the player's file is not readable NBT
 *   or the UUID is not one.
 */
export function withLocalPlayer(
  levelDat: Uint8Array,
  uuid: string,
  layout: JavaPlayerLayout,
  playerFile?: Uint8Array,
): Uint8Array | null {
  const level = levelData(levelDat);
  const ints = uuidInts(uuid);
  if (level === null || ints === null) return null;
  try {
    if (layout.local.kind === 'uuid') {
      level.data.set(layout.local.key, new NbtIntArray(ints));
    } else {
      if (playerFile === undefined) return null;
      const player = NbtFile.read(playerFile).root;
      if (!(player instanceof NbtCompound)) return null;
      level.data.set(layout.local.key, player);
    }
    return level.file.write();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The copy
// ---------------------------------------------------------------------------------------------

/** Options of {@link copyWorld}. */
export interface CopyWorldOptions {
  files: ConvertFileSystem;
  /** The copy's folder name inside the scratch folder (default `source`); one safe segment. */
  name?: string;
  /**
   * Forget the copy's unfinished chunks: given for a source whose target saves a chunk's status
   * under a key the converter cannot read, so it would take every started chunk for a finished
   * one (A2). Left out for every other source: the converter skips unfinished chunks itself.
   */
  prune?: PruneFacts;
  /**
   * The UUID of the player to name as the local player in the copy's `level.dat` (A3): the
   * dialog's answer to **Which player is you?** for a world that names none.
   */
  localPlayer?: string;
  layouts?: readonly JavaPlayerLayout[];
  /** Decompression for the pruning; defaults to `fflate`. */
  inflate?: Inflate;
  /** How many world sizes must be free in the scratch folder (default {@link CONVERT_SPACE_FACTOR}). */
  spaceFactor?: number;
  /** Cancel: the copy made so far is deleted. */
  signal?: ConvertAbortSignal;
  /** Called as files are copied, with the bytes done and the world's size. */
  onProgress?: (done: { bytes: number; totalBytes: number }) => void;
}

/** Why {@link copyWorld} made no copy. */
export type CopyWorldRefusal =
  /** The source folder has no `level.dat`. */
  | 'convert.not-a-world'
  /** The scratch folder is not absolute, lies inside the source, or already holds the copy's folder. */
  | 'convert.bad-scratch'
  /** Less than the needed space is free. */
  | 'convert.no-space'
  /** `localPlayer` is not a player file of the world. */
  | 'convert.no-player'
  /** A file could not be read or written. */
  | 'convert.copy-failed'
  | 'convert.cancelled';

/** {@link copyWorld}'s answer: never throws. */
export type CopyWorldResult =
  | {
      ok: true;
      /** The copy's folder: `<scratch>/<name>`. */
      copy: string;
      /** Files copied and their bytes: the source's size on disk. */
      files: number;
      bytes: number;
      /** The free bytes found before the copy, or `null` when they could not be told (no check was made). */
      freeBytes: number | null;
      /** Files left out of the copy, relative to the world folder with `/`: the lock, converter settings, unsafe names. */
      leftOut: string[];
      /** What the pruning found; `null` when none was asked for. */
      pruned: PruneCounts | null;
      /** The player named as the local player in the copy, or `null`. */
      localPlayer: string | null;
    }
  | {
      ok: false;
      code: CopyWorldRefusal;
      /** A sentence for the user. */
      message: string;
      /** For `convert.no-space`: the bytes needed and the bytes free. */
      neededBytes?: number;
      freeBytes?: number;
    };

class CancelledError extends Error {}

interface Listed {
  /** Relative to the world folder, with `/`. */
  relative: string;
  size: number;
}

async function listWorld(
  files: ConvertFileSystem,
  root: string,
  relative: string,
  depth: number,
  found: { files: Listed[]; folders: string[]; leftOut: string[] },
  signal: ConvertAbortSignal | undefined,
): Promise<void> {
  if (depth > MAX_COPY_DEPTH) return;
  const dir = relative === '' ? root : joinInstallPath(root, relative);
  for (const entry of await files.readDir(dir)) {
    if (signal?.aborted === true) throw new CancelledError();
    const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
    if (
      !isSafeSegment(entry.name) ||
      (entry.kind === 'file' &&
        ((depth === 0 && entry.name === SESSION_LOCK) || CONVERTER_SETTINGS.test(entry.name)))
    ) {
      found.leftOut.push(path);
      continue;
    }
    if (entry.kind === 'directory') {
      found.folders.push(path);
      await listWorld(files, root, path, depth + 1, found, signal);
    } else {
      const stat = await files.stat(joinInstallPath(root, path));
      if (stat !== null) found.files.push({ relative: path, size: stat.size });
    }
  }
}

/**
 * Copies a world folder into `<scratch>/<name>` and makes the copy ready for the converter.
 * The source is only listed and read.
 *
 * 1. The world is measured and the free space checked: {@link CONVERT_SPACE_FACTOR} times its
 *    size must be free where the scratch folder is (when the file system can tell).
 * 2. Every file is copied but `session.lock`, any `*.chunker.json` and names that are not safe
 *    path segments.
 * 3. With `prune`, the unfinished chunks are forgotten in the copy's region files.
 * 4. With `localPlayer`, the copy's `level.dat` names that player.
 *
 * On a refusal after the copy was started (a failure, a cancel, an unknown player) the copy's
 * folder is deleted again.
 *
 * @param source - The world folder (the one that holds `level.dat`), Java or Bedrock.
 * @param scratch - The folder MSM made for this conversion; outside the source.
 */
export async function copyWorld(
  source: string,
  scratch: string,
  options: CopyWorldOptions,
): Promise<CopyWorldResult> {
  const { files, signal } = options;
  const name = options.name ?? 'source';
  const refuse = (
    code: CopyWorldRefusal,
    message: string,
    extra: { neededBytes?: number; freeBytes?: number } = {},
  ): CopyWorldResult => ({ ok: false, code, message, ...extra });
  if (
    !isAbsoluteInstallPath(source) ||
    !isAbsoluteInstallPath(scratch) ||
    !isSafeSegment(name) ||
    isPathInside(source, scratch) ||
    isPathInside(scratch, source) ||
    locationPathKey(scratch) === locationPathKey(source)
  ) {
    return refuse(
      'convert.bad-scratch',
      'The world was not copied: the working folder for the conversion is not a folder of its own.',
    );
  }
  const copy = joinInstallPath(scratch, name);
  let started = false;
  try {
    if (!(await files.exists(joinInstallPath(source, 'level.dat')))) {
      return refuse(
        'convert.not-a-world',
        'This folder is not a Minecraft world: it has no level.dat.',
      );
    }
    if (await files.exists(copy)) {
      return refuse(
        'convert.bad-scratch',
        'The world was not copied: the working folder for the conversion is already in use.',
      );
    }
    const found = { files: [] as Listed[], folders: [] as string[], leftOut: [] as string[] };
    await listWorld(files, source, '', 0, found, signal);
    const totalBytes = found.files.reduce((sum, file) => sum + file.size, 0);

    await files.mkdirp(scratch);
    const free = (await files.freeBytes?.(scratch)) ?? null;
    const needed = totalBytes * (options.spaceFactor ?? CONVERT_SPACE_FACTOR);
    if (free !== null && free < needed) {
      return refuse(
        'convert.no-space',
        'There is not enough free space to convert this world. A conversion needs about three times the size of the world.',
        { neededBytes: needed, freeBytes: free },
      );
    }

    const layouts = options.layouts ?? JAVA_PLAYER_LAYOUTS;
    let playerLayout: JavaPlayerLayout | null = null;
    let localPlayer: string | null = null;
    if (options.localPlayer !== undefined) {
      localPlayer = normaliseUuid(options.localPlayer);
      const copied = new Set(found.files.map((file) => file.relative));
      playerLayout =
        localPlayer === null
          ? null
          : (layouts.find((layout) => copied.has(`${layout.folder}/${localPlayer}.dat`)) ?? null);
      if (localPlayer === null || playerLayout === null) {
        return refuse('convert.no-player', 'The player chosen is not a player of this world.');
      }
    }

    started = true;
    await files.mkdirp(copy);
    for (const folder of found.folders) await files.mkdirp(joinInstallPath(copy, folder));
    let bytes = 0;
    for (const file of found.files) {
      if (signal?.aborted === true) throw new CancelledError();
      const from = joinInstallPath(source, file.relative);
      const to = joinInstallPath(copy, file.relative);
      if (files.copyFile !== undefined) await files.copyFile(from, to);
      else await files.writeFile(to, await files.readFile(from));
      bytes += file.size;
      try {
        options.onProgress?.({ bytes, totalBytes });
      } catch {
        // A listener's mistake must not end the copy.
      }
    }

    let pruned: PruneCounts | null = null;
    if (options.prune !== undefined) {
      pruned = { kept: 0, pruned: 0, unread: 0 };
      await pruneFolder(files, copy, 0, options.prune, options.inflate, pruned, signal);
    }

    if (localPlayer !== null && playerLayout !== null) {
      const levelPath = joinInstallPath(copy, 'level.dat');
      const changed = withLocalPlayer(
        await files.readFile(levelPath),
        localPlayer,
        playerLayout,
        playerLayout.local.kind === 'embedded'
          ? await files.readFile(joinInstallPath(copy, playerLayout.folder, `${localPlayer}.dat`))
          : undefined,
      );
      if (changed === null) {
        await files.remove(copy);
        return refuse(
          'convert.no-player',
          'The player chosen could not be made the local player: the level.dat of the world could not be read.',
        );
      }
      await files.writeFile(levelPath, changed);
    }

    return {
      ok: true,
      copy,
      files: found.files.length,
      bytes: totalBytes,
      freeBytes: free,
      leftOut: found.leftOut.sort(),
      pruned,
      localPlayer,
    };
  } catch (error) {
    if (started) {
      try {
        await files.remove(copy);
      } catch {
        // The scratch folder as a whole is removed by the caller.
      }
    }
    if (error instanceof CancelledError) {
      return refuse('convert.cancelled', 'The conversion was cancelled. Nothing was kept.');
    }
    return refuse(
      'convert.copy-failed',
      `The world could not be copied: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
