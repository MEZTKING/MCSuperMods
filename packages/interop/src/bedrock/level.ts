/**
 * A Bedrock world's `level.dat` and the world as a whole (ADR 0146 A7): two little-endian int32
 * (the storage version; the length of the NBT that follows) and one compound. The world's name
 * is `LevelName`, else the `levelname.txt` beside it; its Bedrock version is
 * `lastOpenedWithVersion`, not the storage version, which several versions share.
 *
 * @packageDocumentation
 */

import { BedrockReadError, type BedrockResult, bedrockAttempt } from './errors';
import type { BedrockLayoutFacts } from './keys';
import { type BedrockFiles, LevelDb, type LevelDbOptions } from './leveldb';
import { type BedrockNbtCompound, nbtLong, nbtNumber, nbtString, readNbt, writeNbt } from './nbt';

/** The file names of a Bedrock world folder. */
export const BEDROCK_LEVEL_DAT = 'level.dat';
export const BEDROCK_LEVEL_NAME_FILE = 'levelname.txt';
export const BEDROCK_DB_FOLDER = 'db';

/** The largest `level.dat` read (the game's are a few kilobytes). */
export const BEDROCK_LEVEL_DAT_MAX_BYTES = 16 * 1024 * 1024;

/** A `level.dat` as stored. */
export interface BedrockLevelDat {
  /** The header's first int: the storage version. */
  storageVersion: number;
  /** The header's second int: the length the file says its NBT has. */
  declaredLength: number;
  /** The length the NBT really has. */
  actualLength: number;
  root: BedrockNbtCompound;
}

/** What {@link readBedrockLevel} finds. */
export interface BedrockLevel {
  /** `LevelName`, else `levelname.txt`, trimmed; `null` when both are missing or blank. */
  name: string | null;
  /** `lastOpenedWithVersion` (five ints, the first three the version), or `null`. */
  version: number[] | null;
  /** The first three parts of `version` joined with dots, or `null`. */
  versionName: string | null;
  /** `RandomSeed`. */
  seed: bigint | null;
  /** `SpawnX`, `SpawnY`, `SpawnZ`. */
  spawn: { x: number; y: number; z: number } | null;
  /** The header's storage version. */
  storageVersion: number;
  /** Whether the facts know that storage version; `false` is a warning, not a refusal. */
  storageVersionKnown: boolean;
  /** `NetworkVersion`, or `null`. */
  networkVersion: number | null;
  /** `GameType`, or `null`. */
  gameType: number | null;
  /** `LastPlayed` in seconds since 1970, or `null`. */
  lastPlayed: number | null;
  /** The whole compound, tagged, for whoever needs more. */
  root: BedrockNbtCompound;
}

/**
 * Parses a `level.dat`.
 *
 * @throws BedrockReadError `bad-level-dat`.
 */
