/**
 * The mesher of one piece (ADR 0145 A8). From a piece's typed-array blocks it makes quads in
 * block colours:
 *
 * - a cube gives a face only towards air or a block that is not a cube, and the faces of one
 *   colour in one plane are merged into as few rectangles as a greedy pass finds;
 * - a block that is not a cube gives its family's one or two boxes; the same box in the same
 *   colours is merged along every axis it fills its block on (a row of slabs is one box), and a
 *   box's face that lies flat against cubes is left out.
 *
 * It works on a grid one position wider than the piece on every side, where the neighbours'
 * layers go, so a piece's border is treated like its inside. Pure and synchronous; the grid and
 * the buffers it builds in are kept between calls and wiped at the start of each.
 */
import type { BlockColourTable } from '../colours/table';
import { parseState } from '../model/blocks';
import type { Vec3 } from '../model/types';
import { blockColours, faceColour } from './colours';
import { blockShape } from './families';
import {
  MESH_COLOUR_SIZE,
  MESH_DIRECTIONS,
  MESH_MAX_SIDE,
  MESH_UNITS,
  type MeshPieceOptions,
  type PaletteShapes,
  type PieceBorders,
  type PieceMesh,
} from './types';

/**
 * A palette worked out for the mesher: which entries are cubes, the colour of each face, and the
 * boxes of the entries that are not cubes.
 */
export interface ResolvedPalette {
  /** The palette's length. */
  readonly count: number;
  /** One byte an entry: 1 for a cube. */
  readonly cube: Uint8Array;
  /** Six an entry: a cube's face colours by direction, packed, plus one. */
  readonly face: Int32Array;
  /** An entry's first and second box, as a place in the lists below; 0 for none. */
  readonly box0: Int32Array;
  readonly box1: Int32Array;
  /** The distinct boxes in their colours. Each list has a first member that is not used. */
  readonly boxExtent: number[];
  readonly boxFace: number[];
  /** A bit an axis (1 for x, 2 for y, 4 for z) the box fills its block on. */
  readonly boxSpan: number[];
}

/**
 * Works a palette out for the mesher.
 *
 * @param palette - The block states.
 * @param shapes - Which entries are full cubes to the target.
 * @param colours - The block colour table, when there is one.
 */
export function resolvePalette(
  palette: readonly string[],
  shapes: PaletteShapes,
  colours: BlockColourTable | undefined,
): ResolvedPalette {
  const count = palette.length;
  const cube = new Uint8Array(count);
  const face = new Int32Array(count * 6);
  const box0 = new Int32Array(count);
  const box1 = new Int32Array(count);
  const boxExtent: number[] = [0, 0, 0, 0, 0, 0];
  const boxFace: number[] = [0, 0, 0, 0, 0, 0];
  const boxSpan: number[] = [0];
  const known = new Map<string, number>();
  for (let entry = 0; entry < count; entry += 1) {
    const { name, properties } = parseState(palette[entry] as string);
    const colour = blockColours(name, colours);
    let isCube = (shapes[entry] ?? 0) !== 0;
    let boxes: readonly number[] = [];
    if (!isCube) {
      const shape = blockShape(name, properties);
      isCube = shape.cube;
      boxes = shape.boxes;
    }
    if (isCube) {
      cube[entry] = 1;
      for (let direction = 0; direction < 6; direction += 1) {
        face[entry * 6 + direction] = faceColour(colour, direction) + 1;
      }
      continue;
    }
    for (let at = 0; at + 5 < boxes.length && at < 12; at += 6) {
      const extent = boxes.slice(at, at + 6);
      const key = `${extent.join(',')}|${colour.side}|${colour.top}`;
      let place = known.get(key);
      if (place === undefined) {
        place = boxSpan.length;
        known.set(key, place);
        boxExtent.push(...extent);
        for (let direction = 0; direction < 6; direction += 1) {
          boxFace.push(faceColour(colour, direction));
        }
        boxSpan.push(
          (extent[0] === 0 && extent[3] === MESH_UNITS ? 1 : 0) |
            (extent[1] === 0 && extent[4] === MESH_UNITS ? 2 : 0) |
            (extent[2] === 0 && extent[5] === MESH_UNITS ? 4 : 0),
        );
      }
      if (at === 0) box0[entry] = place;
      else box1[entry] = place;
    }
  }
  return { count, cube, face, box0, box1, boxExtent, boxFace, boxSpan };
}

