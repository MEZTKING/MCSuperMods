/**
 * The mesh of a whole building (ADR 0145 A8): one set of buffers a piece, each piece meshed with
 * the layers of its neighbours so that no face is made between two pieces' cubes; one piece of a
 * building meshed again after an edit; and the same over a world box (the land around the spot of
 * **Put it in my world**).
 */
import type { BuildingBlockFacts } from '@msm/plugin-api';
import type { BlockColourTable } from '../colours/table';
import { nameOfState } from '../model/blocks';
import { PIECE_SIZE } from '../model/limits';
import type { CopiedBlocks, Vec3 } from '../model/types';
import { type GridSource, meshGrid, type ResolvedPalette, resolvePalette } from './piece';
import {
  type BuildingMesh,
  MESH_DIRECTIONS,
  type MeshedPiece,
  type MeshPieceInput,
  type PieceBorders,
  type PieceMesh,
} from './types';

/**
 * Every full cube of a target, from its building facts: the blocks a building may be made of and
 * the full blocks left out of that list (a full block fills its cube and lets no light through).
 *
 * @param facts - `BuildingFacts.buildingBlocks`.
 * @param more - Other full cubes by name with their namespace: the project's own full blocks.
 */
export function fullBlocksOf(
  facts: Pick<BuildingBlockFacts, 'blocks' | 'leftOut'>,
  more: Iterable<string> = [],
): Set<string> {
  const full = new Set<string>(facts.blocks);
  for (const name of Object.keys(facts.leftOut)) full.add(name);
  for (const name of more) full.add(name);
  return full;
}

/**
 * Says which entries of a palette are full cubes.
 *
 * @param palette - Block states.
 * @param fullBlocks - The target's full cubes by name ({@link fullBlocksOf}).
 * @returns One byte an entry: 1 for a full cube.
 */
export function paletteShapes(
  palette: readonly string[],
  fullBlocks: ReadonlySet<string>,
): Uint8Array {
  const shapes = new Uint8Array(palette.length);
  for (let entry = 0; entry < palette.length; entry += 1) {
    if (fullBlocks.has(nameOfState(palette[entry] as string))) shapes[entry] = 1;
  }
  return shapes;
}

/** One box of blocks to mesh, with its place among the others. */
interface Part {
  /** The box's lowest corner and its size, in the building's coordinates. */
  offset: Vec3;
  size: Vec3;
  source: GridSource;
  palette: ResolvedPalette;
  /** Where the part has cubes: one byte a position, by `(y * sizeZ + z) * sizeX + x`. */
  cubes?: Uint8Array;
}

const wholeSize = (size: Readonly<Vec3>): Vec3 => [
  Math.max(1, Math.trunc(size[0])),
  Math.max(1, Math.trunc(size[1])),
  Math.max(1, Math.trunc(size[2])),
];

function partOfPiece(
  piece: MeshPieceInput,
  fullBlocks: ReadonlySet<string>,
  colours: BlockColourTable | undefined,
): Part {
  const size = wholeSize(piece.blocks.size);
  return {
    offset: [piece.offset[0], piece.offset[1], piece.offset[2]],
    size,
    source: {
      blocks: piece.blocks.blocks,
      from: 0,
      to: piece.blocks.blocks.length >> 2,
      origin: [0, 0, 0],
      size,
    },
    palette: resolvePalette(
      piece.blocks.palette,
      paletteShapes(piece.blocks.palette, fullBlocks),
      colours,
    ),
  };
}

function cubesOf(part: Part): Uint8Array {
  if (part.cubes !== undefined) return part.cubes;
  const [sx, sy, sz] = part.size;
  const cubes = new Uint8Array(sx * sy * sz);
  const { blocks, order, origin } = part.source;
  const isCube = part.palette.cube;
  for (let n = part.source.from; n < part.source.to; n += 1) {
    const at = (order === undefined ? n : (order[n] as number)) * 4;
    const x = (blocks[at] as number) - origin[0];
    const y = (blocks[at + 1] as number) - origin[1];
    const z = (blocks[at + 2] as number) - origin[2];
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
    if (isCube[blocks[at + 3] as number] === 1) cubes[(y * sz + z) * sx + x] = 1;
  }
  part.cubes = cubes;
  return cubes;
}

/**
 * The six layers just outside a part, from the parts beside it.
 *
 * @param part - The part.
 * @param others - Every part that may lie beside it (the part itself is passed over).
 */
