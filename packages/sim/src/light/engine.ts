/**
 * Block light and sky light in the Try it area (ADR 0147 D7, A3). B1160's scaffold: the seam the
 * light engine (B1162) fills and the view (B1163) reads. Until then every cell reads full light
 * (15 from blocks and the sky), which is how the area is drawn today, and no change is kept.
 *
 * The source tells the engine of every block change ({@link LightEngine.changed}) and calls
 * {@link LightEngine.endOfTick} once a tick, where the measured game applies a tick's changes
 * (a light change is seen one or two ticks after the block changes, A3). A view asks
 * {@link LightEngine.changedSince} with the {@link LightEngine.version} it last drew.
 */
import type { BlockPos } from '../types.js';

/** The highest light level (the game's 15). */
export const FULL_LIGHT = 15;

/** The light of the area's cells. */
export interface LightEngine {
  /** Block light at a cell, 0 to 15. */
  blockLight(pos: BlockPos): number;
  /** Sky light at a cell, 0 to 15. */
  skyLight(pos: BlockPos): number;
  /** A block changed at `pos`; its light is worked out at the end of the tick. */
  changed(pos: BlockPos): void;
  /** Applies the tick's changes (A3). */
  endOfTick(): void;
  /** Grows each time the light of some cell changed. */
  readonly version: number;
  /** The cells whose light changed after `version` (all of them when too many to list). */
  changedSince(version: number): readonly BlockPos[] | 'all';
  /** Forgets everything ("Clear the area", a new ground). */
  reset(): void;
}

/** The stub: full light everywhere, nothing ever changes (today's look). */
export class FullLight implements LightEngine {
  blockLight(_pos: BlockPos): number {
    return FULL_LIGHT;
  }
  skyLight(_pos: BlockPos): number {
    return FULL_LIGHT;
  }
  changed(_pos: BlockPos): void {}
  endOfTick(): void {}
  get version(): number {
    return 0;
  }
  changedSince(_version: number): readonly BlockPos[] {
    return [];
  }
  reset(): void {}
}
