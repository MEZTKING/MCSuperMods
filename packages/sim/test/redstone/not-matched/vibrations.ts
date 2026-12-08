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
 * cause.
 */
export const VIBRATIONS_B1076_IGNORED: Readonly<Record<string, readonly string[]>> = {
  // The dispenser lane's sensor turns on at tick 31 or 32 (by target), after the dispenser
  // fires: it hears what the dispenser throws out, not the dispenser's change (R38), and the
  // preview does not run thrown things (RL15). The observer lane's observer fires on its placing,
  // which B1076 found place-sensitive (where the stand-in player stood).
  vib_events: ['3,0,220', '0,1,260'],
};