function bordersOf(part: Part, others: readonly Part[]): PieceBorders {
  const borders: PieceBorders = {};
  const [sx, sy, sz] = part.size;
  const [px, py, pz] = part.offset;
  // The parts whose boxes touch this one's; only they can have a cube in one of its layers.
  const near: Part[] = [];
  for (const other of others) {
    if (other === part) continue;
    if (
      other.offset[0] > px + sx ||
      other.offset[0] + other.size[0] < px ||
      other.offset[1] > py + sy ||
      other.offset[1] + other.size[1] < py ||
      other.offset[2] > pz + sz ||
      other.offset[2] + other.size[2] < pz
    ) {
      continue;
    }
    near.push(other);
  }
  if (near.length === 0) return borders;
  for (let direction = 0; direction < 6; direction += 1) {
    const axis = direction >> 1;
    // The layer's box in the building's coordinates: one position thick along the axis.
    const low: Vec3 = [px, py, pz];
    const high: Vec3 = [px + sx, py + sy, pz + sz];
    low[axis] = (direction & 1) === 1 ? (high[axis] as number) : (low[axis] as number) - 1;
    high[axis] = (low[axis] as number) + 1;
    let layer: Uint8Array | undefined;
    for (const other of near) {
      const [ox, oy, oz] = other.offset;
      const [wx, wy, wz] = other.size;
      const x0 = Math.max(low[0], ox);
      const y0 = Math.max(low[1], oy);
      const z0 = Math.max(low[2], oz);
      const x1 = Math.min(high[0], ox + wx);
      const y1 = Math.min(high[1], oy + wy);
      const z1 = Math.min(high[2], oz + wz);
      if (x0 >= x1 || y0 >= y1 || z0 >= z1) continue;
      const cubes = cubesOf(other);
      for (let y = y0; y < y1; y += 1) {
        for (let z = z0; z < z1; z += 1) {
          for (let x = x0; x < x1; x += 1) {
            if (cubes[((y - oy) * wz + (z - oz)) * wx + (x - ox)] !== 1) continue;
            if (layer === undefined) {
              layer = new Uint8Array(axis === 0 ? sy * sz : axis === 1 ? sz * sx : sy * sx);
            }
            layer[
              axis === 0
                ? (y - py) * sz + (z - pz)
                : axis === 1
                  ? (z - pz) * sx + (x - px)
                  : (y - py) * sx + (x - px)
            ] = 1;
          }
        }
      }
    }
    if (layer !== undefined) {
      borders[MESH_DIRECTIONS[direction] as (typeof MESH_DIRECTIONS)[number]] = layer;
    }
  }
  return borders;
}

function meshParts(parts: readonly Part[]): BuildingMesh {
  const result: BuildingMesh = { pieces: [], blocks: 0, quads: 0, bytes: 0 };
  for (const part of parts) {
    const mesh = meshGrid(part.source, part.palette, bordersOf(part, parts));
    const piece: MeshedPiece = { offset: part.offset, size: part.size, mesh };
    result.pieces.push(piece);
    result.blocks += part.source.to - part.source.from;
    result.quads += mesh.quads;
    result.bytes += meshBytes(mesh);
  }
  return result;
}

/** The bytes of a mesh's three buffers. */
export function meshBytes(mesh: PieceMesh): number {
  return mesh.positions.byteLength + mesh.colours.byteLength + mesh.indices.byteLength;
}

/**
 * The buffers behind a mesh, for a transfer list: handing a mesh to another thread with these
 * moves it instead of copying it.
 *
 * @param mesh - One piece's mesh, or a whole building's.
 */
export function meshBuffers(mesh: PieceMesh | BuildingMesh): ArrayBuffer[] {
  const meshes = 'pieces' in mesh ? mesh.pieces.map((piece) => piece.mesh) : [mesh];
  const buffers: ArrayBuffer[] = [];
  for (const one of meshes) {
    for (const array of [one.positions, one.colours, one.indices]) {
      if (array.buffer instanceof ArrayBuffer && array.byteLength > 0) buffers.push(array.buffer);
    }
  }
  return buffers;
}

/**
 * The layers just outside one piece of a building, for {@link meshPiece}.
 *
 * @param pieces - Every piece of the building.
 * @param index - The piece's place in `pieces`.
 * @param fullBlocks - The target's full cubes by name ({@link fullBlocksOf}).
 */
export function pieceBorders(
  pieces: readonly MeshPieceInput[],
  index: number,
  fullBlocks: ReadonlySet<string>,
): PieceBorders {
  const found = neighbourhood(pieces, index, fullBlocks, undefined);
  return found === undefined ? {} : bordersOf(found.part, found.parts);
}

/** The piece at `index` and the pieces whose boxes touch its box, as parts. */
function neighbourhood(
  pieces: readonly MeshPieceInput[],
  index: number,
  fullBlocks: ReadonlySet<string>,
  colours: BlockColourTable | undefined,
): { part: Part; parts: Part[] } | undefined {
  const piece = pieces[index];
  if (piece === undefined) return undefined;
  const part = partOfPiece(piece, fullBlocks, colours);
  const parts: Part[] = [part];
  for (let other = 0; other < pieces.length; other += 1) {
    if (other === index) continue;
    const candidate = pieces[other] as MeshPieceInput;
    const size = wholeSize(candidate.blocks.size);
    let touches = true;
    for (let axis = 0; axis < 3; axis += 1) {
      const low = candidate.offset[axis] as number;
      if (
        low > (part.offset[axis] as number) + (part.size[axis] as number) ||
        low + (size[axis] as number) < (part.offset[axis] as number)
      ) {
        touches = false;
      }
    }
    // Only where a neighbour has cubes does it matter, so its colours are not looked up.
    if (touches) parts.push(partOfPiece(candidate, fullBlocks, undefined));
  }
  return { part, parts };
}

