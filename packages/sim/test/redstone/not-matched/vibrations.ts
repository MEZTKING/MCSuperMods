/**
 * Cases a sculk sensor's vibrations change, which the redstone engine does not play the same as
 * the game, with the cause (plan `docs/PLAN-redstone-2.md` section 3). Owned by B1084 (ADR 0138
 * D14): a sensor hears blocks by R38's rule, never the stand-in player.
 */

/** Same on both targets. */
export const VIBRATIONS: Readonly<Record<string, string>> = {
  comparator_reads:
    'the calibrated sculk sensor is on before any step (tick -7 at 0,0,66): heard from the stand-in player, not from blocks (R38)',
  piston_movers:
    'the sculk sensor is on before any step (tick -14 at 2,0,84): heard from the stand-in player, not from blocks (R38)',
};

/**
 * Blocks of B1076's vibrations cases left out of the comparison (`Placement.ignore`), with the
 * cause. None since B1086: the parity fixture's `vib_events`, read in the spike's place, has no
 * dispenser lane (its sensor hears what the dispenser throws out, R38, and thrown things are not
 * run, RL15) and no observer lane (its observer fires on its placing, place-sensitive in B1076).
 */
export const VIBRATIONS_B1076_IGNORED: Readonly<Record<string, readonly string[]>> = {};
