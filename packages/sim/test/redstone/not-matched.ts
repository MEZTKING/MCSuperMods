/**
 * The B900 spike traces the redstone engine does not play the same, with the cause (plan brief
 * B902; the RL lines of `packages/sim/CLAUDE.md`).
 */

/**
 * The traces the engine does not play the same, with the cause (the RL lines of the guide and
 * `packages/sim/CLAUDE.md`). The same on both targets.
 */
export const NOT_MATCHED: Readonly<Record<string, string>> = {
  order_bud: 'a piston powered from the block above its top (quasi-connectivity, B913)',
  piston_qc: 'quasi-connectivity (B913)',
  piston_sticking: 'slime and honey blocks pulling their neighbours (B913)',
  piston_sticking_air: 'slime and honey blocks pulling their neighbours (B913)',
  conductors_lever:
    'a lever on the side of a piston drops when the piston moves; the preview keeps it',
  comparator_reads: 'a sculk sensor hears the comparators switch (vibrations are things, RL1)',
  comparator_item_frame: 'an item frame is a thing (RL1)',
  piston_movers: 'a sculk sensor hears the piston move (RL1)',
  buttons: 'an arrow holding a wooden button down is a thing (RL1)',
  plates_pig: "a killed pig's body and its drop stay on the plate for a while (RL1)",
  plates_item: 'thrown items fall onto the plate (RL1)',
  plates_arrow: 'arrows are things (RL1)',
  sources: 'arrows, lightning and vibrations are things or weather (RL1, RL2)',
  tnt: 'lit TNT and its explosion (RL1)',
  others: 'a minecart on a detector rail (RL1)',
  daylight_lamp:
    "a daylight detector looks every 20 ticks of the world's own clock, which the trace does not give (RL2)",
};

/** Only on one target's traces, by its version (the other target's run happened to differ). */
export const NOT_MATCHED_ON: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '26.3': { tripwire_arrow_trap: "the dispenser's arrow lands on the string (RL1)" }, // msm-allow-version
};
