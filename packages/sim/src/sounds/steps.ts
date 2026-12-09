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
    if (!input.onGround) {
      this.highest = Math.max(this.highest ?? last.y, input.position.y, last.y);
      return out;
    }
    if (this.highest !== null) {
      const fell = this.highest - input.position.y;
      this.highest = null;
      if (fell > FALL_SOUND_BLOCKS && input.under !== null) {
        const effect = this.sound(input.under, 'fall', input.position);
        if (effect !== null) out.push(effect);
      }
    }
    const across = Math.hypot(input.position.x - last.x, input.position.z - last.z);
    if (across === 0) return out;
    this.walked += across * STEP_SHARE;
    if (this.walked + EPSILON >= this.stepCount + 1) {
      // One step a tick at most; a long move (a teleport) counts as the steps it covers.
      this.stepCount = Math.floor(this.walked + EPSILON);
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
