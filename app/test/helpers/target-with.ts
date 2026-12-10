/**
 * The built-in target that has a member some versions lack (ADR 0149 D5; B1213): the Java
 * project (`loadJavaProject`), GeckoLib (`geckolib`) or Paper (`paper`). The default target
 * does not have all three, so a test of one of them picks a target by the facts, never by a
 * version literal.
 */

import { builtInTargets } from '@msm/targets';

export type TargetMember = 'geckolib' | 'loadJavaProject' | 'paper';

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
