/**
 * Item frame cases the redstone engine does not play the same as the game, with the cause (plan
 * `docs/PLAN-redstone-2.md` section 3). Owned by B1080 (ADR 0138 D11).
 */

/** Same on both targets. */
export const FRAMES: Readonly<Record<string, string>> = {
  item_frame_reading:
    'an item frame is a thing (RL1): the preview has no frame for a comparator to read through the stone',
};
