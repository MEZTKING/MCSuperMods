/**
 * The building view's buffer bookkeeping (ADR 0145 A8; B1125): the meshed pieces main's
 * `copyBuilding:mesh` answered, kept by their place in the building, with a version each so the
 * view uploads only what changed. Pure: no WebGL, no DOM, so it runs in Node tests.
 *
 * A round is one walk through `mesh` (until `next` is `null`). {@link MeshSet.round} starts one:
 * what the set holds stays on screen until the round's first piece arrives, which clears it, so
 * a setting that changes the whole building never shows an empty view in between.
 *
 * @packageDocumentation
 */

import type { CopyBuildingMeshPiece, CopyBuildingVec3 } from '../../../../shared/copy-building';

/**
 * Sixteenths in a block: the unit of a mesh's positions (`@msm/buildings/mesh`'s `MESH_UNITS`,
 * which the window may not import as a value, ADR 0145 D10).
 */
export const MESH_UNITS = 16;

/** One piece as the view keeps it. */
export interface HeldPiece extends CopyBuildingMeshPiece {
  /** Bumped each time the piece's buffers are replaced. */
  version: number;
}

/** What the view must do to match the set: pieces to upload again and to drop. */
export interface SyncPlan {
  upload: number[];
  remove: number[];
}

/** A building's meshed pieces; see the module comment. */
export class MeshSet {
  readonly pieces = new Map<number, HeldPiece>();
  /** Bumped by every change, for a view's effect. */
  version = 0;
  /** The building's box in blocks, from the last answer. */
  size: CopyBuildingVec3 = [0, 0, 0];
  /** Pieces the whole mesh has (`total.pieces` of the last answer). */
  expected = 0;
  #counter = 0;
  #fresh = false;

  /** Starts a round: the next {@link put} clears what is held first. */
  round(): void {
    this.#fresh = true;
  }

  /** Adds or replaces one piece. */
  put(piece: CopyBuildingMeshPiece): void {
    if (this.#fresh) {
      this.#fresh = false;
      this.pieces.clear();
    }
    this.#counter += 1;
    this.pieces.set(piece.index, { ...piece, version: this.#counter });
    this.version += 1;
  }

  /** Drops everything. */
  clear(): void {
    this.#fresh = false;
    this.pieces.clear();
    this.expected = 0;
    this.version += 1;
  }

  /** Quads held, in all. */
  get quads(): number {
    let quads = 0;
    for (const piece of this.pieces.values()) quads += piece.quads;
    return quads;
  }

  /** The box the held pieces fill, in blocks; `null` when empty. */
  bounds(): { min: CopyBuildingVec3; max: CopyBuildingVec3 } | null {
    let found = false;
    const min: CopyBuildingVec3 = [Infinity, Infinity, Infinity];
    const max: CopyBuildingVec3 = [-Infinity, -Infinity, -Infinity];
    for (const piece of this.pieces.values()) {
      found = true;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis] as number, piece.offset[axis] as number);
        max[axis] = Math.max(
          max[axis] as number,
          (piece.offset[axis] as number) + (piece.size[axis] as number),
        );
      }
    }
    return found ? { min, max } : null;
  }

  /**
   * What a view that uploaded the versions in `uploaded` (piece index to version) must upload
   * again and drop. The view records each upload in that map itself.
   */
  plan(uploaded: ReadonlyMap<number, number>): SyncPlan {
    const upload: number[] = [];
    const remove: number[] = [];
    for (const [index, piece] of this.pieces) {
      if (uploaded.get(index) !== piece.version) upload.push(index);
    }
    for (const index of uploaded.keys()) if (!this.pieces.has(index)) remove.push(index);
    return { upload, remove };
  }
}

/**
 * The index buffer for `quads` quads: `4q, 4q + 1, 4q + 2, 4q, 4q + 2, 4q + 3` for quad `q`
 * (main does not send it, B1123).
 */
export function quadIndices(quads: number): Uint32Array {
  const out = new Uint32Array(quads * 6);
  for (let quad = 0, at = 0; quad < quads; quad += 1, at += 6) {
    const corner = quad * 4;
    out[at] = corner;
    out[at + 1] = corner + 1;
    out[at + 2] = corner + 2;
    out[at + 3] = corner;
    out[at + 4] = corner + 2;
    out[at + 5] = corner + 3;
  }
  return out;
}
