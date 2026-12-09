/**
 * Footsteps and block sounds in Try it (ADR 0147 D8). B1160's scaffold: the source emits a
 * `blockSound` event where it places, breaks and uses a block (`types.ts` `BlockSoundEvent`), and
 * calls {@link StepSounds.tick} each tick with the player's walk. B1164 fills both with the
 * measured sound types; until then footsteps are silent and the view ignores the events.
 */
import type { BlockState, SimEffect, Vec3 } from '../types.js';

/** What the step sounds see of the player in one tick. */
export interface StepInput {
  /** Where the player's feet are. */
  readonly position: Vec3;
  /** Whether the player stands on the ground. */
  readonly onGround: boolean;
  /** The block under the feet, or `null`. */
  readonly under: BlockState | null;
}

/** The player's footsteps. */
export class StepSounds {
  /** One tick of walking; returns the sounds to play (none in the stub). */
  tick(_input: StepInput): readonly SimEffect[] {
    return [];
  }

  /** Forgets the distance walked (a new ground). */
  reset(): void {}
}
