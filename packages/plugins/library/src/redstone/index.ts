/**
 * The Redstone showroom's library side (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, F3
 * and F4): its seven groups in the showroom's order and the ids of its contraptions, which are
 * examples of `minecraft:structure_template` with `ExampleProject.showroom` (plugin API 1.35.0) in
 * `examples/redstone.ts`. B901 made this file as a stub behind {@link REDSTONE_SHOWROOM_LISTED};
 * B905 fills the contraptions and B907 shows the showroom and sets the flag.
 */
import type { ShowroomGroupName } from '@msm/plugin-api';

/**
 * Whether the Redstone showroom is listed: while `false`, nothing of it is shown anywhere (no
 * contraption in the Examples gallery, the Add dialog, Home, the palette or search).
 */
export const REDSTONE_SHOWROOM_LISTED = false;

/** One group of the showroom. */
export interface RedstoneShowroomGroup {
  /** The group's id, as a contraption's `showroom.group` names it. */
  readonly id: ShowroomGroupName;
  /** Its heading in the showroom, in British English. */
  readonly title: string;
}

/** The seven groups, in the showroom's order (the plan's table of contraptions). */
export const REDSTONE_SHOWROOM_GROUPS: readonly RedstoneShowroomGroup[] = Object.freeze([
  { id: 'basics', title: 'Basics' },
  { id: 'timing', title: 'Timing' },
  { id: 'logic', title: 'Logic' },
  { id: 'movement', title: 'Movement' },
  { id: 'items', title: 'Items' },
  { id: 'sound_light', title: 'Sound and light' },
  { id: 'map_parts', title: "Map makers' parts" },
]);

/** The contraptions' example ids, in the showroom's order (none until B905). */
export const REDSTONE_CONTRAPTION_IDS: readonly string[] = Object.freeze([]);
