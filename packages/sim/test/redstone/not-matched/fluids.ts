/**
 * Water and lava cases the redstone engine does not play the same as the game, with the cause
 * (plan `docs/PLAN-redstone-2.md` section 3). Owned by B1082 (ADR 0138 D12).
 */

/** Same on both targets. */
export const FLUIDS: Readonly<Record<string, string>> = {
  fluid_tick_phase: 'flowing water is not played (fluids are not in the engine)',
};
