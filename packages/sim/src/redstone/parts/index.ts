/**
 * Every redstone part family the facts name (34, R20) with the part that runs it, and what the
 * engine does with each family's block state properties (the schema walk test checks every
 * property of `TargetFacts.redstone.parts` is in one of the lists).
 *
 * @packageDocumentation
 */

import type { RedstonePartFamily } from '@msm/plugin-api';
import { buttonPart, platePart, tripwirePart } from './buttons-plates.js';
import { comparatorPart } from './comparator.js';
import { doorPart, fenceGatePart, trapdoorPart } from './doors.js';
import { dispenserPart, dropperPart } from './dropper.js';
import { dustPart } from './dust.js';
import { hopperPart } from './hopper.js';
import { copperBulbPart, lampPart } from './lamp.js';
import { leverPart } from './lever.js';
import { noteBlockPart } from './note-block.js';
import { observerPart } from './observer.js';
import {
  bellPart,
  commandBlockPart,
  copperGolemStatuePart,
  crafterPart,
  jukeboxPart,
  railPart,
  sculkSensorPart,
  shelfPart,
  stickyPart,
  tntPart,
} from './others.js';
import type { Part } from './part.js';
import { pistonPart } from './piston.js';
import { repeaterPart } from './repeater.js';
import {
  daylightDetectorPart,
  lightningRodPart,
  redstoneBlockPart,
  targetPart,
  trappedChestPart,
} from './sources.js';
import { torchPart } from './torch.js';

export { projectPart } from './project.js';

/** The part of every family. */
export const PARTS: Readonly<Record<RedstonePartFamily, Part>> = {
  dust: dustPart,
  torch: torchPart,
  repeater: repeaterPart,
  comparator: comparatorPart,
  observer: observerPart,
  piston: pistonPart,
  lever: leverPart,
  button: buttonPart,
  plate: platePart,
  lamp: lampPart,
  copper_bulb: copperBulbPart,
  door: doorPart,
  trapdoor: trapdoorPart,
  fence_gate: fenceGatePart,
  note_block: noteBlockPart,
  hopper: hopperPart,
  dropper: dropperPart,
  dispenser: dispenserPart,
  daylight_detector: daylightDetectorPart,
  target: targetPart,
  trapped_chest: trappedChestPart,
  tripwire: tripwirePart,
  lightning_rod: lightningRodPart,
  redstone_block: redstoneBlockPart,
  tnt: tntPart,
  rail: railPart,
  sculk_sensor: sculkSensorPart,
  crafter: crafterPart,
  bell: bellPart,
  command_block: commandBlockPart,
  sticky: stickyPart,
  jukebox: jukeboxPart,
  shelf: shelfPart,
  copper_golem_statue: copperGolemStatuePart,
};

/** How the engine treats one family's properties. */
export interface PartCoverage {
  /** Properties the engine sets or reads to run the part. */
  readonly runs: readonly string[];
  /** Properties kept as the block was placed (its look, where it hangs). */
  readonly kept: readonly string[];
  /** What of the family happens only in Minecraft (said once in What happened), if anything. */
  readonly said?: string;
}

/** What the engine does with each family (see the file's comment). */
export const PART_COVERAGE: Readonly<Record<RedstonePartFamily, PartCoverage>> = {
  dust: { runs: ['east', 'north', 'power', 'south', 'west'], kept: [] },
  // Burning out runs by R33's facts since B1092; its smoke is said when it happens (`torch.ts`).
  torch: { runs: ['facing', 'lit'], kept: [] },
  repeater: { runs: ['delay', 'facing', 'locked', 'powered'], kept: [] },
  comparator: { runs: ['facing', 'mode', 'powered'], kept: [] },
  observer: { runs: ['facing', 'powered'], kept: [] },
  piston: {
    runs: ['extended', 'facing', 'type', 'short'],
    kept: [],
    said: 'blocks moved past the edge of the area, which may keep going (RL14), and things a piston pushes (RL15)',
  },
  lever: { runs: ['face', 'facing', 'powered'], kept: [] },
  button: {
    runs: ['face', 'facing', 'powered'],
    kept: [],
    said: 'an arrow flying sideways into a button (RL15)',
  },
  plate: {
    runs: ['power', 'powered'],
    kept: [],
    said: "things thrown sideways or pushed onto a plate, and a mob's drops (RL15)",
  },
  lamp: { runs: ['lit'], kept: [] },
  copper_bulb: { runs: ['lit', 'powered'], kept: [] },
  door: { runs: ['half', 'open', 'powered'], kept: ['facing', 'hinge'] },
  trapdoor: { runs: ['open', 'powered'], kept: ['facing', 'half'] },
  fence_gate: { runs: ['facing', 'open', 'powered'], kept: ['in_wall'] },
  note_block: {
    runs: ['note', 'powered'],
    kept: ['instrument'],
    said: "the note's sound and instrument (RL12)",
  },
  hopper: { runs: ['enabled', 'facing'], kept: [], said: 'items lying on a hopper (RL1)' },
  dropper: { runs: ['facing', 'triggered'], kept: [], said: 'the item thrown out (RL1)' },
  dispenser: {
    runs: ['facing', 'triggered'],
    kept: [],
    said: 'what a dispenser shoots or uses (RL1)',
  },
  daylight_detector: { runs: ['inverted', 'power'], kept: [], said: 'rain and thunder (RL2)' },
  target: {
    runs: ['power'],
    kept: [],
    said: 'arrows flying sideways and other thrown things hitting it (RL15)',
  },
  trapped_chest: { runs: [], kept: ['facing', 'type'] },
  tripwire: {
    runs: ['attached', 'disarmed', 'east', 'facing', 'north', 'powered', 'south', 'west'],
    kept: [],
    said: 'only strings in a straight line between two hooks (RL4)',
  },
  lightning_rod: { runs: ['facing', 'powered'], kept: [], said: 'lightning from a storm (RL2)' },
  redstone_block: { runs: [], kept: [] },
  tnt: {
    runs: [],
    kept: ['unstable'],
    said: 'the blocks lit TNT breaks and the things it throws (R37, RL15)',
  },
  rail: {
    runs: ['powered', 'shape'],
    kept: [],
    said: 'a minecart rolling along its rails, and what a cart holds read by a comparator (RL15)',
  },
  // Runs every game event of the target's table by the probe's rules (R46 to R55): strength by
  // floored block, delay by exact distance, ties to the higher frequency, wool occluding and
  // dampening, the calibrated sensor's back input, resonance, the comparator reading the last
  // frequency (B1089; the player's, mobs' and things' events wired by B1089b).
  sculk_sensor: {
    runs: ['power', 'sculk_sensor_phase'],
    kept: ['facing'],
    said: 'sculk shriekers, catalysts and the warden, which hear nothing here (RL20)',
  },
  crafter: { runs: ['triggered'], kept: ['crafting', 'orientation'], said: 'crafting (RL1)' },
  bell: { runs: ['powered'], kept: ['attachment', 'facing'] },
  command_block: {
    runs: [],
    kept: ['conditional', 'facing'],
    said: 'run by the command block engine',
  },
  sticky: {
    runs: [],
    kept: [],
    said: 'players and mobs a moving slime or honey block carries (RL15)',
  },
  jukebox: { runs: [], kept: ['has_record', 'playlist_mode'] },
  shelf: {
    runs: ['powered'],
    kept: ['facing', 'side_chain'],
    said: "a shelf swapping its items with the player's (RL1)",
  },
  copper_golem_statue: { runs: ['copper_golem_pose'], kept: ['facing'] },
};
