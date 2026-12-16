/**
 * Lowered files as a target's game reads them, as `@msm/core`'s lowering driver gives them
 * (ADR 0158 A4, A5): data pack paths moved to the folders the target names
 * (`folders.dataRenamed`), then converted by the target's `convertLowered`. On a target with
 * neither (every current target) the files come back as lowered and no problem is added. The
 * plugins may not depend on `@msm/core`, so its few lines are repeated here for the tests.
 */
import type { MaybePromise, OutputFile, Problem, Target } from '@msm/plugin-api';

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
  target: Target,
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

/**
 * Awaits a kind's lowering for `target` and returns its files as the target's game reads them.
 * A part the target refuses (an error) throws with its sentence, so a test never passes on a file
 * that went missing; a part it drops (a warning) shows in the files themselves.
 */
export async function lowerOn(
  target: Target,
  lowered: MaybePromise<readonly OutputFile[]>,
): Promise<OutputFile[]> {
  const { files, problems } = onTarget(target, await lowered);
  const refused = problems.filter((problem) => problem.severity === 'error');
  if (refused.length > 0) throw new Error(refused.map((problem) => problem.message).join('\n'));
  return files;
}

/**
 * A target's registry ids (vanilla's, or a project's), with the registries of the data folders
 * it reads under older names (`folders.dataRenamed`) found under both names. An older target's
 * own schema names its features `worldgen/configured_feature` and their types `worldgen/feature`;
 * MSM's schemas and a project name the features by the current `worldgen/feature`, and the types
 * are the current `worldgen/feature_type`. So both names hold both lists: every id either schema
 * names is found, and an id in neither is still unknown.
 */
export function registriesOn(
  target: Target,
  vanilla: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, ids] of Object.entries(vanilla)) out[name] = [...ids];
  for (const [from, to] of Object.entries(target.folders.dataRenamed ?? {})) {
    const [current, older] = from.startsWith('tags/')
      ? [`tag/${from.slice('tags/'.length)}`, `tag/${to.slice('tags/'.length)}`]
      : [from, to];
    const olderIds = vanilla[older] ?? [];
    const currentIds = vanilla[current] ?? [];
    if (olderIds.length === 0 && currentIds.length === 0) continue;
    if (!from.startsWith('tags/') && vanilla[`${current}_type`] === undefined) {
      out[`${current}_type`] = [...currentIds];
    }
    const both = [...new Set([...currentIds, ...olderIds])];
    out[current] = both;
    out[older] = [...both];
  }
  return out;
}
