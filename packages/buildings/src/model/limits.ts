/**
 * The limits of a copy (ADR 0145 D9, as amended by A2 and A9) and the check that names the one a
 * copy passes.
 */
import type { Problem } from '@msm/plugin-api';
import type { CopiedBlocks, Vec3 } from './types';

/** The most blocks a piece has on each axis (A2). */
export const PIECE_SIZE = 32;

/** The limits of one copy. */
export const BUILDING_LIMITS: {
  readonly size: Readonly<Vec3>;
  readonly blocks: number;
  readonly pieces: number;
  readonly pieceSize: number;
} = Object.freeze({
  /** The largest box: x, y, z. */
  size: Object.freeze([512, 384, 512] as Vec3),
  /** The most blocks that are not air. */
  blocks: 500_000,
  /** The most pieces. */
  pieces: 1000,
  pieceSize: PIECE_SIZE,
});

/** Which limit a copy passes. */
export type BuildingLimit = 'size' | 'blocks' | 'pieces';

/** The codes of {@link checkLimits}' problems, one a limit. */
export const LIMIT_PROBLEM_CODES = Object.freeze({
  size: 'buildings.copy-too-wide',
  blocks: 'buildings.copy-too-many-blocks',
  pieces: 'buildings.copy-too-many-pieces',
} as const satisfies Record<BuildingLimit, string>);

/** A copy over a limit: which, by how much, and the sentence for the dialog. */
export interface LimitRefusal {
  limit: BuildingLimit;
  /** What the copy has. */
  value: number | Vec3;
  /** What a copy may have. */
  max: number | Readonly<Vec3>;
  problem: Problem;
}

const whole = (value: number): string => value.toLocaleString('en-GB');

/**
 * The number of pieces a copy splits into: the cells of the grid that hold a block, a block
 * entity or an entity.
 *
 * @param blocks - The copy.
 * @param pieceSize - The cells' side; {@link PIECE_SIZE} by default.
 */
export function countPieces(blocks: CopiedBlocks, pieceSize: number = PIECE_SIZE): number {
  const nx = Math.max(1, Math.ceil(blocks.size[0] / pieceSize));
  const ny = Math.max(1, Math.ceil(blocks.size[1] / pieceSize));
  const nz = Math.max(1, Math.ceil(blocks.size[2] / pieceSize));
  const seen = new Uint8Array(nx * ny * nz);
  let count = 0;
  const mark = (x: number, y: number, z: number): void => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor(x / pieceSize)));
    const j = Math.min(ny - 1, Math.max(0, Math.floor(y / pieceSize)));
    const k = Math.min(nz - 1, Math.max(0, Math.floor(z / pieceSize)));
    const cell = (j * nz + k) * nx + i;
    if (seen[cell] === 0) {
      seen[cell] = 1;
      count += 1;
    }
  };
  const data = blocks.blocks;
  for (let at = 0; at + 3 < data.length; at += 4) {
    mark(data[at] as number, data[at + 1] as number, data[at + 2] as number);
  }
  for (const entity of blocks.blockEntities) mark(entity.pos[0], entity.pos[1], entity.pos[2]);
  for (const entity of blocks.entities) mark(entity.pos[0], entity.pos[1], entity.pos[2]);
  return count;
}

/**
 * Checks a copy against D9's limits: the box, the blocks that are not air, the pieces.
 *
 * @param blocks - The copy.
 * @returns Every limit the copy passes, each named with what the copy has and what it may have;
 *   empty when the copy fits.
 */
export function checkLimits(blocks: CopiedBlocks): LimitRefusal[] {
  const refusals: LimitRefusal[] = [];
  const [sx, sy, sz] = blocks.size;
  const [mx, my, mz] = BUILDING_LIMITS.size;
  if (sx > mx || sy > my || sz > mz) {
    refusals.push({
      limit: 'size',
      value: [sx, sy, sz],
      max: BUILDING_LIMITS.size,
      problem: {
        severity: 'error',
        code: LIMIT_PROBLEM_CODES.size,
        message: `This is ${sx} by ${sy} by ${sz} blocks. A copy can be at most ${mx} by ${my} by ${mz} blocks: copy a smaller part, or choose a lower size.`,
      },
    });
  }
  const count = blocks.blocks.length >> 2;
  if (count > BUILDING_LIMITS.blocks) {
    refusals.push({
      limit: 'blocks',
      value: count,
      max: BUILDING_LIMITS.blocks,
      problem: {
        severity: 'error',
        code: LIMIT_PROBLEM_CODES.blocks,
        message: `This has ${whole(count)} blocks. A copy can have at most ${whole(BUILDING_LIMITS.blocks)} blocks that are not air: copy a smaller part, or choose a lower size.`,
      },
    });
  }
  const pieces = countPieces(blocks);
  if (pieces > BUILDING_LIMITS.pieces) {
    refusals.push({
      limit: 'pieces',
      value: pieces,
      max: BUILDING_LIMITS.pieces,
      problem: {
        severity: 'error',
        code: LIMIT_PROBLEM_CODES.pieces,
        message: `This would be ${whole(pieces)} pieces of ${PIECE_SIZE} blocks a side. A copy can have at most ${whole(BUILDING_LIMITS.pieces)} pieces: copy a smaller part.`,
      },
    });
  }
  return refusals;
}
