/**
 * The cases the redstone engine does not play the same as the game, one file a subject (plan
 * `docs/PLAN-redstone-2.md` section 3, "Not matched, by subject"), read by `spike-traces.test.ts`
 * (the B900 spike's traces) and `../redstone-parity.test.ts` (B909's fixture). A name a test does
 * not play is not counted there. Each engine brief owns its subject's file and removes the names
 * it closes; a named case that starts to match fails both tests, so the lists stay true.
 */

import { FLUIDS } from './fluids.js';
import { FRAMES } from './frames.js';
import { PISTONS, PISTONS_ON } from './pistons.js';
import { THINGS } from './things.js';
import { VIBRATIONS } from './vibrations.js';

/** Every named case with its cause, the same on both targets. */
export const NOT_MATCHED: Readonly<Record<string, string>> = {
  ...PISTONS,
  ...FRAMES,
  ...FLUIDS,
  ...THINGS,
  ...VIBRATIONS,
};

/** Cases that differ on one target only, by the target's version (its id without `mc-`). */
export const NOT_MATCHED_ON: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ...PISTONS_ON,
};
