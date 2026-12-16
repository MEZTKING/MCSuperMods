/**
 * The built-in targets that have a fact, chosen by the fact's presence and never by a target's
 * id (B1375c, as B1375b in the other packages): an older target leaves some facts and hooks out
 * by design (ADR 0158 D9, the older target's CHANGES.md "Left out, with their features"), so a
 * test of a feature built on one runs on the targets that have it, and a target that gains the
 * fact later is tested again with no change here.
 */
import type { Target } from '@msm/plugin-api';
import { builtInTargets } from './lower-fixture.js';

/** The built-in targets, newest first, for which `fact` gives a value other than `undefined`. */
export async function targetsWith(fact: (target: Target) => unknown): Promise<readonly Target[]> {
  return (await builtInTargets()).filter((target) => fact(target) !== undefined);
}

/** The built-in targets for which `fact` gives `undefined`: where the feature is absent. */
export async function targetsWithout(
  fact: (target: Target) => unknown,
): Promise<readonly Target[]> {
  return (await builtInTargets()).filter((target) => fact(target) === undefined);
}

/** A target's redstone facts (ADR 0138), absent on a target that leaves them out. */
export const redstoneOf = (target: Target): unknown => target.redstone;

/** A target's preview facts loader (ADR 0147), absent on a target that leaves it out. */
export const previewFactsOf = (target: Target): unknown => target.loadPreviewFacts;
