/**
 * The types of the building mesher (ADR 0145 A8): what a meshed piece is, what a piece's
 * neighbours hand over, and what a whole building's mesh reports.
 */
import type { CopiedBlocks, Vec3 } from '../model/types';

/** A block is this many units of {@link PieceMesh.positions} wide. */
export const MESH_UNITS = 16;

/** The ints a corner has in {@link PieceMesh.positions}. */
export const MESH_POSITION_SIZE = 3;

/** The bytes a corner has in {@link PieceMesh.colours}. */
export const MESH_COLOUR_SIZE = 4;

/** The bytes one quad takes over the three buffers. */
export const MESH_BYTES_PER_QUAD = 4 * MESH_POSITION_SIZE * 2 + 4 * MESH_COLOUR_SIZE + 6 * 4;

/** The most blocks a meshed box may have on an axis: its corners must fit sixteen bits. */
export const MESH_MAX_SIDE = 2047;

/**
 * The six directions a face looks in, in the order the mesher goes through them. A direction's
 * number is twice its axis (x, y, z) plus one when it looks up the axis.
 */
export const MESH_DIRECTIONS = Object.freeze([
  'west',
  'east',
  'down',
  'up',
  'north',
  'south',
] as const);

/** One of {@link MESH_DIRECTIONS}. */
export type MeshDirection = (typeof MESH_DIRECTIONS)[number];

/**
 * How bright a face is drawn by the direction it looks in, in the order of
 * {@link MESH_DIRECTIONS}. The colour of the block's top (for a face that looks up) or side is
 * multiplied by it.
 */
export const MESH_SHADES: readonly number[] = Object.freeze([0.6, 0.6, 0.5, 1, 0.8, 0.8]);

/**
 * The mesh of one piece in block colours. Every face is a quad of four corners of its own, so a
 * view uploads the three buffers as they are and draws `quads * 6` indices; nothing is shared
 * between quads and there are no normals (the shade is in the colour).
 */
export interface PieceMesh {
  /**
   * Three ints a corner, four corners a quad: x, y, z in sixteenths of a block
   * ({@link MESH_UNITS}) from the piece's lowest corner.
   */
  positions: Int16Array;
  /** Four bytes a corner: red, green and blue as sRGB with the face's shade in them, then 255. */
  colours: Uint8Array;
  /**
   * Six a quad: its two triangles, counter-clockwise seen from outside. Always the plain pattern
   * `4q, 4q + 1, 4q + 2, 4q, 4q + 2, 4q + 3` for quad `q`.
   */
  indices: Uint32Array;
  /** The number of quads. */
  quads: number;
}

/**
 * Which palette entries are full cubes: one number an entry, in the palette's order, anything but
 * 0 for a full cube. Made from the target's block facts by {@link paletteShapes}; an entry that is
 * not one is drawn by its shape family.
 */
export type PaletteShapes = ArrayLike<number>;

/**
 * The six layers of positions just outside a piece's box, one number a position: anything but 0
 * where a neighbouring piece has a cube there, so the face towards it is not drawn. A side that is
 * left out has nothing beside it.
 *
 * A layer's positions are counted in the piece's own coordinates: `west` and `east` (x = -1 and
 * x = size x) by `y * sizeZ + z`; `down` and `up` (y = -1 and y = size y) by `z * sizeX + x`;
 * `north` and `south` (z = -1 and z = size z) by `y * sizeX + x`.
 */
export type PieceBorders = Partial<Record<MeshDirection, ArrayLike<number>>>;

/** What {@link meshPiece} takes besides the blocks, the palette, the shapes and the colours. */
export interface MeshPieceOptions {
  /** The piece's box. Left out, the smallest box from 0, 0, 0 that holds every block. */
  size?: Readonly<Vec3>;
  /** What lies just outside the box on each side. */
  borders?: PieceBorders;
}

/** One piece of a building for the mesher: its blocks and where its box starts in the building. */
export interface MeshPieceInput {
  /** The piece's lowest corner in the building's box. */
  offset: Readonly<Vec3>;
  /** The piece's own blocks, in its own coordinates, with its own palette. */
  blocks: Pick<CopiedBlocks, 'size' | 'palette' | 'blocks'>;
}

/** One meshed piece of a building. */
export interface MeshedPiece {
  /** The piece's lowest corner in the building's box, in blocks. */
  offset: Vec3;
  /** The piece's box, in blocks. */
  size: Vec3;
  mesh: PieceMesh;
}

/** A whole building's mesh: one set of buffers a piece, and the totals. */
export interface BuildingMesh {
  /** The meshed pieces, in the order the pieces were given. */
  pieces: MeshedPiece[];
  /** The blocks that were meshed. */
  blocks: number;
  /** The quads of every piece together. */
  quads: number;
  /** The bytes of every piece's three buffers together. */
  bytes: number;
}
