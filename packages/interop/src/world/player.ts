/**
 * Where a save's single player last stood (ADR 0147 D10 and A10), for Try it's **Where I last
 * stood**. A 26.x single-player save keeps no player in `level.dat`: `Data.singleplayer_uuid`
 * (four ints) names `players/data/<uuid>.dat`, which holds `Pos`, `Dimension` and `Rotation`
 * (measured on both 26.x targets, B1156 TQ9; `convert/copy.ts` pairs the two the same way).
 * Saves of 1.18 to 1.21 keep the player inside `level.dat` as `Data.Player`, which is read too.
 * A dedicated server's save names no single player, so it has none here.
 *
 * Pure and read-only: the caller hands over a reader of whole files.
 *
 * @packageDocumentation
 */

import { type NbtCompound, NbtFile, type NbtTag } from 'deepslate/nbt';
import type { WorldFileReader } from './area';

/** The folder of a 26.x save's player files, under the world folder. */
export const PLAYER_DATA_FOLDER = 'players/data';

/** The largest player file read, in bytes. */
export const PLAYER_FILE_MAX_BYTES = 16 * 1024 * 1024;

/** Where a player is: its feet, its dimension and the way it looks. */
export interface PlayerPlace {
  x: number;
  y: number;
  z: number;
  /** The dimension's id, such as `minecraft:the_nether`. */
  dimension: string;
  /** Degrees; 0 looks south. */
  yaw: number;
  pitch: number;
}

/** The single player a save names, and where it last stood. */
export interface SinglePlayer {
  /** `file` for a 26.x save (`players/data/<uuid>.dat`), `level` for `Data.Player` of an older one. */
  source: 'file' | 'level';
  /** The player's UUID, lower case with dashes; `null` when `level.dat` holds the player itself. */
  uuid: string | null;
  /** The player file, under the world folder; `null` for `Data.Player`. */
  file: string | null;
  /** Where it last stood; `null` when its file is missing or holds no position. */
  place: PlayerPlace | null;
}

/** Dimension numbers of saves older than 1.16. */
const OLD_DIMENSIONS: Readonly<Record<number, string>> = {
  0: 'minecraft:overworld',
  [-1]: 'minecraft:the_nether',
  1: 'minecraft:the_end',
};

function asCompound(tag: NbtTag | undefined): NbtCompound | null {
  return tag?.isCompound() ? tag : null;
}

/** The root compound of NBT bytes (gzip, zlib or none), or `null`. */
function rootOf(bytes: Uint8Array): NbtCompound | null {
  try {
    return NbtFile.read(bytes).root;
  } catch {
    return null;
  }
}

/** A UUID's four ints as its lower-case dashed form, or `null` when they are not four. */
export function uuidOfInts(ints: readonly number[]): string | null {
  if (ints.length !== 4) return null;
  const hex = ints.map((int) => (int >>> 0).toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The file of a player by UUID, under the world folder. */
export function playerFile(uuid: string): string {
  return `${PLAYER_DATA_FOLDER}/${uuid}.dat`;
}

/** A list tag's first `count` numbers, or `null` when it holds fewer. */
function numbers(tag: NbtTag | undefined, count: number): number[] | null {
  if (tag === undefined || !tag.isListOrArray()) return null;
  const items = tag.getItems();
  if (items.length < count) return null;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const item = items[i] as NbtTag;
    if (!item.isNumber()) return null;
    const value = item.getAsNumber();
    if (!Number.isFinite(value)) return null;
    out.push(value);
  }
  return out;
}

/**
 * Where a player compound (a player file's root, or `Data.Player`) stands: `Pos`, `Dimension`
 * (a string; a number in saves older than 1.16; the Overworld when missing) and `Rotation`.
 *
 * @returns The place, or `null` when the compound has no readable `Pos`.
 */
export function playerPlaceOf(player: NbtCompound): PlayerPlace | null {
  const pos = numbers(player.get('Pos'), 3);
  if (pos === null) return null;
  const rotation = numbers(player.get('Rotation'), 2) ?? [0, 0];
  const dimensionTag = player.get('Dimension');
  let dimension = 'minecraft:overworld';
  if (dimensionTag?.isString()) {
    const text = dimensionTag.getAsString();
    if (text !== '') dimension = text.includes(':') ? text : `minecraft:${text}`;
  } else if (dimensionTag?.isNumber()) {
    dimension = OLD_DIMENSIONS[dimensionTag.getAsNumber()] ?? dimension;
  }
  return {
    x: pos[0] as number,
    y: pos[1] as number,
    z: pos[2] as number,
    dimension,
    yaw: rotation[0] as number,
    pitch: rotation[1] as number,
  };
}

/** Where a player file's player stands, or `null` when the bytes are not a player file. */
export function readPlayerPlace(bytes: Uint8Array): PlayerPlace | null {
  const root = rootOf(bytes);
  return root === null ? null : playerPlaceOf(root);
}

/**
 * The single player `level.dat` names: `Data.singleplayer_uuid` (26.x) or `Data.Player`
 * (older saves).
 *
 * @returns The UUID, `embedded` when `level.dat` holds the player, or `null` when it names none
 *   (a server's save) or cannot be read.
 */
export function singlePlayerOf(
  levelDat: Uint8Array,
): { kind: 'uuid'; uuid: string } | { kind: 'embedded'; place: PlayerPlace | null } | null {
  const data = asCompound(rootOf(levelDat)?.get('Data'));
  if (data === null) return null;
  const ids = data.get('singleplayer_uuid');
  if (ids?.isIntArray()) {
    const uuid = uuidOfInts(ids.getItems().map((item) => item.getAsNumber()));
    if (uuid !== null) return { kind: 'uuid', uuid };
  }
  const player = asCompound(data.get('Player'));
  if (player !== null) return { kind: 'embedded', place: playerPlaceOf(player) };
  return null;
}

function trimSlashes(dir: string): string {
  return dir.replace(/[/\\]+$/, '');
}

/**
 * The save's single player and where it last stood.
 *
 * @param readFile - Reads one whole file of the save; `null` when it does not exist.
 * @param worldDir - The world folder (the one that holds `level.dat`).
 * @param levelDat - `level.dat`'s bytes when the caller has read them already.
 * @returns `null` when the save names no single player (a server's save) or `level.dat` is
 *   missing or unreadable. A player file that is missing, too large or unreadable gives a
 *   player with no place.
 */
export async function readSinglePlayer(
  readFile: WorldFileReader,
  worldDir: string,
  levelDat?: Uint8Array,
): Promise<SinglePlayer | null> {
  const dir = trimSlashes(worldDir);
  const level = levelDat ?? (await readFile(`${dir}/level.dat`));
  if (level === null) return null;
  const named = singlePlayerOf(level);
  if (named === null) return null;
  if (named.kind === 'embedded') {
    return { source: 'level', uuid: null, file: null, place: named.place };
  }
  const file = playerFile(named.uuid);
  const bytes = await readFile(`${dir}/${file}`);
  const place =
    bytes === null || bytes.length > PLAYER_FILE_MAX_BYTES ? null : readPlayerPlace(bytes);
  return { source: 'file', uuid: named.uuid, file, place };
}
