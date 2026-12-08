/**
 * The Redstone showroom's library side (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, F3
 * and F4): its seven groups in the showroom's order and the ids of its contraptions, which are
 * examples of `minecraft:structure_template` with `ExampleProject.showroom` (plugin API 1.35.0) in
 * `examples/redstone.ts`. B901 made this file as a stub behind {@link REDSTONE_SHOWROOM_LISTED};
 * B905 filled the contraptions (one file a group beside this one, from the B900 spike's builds)
 * and B907 shows the showroom and sets the flag.
 */
import type { ShowroomGroupName } from '@msm/plugin-api';
import { BASICS_CONTRAPTIONS } from './basics';
import type { Contraption, ContraptionSource } from './contraption';
import { ITEMS_CONTRAPTIONS } from './items';
import { LOGIC_CONTRAPTIONS } from './logic';
import { MAP_PARTS_CONTRAPTIONS } from './map-parts';
import { MOVEMENT_CONTRAPTIONS } from './movement';
import { SOUND_AND_LIGHT_CONTRAPTIONS } from './sound-and-light';
import { TIMING_CONTRAPTIONS } from './timing';

export {
  type Contraption,
  type ContraptionSource,
  REDSTONE_CATEGORY,
  REDSTONE_FLOOR,
  REDSTONE_SETTLE_TICKS,
} from './contraption';

/**
 * Whether the Redstone showroom is listed: while `false`, nothing of it is shown anywhere (no
 * contraption in the Examples gallery, the Add dialog, Home, the palette or search).
 */
export const REDSTONE_SHOWROOM_LISTED = true;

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

/**
 * Every contraption with where it came from in the B900 spike, in the showroom's order: the
 * groups in {@link REDSTONE_SHOWROOM_GROUPS} order, each group's contraptions in the plan's order
 * (25 of the B900 spike's builds, then B1081's from the B1076 spike's R32 as the last of their
 * groups: the slime door and Twelve and no more in Movement, Powered from above in Logic; the
 * flying machine, defined in `movement.ts`, is listed once the engine plays it, after B1092).
 */
export const REDSTONE_CONTRAPTIONS: readonly Contraption[] = Object.freeze([
  ...BASICS_CONTRAPTIONS,
  ...TIMING_CONTRAPTIONS,
  ...LOGIC_CONTRAPTIONS,
  ...MOVEMENT_CONTRAPTIONS,
  ...ITEMS_CONTRAPTIONS,
  ...SOUND_AND_LIGHT_CONTRAPTIONS,
  ...MAP_PARTS_CONTRAPTIONS,
]);

/** The contraptions' example ids, in the showroom's order. */
export const REDSTONE_CONTRAPTION_IDS: readonly string[] = Object.freeze([
  'redstone_lever_and_lamp',
  'redstone_wire_strength',
  'redstone_button_iron_door',
  'redstone_pressure_plate_door',
  'redstone_torch_inverter',
  'redstone_repeater_delay_line',
  'redstone_observer_clock',
  'redstone_comparator_clock',
  'redstone_pulse_lengthener',
  'redstone_rising_edge',
  'redstone_and_gate',
  'redstone_or_gate',
  'redstone_xor_switch',
  'redstone_memory_latch',
  'redstone_toggle',
  'redstone_powered_from_above',
  'redstone_piston_door_2x2',
  'redstone_sticky_piston',
  'redstone_flying_machine',
  'redstone_slime_door',
  'redstone_twelve_and_no_more',
  'redstone_hopper_meter',
  'redstone_item_sorter',
  'redstone_dropper_and_dispenser',
  'redstone_doorbell',
  'redstone_daylight_lamp',
  'redstone_combination_lock',
  'redstone_tripwire_arrow_trap',
  'redstone_start_button',
]);

/**
 * Where each contraption came from in the B900 spike (or, for B1081's, the B1076 spike's
 * `cases-contraptions.json`), by example id: its case, the shift from
 * the spike's positions to the template's and the tick it was built at, for the checks that
 * replay the spike's traces (B905's `showroom-plays.test.ts`, B909's fixture).
 */
export const REDSTONE_CONTRAPTION_SOURCES: Readonly<Record<string, ContraptionSource>> =
  Object.freeze(
    Object.fromEntries(REDSTONE_CONTRAPTIONS.map((one) => [one.example.id, one.source])),
  );

/**
 * The contraptions whose run in Minecraft depends on where they stand (F2, RL2): the showroom
 * labels them "Works differently by place in Minecraft" (B907). Only the daylight lamp, which
 * follows the world's own clock; the tripwire's string pieces differ too (RL4), but the hooks
 * and the dispenser the contraption is about do not.
 */
export const REDSTONE_PLACE_SENSITIVE_IDS: readonly string[] = Object.freeze([
  'redstone_daylight_lamp',
]);
