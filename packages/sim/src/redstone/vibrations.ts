/**
 * Vibrations a sculk sensor hears (ADR 0138 D14, a go only after the spike's R38). Laid as a stub
 * by plan brief B1079 and filled by B1084: the engine tells {@link Vibrations.heard} of every
 * block change it makes or is told of, as a vibration a listener could hear. Today no sensor
 * hears anything (RL1): the call does nothing.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../types.js';
import type { PartContext } from './parts/part.js';
import type { RedstoneChangeCause } from './types.js';

/** The vibrations of one engine's area (none heard yet: B1084). */
export class Vibrations {
  /** A block changed at `pos` by `cause` (R38). Not yet: no sensor hears it (B1084). */
  heard(
    _ctx: PartContext,
    _pos: BlockPos,
    _before: BlockState | null | undefined,
    _after: BlockState | null | undefined,
    _cause?: RedstoneChangeCause,
  ): void {}

  /** Forgets every vibration on its way (the engine is reset). */
  clear(): void {}
}