/**
 * Meshes a whole building, a piece at a time.
 *
 * @param pieces - The building's pieces: each one's blocks and its place in the building's box
 *   (`splitIntoPieces` gives them; so does a building's elements read back).
 * @param fullBlocks - The target's full cubes by name ({@link fullBlocksOf}).
 * @param colours - The block colour table; without one the building is drawn in greys.
 * @returns One mesh a piece, in the pieces' order, and the totals. The same input gives the same
 *   bytes.
 */
export function meshBuilding(
  pieces: readonly MeshPieceInput[],
  fullBlocks: ReadonlySet<string>,
  colours: BlockColourTable | undefined,
): BuildingMesh {
  return meshParts(pieces.map((piece) => partOfPiece(piece, fullBlocks, colours)));
}

/**
 * Meshes one piece of a building again, as after an edit of it: the same buffers
 * {@link meshBuilding} gives for that piece. A neighbour needs meshing again as well only when
 * the edit changed a cube in the piece's outermost layer on its side.
 *
 * @param pieces - Every piece of the building, as for {@link meshBuilding}.
 * @param index - The piece's place in `pieces`.
 * @param fullBlocks - The target's full cubes by name.
 * @param colours - The block colour table, when there is one.
 * @returns The piece's mesh, or `undefined` when `pieces` has no such place.
 */
export function meshBuildingPiece(
  pieces: readonly MeshPieceInput[],
  index: number,
  fullBlocks: ReadonlySet<string>,
  colours: BlockColourTable | undefined,
): MeshedPiece | undefined {
  const found = neighbourhood(pieces, index, fullBlocks, colours);
  if (found === undefined) return undefined;
  const { part, parts } = found;
  return {
    offset: part.offset,
    size: part.size,
    mesh: meshGrid(part.source, part.palette, bordersOf(part, parts)),
  };
}

/**
 * Meshes a world box: the land around the spot where a building is put. The box is cut into
 * boxes of 32 as a building is into pieces, without copying its blocks, and meshed the same way.
 *
 * @param box - The box (`WorldBox` is this shape); only its size, palette and blocks are read.
 * @param fullBlocks - The target's full cubes by name.
 * @param colours - The block colour table, when there is one.
 * @returns One mesh for every box of 32 that holds a block, ordered by the box's x, then y, then
 *   z, and the totals: what {@link meshBuilding} gives for the same blocks split into pieces.
 */
export function meshGround(
  box: Pick<CopiedBlocks, 'size' | 'palette' | 'blocks'>,
  fullBlocks: ReadonlySet<string>,
  colours: BlockColourTable | undefined,
): BuildingMesh {
  const side = PIECE_SIZE;
  const [sx, sy, sz] = wholeSize(box.size);
  const nx = Math.ceil(sx / side);
  const ny = Math.ceil(sy / side);
  const nz = Math.ceil(sz / side);
  const data = box.blocks;
  const count = data.length >> 2;
  const cellOf = (at: number): number => {
    const i = Math.floor((data[at] as number) / side);
    const j = Math.floor((data[at + 1] as number) / side);
    const k = Math.floor((data[at + 2] as number) / side);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
    return (i * ny + j) * nz + k;
  };
  // A counting sort of the blocks' numbers by their box, so each box takes its own in order.
  const starts = new Int32Array(nx * ny * nz + 1);
  for (let n = 0; n < count; n += 1) {
    const cell = cellOf(n * 4);
    if (cell >= 0) starts[cell + 1] = (starts[cell + 1] as number) + 1;
  }
  for (let cell = 0; cell < nx * ny * nz; cell += 1) {
    starts[cell + 1] = (starts[cell + 1] as number) + (starts[cell] as number);
  }
  const order = new Int32Array(starts[nx * ny * nz] as number);
  const next = starts.slice(0, nx * ny * nz);
  for (let n = 0; n < count; n += 1) {
    const cell = cellOf(n * 4);
    if (cell < 0) continue;
    order[next[cell] as number] = n;
    next[cell] = (next[cell] as number) + 1;
  }
  const palette = resolvePalette(box.palette, paletteShapes(box.palette, fullBlocks), colours);
  const parts: Part[] = [];
  for (let cell = 0; cell < nx * ny * nz; cell += 1) {
    const from = starts[cell] as number;
    const to = starts[cell + 1] as number;
    if (from === to) continue;
    const k = cell % nz;
    const j = Math.floor(cell / nz) % ny;
    const i = Math.floor(cell / (nz * ny));
    const offset: Vec3 = [i * side, j * side, k * side];
    const size: Vec3 = [
      Math.min(side, sx - offset[0]),
      Math.min(side, sy - offset[1]),
      Math.min(side, sz - offset[2]),
    ];
    parts.push({
      offset,
      size,
      source: { blocks: data, order, from, to, origin: offset, size },
      palette,
    });
  }
  return meshParts(parts);
}
