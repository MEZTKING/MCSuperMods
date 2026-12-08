/**
 * Item frames in the redstone area (ADR 0138 D11). Laid as a stub by plan brief B1079 and filled
 * by B1080: an item frame is a fixed thing of the area (its face, its item and its rotation) held
 * by the engine beside the blocks, and a comparator reads one through a block by
 * `comparator.itemFrame` (plugin API 1.36.0). Today the engine holds none and a comparator reading
 * past a block into an empty cell asks {@link ItemFrames.reading}, which has no frame to read yet:
 * the comparator then says the reading is only in Minecraft.
 *
 * @packageDocumentation
 */

import type { BlockPos } from '../types.js';
import type { Dir, PartContext } from './parts/part.js';

/** The item frames of one engine's area (none yet: B1080). */
export class ItemFrames {
  /**
   * What a comparator reads from an item frame hanging in the cell `pos`, read from the side
   * `towards`, or `undefined` when no frame hangs there. Not yet: always `undefined` (B1080).
   */
  reading(_ctx: PartContext, _pos: BlockPos, _towards: Dir | undefined): number | undefined {
    return undefined;
  }

  /** Forgets every frame (the engine is reset). */
  clear(): void {}
}
