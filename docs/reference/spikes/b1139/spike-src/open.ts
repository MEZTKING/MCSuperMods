/**
 * B1139 spike, throwaway: opens a Bedrock world folder, or a `.mcworld` held in memory, for the
 * reader. The reader itself has no node import; this file is the "injected file reader".
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fflate } from './deps.ts';
import { type DbFiles, type Inflate, LevelDb, type OpenOptions } from './leveldb.ts';

/** zlib through fflate, the library `@msm/interop` already ships. */
export const inflate: Inflate = (bytes, raw) =>
  raw ? fflate.inflateSync(bytes) : fflate.unzlibSync(bytes);

export interface OpenWorld {
  levelDat: Uint8Array;
  levelName: string | undefined;
  db: LevelDb;
  files: string[];
}

export function folderFiles(dbDir: string): DbFiles {
  return {
    list: () => readdirSync(dbDir),
    read: (name) => new Uint8Array(readFileSync(join(dbDir, name))),
  };
}

export function openFolder(worldDir: string, options: Partial<OpenOptions> = {}): OpenWorld {
  const files = readdirSync(worldDir);
  return {
    levelDat: new Uint8Array(readFileSync(join(worldDir, 'level.dat'))),
    levelName: files.includes('levelname.txt')
      ? readFileSync(join(worldDir, 'levelname.txt'), 'utf8')
      : undefined,
    db: LevelDb.open(folderFiles(join(worldDir, 'db')), { inflate, ...options }),
    files,
  };
}

/** Opens a `.mcworld`'s bytes without unpacking to disk: the zip's `db/` entries are the files. */
export function openMcworld(zipBytes: Uint8Array, options: Partial<OpenOptions> = {}): OpenWorld {
  const entries: Record<string, Uint8Array> = fflate.unzipSync(zipBytes);
  const names = Object.keys(entries);
  // Bedrock's own exports have the world's files at the zip's root; some tools nest one folder.
  const levelPath = names.find((name) => name === 'level.dat' || /^[^/]+\/level\.dat$/.test(name));
  if (levelPath === undefined) throw new Error('no level.dat in the .mcworld');
  const root = levelPath.slice(0, levelPath.length - 'level.dat'.length);
  const dbPrefix = `${root}db/`;
  const dbNames = names
    .filter((name) => name.startsWith(dbPrefix) && !name.endsWith('/'))
    .map((name) => name.slice(dbPrefix.length))
    .filter((name) => !name.includes('/'));
  const files: DbFiles = { list: () => dbNames, read: (name) => entries[dbPrefix + name] };
  const levelName = entries[`${root}levelname.txt`];
  return {
    levelDat: entries[levelPath],
    levelName: levelName === undefined ? undefined : new TextDecoder().decode(levelName),
    db: LevelDb.open(files, { inflate, ...options }),
    files: names,
  };
}
