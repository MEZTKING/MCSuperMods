/**
 * The built-in targets that have a fact, chosen by the fact's presence and never by a target's
 * id (B1375b): an older target leaves some facts and hooks out by design (ADR 0158 D9,
 * the older target's CHANGES.md "Left out, with their features"), so a test of a
 * feature built on one runs on the targets that have it, and a target that gains the fact
 * later is tested again with no change here.
 */
import type { Target } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';

/** The built-in targets for which `fact` gives a value other than `undefined`. */
export function targetsWith(fact: (target: Target) => unknown): TargetBundle[] {
  return builtInTargets.filter((bundle) => fact(bundle.target) !== undefined);
}

/** The built-in targets for which `fact` gives `undefined`: where the feature is absent. */
export function targetsWithout(fact: (target: Target) => unknown): TargetBundle[] {
  return builtInTargets.filter((bundle) => fact(bundle.target) === undefined);
}

/**
 * The built-in targets Export for Bedrock runs on: those with add-on facts and conversion facts
 * (`loadBedrockAddonFacts`, `loadConversionFacts`; ADR 0155 D4), as the host checks before the
 * assembler runs.
 */
export function bedrockTargets(): TargetBundle[] {
  return builtInTargets.filter(
    ({ target }) =>
      target.loadBedrockAddonFacts !== undefined && target.loadConversionFacts !== undefined,
  );
}
