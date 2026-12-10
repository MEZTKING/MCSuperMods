/**
 * The pair of built-in targets the move tests run on (ADR 0136; B1213): the newest target that
 * names a built-in `previous`, and that previous one. Since 26.4 is a release and the default
 * (ADR 0149 D5), the default has no target after it, so the pair is found by `previous` and not
 * by the default. The fixtures the tests open were moved to the default by B1210, so
 * {@link onTarget} puts a project's files back on the older target before a test moves them up.
 */

import { builtInTargets } from '@msm/targets';

type BuiltInTarget = (typeof builtInTargets)[number]['target'];

const byId = new Map(builtInTargets.map((entry) => [entry.target.id, entry.target]));

/** The newer target of the pair: the first built-in target whose `previous` is built in. */
export const next = builtInTargets.find(
  (entry) => entry.target.previous !== undefined && byId.has(entry.target.previous),
)?.target as BuiltInTarget;
/** The older target of the pair: the one {@link next} names as `previous`. */
export const release = (
  next === undefined ? undefined : byId.get(next.previous ?? '')
) as BuiltInTarget;
if (release === undefined || next === undefined) {
  throw new Error('A built-in target and the built-in target it follows are needed.');
}

/** `files` (a project folder read into memory) with `msm.project.json` naming only `targetId`. */
export function onTarget(
  files: Record<string, Uint8Array>,
  targetId: string,
): Record<string, Uint8Array> {
  const raw = files['msm.project.json'];
  if (raw === undefined) throw new Error('The folder has no msm.project.json.');
  const project = JSON.parse(new TextDecoder().decode(raw)) as Record<string, unknown>;
  project.targets = [targetId];
  return {
    ...files,
    'msm.project.json': new TextEncoder().encode(`${JSON.stringify(project, null, 2)}\n`),
  };
}