/** Where a piece's blocks are read from: a whole array, or the blocks an order names. */
export interface GridSource {
  /** Four ints a block: x, y, z, palette index. */
  blocks: Int32Array;
  /** The numbers of the blocks to take, in the order to take them; every block when left out. */
  order?: Int32Array;
  /** The range of `order` (or of block numbers) to take. */
  from: number;
  to: number;
  /** What to take from a block's position to have it in the piece's own coordinates. */
  origin: Readonly<Vec3>;
  /** The piece's box. */
  size: Readonly<Vec3>;
}

// The grid and the buffers a mesh is built in. They are kept between calls (a building is
// hundreds of pieces) and let go when a call made them large.
let cells = new Int32Array(0);
let solid = new Uint8Array(0);
let used0 = new Uint8Array(0);
let used1 = new Uint8Array(0);
let mask = new Int32Array(0);
let slices = new Int32Array(0);
let outPositions = new Int16Array(12 * 1024);
let outColours = new Uint8Array(4 * MESH_COLOUR_SIZE * 1024);
let outQuads = 0;

const KEEP_CELLS = 40 * 40 * 40;
const KEEP_QUADS = 1 << 18;

function quad(
  axis: number,
  positive: boolean,
  plane: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  colour: number,
): void {
  if ((outQuads + 1) * 12 > outPositions.length) {
    const positions = new Int16Array(outPositions.length * 2);
    positions.set(outPositions);
    outPositions = positions;
    const colours = new Uint8Array(outColours.length * 2);
    colours.set(outColours);
    outColours = colours;
  }
  const at = outQuads * 12;
  const u = axis === 2 ? 0 : axis + 1;
  const v = u === 2 ? 0 : u + 1;
  // Seen from outside the corners go round counter-clockwise: the axes u and v turn to the
  // face's own axis, so a face that looks down its axis goes round the other way.
  outPositions[at + axis] = plane;
  outPositions[at + u] = u0;
  outPositions[at + v] = v0;
  outPositions[at + 3 + axis] = plane;
  outPositions[at + 3 + u] = positive ? u1 : u0;
  outPositions[at + 3 + v] = positive ? v0 : v1;
  outPositions[at + 6 + axis] = plane;
  outPositions[at + 6 + u] = u1;
  outPositions[at + 6 + v] = v1;
  outPositions[at + 9 + axis] = plane;
  outPositions[at + 9 + u] = positive ? u0 : u1;
  outPositions[at + 9 + v] = positive ? v1 : v0;
  const red = (colour >> 16) & 255;
  const green = (colour >> 8) & 255;
  const blue = colour & 255;
  for (let to = outQuads * 4 * MESH_COLOUR_SIZE, corner = 0; corner < 4; corner += 1) {
    outColours[to] = red;
    outColours[to + 1] = green;
    outColours[to + 2] = blue;
    outColours[to + 3] = 255;
    to += MESH_COLOUR_SIZE;
  }
  outQuads += 1;
}

/** Whether every position of a rectangle of the grid holds a cube. */
function allSolid(
  start: number,
  countU: number,
  stepU: number,
  countV: number,
  stepV: number,
): boolean {
  for (let v = 0; v < countV; v += 1) {
    let at = start + v * stepV;
    for (let u = 0; u < countU; u += 1) {
      if (solid[at] === 0) return false;
      at += stepU;
    }
  }
  return true;
}

function putBorders(borders: PieceBorders, sx: number, sy: number, sz: number): void {
  const stepZ = sx + 2;
  const stepY = stepZ * (sz + 2);
  const origin = 1 + stepZ + stepY;
  for (let direction = 0; direction < 6; direction += 1) {
    const layer = borders[MESH_DIRECTIONS[direction] as (typeof MESH_DIRECTIONS)[number]];
    if (layer === undefined) continue;
    const far = (direction & 1) === 1;
    if (direction < 2) {
      const base = origin + (far ? sx : -1);
      for (let y = 0; y < sy; y += 1) {
        for (let z = 0; z < sz; z += 1) {
          if ((layer[y * sz + z] ?? 0) !== 0) solid[base + y * stepY + z * stepZ] = 1;
        }
      }
    } else if (direction < 4) {
      const base = origin + (far ? sy : -1) * stepY;
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          if ((layer[z * sx + x] ?? 0) !== 0) solid[base + z * stepZ + x] = 1;
        }
      }
    } else {
      const base = origin + (far ? sz : -1) * stepZ;
      for (let y = 0; y < sy; y += 1) {
        for (let x = 0; x < sx; x += 1) {
          if ((layer[y * sx + x] ?? 0) !== 0) solid[base + y * stepY + x] = 1;
        }
      }
    }
  }
}

