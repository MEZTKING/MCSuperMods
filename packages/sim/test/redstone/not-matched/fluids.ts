/**
 * Water and lava cases the redstone engine does not play the same as the game, with the cause
 * (ADR 0138 "Close (B1088)", notes). Owned by B1082 (ADR 0138 D12): none since B1082,
 * which runs water and lava in the fluid tick phase (`redstone/flow.ts`) and closed
 * `fluid_tick_phase`.
 */

/** Same on both targets. */
export const FLUIDS: Readonly<Record<string, string>> = {};
