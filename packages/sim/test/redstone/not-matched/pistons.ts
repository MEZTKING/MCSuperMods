/**
 * Piston cases the redstone engine does not play the same as the game, with the cause (plan
 * `docs/PLAN-redstone-2.md` section 3, "Not matched, by subject"). B1079 closed the four B913
 * cases (`order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air`) and
 * `conductors_lever`; B1083 owns this list next (cases the registry sweep closes).
 */

/** Same on both targets. */
export const PISTONS: Readonly<Record<string, string>> = {};