/**
 * Meshes the blocks of one box of the grid.
 *
 * @param source - The blocks and the box.
 * @param palette - The palette the blocks' indices name, worked out by {@link resolvePalette}.
 * @param borders - The layers just outside the box, when it has neighbours.
 * @throws RangeError when the box is over 2,047 blocks on an axis.
 */
export function meshGrid(
  source: GridSource,
  palette: ResolvedPalette,
  borders?: PieceBorders,
): PieceMesh {
  const sx = Math.max(1, Math.trunc(source.size[0]));
  const sy = Math.max(1, Math.trunc(source.size[1]));
  const sz = Math.max(1, Math.trunc(source.size[2]));
  if (sx > MESH_MAX_SIDE || sy > MESH_MAX_SIDE || sz > MESH_MAX_SIDE) {
    throw new RangeError(`A meshed box is at most ${MESH_MAX_SIDE} blocks on an axis.`);
  }
  const stepZ = sx + 2;
  const stepY = stepZ * (sz + 2);
  const total = stepY * (sy + 2);
  if (cells.length < total) {
    cells = new Int32Array(total);
    solid = new Uint8Array(total);
    used0 = new Uint8Array(total);
    used1 = new Uint8Array(total);
  } else {
    cells.fill(0, 0, total);
    solid.fill(0, 0, total);
    used0.fill(0, 0, total);
    used1.fill(0, 0, total);
  }
  const largest = Math.max(sx * sy, sy * sz, sz * sx);
  if (mask.length < largest) mask = new Int32Array(largest);
  if (slices.length < sx + sy + sz) slices = new Int32Array(sx + sy + sz);
  else slices.fill(0, 0, sx + sy + sz);
  outQuads = 0;

  const { blocks, order, origin } = source;
  const [ox, oy, oz] = origin;
  const { cube, face, box0, box1, boxExtent, boxFace, boxSpan } = palette;
  const first = 1 + stepZ + stepY;
  let boxed = 0;
  for (let n = source.from; n < source.to; n += 1) {
    const at = (order === undefined ? n : (order[n] as number)) * 4;
    const x = (blocks[at] as number) - ox;
    const y = (blocks[at + 1] as number) - oy;
    const z = (blocks[at + 2] as number) - oz;
    const entry = blocks[at + 3] as number;
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
    if (entry < 0 || entry >= palette.count) continue;
    const index = first + y * stepY + z * stepZ + x;
    if (cells[index] !== 0) continue;
    cells[index] = entry + 1;
    if (cube[entry] === 1) {
      solid[index] = 1;
      slices[x] = (slices[x] as number) + 1;
      slices[sx + y] = (slices[sx + y] as number) + 1;
      slices[sx + sy + z] = (slices[sx + sy + z] as number) + 1;
    } else if (box0[entry] !== 0) {
      boxed += 1;
    }
  }
  if (borders !== undefined) putBorders(borders, sx, sy, sz);

  // The cubes: a face where the next position along the axis is not a cube, merged by colour.
  const dims = [sx, sy, sz];
  const steps = [1, stepY, stepZ];
  const sliceStart = [0, sx, sx + sy];
  for (let axis = 0; axis < 3; axis += 1) {
    const u = axis === 2 ? 0 : axis + 1;
    const v = u === 2 ? 0 : u + 1;
    const countA = dims[axis] as number;
    const countU = dims[u] as number;
    const countV = dims[v] as number;
    const stepA = steps[axis] as number;
    const stepU = steps[u] as number;
    const stepV = steps[v] as number;
    for (let slice = 0; slice < countA; slice += 1) {
      if (slices[(sliceStart[axis] as number) + slice] === 0) continue;
      for (let positive = 0; positive < 2; positive += 1) {
        const towards = positive === 1 ? stepA : -stepA;
        const direction = axis * 2 + positive;
        let any = false;
        let n = 0;
        for (let j = 0; j < countV; j += 1) {
          let index = first + slice * stepA + j * stepV;
          for (let i = 0; i < countU; i += 1) {
            if (solid[index] === 1 && solid[index + towards] === 0 && cells[index] !== 0) {
              mask[n] = face[((cells[index] as number) - 1) * 6 + direction] as number;
              any = true;
            } else {
              mask[n] = 0;
            }
            n += 1;
            index += stepU;
          }
        }
        if (!any) continue;
        const plane = (slice + positive) * MESH_UNITS;
        for (let j = 0; j < countV; j += 1) {
          for (let i = 0; i < countU; ) {
            const start = j * countU + i;
            const colour = mask[start] as number;
            if (colour === 0) {
              i += 1;
              continue;
            }
            let wide = 1;
            while (i + wide < countU && mask[start + wide] === colour) wide += 1;
            let high = 1;
            rows: while (j + high < countV) {
              const row = start + high * countU;
              for (let k = 0; k < wide; k += 1) if (mask[row + k] !== colour) break rows;
              high += 1;
            }
            for (let r = 0; r < high; r += 1) {
              mask.fill(0, start + r * countU, start + r * countU + wide);
            }
            quad(
              axis,
              positive === 1,
              plane,
              i * MESH_UNITS,
              j * MESH_UNITS,
              (i + wide) * MESH_UNITS,
              (j + high) * MESH_UNITS,
              colour - 1,
            );
            i += wide;
          }
        }
      }
    }
  }

  // The boxes, in the order of the blocks.
  if (boxed > 0) {
    /** Which of a position's two boxes is the box `place` and still free: 0, 1 or -1. */
    const freeBox = (index: number, place: number): number => {
      const value = cells[index] as number;
      if (value === 0) return -1;
      if (box0[value - 1] === place) return used0[index] === 0 ? 0 : -1;
      if (box1[value - 1] === place) return used1[index] === 0 ? 1 : -1;
      return -1;
    };
    for (let n = source.from; n < source.to; n += 1) {
      const at = (order === undefined ? n : (order[n] as number)) * 4;
      const x = (blocks[at] as number) - ox;
      const y = (blocks[at + 1] as number) - oy;
      const z = (blocks[at + 2] as number) - oz;
      if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) continue;
      const index = first + y * stepY + z * stepZ + x;
      const entry = (cells[index] as number) - 1;
      if (entry < 0 || box0[entry] === 0) continue;
      for (let slot = 0; slot < 2; slot += 1) {
        const place = (slot === 0 ? box0[entry] : box1[entry]) as number;
        if (place === 0 || (slot === 0 ? used0[index] : used1[index]) !== 0) continue;
        const span = boxSpan[place] as number;
        let wide = 1;
        if ((span & 1) !== 0) {
          while (x + wide < sx && freeBox(index + wide, place) >= 0) wide += 1;
        }
        let deep = 1;
        if ((span & 4) !== 0) {
          rows: while (z + deep < sz) {
            const row = index + deep * stepZ;
            for (let k = 0; k < wide; k += 1) if (freeBox(row + k, place) < 0) break rows;
            deep += 1;
          }
        }
        let high = 1;
        if ((span & 2) !== 0) {
          layers: while (y + high < sy) {
            const layer = index + high * stepY;
            for (let r = 0; r < deep; r += 1) {
              const row = layer + r * stepZ;
              for (let k = 0; k < wide; k += 1) if (freeBox(row + k, place) < 0) break layers;
            }
            high += 1;
          }
        }
        for (let l = 0; l < high; l += 1) {
          for (let r = 0; r < deep; r += 1) {
            const row = index + l * stepY + r * stepZ;
            for (let k = 0; k < wide; k += 1) {
              if (freeBox(row + k, place) === 0) used0[row + k] = 1;
              else used1[row + k] = 1;
            }
          }
        }
        const e = place * 6;
        const x0 = x * MESH_UNITS + (boxExtent[e] as number);
        const y0 = y * MESH_UNITS + (boxExtent[e + 1] as number);
        const z0 = z * MESH_UNITS + (boxExtent[e + 2] as number);
        const x1 = (x + wide - 1) * MESH_UNITS + (boxExtent[e + 3] as number);
        const y1 = (y + high - 1) * MESH_UNITS + (boxExtent[e + 4] as number);
        const z1 = (z + deep - 1) * MESH_UNITS + (boxExtent[e + 5] as number);
        // A face that lies in the block's own side and has cubes all along it is not seen.
        if (boxExtent[e] !== 0 || !allSolid(index - 1, deep, stepZ, high, stepY)) {
          quad(0, false, x0, y0, z0, y1, z1, boxFace[e] as number);
        }
        if (boxExtent[e + 3] !== MESH_UNITS || !allSolid(index + wide, deep, stepZ, high, stepY)) {
          quad(0, true, x1, y0, z0, y1, z1, boxFace[e + 1] as number);
        }
        if (boxExtent[e + 1] !== 0 || !allSolid(index - stepY, wide, 1, deep, stepZ)) {
          quad(1, false, y0, z0, x0, z1, x1, boxFace[e + 2] as number);
        }
        if (
          boxExtent[e + 4] !== MESH_UNITS ||
          !allSolid(index + high * stepY, wide, 1, deep, stepZ)
        ) {
          quad(1, true, y1, z0, x0, z1, x1, boxFace[e + 3] as number);
        }
        if (boxExtent[e + 2] !== 0 || !allSolid(index - stepZ, wide, 1, high, stepY)) {
          quad(2, false, z0, x0, y0, x1, y1, boxFace[e + 4] as number);
        }
        if (
          boxExtent[e + 5] !== MESH_UNITS ||
          !allSolid(index + deep * stepZ, wide, 1, high, stepY)
        ) {
          quad(2, true, z1, x0, y0, x1, y1, boxFace[e + 5] as number);
        }
      }
    }
  }

  const quads = outQuads;
  const indices = new Uint32Array(quads * 6);
  for (let q = 0, at = 0, corner = 0; q < quads; q += 1, at += 6, corner += 4) {
    indices[at] = corner;
    indices[at + 1] = corner + 1;
    indices[at + 2] = corner + 2;
    indices[at + 3] = corner;
    indices[at + 4] = corner + 2;
    indices[at + 5] = corner + 3;
  }
  const mesh: PieceMesh = {
    positions: outPositions.slice(0, quads * 12),
    colours: outColours.slice(0, quads * 4 * MESH_COLOUR_SIZE),
    indices,
    quads,
  };
  if (total > KEEP_CELLS) {
    cells = new Int32Array(0);
    solid = new Uint8Array(0);
    used0 = new Uint8Array(0);
    used1 = new Uint8Array(0);
    mask = new Int32Array(0);
  }
  if (quads > KEEP_QUADS) {
    outPositions = new Int16Array(12 * 1024);
    outColours = new Uint8Array(4 * MESH_COLOUR_SIZE * 1024);
  }
  return mesh;
}

