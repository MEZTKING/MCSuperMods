/**
 * The built-in target that has a member some versions lack (ADR 0149 D5; B1213): the Java
 * project (`loadJavaProject`), GeckoLib (`geckolib`) or Paper (`paper`). The default target
 * does not have all three, so a test of one of them picks a target by the facts, never by a
 * version literal.
 */

import type { Target } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';

export type TargetMember = 'geckolib' | 'loadJavaProject' | 'neoforge' | 'paper';

/** The id of the first built-in target (newest first) that has `member`. */
export function targetWith(member: TargetMember): string {
  const found = builtInTargets.find((entry) => entry.target[member] !== undefined);
  if (found === undefined) throw new Error(`No built-in target has ${member}.`);
  return found.target.id;
}

/** The id of the first built-in target (newest first) that lacks `member`. */
export function targetWithout(member: TargetMember): string {
  const found = builtInTargets.find((entry) => entry.target[member] === undefined);
  if (found === undefined) throw new Error(`Every built-in target has ${member}.`);
  return found.target.id;
}

/**
 * The built-in targets for which `fact` gives a value, chosen by the fact's presence and never by
 * a target's id (B1375b): an older target leaves some facts out by design (ADR 0158 D9,
 * `packages/targets/mc-1.21.11/CHANGES.md`), so a test of a feature built on one runs on the
 * targets that have it.
 */
export function targetsWith(fact: (target: Target) => unknown): TargetBundle[] {
  return builtInTargets.filter((entry) => fact(entry.target) !== undefined);
}

/** The built-in targets for which `fact` gives `undefined`: where the feature is absent. */
export function targetsWithout(fact: (target: Target) => unknown): TargetBundle[] {
  return builtInTargets.filter((entry) => fact(entry.target) === undefined);
}

/**
 * A test version made from `release`'s facts (B1213): no built-in target is a test version since
 * 26.4 became a release, so the snapshot badge and hint are tested on this fixture.
 */
export function snapshotFixture<T extends { id: string; mcVersion: string; channel: string }>(
  release: T,
): T {
  return {
    ...release,
    id: 'mc-test-snapshot',
    mcVersion: `${release.mcVersion}-snapshot-1`,
    channel: 'snapshot',
  } as T;
}
