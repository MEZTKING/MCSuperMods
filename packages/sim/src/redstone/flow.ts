/**
 * Water and lava flowing in the redstone area (ADR 0138 D12, a go only after the spike's R36).
 * Laid as a stub by plan brief B1079 and filled by B1082: the engine calls
 * {@link RedstoneFlow.tick} in the fluid tick phase (`fluid_ticks`, after the scheduled block ticks,
 * RL9 as found). Today nothing flows: a tick does nothing.
 *
 * @packageDocumentation
 */

import type { BlockPos } from '../types.js';
import type { PartContext } from './parts/part.js';

/** The flowing water and lava of one engine's area (none yet: B1082). */
export class RedstoneFlow {
  /** The fluid tick phase. Not yet: nothing flows (B1082). */
  tick(_ctx: PartContext): void {}

  /** A block changed at `pos` (B1082 fills it: water and lava next to it look again). */
  changed(_ctx: PartContext, _pos: BlockPos): void {}

  /** Forgets every fluid tick waiting (the engine is reset). */
  clear(): void {}
}