/**
 * Meshes one piece in block colours.
 *
 * @param blocks - Four ints a block: x, y, z and the palette index, in the piece's own
 *   coordinates, air left out (`CopiedBlocks.blocks`).
 * @param palette - The block states the indices name.
 * @param shapes - Which palette entries are full cubes ({@link paletteShapes}).
 * @param colours - The block colour table; without one the piece is drawn in greys.
 * @param options - The piece's box and the layers just outside it.
 * @returns The buffers: every face a quad of its own corners. The same input gives the same
 *   bytes.
 * @throws RangeError when the box is over 2,047 blocks on an axis (a piece is at most 32).
 */
export function meshPiece(
  blocks: Int32Array,
  palette: readonly string[],
  shapes: PaletteShapes,
  colours: BlockColourTable | undefined,
  options: MeshPieceOptions = {},
): PieceMesh {
  let size = options.size;
  if (size === undefined) {
    const bounds: Vec3 = [1, 1, 1];
    for (let at = 0; at + 3 < blocks.length; at += 4) {
      if ((blocks[at] as number) >= bounds[0]) bounds[0] = (blocks[at] as number) + 1;
      if ((blocks[at + 1] as number) >= bounds[1]) bounds[1] = (blocks[at + 1] as number) + 1;
      if ((blocks[at + 2] as number) >= bounds[2]) bounds[2] = (blocks[at + 2] as number) + 1;
    }
    size = bounds;
  }
  return meshGrid(
    { blocks, from: 0, to: blocks.length >> 2, origin: [0, 0, 0], size },
    resolvePalette(palette, shapes, colours),
    options.borders,
  );
}
