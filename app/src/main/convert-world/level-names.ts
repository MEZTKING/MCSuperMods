/**
 * Convert a world's touches to a result's `level.dat` (B1145), made in the scratch folder before
 * the result is moved: the name the dialog gives it, and, after the game's own upgrade, the
 * marks the upgrade's Fabric server leaves (`ServerBrands` holding `fabric`, `WasModded` set)
 * put back to what the world had before it, since no mod changed the world. Never the user's
 * world: only a result MSM made.
 *
 * @packageDocumentation
 */

import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BEDROCK_LEVEL_DAT,
  BEDROCK_LEVEL_NAME_FILE,
  readBedrockLevelDat,
  writeBedrockLevelDat,
} from '@msm/interop';
import { NbtFile, NbtString, type NbtTag } from 'deepslate/nbt';

/** The file the game keeps the level's settings in. */
const LEVEL_DAT = 'level.dat';
/** The copy of `level.dat` the game keeps from the save before. */
export const LEVEL_DAT_OLD = 'level.dat_old';

/** The marks of a modded server in a Java `level.dat`, as they were before the upgrade. */
export interface JavaLevelMarks {
  serverBrands: NbtTag | undefined;
  wasModded: NbtTag | undefined;
}

async function writeAtomically(path: string, bytes: Uint8Array): Promise<void> {
  const temporary = `${path}.msm-tmp`;
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

/** The marks of a Java world, or `null` when its `level.dat` cannot be read. */
export async function readJavaLevelMarks(dir: string): Promise<JavaLevelMarks | null> {
  try {
    const data = NbtFile.read(
      new Uint8Array(await readFile(join(dir, LEVEL_DAT))),
    ).root.getCompound('Data');
    return { serverBrands: data.get('ServerBrands'), wasModded: data.get('WasModded') };
  } catch {
    return null;
  }
}

/**
 * Sets a Java result's name and, when `marks` are given, puts the modded server's marks back
 * as they were; removes `level.dat_old`, which held the save from before.
 */
export async function finishJavaLevel(
  dir: string,
  options: { name?: string; marks?: JavaLevelMarks | null; dropOld?: boolean },
): Promise<void> {
  const path = join(dir, LEVEL_DAT);
  const file = NbtFile.read(new Uint8Array(await readFile(path)));
  const data = file.root.getCompound('Data');
  if (options.name !== undefined) data.set('LevelName', new NbtString(options.name));
  if (options.marks !== undefined && options.marks !== null) {
    for (const [key, tag] of [
      ['ServerBrands', options.marks.serverBrands],
      ['WasModded', options.marks.wasModded],
    ] as const) {
      if (tag === undefined) data.delete(key);
      else data.set(key, tag);
    }
  }
  file.root.set('Data', data);
  await writeAtomically(path, file.write());
  if (options.dropOld === true) await rm(join(dir, LEVEL_DAT_OLD), { force: true });
}

/** Sets a Bedrock result's name in `level.dat` and `levelname.txt`. */
export async function nameBedrockLevel(dir: string, name: string): Promise<void> {
  const path = join(dir, BEDROCK_LEVEL_DAT);
  const level = readBedrockLevelDat(new Uint8Array(await readFile(path)));
  level.root.v.LevelName = { t: 8, v: name };
  await writeAtomically(path, writeBedrockLevelDat(level.storageVersion, level.root));
  await writeFile(join(dir, BEDROCK_LEVEL_NAME_FILE), name, 'utf8');
}
