/**
 * What the review step says about a copy: its size, counts and the blocks it is made of.
 */
import { nameOfState } from './blocks';
import { countPieces, PIECE_SIZE } from './limits';
import type { CopiedBlocks, Vec3 } from './types';

/** The numbers of a copy. */
export interface BuildingStats {
  size: Vec3;
  /** Blocks that are not air. */
  blocks: number;
  /** The pieces it splits into. */
  pieces: number;
  /** Different block states in use. */
  states: number;
  blockEntities: number;
  entities: number;
  /** Each block by name with its count, the most used first (ties by name). */
  byBlock: { block: string; count: number }[];
}

/**
 * Counts a copy.
 *
 * @param blocks - The copy.
 * @param pieceSize - The pieces' side; 32 by default.
 */
export function buildingStats(blocks: CopiedBlocks, pieceSize: number = PIECE_SIZE): BuildingStats {
  const counts = new Int32Array(blocks.palette.length);
  const data = blocks.blocks;
  for (let at = 3; at < data.length; at += 4) {
    const index = data[at] as number;
    counts[index] = (counts[index] as number) + 1;
  }
  const byName = new Map<string, number>();
  let states = 0;
  blocks.palette.forEach((state, index) => {
    const count = counts[index] as number;
    if (count === 0) return;
    states += 1;
    const name = nameOfState(state);
    byName.set(name, (byName.get(name) ?? 0) + count);
  });
  return {
    size: [blocks.size[0], blocks.size[1], blocks.size[2]],
    blocks: data.length >> 2,
    pieces: countPieces(blocks, pieceSize),
    states,
    blockEntities: blocks.blockEntities.length,
    entities: blocks.entities.length,
    byBlock: [...byName]
      .map(([block, count]) => ({ block, count }))
      .sort((a, b) => b.count - a.count || (a.block < b.block ? -1 : a.block > b.block ? 1 : 0)),
  };
}
