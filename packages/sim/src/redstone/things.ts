/**
 * Simple things in the redstone area (ADR 0138 D13, each a go only after the spike's R37): items
 * and arrows falling straight onto a plate, a killed mob's body, a minecart on a detector rail,
 * lit TNT, a lightning bolt on a rod. Laid as a stub by plan brief B1079 and filled by B1084: the
 * engine calls {@link RedstoneThings.tick} in the entities phase, before plates and strings feel
 * what stands on them. Today the engine runs no thing of its own (RL1): a tick does nothing.
 *
 * @packageDocumentation
 */

import type { PartContext } from './parts/part.js';

/** The things of one engine's area (none yet: B1084). */
export class RedstoneThings {
  /** The entities phase. Not yet: no thing moves (B1084). */
  tick(_ctx: PartContext): void {}

  /** Forgets every thing (the engine is reset). */
  clear(): void {}
}
