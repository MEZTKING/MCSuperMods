/**
 * Cases a sculk sensor's vibrations change, which the redstone engine does not play the same as
 * the game, with the cause (ADR 0138 "Close (B1088)", notes). Owned by B1084 (ADR 0138
 * D14), then B1186 (D22 as replaced): the harness gives the engine the builds' own events before
 * tick 0 (the B1184 probe's R56), so `comparator_reads` matches on both targets and
 * `piston_movers`' sensor does; the stand-in sends nothing (R56).
 */

/** Same on both targets. */
export const VIBRATIONS: Readonly<Record<string, string>> = {
  vib_piston:
    'the sticky piston pulling back at 50 is heard from its head, nearer the sensor (tick 54 at -3,0,4: strength 8), where the game sends `block_deactivate` from its base only (tick 55, strength 6; R47): the engine sends the pull-back for the head turning into a moving piston too (`vibrations.ts` `changeEvent`, for the engine’s owner); the push at 0 matches',
  piston_movers:
    'its sculk sensor now hears the cactus breaking at the build as the game does (R56: on at tick -14, cooling down at 16), but the case differs at tick 0, where the stand-in uses the lever at 0,0,122: the vault at 2,0,120 turns active as the stand-in stands by it (a vault noticing a player is not run), and the oak door’s upper half at 2,1,46 stays when the sticky piston’s push breaks its lower half (the game breaks both halves; an engine difference, for the engine’s owner)',
};

/**
 * Blocks of B1076's vibrations cases left out of the comparison (`Placement.ignore`), with the
 * cause. None since B1086: the parity fixture's `vib_events`, read in the spike's place, has no
 * dispenser lane (its sensor hears what the dispenser throws out, R38, and thrown things are not
 * run, RL15) and no observer lane (its observer fires on its placing, place-sensitive in B1076).
 */
export const VIBRATIONS_B1076_IGNORED: Readonly<Record<string, readonly string[]>> = {};
