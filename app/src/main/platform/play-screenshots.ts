/**
 * Screenshots from Play (ADR 0152 D7; B1262): the PNG files of the managed Play instance's
 * `screenshots/` folder, read only, for Publish to Modrinth's gallery. B1263's publish service
 * serves them through `publish:screenshots` and `publish:screenshot` (`PlayScreenshotsReader`).
 *
 * - Only plain `.png` names directly in `screenshots/` are listed or read: a name with a
 *   separator, `..`, NUL or a colon is refused, and so is any file whose real path (links
 *   followed) is not inside the game folder's real `screenshots/`.
 * - The newest {@link PUBLISH_SCREENSHOTS_MAX} are listed; a file over
 *   {@link PUBLISH_SCREENSHOT_MAX_BYTES} is neither listed nor read.
 *
 * Pure code over Node's file system: the game folder comes from the caller (Play's status).
 *
 * @packageDocumentation
 */

import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { isPathInside, isSafeSegment } from '@msm/interop';
import {
  PUBLISH_SCREENSHOT_MAX_BYTES,
  PUBLISH_SCREENSHOTS_MAX,
  type PublishScreenshotEntry,
} from '../../shared/publish';
import type { PlayScreenshotsReader } from './publish';

/** The folder Minecraft writes screenshots into, inside the game folder. */
export const SCREENSHOTS_FOLDER = 'screenshots';

/** The most names looked at in the folder (a folder of many thousand files is cut short). */
const MAX_NAMES = 5000;

/** Whether `name` is a screenshot name the reader accepts: one plain segment ending `.png`. */
export function isScreenshotName(name: string): boolean {
  return (
    typeof name === 'string' &&
    isSafeSegment(name) &&
    !/["\r\n]/.test(name) &&
    !name.startsWith('.') &&
    name.toLowerCase().endsWith('.png')
  );
}

/** A real path, or `null` when it cannot be resolved. */
async function realOrNull(path: string): Promise<string | null> {
  try {
    return await realpath(normalize(path));
  } catch {
    return null;
  }
}

/** The real path of `gameDir`'s `screenshots/`, when it is a folder inside the game folder. */
async function screenshotsFolder(gameDir: string): Promise<string | null> {
  const gameReal = await realOrNull(gameDir);
  if (gameReal === null) return null;
  const folderReal = await realOrNull(join(gameReal, SCREENSHOTS_FOLDER));
  if (folderReal === null || !isPathInside(gameReal, folderReal)) return null;
  try {
    return (await stat(folderReal)).isDirectory() ? folderReal : null;
  } catch {
    return null;
  }
}

/** A screenshot's real path and its facts, or `null` when it may not be read. */
async function screenshotFile(
  folderReal: string,
  name: string,
): Promise<{ path: string; size: number; modifiedAt: number } | null> {
  if (!isScreenshotName(name)) return null;
  const real = await realOrNull(join(folderReal, name));
  if (real === null || !isPathInside(folderReal, real)) return null;
  try {
    const info = await stat(real);
    if (!info.isFile() || info.size > PUBLISH_SCREENSHOT_MAX_BYTES) return null;
    return { path: real, size: info.size, modifiedAt: Math.max(0, Math.floor(info.mtimeMs)) };
  } catch {
    return null;
  }
}

/**
 * The screenshots of the game folder `gameDir`, newest first (then by name), at most
 * {@link PUBLISH_SCREENSHOTS_MAX}; none when the folder is missing or leads outside the game
 * folder.
 */
export async function listPlayScreenshots(gameDir: string): Promise<PublishScreenshotEntry[]> {
  const folderReal = await screenshotsFolder(gameDir);
  if (folderReal === null) return [];
  let names: string[];
  try {
    names = (await readdir(folderReal)).filter(isScreenshotName).slice(0, MAX_NAMES);
  } catch {
    return [];
  }
  const found: PublishScreenshotEntry[] = [];
  for (const name of names) {
    const file = await screenshotFile(folderReal, name);
    if (file !== null) found.push({ fileName: name, size: file.size, modifiedAt: file.modifiedAt });
  }
  return found
    .sort((a, b) => b.modifiedAt - a.modifiedAt || a.fileName.localeCompare(b.fileName, 'en'))
    .slice(0, PUBLISH_SCREENSHOTS_MAX);
}

/**
 * One screenshot's bytes by its plain file name, or `null` when the name is refused, the file is
 * not there, is larger than {@link PUBLISH_SCREENSHOT_MAX_BYTES} or leads outside the folder.
 */
export async function readPlayScreenshot(
  gameDir: string,
  fileName: string,
): Promise<Uint8Array | null> {
  if (!isScreenshotName(fileName)) return null;
  const folderReal = await screenshotsFolder(gameDir);
  if (folderReal === null) return null;
  const file = await screenshotFile(folderReal, fileName);
  if (file === null) return null;
  const bytes = await readFile(file.path);
  if (bytes.byteLength > PUBLISH_SCREENSHOT_MAX_BYTES) return null;
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * The reader B1263's publish service takes: the screenshots of the game folder `gameDir()`
 * answers when asked (Play's managed instance, once Play has reported it); none without one.
 */
export function createPlayScreenshotsReader(gameDir: () => string | null): PlayScreenshotsReader {
  return {
    async list() {
      const dir = gameDir();
      return dir === null ? [] : listPlayScreenshots(dir);
    },
    async read(fileName) {
      const dir = gameDir();
      return dir === null ? null : readPlayScreenshot(dir, fileName);
    },
  };
}
