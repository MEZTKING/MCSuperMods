/**
 * Lowered files in an older target's own formats (ADR 0158 A4, A5): the plugins lower in the
 * current formats only, and the driver moves each file to the path the target's game reads
 * (`folders.dataRenamed`) and then hands the files to the target's `convertLowered`. A target
 * with neither (every current target) gets its files back as they are.
 *
 * @packageDocumentation
 */

import type { LoweredConversion, OutputFile, Target, TargetFacts } from '@msm/plugin-api';

/**
 * The target the lowering driver is given: its facts, and the conversion hook when the caller
 * passes the whole {@link Target} (a target's facts alone, as `targetFacts()` gives them, carry
 * no hooks, so their files are only moved).
 */
export type LoweringTarget = TargetFacts & { readonly convertLowered?: Target['convertLowered'] };

const DATA_PATH = /^data\/([^/]+)\/(.+)$/;

/**
 * The path a data pack file has on a target that reads some folders under other names
 * (`folders.dataRenamed`): the longest key that is a whole-segment prefix of the path under
 * `data/<namespace>/` is replaced by its value. Any other path comes back unchanged.
 *
 * @param path - A path of the `datapack` layer, such as `data/ns/worldgen/feature/ore.json`.
 * @param renamed - The target's renames.
 * @returns The path the target's game reads.
 */
export function renamedDataPath(path: string, renamed: Readonly<Record<string, string>>): string {
  const match = DATA_PATH.exec(path);
  if (match === null) return path;
  const namespace = match[1] as string;
  const rest = match[2] as string;
  let best: string | undefined;
  for (const key of Object.keys(renamed)) {
    if (rest !== key && !rest.startsWith(`${key}/`)) continue;
    if (best === undefined || key.length > best.length) best = key;
  }
  return best === undefined ? path : `data/${namespace}/${renamed[best]}${rest.slice(best.length)}`;
}

/**
 * Lowered files as `target`'s game reads them: data pack paths renamed by
 * `folders.dataRenamed`, then `convertLowered` when the target has it, with the problems of
 * anything it dropped or refused. Pure; on a target with neither, the files come back as given
 * and no problem is added.
 *
 * @param files - The lowered files in the current formats.
 * @param target - The target lowered for.
 * @returns The files in the target's formats and the conversion's problems.
 */
export function inTargetFormats(
  files: readonly OutputFile[],
  target: LoweringTarget,
): LoweredConversion {
  const renamed = target.folders.dataRenamed;
  const moved =
    renamed === undefined
      ? [...files]
      : files.map((file) => {
          if (file.layer !== 'datapack') return file;
          const path = renamedDataPath(file.path, renamed);
          return path === file.path ? file : { ...file, path };
        });
  if (target.convertLowered === undefined) return { files: moved, problems: [] };
  return target.convertLowered(moved);
}
