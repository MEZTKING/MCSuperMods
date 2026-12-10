/**
 * From my game (ADR 0151 D1; B1240): every resource pack, every world's data packs and every mod
 * of the game folders MSM found (the official launcher's, each launcher instance, and MSM's own
 * Play instance), with their names, sizes and the world each data pack is in. Read only: folders
 * are listed and `level.dat` read for a world's name; no pack is opened here. Every name's real
 * path must stay inside its game folder, so a link cannot lead the listing elsewhere.
 *
 * Pure code and Node: the game folders come from the caller (`@msm/interop`'s launchers and
 * instances, through main's location resolver).
 *
 * @packageDocumentation
 */

import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { isPathInside, readLevelName } from '@msm/interop';
import type { BringInGameSource, BringInGameSourceType } from '../../shared/bring-in';

/** One game folder to list. */
export interface GameSourceFolder {
  id: string;
  /** Its name in words (the instance's name). */
  name: string;
  gameDir: string;
}

/** A game source with the absolute path main keeps (the window never sees it). */
export interface FoundGameSource extends Omit<BringInGameSource, 'id'> {
  path: string;
}

/** The largest `level.dat` read for a world's name. */
const LEVEL_DAT_MAX_BYTES = 4 * 1024 * 1024;
/** The most worlds read in one game folder, and things listed in one folder. */
const MAX_WORLDS = 2000;
const MAX_IN_FOLDER = 5000;

/** A real path, or `null` when it cannot be resolved. */
async function realOrNull(path: string): Promise<string | null> {
  try {
    return await realpath(normalize(path));
  } catch {
    return null;
  }
}

/** The names in a folder, at most {@link MAX_IN_FOLDER}, sorted; none when it cannot be read. */
async function namesIn(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).sort((a, b) => a.localeCompare(b, 'en')).slice(0, MAX_IN_FOLDER);
  } catch {
    return [];
  }
}

/** Whether a pack's name in a game folder is one MSM opens: a zip, a jar or a folder. */
function packKind(name: string, isFolder: boolean, type: BringInGameSourceType): boolean {
  const lower = name.toLowerCase();
  if (type === 'mod') return !isFolder && lower.endsWith('.jar');
  return isFolder || lower.endsWith('.zip') || lower.endsWith('.jar');
}

/** The packs of type `type` in `folder`, each checked to lie inside `gameReal`. */
async function packsIn(
  gameReal: string,
  folder: string,
  type: BringInGameSourceType,
  gameFolder: { id: string; name: string },
  world: { folder: string; name: string } | null,
): Promise<FoundGameSource[]> {
  const folderReal = await realOrNull(folder);
  if (folderReal === null || !isPathInside(gameReal, folderReal)) return [];
  const out: FoundGameSource[] = [];
  for (const name of await namesIn(folderReal)) {
    if (name.startsWith('.')) continue;
    const real = await realOrNull(join(folderReal, name));
    if (real === null || !isPathInside(gameReal, real)) continue;
    let info: Awaited<ReturnType<typeof stat>>;
    try {
      info = await stat(real);
    } catch {
      continue;
    }
    const isFolder = info.isDirectory();
    if (!isFolder && !info.isFile()) continue;
    if (!packKind(name, isFolder, type)) continue;
    out.push({
      type,
      name,
      isFolder,
      size: isFolder ? null : Number(info.size),
      gameFolder,
      world,
      path: real,
    });
  }
  return out;
}

/** A world's name from its `level.dat`, else its folder's name. */
async function worldName(world: string, folder: string): Promise<string> {
  try {
    const levelDat = join(world, 'level.dat');
    const info = await stat(levelDat);
    if (!info.isFile() || info.size > LEVEL_DAT_MAX_BYTES) return folder;
    return readLevelName(new Uint8Array(await readFile(levelDat))) ?? folder;
  } catch {
    return folder;
  }
}

/**
 * Every pack and mod of `folders`: `resourcepacks/*`, each world's `datapacks/*` and
 * `mods/*.jar`, in the folders' order, each game folder once (by its real path).
 */
export async function findGameSources(
  folders: readonly GameSourceFolder[],
): Promise<FoundGameSource[]> {
  const out: FoundGameSource[] = [];
  const seen = new Set<string>();
  for (const folder of folders) {
    const gameReal = await realOrNull(folder.gameDir);
    if (gameReal === null) continue;
    const key = process.platform === 'win32' ? gameReal.toLowerCase() : gameReal;
    if (seen.has(key)) continue;
    seen.add(key);
    const gameFolder = { id: folder.id, name: folder.name };
    out.push(
      ...(await packsIn(
        gameReal,
        join(gameReal, 'resourcepacks'),
        'resourcepack',
        gameFolder,
        null,
      )),
    );
    const saves = await realOrNull(join(gameReal, 'saves'));
    if (saves !== null && isPathInside(gameReal, saves)) {
      for (const worldFolder of (await namesIn(saves)).slice(0, MAX_WORLDS)) {
        if (worldFolder.startsWith('.')) continue;
        const world = await realOrNull(join(saves, worldFolder));
        if (world === null || !isPathInside(saves, world)) continue;
        const datapacks = join(world, 'datapacks');
        if ((await realOrNull(datapacks)) === null) continue;
        const name = await worldName(world, worldFolder);
        out.push(
          ...(await packsIn(gameReal, datapacks, 'datapack', gameFolder, {
            folder: worldFolder,
            name,
          })),
        );
      }
    }
    out.push(...(await packsIn(gameReal, join(gameReal, 'mods'), 'mod', gameFolder, null)));
  }
  return out;
}
