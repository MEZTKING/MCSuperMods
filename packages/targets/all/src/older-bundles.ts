/**
 * The older built-in targets (`support: 'older'`, ADR 0158 D3) as the complete build lists them:
 * each package imported whole, so tools, tests and the app's main process see every target from
 * the start. Newest first. The renderer build lists the same targets in `older-sources.ts` by
 * identity only; a test holds the two lists to the same ids.
 */

import * as mc_1_21_11 from '@msm/target-mc-1.21.11';
import type { TargetBundle } from './registry';

/** The older targets' bundles, newest first. */
export const OLDER_BUNDLES: readonly TargetBundle[] = [
  { target: mc_1_21_11.target, vendored: mc_1_21_11.vendored },
];
