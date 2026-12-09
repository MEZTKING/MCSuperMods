/**
 * Footsteps and landings in Try it (ADR 0147 D8; B1160's seam, filled by B1164).
 *
 * The source calls {@link StepSounds.tick} each tick with the player's feet. While the player is
 * on the ground the distance walked across is counted, and a step sounds each time it passes
 * another {@link STEP_EVERY_BLOCKS} blocks (the game's footsteps follow the distance walked:
 * about right, TL6), by the block under the feet. A landing after a fall of more than
 * {@link FALL_SOUND_BLOCKS} blocks plays that block's fall sound. The sounds themselves come from
 * a {@link StepSoundResolver} the host hands in (the app's, over the measured sound types); without
 * one the steps are counted and silent, as before B1164.
 *
 * **Game events** (ADR 0138 D21 as amended, the B1184 probe's R48; plan brief B1089): with a
 * {@link StepEventSink} ({@link StepSounds.setEvents}) each step also sends `step` at the feet on
 * the block under them, a landing after any fall `hit_ground`, going into water `splash`, and
 * moving in water `swim` every `swim` blocks of the target's `vibrations.stepCadence` (the walk's
 * cadence then counts the steps too). A player who moves while sneaking sends none of them. Whether
 * one is sent is measured; the moment it falls is about right (RL19).
 */
import type { BlockState, SimEffect, Vec3 } from '../types.js';
import type { ResolvedBlockSound } from './block-sounds.js';

/** The share of the distance walked the steps count (a step each whole one): 0.6, so a step every 1.67 blocks. */
export const STEP_SHARE = 0.6;
/** Blocks walked between two footsteps. */
export const STEP_EVERY_BLOCKS = 1 / STEP_SHARE;
/** A fall longer than this, in blocks, sounds on landing. */
export const FALL_SOUND_BLOCKS = 3;

/** What the step sounds see of the player in one tick. */
export interface StepInput {
  /** Where the player's feet are. */
  readonly position: Vec3;
  /** Whether the player stands on the ground. */
  readonly onGround: boolean;
  /** The block under the feet, or `null`. */
  readonly under: BlockState | null;
  /** Whether the player sneaks (no game event is sent, R48). */
  readonly sneaking?: boolean;
  /** Whether the feet are in water (a splash going in, then swimming, R48). */
  readonly inWater?: boolean;
}

/** A game event of the player's movement, for the sculk sensors (R48). */
export type StepEventName = 'step' | 'hit_ground' | 'splash' | 'swim';

/** Where the player's movement events go (the host hands them to the redstone engine). */
export type StepEventSink = (name: StepEventName, at: Vec3, under: BlockState | null) => void;

/** The blocks between two steps and two swimming events (`vibrations.stepCadence`). */
export interface StepEventCadence {
  readonly walk: number;
  readonly swim: number;
}

/** The sound of a step or a landing on a state, or `null` when it is silent. */
export type StepSoundResolver = (
  state: BlockState,
  action: 'step' | 'fall',
) => ResolvedBlockSound | null;

/** Leaves room for the sum of many small moves (a whole step is never missed by rounding). */
const EPSILON = 1e-6;

/** The player's footsteps. */
export class StepSounds {
  private resolver: StepSoundResolver | undefined;
  private last: Vec3 | null = null;
  /** Blocks walked on the ground since the last reset, times {@link STEP_SHARE}. */
  private walked = 0;
  /** The highest the feet were since they left the ground, or `null` on the ground. */
  private highest: number | null = null;
  private stepCount = 0;
  /** The share of the distance a step counts (the target's walk cadence once events are on). */
  private share = STEP_SHARE;
  private events: StepEventSink | undefined;
  private swimEvery = STEP_EVERY_BLOCKS;
  /** Blocks moved in water since the last swimming event. */
  private swum = 0;
  private wasInWater = false;

  /**
   * Sends the player's movement events to `sink` (or stops with `undefined`), counted by the
   * target's `cadence` (see the module comment).
   */
  setEvents(sink: StepEventSink | undefined, cadence?: StepEventCadence): void {
    this.events = sink;
    if (cadence !== undefined && cadence.walk > 0) this.share = 1 / cadence.walk;
    if (cadence !== undefined && cadence.swim > 0) this.swimEvery = cadence.swim;
  }

  /** Hands in the sounds (or takes them away with `undefined`). */
  setResolver(resolver: StepSoundResolver | undefined): void {
    this.resolver = resolver;
  }

  /** The steps counted since the last reset, heard or not. */
  get steps(): number {
    return this.stepCount;
  }

  /** One tick of walking; returns the sounds to play. */
  tick(input: StepInput): readonly SimEffect[] {
    const out: SimEffect[] = [];
    const last = this.last;
    this.last = { x: input.position.x, y: input.position.y, z: input.position.z };
    if (last === null) return out;
    const send = input.sneaking === true ? undefined : this.events;
    if (input.inWater === true) {
      if (!this.wasInWater) send?.('splash', input.position, input.under);
      this.swum += Math.hypot(
        input.position.x - last.x,
        input.position.y - last.y,
        input.position.z - last.z,
      );
      if (this.swum + EPSILON >= this.swimEvery) {
        this.swum = 0;
        send?.('swim', input.position, input.under);
      }
    } else this.swum = 0;
    this.wasInWater = input.inWater === true;
    if (!input.onGround) {
      this.highest = Math.max(this.highest ?? last.y, input.position.y, last.y);
      return out;
    }
    if (this.highest !== null) {
      const fell = this.highest - input.position.y;
      this.highest = null;
      if (fell > 0 && input.inWater !== true) send?.('hit_ground', input.position, input.under);
      if (fell > FALL_SOUND_BLOCKS && input.under !== null) {
        const effect = this.sound(input.under, 'fall', input.position);
        if (effect !== null) out.push(effect);
      }
    }
    const across = Math.hypot(input.position.x - last.x, input.position.z - last.z);
    if (across === 0) return out;
    this.walked += across * this.share;
    if (this.walked + EPSILON >= this.stepCount + 1) {
      // One step a tick at most; a long move (a teleport) counts as the steps it covers.
      this.stepCount = Math.floor(this.walked + EPSILON);
      // A move longer than a step in one tick is a teleport, which sends nothing (R48).
      if (input.inWater !== true && across * this.share < 1) {
        send?.('step', input.position, input.under);
      }
      if (input.under !== null) {
        const effect = this.sound(input.under, 'step', input.position);
        if (effect !== null) out.push(effect);
      }
    }
    return out;
  }

  /** Forgets the distance walked (a new ground). */
  reset(): void {
    this.last = null;
    this.walked = 0;
    this.highest = null;
    this.stepCount = 0;
    this.swum = 0;
    this.wasInWater = false;
  }

  private sound(state: BlockState, action: 'step' | 'fall', at: Vec3): SimEffect | null {
    const sound = this.resolver?.(state, action) ?? null;
    if (sound === null) return null;
    return {
      kind: 'sound',
      id: sound.id,
      position: { x: at.x, y: at.y, z: at.z },
      volume: sound.volume,
      pitch: sound.pitch,
      ...(sound.origin === undefined ? {} : { origin: sound.origin }),
    };
  }
}
