/**
 * The types of a copied building (ADR 0145 D2, as amended by A2 and A5): the one shape every
 * source ends in, the `msm:building` element's data and what a replacement says.
 */

/** A whole-block position or size: x, y, z. */
export type Vec3 = [number, number, number];

/**
 * The shape every source of Copy a building ends in (ADR 0145 A5), as
 * `@msm/plugin-structures/formats` declares it.
 */
export type { CopiedBlocks } from '@msm/plugin-structures/formats';

/** Why a block of a copy was changed (ADR 0145 D7, A4). */
export type ReplacedReason =
  /** The target's game itself renames the block on loading (D7 step 1). */
  | 'renamed'
  /** A numeric id of a legacy file the target's table does not know (D7 step 2). */
  | 'legacy'
  /** A Minecraft block the target does not have. */
  | 'not_in_target'
  /** A block of another mod. */
  | 'other_mod'
  /** A property or a value the target's block lacks; the block's default was used (A4). */
  | 'bad_state'
  /** The user's own choice in **Use instead…**. */
  | 'chosen';

/** One line of the review step's **Blocks that change**, kept in the building's `replaced`. */
export interface Replaced {
  /** What the source had: a block name, or for `bad_state` the whole state as the source wrote it. */
  from: string;
  /** What MSM uses instead: a block name, or for `bad_state` the state after the fix. */
  to: string;
  /** How many blocks of the copy it concerns. */
  count: number;
  why: ReplacedReason;
}

/** Where a copy came from (ADR 0145 D2). */
export type BuildingSource =
  | {
      type: 'file';
      file_name: string;
      /** `litematic`, `schem`, `schematic` or `nbt`. */
      format: string;
      data_version?: number;
      author?: string;
    }
  | {
      type: 'world';
      world_name: string;
      /** The dimension's id, for example `minecraft:overworld`. */
      dimension: string;
      /** The box's two corners in the world. */
      from: Vec3;
      to: Vec3;
      data_version?: number;
    }
  | {
      type: 'model';
      /** The kept model asset, `buildings/<name>.<ext>`. */
      asset: string;
      /** The voxel settings of D5, as B1119 declares them. */
      settings: Readonly<Record<string, unknown>>;
    }
  | {
      type: 'plan';
      /** The building plan of D6, as B1120 declares it. */
      plan: Readonly<Record<string, unknown>>;
    };

/** One piece of a building: the structure template's id and its place in the building's box. */
export interface BuildingPieceRef {
  /** The piece's element id, `<namespace>:<building path>/piece_<i>_<j>_<k>`. */
  structure: string;
  /** The piece's lowest corner in the building's box. */
  offset: Vec3;
}

/** The data of an `msm:building` element (ADR 0145 D2). */
export interface BuildingData {
  size: Vec3;
  /** The block of the building that lands on the chosen spot. */
  origin: Vec3;
  pieces: BuildingPieceRef[];
  source?: BuildingSource;
  replaced?: Replaced[];
}
