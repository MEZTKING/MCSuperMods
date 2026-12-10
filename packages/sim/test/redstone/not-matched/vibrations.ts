/**
 * Cases a sculk sensor's vibrations change, which the redstone engine does not play the same as
 * the game, with the cause (ADR 0138 "Close (B1088)", notes). Owned by B1084 (ADR 0138
 * D14), then B1186 (D22 as replaced): the harness gives the engine the builds' own events before
 * tick 0 (the B1184 probe's R56), so `comparator_reads` matches on both targets and
 * `piston_movers`' sensor does; the stand-in sends nothing (R56). B1186b sends a sticky piston's
 * pull-back from its base only, so `vib_piston` matches on both targets.
 */

/** Same on both targets. */
export const VIBRATIONS: Readonly<Record<string, string>> = {
  piston_movers:
    'its sculk sensor hears the cactus breaking at the build as the game does (R56: on at tick -14, cooling down at 16), and the sticky piston’s push breaks both halves of the oak door at 2,0,46 as the game does (B1186b), but the case differs at tick 0, where the stand-in uses the lever at 0,0,122: the vault at 2,0,120 turns active as the stand-in stands by it (a vault noticing a player is not run in the preview)',
};

/**
 * Blocks of B1076's vibrations cases left out of the comparison (`Placement.ignore`), with the
 * cause. None since B1086: the parity fixture's `vib_events`, read in the spike's place, has no
 * dispenser lane (its sensor hears what the dispenser throws out, R38, and thrown things are not
 * run, RL15) and no observer lane (its observer fires on its placing, place-sensitive in B1076).
 */
export const VIBRATIONS_B1076_IGNORED: Readonly<Record<string, readonly string[]>> = {};
