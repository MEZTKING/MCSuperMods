/**
 * Cases of things (items, arrows, bodies, minecarts, lit TNT, lightning) the redstone engine does
 * not play the same as the game, with the cause (plan `docs/PLAN-redstone-2.md` section 3).
 * Owned by B1084 (ADR 0138 D13).
 */

/** Same on both targets. */
export const THINGS: Readonly<Record<string, string>> = {
  buttons: 'an arrow holding a wooden button down is a thing (RL1)',
  plates_pig: "a killed pig's body and its drop stay on the plate for a while (RL1)",
  plates_item: 'thrown items fall onto the plate (RL1)',
  plates_arrow: 'arrows are things (RL1)',
  sources: 'arrows, lightning and vibrations are things or weather (RL1, RL2)',
  tnt: 'lit TNT and its explosion (RL1)',
  others: 'a minecart on a detector rail (RL1)',
};
