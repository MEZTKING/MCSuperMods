/**
 * A new mod's folder written from the review's plan (ADR 0151 D7; B1240): the project file and
 * the elements as the window gives them (each serialised as core saves it), each asset and kept
 * file copied straight from the pack (its bytes never cross to the window), and a copy of the
 * original file in `original/`. All of it goes into a temporary folder beside the new one, which
 * is renamed into place at the end, so a failed write leaves nothing behind; a folder that is not
 * empty is refused.
 *
 * Every path of the plan is checked before anything is written: the project file, a path below
 * `content/` or a picture's animation sidecar below `assets/` (a Bedrock flipbook's, B1260) for a
 * file, a path below `assets/` for a copy, no `.` or `..` part, no name Windows cannot hold, and
 * no two paths that differ only in case. A copy marked `tga-to-png` (a Bedrock picture, ADR 0151
 * R4, or a pack's TGA icon as the pack picture, B1353) is read here, turned into a PNG and written as one; a TGA MSM cannot read is left out and
 * named in the answer, and the rest of the mod is written.
 *
 * @packageDocumentation
 */

import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, normalize, relative, sep } from 'node:path';
import { listedEntry, type OpenedPack } from '@msm/interop';
import {
  BRING_IN_ASSETS_DIR,
  BRING_IN_CONTENT_DIR,
  BRING_IN_ORIGINAL_DIR,
  BRING_IN_ORIGINAL_MAX_BYTES,
  BRING_IN_PROJECT_FILE,
  BRING_IN_SIDECAR_ENDING,
  type BringInCopyLeftOut,
  type BringInOriginalOutcome,
  type BringInPlanCopy,
  type BringInPlanFile,
  type BringInWriteAnswer,
  bringInFileKind,
} from '../../shared/bring-in';
import { tgaToPng } from './bedrock';
import { isPortableName, isPortableProjectPath } from './names';
import type { BringInJobProgress } from './protocol';

/** What {@link writeProject} is given. */
export interface WriteProjectPlan {
  /** The new mod's folder, absolute. */
  target: string;
  files: readonly BringInPlanFile[];
  copies: readonly BringInPlanCopy[];
  /** The original file to copy into `original/<name>`, or `null`. */
  original: { path: string; name: string } | null;
}

/** A plan the writer refuses, with one sentence for the user. */
export class PlanRefused extends Error {
  override readonly name = 'PlanRefused';
}

function checkPath(path: string, kind: 'file' | 'copy'): void {
  if (!isPortableProjectPath(path)) {
    throw new PlanRefused(`The plan names a file MSM cannot write: ${basename(path)}.`);
  }
  const top = path.split('/')[0];
  const allowed =
    kind === 'file'
      ? path === BRING_IN_PROJECT_FILE ||
        (top === BRING_IN_CONTENT_DIR && path.includes('/')) ||
        (top === BRING_IN_ASSETS_DIR &&
          path.includes('/') &&
          path.endsWith(BRING_IN_SIDECAR_ENDING))
      : top === BRING_IN_ASSETS_DIR && path.includes('/');
  if (!allowed) {
    throw new PlanRefused(
      `The plan puts ${basename(path)} where MSM does not write a brought-in file.`,
    );
  }
}

/** Checks every path of the plan; throws {@link PlanRefused} on the first wrong one. */
export function checkPlan(
  pack: OpenedPack,
  prefix: string,
  plan: Pick<WriteProjectPlan, 'files' | 'copies'>,
): void {
  const seen = new Set<string>();
  const claim = (path: string): void => {
    const key = path.toLowerCase();
    if (seen.has(key)) {
      throw new PlanRefused(`Two files of the plan would have the same name: ${basename(path)}.`);
    }
    seen.add(key);
  };
  if (!plan.files.some((file) => file.path === BRING_IN_PROJECT_FILE)) {
    throw new PlanRefused('The plan has no project file.');
  }
  for (const file of plan.files) {
    checkPath(file.path, 'file');
    claim(file.path);
  }
  for (const copy of plan.copies) {
    checkPath(copy.to, 'copy');
    claim(copy.to);
    const entry = listedEntry(pack.listing, `${prefix}${copy.from}`);
    if (entry === undefined) {
      throw new PlanRefused(`The pack has no file ${basename(copy.from)}.`);
    }
    if (entry.nested || bringInFileKind(copy.from) === 'class') {
      throw new PlanRefused(
        `MSM does not copy code or archives from a pack: ${basename(copy.from)}.`,
      );
    }
    if (entry.tooLarge) {
      throw new PlanRefused(`The file ${basename(copy.from)} is larger than MSM reads.`);
    }
  }
  // A file and a folder of the same name cannot both be written.
  for (const path of seen) {
    const parts = path.split('/');
    for (let n = 1; n < parts.length; n += 1) {
      if (seen.has(parts.slice(0, n).join('/'))) {
        throw new PlanRefused(`The plan uses ${parts[n - 1]} as both a file and a folder.`);
      }
    }
  }
}

/** Whether `inner` (normalised) lies inside `root`. */
function inside(root: string, inner: string): boolean {
  const rel = relative(root, inner);
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !rel.startsWith(sep);
}

