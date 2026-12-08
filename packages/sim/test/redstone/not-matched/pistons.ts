/**
 * Piston cases the redstone engine does not play the same as the game, with the cause (plan
 * `docs/PLAN-redstone-2.md` section 3, "Not matched, by subject"). B1079 closed the four B913
 * cases (`order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air`) and
 * `conductors_lever`. B1083 (the registry sweep read by `pistonTreats`) closed and opened no case:
 * the parity stayed at 206 of 228 and the spike traces at 154 of 172, so the list stays empty.
 */

/** Same on both targets. */
export const PISTONS: Readonly<Record<string, string>> = {};
