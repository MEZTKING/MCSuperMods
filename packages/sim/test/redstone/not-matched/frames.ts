/**
 * Item frame cases the redstone engine does not play the same as the game, with the cause (ADR 0138
 * "Close (B1088)", notes). Owned by B1080 (ADR 0138 D11), which closed
 * `item_frame_reading`: frames are held by the engine and read by a comparator through a block.
 * None is left; read-only after B1080.
 */

/** Same on both targets. */
export const FRAMES: Readonly<Record<string, string>> = {};
