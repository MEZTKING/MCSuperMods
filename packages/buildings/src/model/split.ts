/**
 * The split of a copy into pieces of at most 32 cubed (ADR 0145 D2, A2), still on typed arrays:
 * what the mesher and the piece writer both take.
 */
import { sortBlocks } from './blocks';
import { PIECE_SIZE } from './limits';
import type { CopiedBlocks, Vec3 } from './types';

/** One piece of a split copy: a cell of the grid with something in it. */
export interface PieceBlocks {
  /** The cell: its place in the grid along x, y and z. */
  cell: Vec3;
  /** `piece_<i>_<j>_<k>`. */
  name: string;
  /** The piece's lowest corner in the building's box. */
  offset: Vec3;
  /** The piece's own blocks, in its own coordinates, with its own palette. */
  blocks: CopiedBlocks;
}

/** The name of the piece at a cell of the grid. */
export function pieceName(cell: Readonly<Vec3>): string {
  return `piece_${cell[0]}_${cell[1]}_${cell[2]}`;
}

/**
 * Splits a copy into pieces by a grid of cells. A cell with no block, block entity or entity makes
 * no piece. A piece's box is its cell (cut at the building's far sides), so the pieces tile the
 * building and {@link joinPieceBlocks} gives the same blocks back.
 *
 * @param blocks - The copy; not changed.
 * @param pieceSize - The cells' side; 32 by default.
 * @returns The pieces in grid order: by x, then y, then z of the cell.
 */
export function splitIntoPieces(
  blocks: CopiedBlocks,
  pieceSize: number = PIECE_SIZE,
): PieceBlocks[] {
  const side = Math.max(1, Math.trunc(pieceSize));
  const [sx, sy, sz] = blocks.size;
  const nx = Math.max(1, Math.ceil(sx / side));
  const ny = Math.max(1, Math.ceil(sy / side));
  const nz = Math.max(1, Math.ceil(sz / side));
  const cells = nx * ny * nz;
  const cellOf = (x: number, y: number, z: number): number => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor(x / side)));
    const j = Math.min(ny - 1, Math.max(0, Math.floor(y / side)));
    const k = Math.min(nz - 1, Math.max(0, Math.floor(z / side)));
    return (i * ny + j) * nz + k;
  };
  const data = blocks.blocks;
  const count = data.length >> 2;
  const counts = new Int32Array(cells);
  const cellOfBlock = new Int32Array(count);
  for (let n = 0; n < count; n += 1) {
    const at = n * 4;
    const cell = cellOf(data[at] as number, data[at + 1] as number, data[at + 2] as number);
    cellOfBlock[n] = cell;
    counts[cell] = (counts[cell] as number) + 1;
  }
  const blockEntityCells = blocks.blockEntities.map((entity) =>
    cellOf(entity.pos[0], entity.pos[1], entity.pos[2]),
  );
  const entityCells = blocks.entities.map((entity) =>
    cellOf(entity.pos[0], entity.pos[1], entity.pos[2]),
  );
  const others = new Uint8Array(cells);
  for (const cell of blockEntityCells) others[cell] = 1;
  for (const cell of entityCells) others[cell] = 1;

  const pieces = new Array<PieceBlocks | undefined>(cells);
  const fill = new Int32Array(cells);
  // For each piece, its own index of each of the building's palette entries.
  const paletteSize = blocks.palette.length;
  const local = new Map<number, Int32Array>();
  const result: PieceBlocks[] = [];
  for (let cell = 0; cell < cells; cell += 1) {
    if (counts[cell] === 0 && others[cell] === 0) continue;
    const k = cell % nz;
    const j = Math.floor(cell / nz) % ny;
    const i = Math.floor(cell / (nz * ny));
    const offset: Vec3 = [i * side, j * side, k * side];
    const piece: PieceBlocks = {
      cell: [i, j, k],
      name: pieceName([i, j, k]),
      offset,
      blocks: {
        size: [
          Math.max(1, Math.min(side, sx - offset[0])),
          Math.max(1, Math.min(side, sy - offset[1])),
          Math.max(1, Math.min(side, sz - offset[2])),
        ],
        palette: [],
        blocks: new Int32Array((counts[cell] as number) * 4),
        blockEntities: [],
        entities: [],
      },
    };
    if (blocks.dataVersion !== undefined) piece.blocks.dataVersion = blocks.dataVersion;
    pieces[cell] = piece;
    local.set(cell, new Int32Array(paletteSize).fill(-1));
    result.push(piece);
  }
  // The building's blocks are in order, and a piece takes its own in the order they come, so each
  // piece's blocks are in order too.
  for (let n = 0; n < count; n += 1) {
    const cell = cellOfBlock[n] as number;
    const piece = pieces[cell] as PieceBlocks;
    const map = local.get(cell) as Int32Array;
    const at = n * 4;
    const state = data[at + 3] as number;
    let index = map[state] as number;
    if (index < 0) {
      index = piece.blocks.palette.length;
      piece.blocks.palette.push(blocks.palette[state] as string);
      map[state] = index;
    }
    const to = fill[cell] as number;
    const out = piece.blocks.blocks;
    out[to] = (data[at] as number) - piece.offset[0];
    out[to + 1] = (data[at + 1] as number) - piece.offset[1];
    out[to + 2] = (data[at + 2] as number) - piece.offset[2];
    out[to + 3] = index;
    fill[cell] = to + 4;
  }
  blocks.blockEntities.forEach((entity, at) => {
    const piece = pieces[blockEntityCells[at] as number] as PieceBlocks;
    piece.blocks.blockEntities.push({
      pos: [
        entity.pos[0] - piece.offset[0],
        entity.pos[1] - piece.offset[1],
        entity.pos[2] - piece.offset[2],
      ],
      nbt: entity.nbt,
    });
  });
  blocks.entities.forEach((entity, at) => {
    const piece = pieces[entityCells[at] as number] as PieceBlocks;
    piece.blocks.entities.push({
      pos: [
        entity.pos[0] - piece.offset[0],
        entity.pos[1] - piece.offset[1],
        entity.pos[2] - piece.offset[2],
      ],
      nbt: entity.nbt,
    });
  });
  return result;
}

