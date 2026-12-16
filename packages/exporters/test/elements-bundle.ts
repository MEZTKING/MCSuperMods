/**
 * The built-in bundle whose formats a target's element data is in (ADR 0158 A5, B1377b): element
 * data is always in the current formats, so an older target's elements are checked with the
 * schema of the target they are converted from, as the app does, and its lowered files with its
 * own. On a current target, the bundle itself.
 */
import { elementFormatsTarget } from '@msm/core';
import { builtInTargets, type TargetBundle } from '@msm/targets';

export function elementsBundleOf(bundle: TargetBundle): TargetBundle {
  const target = elementFormatsTarget(
    bundle.target,
    builtInTargets.map((one) => one.target),
  );
  return builtInTargets.find((one) => one.target === target) ?? bundle;
}
