/**
 * Offset plants drawn at their offset (ADR 0147 A1, TL17; B1180): flowers, grasses, ferns,
 * bamboo, pointed dripstone and the other plants the game moves by their position are drawn moved
 * by the offset `@msm/sim`'s state facts give (`VanillaStateFacts.offset`, MSM's own hash of the
 * position over the game's sixteen steps, B1161), as the game draws them. The selection outline
 * moves with a plant only where its facts say the outline moves (`PlantOffsetFacts.outline`).
 *
 * - {@link PlantOffsets.install} hooks the chunk builder as `light.ts` does: each block's mesh is
 *   moved as it is finished, before the light pass reads its vertices.
 * - The facts are the store's area's, when the grid drawn is its world ({@link stateFactsFor});
 *   new facts (they load after the area) rebuild every chunk once.
 *
 * Part of the lazy Try it chunk.
 */
import type { BlockPos, BlockState, Box, VanillaStateFacts, Vec3 } from '@msm/sim';
import type { Mesh } from 'deepslate/render';
import { mat4 } from 'gl-matrix';
import { useTryItStore } from '../tryit-store';
import type { PickedOutline } from './camera';
import type { TryItGrid } from './world-structure';

/** What the offsets read of the state facts. */
export type OffsetFacts = Pick<VanillaStateFacts, 'offset' | 'outline'> &
  Partial<Pick<VanillaStateFacts, 'plantOffset'>>;

/**
 * The state facts of the grid Try it draws: the store's area's when the grid is its world;
 * `null` for any other grid (the Showcase's clips, tests), which draws no offsets.
 */
export function stateFactsFor(grid: TryItGrid): OffsetFacts | null {
  const area = useTryItStore.getState().area;
  if (area === null || (area.source.world as unknown) !== grid) return null;
  return (area.source as { stateFacts?: VanillaStateFacts }).stateFacts ?? null;
}

const isZero = (offset: Vec3): boolean => offset.x === 0 && offset.y === 0 && offset.z === 0;

/** The offset a state is drawn at, at a position; `null` for none. */
export function drawnOffset(
  facts: OffsetFacts | null,
  state: BlockState | null,
  pos: BlockPos,
): Vec3 | null {
  if (facts === null || state === null) return null;
  const offset = facts.offset(state, pos);
  return isZero(offset) ? null : offset;
}

/** Moves a block mesh's vertices by an offset, in place. */
export function moveMesh(mesh: Mesh, offset: Vec3): void {
  mesh.transform(mat4.fromTranslation(mat4.create(), [offset.x, offset.y, offset.z]));
}

const sameBox = (a: Box, b: Box): boolean => a.every((value, i) => value === b[i]);

/**
 * The picked outline with a plant's own boxes moved by its offset, where the plant's facts say
 * its outline moves (`PlantOffsetFacts.outline`); anything else, and the boxes drawn with it (the
 * games' areas, B558), as given. The plant's boxes are the outline's first ones, as the view puts
 * them.
 */
export function offsetOutline(
  picked: PickedOutline | null,
  grid: TryItGrid,
  facts: OffsetFacts | null,
): PickedOutline | null {
  if (picked === null || facts === null) return picked;
  const pos = picked.pos;
  const state = grid.get(pos);
  if (state === null || facts.plantOffset?.(state.name)?.outline !== true) return picked;
  const offset = drawnOffset(facts, state, pos);
  if (offset === null) return picked;
  const own = facts.outline(state) ?? [];
  const leading =
    own.length > 0 &&
    own.every((box, i) => {
      const drawn = picked.boxes[i];
      return drawn !== undefined && sameBox(box, drawn);
    });
  if (!leading) return picked;
  return {
    pos,
    boxes: picked.boxes.map((box, i) =>
      i >= own.length
        ? box
        : ([
            box[0] + offset.x,
            box[1] + offset.y,
            box[2] + offset.z,
            box[3] + offset.x,
            box[4] + offset.y,
            box[5] + offset.z,
          ] as const),
    ),
  };
}

/**
 * Whether any of the block ids may be drawn at an offset under the facts: those the facts name
 * as offset plants, or every id when the facts cannot say (no `plantOffset`).
 */
export function anyOffsetPlant(ids: Iterable<string>, facts: OffsetFacts | null): boolean {
  if (facts === null) return false;
  const named = facts.plantOffset;
  if (named === undefined) return true;
  for (const id of ids) if (named(id) !== undefined) return true;
  return false;
}

/** The chunk builder's member the offsets hook into (deepslate 0.27). */
interface FinishingChunkBuilder {
  finishChunkMesh(mesh: Mesh, pos: number[]): void;
}

/** The plant offsets of one canvas: hooks the chunk builder, follows the area's facts. */
export class PlantOffsets {
  private facts: OffsetFacts | null = null;
  private grid: TryItGrid | null = null;
  /** Meshes moved since made, for tests and measurements. */
  moved = 0;

  /** Moves each block mesh the builder finishes from now on by its plant's offset. */
  install(builder: FinishingChunkBuilder): void {
    const finish = builder.finishChunkMesh.bind(builder);
    builder.finishChunkMesh = (mesh, pos) => {
      finish(mesh, pos);
      const grid = this.grid;
      if (grid === null || this.facts === null) return;
      const at = { x: pos[0] as number, y: pos[1] as number, z: pos[2] as number };
      const offset = drawnOffset(this.facts, grid.get(at), at);
      if (offset === null) return;
      moveMesh(mesh, offset);
      this.moved += 1;
    };
  }

  /** The facts in use now; `null` while nothing moves. */
  get current(): OffsetFacts | null {
    return this.facts;
  }

  /**
   * Called each frame with the grid the meshes are built from and the facts to draw by; true when
   * the facts changed, so every chunk must be built again.
   */
  follow(grid: TryItGrid, facts: OffsetFacts | null): boolean {
    this.grid = grid;
    if (facts === this.facts) return false;
    this.facts = facts;
    return true;
  }
}
