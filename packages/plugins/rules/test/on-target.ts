/**
 * Lowered files as a target's game reads them, as `@msm/core`'s lowering driver gives them
 * (ADR 0158 A4, A5): data pack paths moved to the folders the target names
 * (`folders.dataRenamed`), then converted by the target's `convertLowered` (a function's inline
 * predicates in 1.21.11's shape, B1377b). On a target with neither (every current target) the
 * files come back as lowered. The plugins may not depend on `@msm/core`, so its few lines are
 * repeated here for the tests (as in the other plugins' `test/on-target.ts`; B1377c).
 */
import type { OutputFile, Problem, Target, TargetFacts } from '@msm/plugin-api';

/** The path of a data pack file on a target that renames some folders. */
function renamed(path: string, renames: Readonly<Record<string, string>>): string {
  const match = /^data\/([^/]+)\/(.+)$/.exec(path);
  if (match === null) return path;
  const rest = match[2] as string;
  const key = Object.keys(renames)
    .filter((from) => rest === from || rest.startsWith(`${from}/`))
    .sort((a, b) => b.length - a.length)[0];
  return key === undefined ? path : `data/${match[1]}/${renames[key]}${rest.slice(key.length)}`;
}

/** `files` (lowered for `target`) as the target's game reads them, with the conversion's problems. */
export function onTarget(
  target: TargetFacts & Partial<Pick<Target, 'convertLowered'>>,
  files: readonly OutputFile[],
): { files: OutputFile[]; problems: Problem[] } {
  const renames = target.folders.dataRenamed;
  const moved =
    renames === undefined
      ? [...files]
      : files.map((file) =>
          file.layer === 'datapack' ? { ...file, path: renamed(file.path, renames) } : file,
        );
  return target.convertLowered === undefined
    ? { files: moved, problems: [] }
    : target.convertLowered(moved);
}