/** The absolute path of a project path inside `root`; throws when it would leave it. */
function placeOf(root: string, path: string): string {
  const out = normalize(join(root, ...path.split('/')));
  if (!inside(root, out)) {
    throw new PlanRefused(`The plan names a file outside the new mod: ${basename(path)}.`);
  }
  return out;
}

/** Whether the target is free: missing, or an empty folder (which is then removed). */
async function claimTarget(target: string): Promise<'missing' | 'empty'> {
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(target);
  } catch {
    return 'missing';
  }
  if (!info.isDirectory() || (await readdir(target)).length > 0) {
    throw new PlanRefused(
      'A folder of that name is already there and is not empty. Choose another name or folder.',
    );
  }
  return 'empty';
}

/**
 * Writes the plan into a new folder at `plan.target`.
 *
 * @returns The answer the window sees; a refusal is `{ ok: false }` in one sentence.
 */
export async function writeProject(
  pack: OpenedPack,
  prefix: string,
  plan: WriteProjectPlan,
  onProgress: (progress: BringInJobProgress) => void = () => {},
): Promise<BringInWriteAnswer> {
  const target = normalize(plan.target);
  const parent = dirname(target);
  try {
    checkPlan(pack, prefix, plan);
    let parentInfo = await stat(parent).catch(() => null);
    if (parentInfo === null) {
      // A first-time user's mods folder (Documents/MCSuperMods) is made only when the first mod
      // is: make it here too, one level only, when the folder above it is there (as New mod does).
      const aboveInfo = await stat(dirname(parent)).catch(() => null);
      if (aboveInfo?.isDirectory() === true) {
        await mkdir(parent).catch(() => {});
        parentInfo = await stat(parent).catch(() => null);
      }
    }
    if (parentInfo === null || !parentInfo.isDirectory()) {
      throw new PlanRefused('The folder to put the new mod in is not there.');
    }
    await claimTarget(target);
  } catch (error) {
    return { ok: false, reason: refusalText(error) };
  }

  let original: BringInOriginalOutcome = 'not-asked';
  let originalBytes = 0;
  if (plan.original !== null) {
    if (pack.listing.source === 'folder') original = 'folder';
    else {
      const info = await stat(plan.original.path).catch(() => null);
      if (info === null || !info.isFile()) original = 'not-asked';
      else if (info.size > BRING_IN_ORIGINAL_MAX_BYTES) original = 'too-large';
      else {
        original = 'kept';
        originalBytes = info.size;
      }
    }
    if (original === 'kept' && !isPortableName(plan.original.name)) {
      return { ok: false, reason: 'The original file has a name MSM cannot write.' };
    }
  }

  const sizes = plan.copies.map(
    (copy) => listedEntry(pack.listing, `${prefix}${copy.from}`)?.size ?? 0,
  );
  const total = sizes.reduce((sum, size) => sum + size, 0) + originalBytes;
  let done = 0;
  onProgress({ step: 'copying', done, total });

  const leftOut: BringInCopyLeftOut[] = [];
  const staging = join(parent, `.msm-bring-in-${randomBytes(6).toString('hex')}`);
  try {
    await mkdir(staging);
    const made = new Set<string>();
    const ensureFolder = async (file: string): Promise<void> => {
      const folder = dirname(file);
      if (made.has(folder)) return;
      await mkdir(folder, { recursive: true });
      made.add(folder);
    };
    for (const file of plan.files) {
      const at = placeOf(staging, file.path);
      await ensureFolder(at);
      await writeFile(at, file.text, 'utf8');
    }
    for (let index = 0; index < plan.copies.length; index += 1) {
      const copy = plan.copies[index] as BringInPlanCopy;
      const at = placeOf(staging, copy.to);
      let bytes = await pack.read(`${prefix}${copy.from}`);
      if (copy.convert === 'tga-to-png') {
        const png = tgaToPng(bytes);
        if (!png.ok) {
          leftOut.push({ to: copy.to, reason: png.reason });
          done += sizes[index] ?? 0;
          onProgress({ step: 'copying', done, total });
          continue;
        }
        bytes = png.png;
      }
      await ensureFolder(at);
      await writeFile(at, bytes);
      done += sizes[index] ?? 0;
      onProgress({ step: 'copying', done, total });
    }
    if (original === 'kept' && plan.original !== null) {
      const at = placeOf(staging, `${BRING_IN_ORIGINAL_DIR}/${plan.original.name}`);
      await ensureFolder(at);
      await copyFile(plan.original.path, at);
      done += originalBytes;
      onProgress({ step: 'copying', done, total });
    }
    // The target was free a moment ago; an empty folder is taken out of the way just before.
    if ((await claimTarget(target)) === 'empty') await rmdir(target);
    await rename(staging, target);
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    return { ok: false, reason: refusalText(error) };
  }
  return {
    ok: true,
    root: target,
    files: plan.files.length,
    copied: plan.copies.length - leftOut.length,
    bytes: done,
    original,
    ...(leftOut.length === 0 ? {} : { leftOut }),
  };
}

function refusalText(error: unknown): string {
  if (error instanceof PlanRefused) return error.message;
  if (error instanceof Error && error.name === 'PackReadError') return error.message;
  return 'The new mod could not be written. Check that the folder can be written to and that the disk has room.';
}
