/**
 * A save's files for main's worker (ADR 0145 D10, D11): Node's file system behind
 * `@msm/interop`'s injected reader and writer, kept to the world folder main checked. Main
 * resolves the world (a known game folder's `saves/`, or a folder the user chose) and hands
 * over real paths; every file is then resolved through its own real path and must lie inside
 * the world folder, or inside one of the folders beside it that a server keeps its other
 * dimensions in. Nothing outside is read or written.
 */
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, normalize, sep } from 'node:path';
import type { WorldFileReader, WorldFileSystem, WorldLockFileSystem } from '@msm/interop';

/** The folders of one world, as main checked them. */
export interface WorldPaths {
  /** The world folder (the one with `level.dat`), a real path. */
  dir: string;
  /**
   * Real paths of the folders beside it that belong to the same world on a server
   * (`<name>_nether`, `<name>_the_end`), when they exist.
   */
  beside: string[];
}

const key = (path: string): string => (process.platform === 'win32' ? path.toLowerCase() : path);

/** Whether the real path `child` is `parent` or inside it. */
export function isInside(parent: string, child: string): boolean {
  const base = key(normalize(parent));
  const path = key(normalize(child));
  return path === base || path.startsWith(base.endsWith(sep) ? base : base + sep);
}

function isMissing(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

const OUTSIDE = 'the file resolves outside the world folder, so MSM does not touch it';

/**
 * Where a path of interop's making really is. interop names a file of a server's other
 * dimension as `<world><suffix>/...`, which is a folder beside the world: that prefix is put
 * onto the real folder main found for it.
 */
function placeOf(paths: WorldPaths, path: string): string {
  const wanted = normalize(path);
  for (const root of [paths.dir, ...paths.beside]) {
    if (isInside(root, wanted)) return wanted;
  }
  throw new Error(OUTSIDE);
}

async function realInside(paths: WorldPaths, path: string): Promise<string | null> {
  const wanted = placeOf(paths, path);
  let real: string;
  try {
    real = await realpath(wanted);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  if (![paths.dir, ...paths.beside].some((root) => isInside(root, real))) throw new Error(OUTSIDE);
  return real;
}

/** Reads a file of the world; `null` when it is not there. */
export function worldReader(paths: WorldPaths): WorldFileReader {
  return async (path) => {
    const real = await realInside(paths, path);
    if (real === null) return null;
    try {
      return new Uint8Array(await readFile(real));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  };
}

/** The world as the region writer's file system. */
export function worldFileSystem(paths: WorldPaths): WorldFileSystem {
  /** A file that may not exist yet: its folder must, and must lie inside the world. */
  const target = async (path: string): Promise<string> => {
    const wanted = placeOf(paths, path);
    const folder = await realpath(dirname(wanted));
    if (![paths.dir, ...paths.beside].some((root) => isInside(root, folder))) {
      throw new Error(OUTSIDE);
    }
    return wanted;
  };
  return {
    readFile: worldReader(paths),
    async writeFile(path, data) {
      await writeFile(await target(path), data);
    },
    async rename(from, to) {
      await rename(await target(from), await target(to));
    },
    async remove(path) {
      await rm(placeOf(paths, path), { force: true });
    },
    async mkdirp(path) {
      const wanted = placeOf(paths, path);
      await mkdir(wanted, { recursive: true });
      const real = await realpath(wanted);
      if (![paths.dir, ...paths.beside].some((root) => isInside(root, real)))
        throw new Error(OUTSIDE);
    },
  };
}

/** Node's file system as the world lock check's (`isWorldOpen`). */
export const nodeLockFileSystem: WorldLockFileSystem = {
  platform: process.platform,
  async inode(path) {
    try {
      return (await stat(path, { bigint: true })).ino;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
  async readFile(path) {
    try {
      return new Uint8Array(await readFile(path));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  },
};
