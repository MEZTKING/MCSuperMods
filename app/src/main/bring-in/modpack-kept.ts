/**
 * A brought-in modpack's kept files copied out of its `.mrpack` (ADR 0151 R3; B1343): every
 * override the review keeps (a setting file, a pack, a mod jar) written byte for byte into the
 * new modpack's folder at `kept/<side>/<path>`, run in the bring-in process. Archives among them
 * are copied as they are stored, never opened (ADR 0151 D2); a class file is copied, never read.
 * The bytes never cross to main or the window; each file's SHA-512 and size come back for
 * `msm.modpack.json`.
 *
 * Pure code and Node, as `jobs.ts`: no `electron` and no `platform/` module.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import {
  listedEntry,
  type NestedArchiveReader,
  type OpenedPack,
  PackReadError,
  safeInstancePath,
} from '@msm/interop';
import type { BringInJobProgress, ModpackKeptCopy, ModpackKeptWritten } from './protocol';

/**
 * The modpack folder's kept files folder (`@msm/core`'s `MODPACK_KEPT_FOLDER`; main checks every
 * place with `isModpackKeptPath` before the job is sent). Not imported here: `@msm/core` would
 * load its registry and command stack into this process.
 */
const KEPT_FOLDER = 'kept';

/** The sides a kept file's folder may name. */
const SIDES = new Set(['both', 'client', 'server']);

/** A kept file's place in the modpack folder, checked: `kept/<side>/<path>`. */
function checkedPlace(to: string): string {
  const [top, side, ...rest] = to.split('/');
  const path = rest.join('/');
  if (top !== KEPT_FOLDER || side === undefined || !SIDES.has(side)) {
    throw new Error(`MSM does not keep a modpack's file there: ${basename(to)}.`);
  }
  if (safeInstancePath(path) !== path) {
    throw new Error(`A file of this modpack has a place MSM cannot use: ${basename(to)}.`);
  }
  return to;
}

/** The absolute path of `to` inside `target`; throws when it would leave it. */
function placeOf(target: string, to: string): string {
  const out = normalize(join(target, ...to.split('/')));
  const rel = relative(target, out);
  if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`A file of this modpack would land outside its folder: ${basename(to)}.`);
  }
  return out;
}

/**
 * Copies the kept files of an opened modpack into `target` (an existing folder main checked was
 * empty). Every place is checked before anything is written.
 *
 * @throws Error With one sentence: a place MSM cannot use, a file the pack does not have, one
 *   larger than MSM reads, or a damaged one.
 */
export async function writeModpackKept(
  pack: OpenedPack,
  readNested: NestedArchiveReader,
  maxEntryBytes: number,
  target: string,
  files: readonly ModpackKeptCopy[],
  onProgress: (progress: BringInJobProgress) => void,
): Promise<ModpackKeptWritten[]> {
  if (!isAbsolute(target) || !(await stat(target).catch(() => null))?.isDirectory()) {
    throw new Error('The folder for the modpack is not there.');
  }
  const root = normalize(target);
  const seen = new Set<string>();
  let total = 0;
  const planned = files.map((file) => {
    const to = checkedPlace(file.to);
    // Two places that differ only in case are one file on Windows and macOS.
    const key = to.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Two files of this modpack would have the same name: ${basename(to)}.`);
    }
    seen.add(key);
    const entry = listedEntry(pack.listing, file.entry);
    if (entry === undefined) {
      throw new Error(`The modpack has no file ${basename(file.entry)}.`);
    }
    if (entry.tooLarge || entry.size > maxEntryBytes) {
      throw new Error(`The file ${basename(file.entry)} is larger than MSM reads.`);
    }
    total += entry.size;
    return { entry, to, at: placeOf(root, to) };
  });
  const out: ModpackKeptWritten[] = [];
  let done = 0;
  onProgress({ step: 'copying', done, total });
  for (const { entry, to, at } of planned) {
    let bytes: Uint8Array;
    try {
      // An archive is copied as it is stored, never opened.
      bytes = entry.nested
        ? await readNested(entry.path, maxEntryBytes)
        : await pack.read(entry.path, { maxBytes: maxEntryBytes });
    } catch (error) {
      throw new Error(
        error instanceof PackReadError
          ? error.message
          : `The file ${basename(entry.path)} of this modpack could not be read.`,
      );
    }
    await mkdir(dirname(at), { recursive: true });
    await writeFile(at, bytes);
    out.push({
      to,
      sha512: createHash('sha512').update(bytes).digest('hex'),
      size: bytes.byteLength,
    });
    done += entry.size;
    onProgress({ step: 'copying', done, total });
  }
  return out;
}
