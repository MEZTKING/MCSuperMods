/**
 * Cases a sculk sensor's vibrations change, which the redstone engine does not play the same as
 * the game, with the cause (plan `docs/PLAN-redstone-2.md` section 3). Owned by B1084 (ADR 0138
 * D14).
 */

/** Same on both targets. */
export const VIBRATIONS: Readonly<Record<string, string>> = {
  comparator_reads: 'a sculk sensor hears the comparators switch (vibrations are things, RL1)',
  piston_movers: 'a sculk sensor hears the piston move (RL1)',
};
