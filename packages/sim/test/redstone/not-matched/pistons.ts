/**
 * Piston cases the redstone engine does not play the same as the game, with the cause (plan
 * `docs/PLAN-redstone-2.md` section 3, "Not matched, by subject"). B1079 closed the four B913
 * cases (`order_bud`, `piston_qc`, `piston_sticking`, `piston_sticking_air`) and
 * `conductors_lever`. B1083 (the registry sweep read by `pistonTreats`) closed and opened no case.
 * B1092 (the engine after the spike) closed and opened none of the B900 spike's or B909's cases:
 * the parity stays at 208 of 228 and the spike traces at 154 of 172, so {@link PISTONS} stays
 * empty.
 *
 * The B1076 spike's cases `b1076-engine.test.ts` plays are named in {@link PISTONS_B1076} and
 * {@link PISTONS_B1076_ON}, apart from the lists `index.ts` gathers (those name only cases of
 * B909's fixture and the B900 spike).
 */

/** Same on both targets. */
export const PISTONS: Readonly<Record<string, string>> = {};

/** B1076 cases, the same on both targets. */
export const PISTONS_B1076: Readonly<Record<string, string>> = {
  stick_kinds:
    'the sculk sensor beside the pushed blocks hears the piston (tick 1 at 1,2,56): vibrations are B1084’s; every block the push moves or leaves matches',
  contraption_flying_machine_c:
    'the spike’s stand-in player held a stone the case does not say: using the observer places it on top (tick 0 at -2,2,0); the honey machine itself matches',
  contraption_flying_machine_e:
    'the build and the first pull share tick 0 (the case has no settle ticks), so the build reads as air the blocks the game had already pulled; the harness cannot place them',
};

/** The later target's key, as the spike's traces are keyed. */
const LATER = '26.4'; // msm-allow-version

/** B1076 cases that differ on one target only, by the target's version. */
export const PISTONS_B1076_ON: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  [LATER]: {
    attached_honey:
      'a rail on honey rides the move and drops only when it lands (tick 0 at 2,3,56: moving_piston); `attached.outcomes` says it drops (`d`, the end state), so the engine drops it at once',
  },
};
