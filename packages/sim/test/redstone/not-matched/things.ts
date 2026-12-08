/**
 * Cases of things (items, arrows, bodies, minecarts, lit TNT, lightning) the redstone engine does
 * not play the same as the game, with the cause (plan `docs/PLAN-redstone-2.md` section 3).
 * Owned by B1084 (ADR 0138 D13): what R37 found random in the game stays said, not run (RL15).
 */

/** Same on both targets. */
export const THINGS: Readonly<Record<string, string>> = {
  plates_pig:
    "a killed pig's drop lands on the light weighted plate (tick 30 at 8,0,0: the game counts 2): drops are random in the game and said, not run (R37, RL15); the body and every other plate match",
  tnt: 'lit TNT explodes 79 ticks after it is lit and breaks the lever (tick 79 at 0,0,0): the crater is random in the game and said, not run (R37, RL15); the fuse matches',
  things_tnt:
    'lit TNT explodes 79 ticks after it is lit and breaks the dust beside it (tick 79 at 3,0,0; the case is compared at the dust and the TNT only, its crater cut): the explosion is said, not run (R37, RL15); the fuse matches',
  others:
    "a crafter's crafting look (tick 3 at 1,0,7: `crafting=true`) is not run (RL1); the detector rail under the minecart matches",
};

/**
 * Blocks of B1076's things cases left out of the comparison (`Placement.ignore`), with the cause.
 * None since B1086: the parity fixture's `things_mob`, read in the spike's place, has no oak or
 * light weighted plate lanes (a pig's drop is said, not run, R37, RL15).
 */
export const THINGS_B1076_IGNORED: Readonly<Record<string, readonly string[]>> = {};

/** B1076's things cases compared only up to a tick: lit TNT's crater is said (R37, RL15). */
export const THINGS_B1076_UNTIL: Readonly<Record<string, number>> = { things_tnt: 78 };