/**
 * Joins pieces back into one copy.
 *
 * @param size - The building's box.
 * @param pieces - Each piece's blocks and its lowest corner in the box.
 * @returns The copy, blocks in order; the palette in the order the pieces first name each state.
 */
export function joinPieceBlocks(
  size: Readonly<Vec3>,
  pieces: readonly { offset: Readonly<Vec3>; blocks: CopiedBlocks }[],
): CopiedBlocks {
  let total = 0;
  for (const piece of pieces) total += piece.blocks.blocks.length;
  const out = new Int32Array(total);
  const palette: string[] = [];
  const index = new Map<string, number>();
  const result: CopiedBlocks = {
    size: [size[0], size[1], size[2]],
    palette,
    blocks: out,
    blockEntities: [],
    entities: [],
  };
  let to = 0;
  for (const piece of pieces) {
    const remap = piece.blocks.palette.map((state) => {
      let at = index.get(state);
      if (at === undefined) {
        at = palette.length;
        palette.push(state);
        index.set(state, at);
      }
      return at;
    });
    const data = piece.blocks.blocks;
    const [ox, oy, oz] = piece.offset;
    for (let at = 0; at + 3 < data.length; at += 4) {
      out[to] = (data[at] as number) + ox;
      out[to + 1] = (data[at + 1] as number) + oy;
      out[to + 2] = (data[at + 2] as number) + oz;
      out[to + 3] = remap[data[at + 3] as number] as number;
      to += 4;
    }
    for (const entity of piece.blocks.blockEntities) {
      result.blockEntities.push({
        pos: [entity.pos[0] + ox, entity.pos[1] + oy, entity.pos[2] + oz],
        nbt: entity.nbt,
      });
    }
    for (const entity of piece.blocks.entities) {
      result.entities.push({
        pos: [entity.pos[0] + ox, entity.pos[1] + oy, entity.pos[2] + oz],
        nbt: entity.nbt,
      });
    }
    if (result.dataVersion === undefined && piece.blocks.dataVersion !== undefined) {
      result.dataVersion = piece.blocks.dataVersion;
    }
  }
  result.blocks = sortBlocks(out, result.size);
  return result;
}
