/**
 * The current built-in targets, newest first, as both builds of `@msm/targets` list them
 * (ADR 0158 A2): loaded from the start in every build.
 */

import * as mc_26_3 from '@msm/target-mc-26.3';
import * as mc_26_4 from '@msm/target-mc-26.4';
import type { TargetBundle } from './registry';

/** The current targets' bundles, newest first. */
export const CURRENT_BUNDLES: readonly TargetBundle[] = [
  { target: mc_26_4.target, vendored: mc_26_4.vendored },
  { target: mc_26_3.target, vendored: mc_26_3.vendored },
];
