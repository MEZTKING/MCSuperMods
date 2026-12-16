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

/**
 * A made-up target without the data forms, for the refusal in words (ADR 0158 D9): the newest
 * built-in target stripped of them, since every built-in target has them (1.21.11's measured by
 * B1398). Its id is the newest target's.
 */
export function madeUpWithoutDataForms(): TargetBundle {
  const [newest] = builtInTargets;
  if (newest === undefined) throw new Error('No built-in target');
  const { dataForms: _dataForms, ...target } = newest.target;
  return { ...newest, target };
}

/** The built-in targets for which `fact` gives `undefined`: where the feature is absent. */
export function targetsWithout(fact: (target: Target) => unknown): TargetBundle[] {
  return builtInTargets.filter((bundle) => fact(bundle.target) === undefined);
}

/**
 * Whether `target` places a structure while the world generates: its facts list the
 * `minecraft:dimension_origin` placement (`worlds.structurePlacements`). A start placed then is
 * refused on a target without it (`games.world-setup.no-origin-placement`).
 */
export function placesWhileGenerating(target: Target): boolean {
  return target.worlds?.structurePlacements.includes('minecraft:dimension_origin') ?? false;
}

/** Whether a world setup's data places its start while the world generates. */
export function startsWhileGenerating(data: unknown): boolean {
  const start = (data as { start?: { when?: string } } | null)?.start;
  return start?.when === 'world_generation';
}

/**
 * Whether lowering by `lower` (synchronous) stops for want of one of the target's data forms
 * (ADR 0132: the community game types' kill pairs, menus and stories; `dataForms` is left out on
 * an older target). Any other error is thrown on.
 */
export function wantsDataForms(lower: () => unknown): boolean {
  try {
    lower();
    return false;
  } catch (error) {
    if (error instanceof Error && /has no data form "/.test(error.message)) return true;
    throw error;
  }
}