export function readBedrockLevelDat(bytes: Uint8Array): BedrockLevelDat {
  if (bytes.length < 9) {
    throw new BedrockReadError('bad-level-dat', 'This world’s level.dat is too short to read.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const { root, end } = readNbt(bytes, 8);
    return {
      storageVersion: view.getInt32(0, true),
      declaredLength: view.getInt32(4, true),
      actualLength: end - 8,
      root,
    };
  } catch {
    throw new BedrockReadError(
      'bad-level-dat',
      'This world’s level.dat is not a Bedrock level file MSM can read.',
    );
  }
}

/** A `level.dat`'s bytes from a storage version and a compound (the header's length is set). */
export function writeBedrockLevelDat(storageVersion: number, root: BedrockNbtCompound): Uint8Array {
  const nbt = writeNbt(root);
  const out = new Uint8Array(8 + nbt.length);
  const view = new DataView(out.buffer);
  view.setInt32(0, storageVersion, true);
  view.setInt32(4, nbt.length, true);
  out.set(nbt, 8);
  return out;
}

/** The summary of a parsed `level.dat`; `nameFile` is the text of `levelname.txt`, if any. */
export function summariseBedrockLevel(
  level: BedrockLevelDat,
  facts: Pick<BedrockLayoutFacts, 'storageVersions'>,
  nameFile?: string,
): BedrockLevel {
  const { root } = level;
  const named = (nbtString(root, 'LevelName') ?? '').trim();
  const fromFile = (nameFile ?? '').trim();
  const opened = root.v.lastOpenedWithVersion;
  let version: number[] | null = null;
  if (opened?.t === 9) {
    const parts = opened.v.map((item) => (item.t === 3 ? item.v : Number.NaN));
    if (parts.length >= 3 && parts.every((part) => Number.isInteger(part))) version = parts;
  }
  const x = nbtNumber(root, 'SpawnX');
  const y = nbtNumber(root, 'SpawnY');
  const z = nbtNumber(root, 'SpawnZ');
  const lastPlayed = nbtLong(root, 'LastPlayed');
  return {
    name: named !== '' ? named : fromFile !== '' ? fromFile : null,
    version,
    versionName: version === null ? null : version.slice(0, 3).join('.'),
    seed: nbtLong(root, 'RandomSeed') ?? null,
    spawn: x === undefined || y === undefined || z === undefined ? null : { x, y, z },
    storageVersion: level.storageVersion,
    storageVersionKnown: facts.storageVersions.includes(level.storageVersion),
    networkVersion: nbtNumber(root, 'NetworkVersion') ?? null,
    gameType: nbtNumber(root, 'GameType') ?? null,
    lastPlayed: lastPlayed === undefined ? null : Number(lastPlayed),
    root,
  };
}

async function readLevel(
  world: BedrockFiles,
  facts: Pick<BedrockLayoutFacts, 'storageVersions'>,
): Promise<BedrockLevel> {
  let names: string[];
  try {
    names = await world.list();
  } catch {
    names = [];
  }
  if (!names.includes(BEDROCK_LEVEL_DAT)) {
    throw new BedrockReadError(
      'no-level-dat',
      'This folder has no level.dat, so it is not a Bedrock world.',
    );
  }
  // Read by range, so a file that is not a level file at all is never read whole.
  const bytes = await world.readRange(BEDROCK_LEVEL_DAT, 0, BEDROCK_LEVEL_DAT_MAX_BYTES + 1);
  if (bytes.length > BEDROCK_LEVEL_DAT_MAX_BYTES) {
    throw new BedrockReadError('bad-level-dat', 'This world’s level.dat is far too large.');
  }
  let nameFile: string | undefined;
  if (names.includes(BEDROCK_LEVEL_NAME_FILE)) {
    try {
      const text = await world.readRange(BEDROCK_LEVEL_NAME_FILE, 0, 4096);
      nameFile = new TextDecoder('utf-8').decode(text);
    } catch {
      // The name file is a courtesy: the world reads without it.
    }
  }
  return summariseBedrockLevel(readBedrockLevelDat(bytes), facts, nameFile);
}

/**
 * Reads a world folder's `level.dat` (and `levelname.txt` when `LevelName` is blank).
 *
 * @param world The files of the world folder itself (not of its `db/`).
 * @returns The level, or `no-level-dat`, `bad-level-dat` or `read-failed`. Never throws.
 */
export function readBedrockLevel(
  world: BedrockFiles,
  facts: Pick<BedrockLayoutFacts, 'storageVersions'>,
): Promise<BedrockResult<BedrockLevel>> {
  return bedrockAttempt(() => readLevel(world, facts));
}

/** The two folders of a Bedrock world, as the reader takes them. */
export interface BedrockWorldFiles {
  /** The world folder: `level.dat`, `levelname.txt`. */
  world: BedrockFiles;
  /** Its `db/` folder: the LevelDB database. */
  db: BedrockFiles;
}

/** A Bedrock world opened read-only: its level and its database. */
export interface BedrockWorld {
  level: BedrockLevel;
  db: LevelDb;
  /** Lets go of the files. */
  close(): Promise<void>;
}

/**
 * Opens a Bedrock world read-only: `level.dat`, then the database (its manifest and logs; no
 * table until something is asked for). Nothing is written, locked or deleted.
 *
 * @returns The world, or why it cannot be opened. Never throws.
 */
export function openBedrockWorld(
  files: BedrockWorldFiles,
  facts: Pick<BedrockLayoutFacts, 'storageVersions'>,
  options: LevelDbOptions,
): Promise<BedrockResult<BedrockWorld>> {
  return bedrockAttempt(async () => {
    const level = await readLevel(files.world, facts);
    const db = await LevelDb.open(files.db, options);
    return {
      level,
      db,
      close: async () => {
        await db.close();
        await files.world.close?.();
      },
    };
  });
}

/**
 * Files held in memory as a {@link BedrockFiles}: the in-memory path of the tests and of a small
 * `.mcworld`. `prefix` picks a folder of the map (`'db/'`); names are what follows it, and files
 * in deeper folders are not listed.
 */
export function memoryBedrockFiles(
  files: ReadonlyMap<string, Uint8Array>,
  prefix = '',
): BedrockFiles {
  const at = (name: string): Uint8Array => {
    const bytes = files.get(`${prefix}${name}`);
    if (bytes === undefined) throw new Error(`No file ${prefix}${name}.`);
    return bytes;
  };
  return {
    list: async () => {
      const names: string[] = [];
      for (const path of files.keys()) {
        if (!path.startsWith(prefix)) continue;
        const name = path.slice(prefix.length);
        if (name !== '' && !name.includes('/')) names.push(name);
      }
      return names;
    },
    read: async (name) => at(name),
    readRange: async (name, from, length) => at(name).subarray(from, from + length),
  };
}

/** The two folders of a world held in memory, by forward-slash paths from the world folder. */
export function memoryBedrockWorldFiles(files: ReadonlyMap<string, Uint8Array>): BedrockWorldFiles {
  return {
    world: memoryBedrockFiles(files),
    db: memoryBedrockFiles(files, `${BEDROCK_DB_FOLDER}/`),
  };
}
