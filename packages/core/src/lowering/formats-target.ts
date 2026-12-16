/**
 * The target whose formats an older target's elements are in (ADR 0158 A5, B1377b), in a module
 * of its own so a host that asks only for an older target loads it.
 *
 * @packageDocumentation
 */

import type { TargetFacts } from '@msm/plugin-api';

/** What {@link elementFormatsTarget} reads of a target. */
export type FormatsTargetCandidate = Pick<TargetFacts, 'id' | 'dataVersion' | 'support'> & {
  readonly previous?: string;
};

/**
 * The target whose formats `target`'s elements are written in (ADR 0158 A5, B1377b). Element
 * data is always in the current formats, because the plugins are version-free and an older
 * target converts only the lowered files (`inTargetFormats`); so the app's forms, Studios and
 * checks read an older target's elements with the schema of the target it is converted from, and
 * its lowered files with its own. That target is the current one whose change set starts from
 * `target` (its `previous`), else the oldest current target newer than `target`; for a current
 * target, or when `targets` has no such one, `target` itself.
 *
 * @param target - The project's target.
 * @param targets - The targets to choose from (the host's built-in targets).
 * @returns The target whose schema checks `target`'s element data.
 */
export function elementFormatsTarget<T extends FormatsTargetCandidate>(
  target: T,
  targets: readonly T[],
): T {
  if (target.support !== 'older') return target;
  let best: T | undefined;
  for (const one of targets) {
    if (one.support === 'older' || one.dataVersion <= target.dataVersion) continue;
    if (one.previous === target.id) return one;
    if (best === undefined || one.dataVersion < best.dataVersion) best = one;
  }
  return best ?? target;
}
