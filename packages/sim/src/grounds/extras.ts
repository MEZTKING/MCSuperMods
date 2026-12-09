/**
 * What a ground brings besides its blocks (ADR 0147 D10): the block entities of a save's area
 * (chests' items, signs' text, command blocks' commands), its item frames and the project's own
 * mobs in it. B1160's scaffold: `LocalWorldSource.loadGround(kind, ground, extras)` hands the
 * frames to the redstone engine as a ground's frames are handed today, and the rest to
 * {@link applyGroundExtras}, which B1170 fills; until then they are said, not brought in.
 */
import type { JsonObject } from '@msm/plugin-api';
import type { RedstoneItemFrame } from '../redstone/types.js';
import type { BlockPos, SimLog, Vec3 } from '../types.js';

/** One mob of a save's area. */
export interface GroundMob {
  /** The entity type id. */
  readonly type: string;
  /** Where its feet are, in the area's blocks. */
  readonly position: Vec3;
  readonly yaw?: number;
  /** Its saved data, as read. */
  readonly data?: JsonObject;
}

/** What a ground brings besides its blocks. */
export interface GroundExtras {
  /** Block entities by position in the area, with their saved data. */
  readonly blockEntities: readonly { readonly pos: BlockPos; readonly data: JsonObject }[];
  /** Item frames, for the redstone engine's things. */
  readonly frames: readonly RedstoneItemFrame[];
  /** Mobs in the area. */
  readonly mobs: readonly GroundMob[];
}

/** No extras. */
export const NO_GROUND_EXTRAS: GroundExtras = Object.freeze({
  blockEntities: Object.freeze([]),
  frames: Object.freeze([]),
  mobs: Object.freeze([]),
});

/** What {@link applyGroundExtras} works on. */
export interface GroundExtrasHost {
  readonly log: SimLog;
  /** Keeps a block entity's data at a position; false when the cell holds no block. */
  setBlockEntity(pos: BlockPos, data: JsonObject): boolean;
  /** Spawns a project mob at a position; false when the project has no such mob or no room. */
  spawnMob(mob: GroundMob): boolean;
}

/** What came in. */
export interface GroundExtrasResult {
  readonly blockEntities: number;
  readonly mobs: number;
}

/**
 * Brings a ground's block entities and mobs in (B1170). The stub brings none and says so once
 * when there were any.
 */
export function applyGroundExtras(
  host: GroundExtrasHost,
  extras: GroundExtras,
): GroundExtrasResult {
  if (extras.blockEntities.length > 0 || extras.mobs.length > 0) {
    host.log.onlyInMinecraft(
      "your world's chests, signs and mobs (the preview brings only its blocks)",
    );
  }
  return { blockEntities: 0, mobs: 0 };
}
