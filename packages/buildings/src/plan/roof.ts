/**
 * A roof as a height for every column and the piece on top of each (ADR 0145 D6, A13): a full
 * block, a slab, or stairs rising the way the roof rises. Shallow roofs step by half blocks
 * (slabs), steeper ones by whole blocks (stairs). A part standing on the roof cuts it flat under
 * its floor (the skirt roof of a pagoda, a plant room, a lantern).
 */
import {
  type CellGrid,
  DIRECTIONS,
  type Direction,
  grow,
  hasCell,
  OPPOSITE,
  type Outline,
  STEP,
} from './footprint';
import type { PlanRoof } from './types';

/** No roof on this column. */
export const PIECE_NONE = 0;
/** A full block on top. */
export const PIECE_FULL = 1;
/** A slab on top of the column's full blocks. */
export const PIECE_SLAB = 2;
/** Stairs on top, rising towards {@link RoofField.facing}. */
export const PIECE_STAIRS = 3;
/** A slab in place of the top block of a ridge or a peak. */
export const PIECE_CAP = 4;

/** The slope from which a roof steps by whole blocks, with stairs; under it, by half blocks. */
export const STAIRS_FROM_SLOPE = 0.75;
/** The pitch of a roof whose plan gives none, in degrees. */
export const DEFAULT_PITCH = 40;
/** A spire is this many times as tall as its outline's shorter side, and at most so many blocks. */
export const SPIRE_RATIO = 2.5;
export const SPIRE_MOST = 24;
/** An outline under this many blocks across gets no overhang unless the plan asks for one. */
export const OVERHANG_FROM = 5;

/** A roof worked out: one entry a column of its grid. */
export interface RoofField {
  /** The roof's columns: the outline grown by the overhang. */
  grid: CellGrid;
  /** A grid column `(x, z)` stands over the outline's cell `(x - overhang, z - overhang)`. */
  overhang: number;
  /** One of the `PIECE_*` a column. */
  piece: Uint8Array;
  /** For stairs: the place in {@link DIRECTIONS} of the way they rise. */
  facing: Uint8Array;
  /** The y of each column's top piece. */
  topY: Int32Array;
  /** The lowest y of each column's blocks; full blocks from here up to under the top piece. */
  fromY: Int32Array;
}

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The eight cells round a cell. */
const AROUND: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/** The overhang a roof has: the plan's, or 1 (none on a flat roof or under 5 blocks across). */
export function overhangOf(roof: PlanRoof, outline: Outline): number {
  if (roof.overhang !== undefined) return Math.min(3, Math.max(0, Math.trunc(roof.overhang)));
  if (roof.shape === 'flat') return 0;
  return Math.min(outline.width, outline.depth) < OVERHANG_FROM ? 0 : 1;
}

/**
 * Works a roof out.
 *
 * @param roof - The plan's roof.
 * @param outline - The part's outline.
 * @param wallTop - The y of the walls' top row.
 * @param capAll - The y the whole roof may not pass (the floor of a part standing on it), or
 *   `Infinity`.
 * @param capAt - For an outline cell under a part standing on the roof, that part's floor y;
 *   `Infinity` elsewhere.
 */
export function roofField(
  roof: PlanRoof,
  outline: Outline,
  wallTop: number,
  capAll: number,
  capAt: (x: number, z: number) => number,
): RoofField {
  const overhang = overhangOf(roof, outline);
  const grid = grow(outline, overhang);
  const { width, depth } = grid;
  const size = width * depth;
  const piece = new Uint8Array(size);
  const facing = new Uint8Array(size);
  const topY = new Int32Array(size);
  const fromY = new Int32Array(size);
  const field: RoofField = { grid, overhang, piece, facing, topY, fromY };
  const shape = roof.shape;

  if (shape === 'flat') {
    for (let i = 0; i < size; i += 1) {
      if (grid.cells[i] !== 1) continue;
      piece[i] = PIECE_FULL;
      topY[i] = wallTop + 1;
      fromY[i] = wallTop + 1;
    }
    return field;
  }

  // How far each column is from the eave (1 at the eave), and for roofs with a ridge the way up.
  const run = new Float64Array(size);
  const way = new Int8Array(size).fill(-1);
  const axis = new Int8Array(size).fill(-1);
  const across = (roof.ridge ?? 'across') === 'across';
  const ridged = shape === 'gable' || shape === 'gambrel' || shape === 'shed';
  // A cone, a dome or a spire is round on a round outline; on any other it follows the outline
  // in rings, as a pyramid does.
  const radial = outline.round && (shape === 'cone' || shape === 'dome' || shape === 'spire');
  const NORTH = DIRECTIONS.indexOf('north');
  const SOUTH = DIRECTIONS.indexOf('south');
  const WEST = DIRECTIONS.indexOf('west');
  const EAST = DIRECTIONS.indexOf('east');

  if (shape === 'shed') {
    for (let z = 0; z < depth; z += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = z * width + x;
        if (grid.cells[i] !== 1) continue;
        run[i] = across ? depth - z : width - x;
        way[i] = across ? NORTH : WEST;
        axis[i] = across ? 0 : 1;
      }
    }
  } else if (ridged) {
    // Each wing has its own ridge along its longer side; a column takes the highest wing over it.
    const wings = outline.rects.map((rect) => ({
      x0: rect.x0,
      z0: rect.z0,
      x1: rect.x1 + 2 * overhang,
      z1: rect.z1 + 2 * overhang,
    }));
    for (let z = 0; z < depth; z += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = z * width + x;
        if (grid.cells[i] !== 1) continue;
        if (wings.length === 0) {
          // A circle or a polygon: the run along the axis across the ridge.
          const [dx, dz] = across ? [0, 1] : [1, 0];
          let before = 0;
          let after = 0;
          while (hasCell(grid, x - dx * (before + 1), z - dz * (before + 1))) before += 1;
          while (hasCell(grid, x + dx * (after + 1), z + dz * (after + 1))) after += 1;
          run[i] = Math.min(before, after) + 1;
          axis[i] = across ? 0 : 1;
          way[i] =
            before === after
              ? -1
              : before < after
                ? across
                  ? SOUTH
                  : EAST
                : across
                  ? NORTH
                  : WEST;
          continue;
        }
        for (const wing of wings) {
          if (x < wing.x0 || x >= wing.x1 || z < wing.z0 || z >= wing.z1) continue;
          const w = wing.x1 - wing.x0;
          const d = wing.z1 - wing.z0;
          const alongX = wings.length === 1 || w === d ? across : w > d;
          const before = alongX ? z - wing.z0 : x - wing.x0;
          const after = alongX ? wing.z1 - 1 - z : wing.x1 - 1 - x;
          const r = Math.min(before, after) + 1;
          if (r <= (run[i] as number)) continue;
          run[i] = r;
          axis[i] = alongX ? 0 : 1;
          way[i] =
            before === after
              ? -1
              : before < after
                ? alongX
                  ? SOUTH
                  : EAST
                : alongX
                  ? NORTH
                  : WEST;
        }
      }
    }
  } else if (radial) {
    const radius = Math.min(width, depth) / 2;
    for (let z = 0; z < depth; z += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = z * width + x;
        if (grid.cells[i] !== 1) continue;
        const far = Math.hypot(x + 0.5 - width / 2, z + 0.5 - depth / 2);
        run[i] = Math.max(0.5, radius - far + 0.5);
      }
    }
  } else {
    // Hip, mansard, pyramid, a spire on corners: rings in from the eave. A ring goes round a
    // corner by the cell across it, so a hip runs up at 45 degrees and so does a valley.
    let ring: number[] = [];
    for (let z = 0; z < depth; z += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = z * width + x;
        if (grid.cells[i] !== 1) continue;
        if (AROUND.some(([dx, dz]) => !hasCell(grid, x + dx, z + dz))) {
          run[i] = 1;
          ring.push(i);
        }
      }
    }
    for (let far = 2; ring.length > 0; far += 1) {
      const next: number[] = [];
      for (const i of ring) {
        const x = i % width;
        const z = (i - x) / width;
        for (const [dx, dz] of AROUND) {
          const nx = x + dx;
          const nz = z + dz;
          const n = nz * width + nx;
          if (hasCell(grid, nx, nz) && run[n] === 0) {
            run[n] = far;
            next.push(n);
          }
        }
      }
      ring = next;
    }
  }

  let longest = 0;
  for (let i = 0; i < size; i += 1) longest = Math.max(longest, run[i] as number);
  if (longest === 0) return field;

  const pitch = Math.min(89, Math.max(1, roof.pitch ?? DEFAULT_PITCH));
  const slope = Math.tan(radians(pitch));
  const lower = Math.tan(radians(Math.min(pitch + 25, 78)));
  const upper = Math.tan(radians(Math.max(pitch - 20, 12)));
  const knee = longest * 0.45;
  const spire = Math.min(
    SPIRE_MOST,
    Math.round(SPIRE_RATIO * Math.min(outline.width, outline.depth)),
  );
  const broken = shape === 'gambrel' || shape === 'mansard';
  /** The height of the roof's surface a run in from the eave, and the step it is rounded to. */
  const rise = (r: number): [number, number] => {
    const quantum = (s: number): number => (s >= STAIRS_FROM_SLOPE ? 1 : 0.5);
    if (shape === 'dome') {
      return [Math.sqrt(Math.max(0, longest * longest - (longest - r) ** 2)), 0.5];
    }
    if (shape === 'spire') return [(r / longest) * spire, 1];
    if (broken) {
      return r <= knee
        ? [r * lower, quantum(lower)]
        : [knee * lower + (r - knee) * upper, quantum(upper)];
    }
    return [r * slope, quantum(slope)];
  };
  const stepped = (r: number): number => {
    const [height, quantum] = rise(r);
    return Math.max(quantum, Math.round(height / quantum) * quantum);
  };

  // The eave hangs below the walls' top by what the roof rises over the overhang.
  const drop = overhang === 0 ? 0 : Math.min(overhang, Math.floor(stepped(overhang)));
  const base = wallTop + 1 - drop;

  // The top surface of each column, and the columns under a part standing on the roof.
  const top = new Float64Array(size).fill(Number.NEGATIVE_INFINITY);
  const under = new Uint8Array(size);
  for (let z = 0; z < depth; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = z * width + x;
      if (grid.cells[i] !== 1) continue;
      const cap = capAt(x - overhang, z - overhang);
      let t = base + stepped(run[i] as number);
      if (cap !== Number.POSITIVE_INFINITY && cap > base) {
        t = cap;
        under[i] = 1;
      } else {
        t = Math.min(t, capAll);
      }
      if (t - base >= 0.5) top[i] = t;
    }
  }
  const topAt = (x: number, z: number): number =>
    x >= 0 && z >= 0 && x < width && z < depth
      ? (top[z * width + x] as number)
      : Number.NEGATIVE_INFINITY;

  for (let z = 0; z < depth; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = z * width + x;
      const t = top[i] as number;
      if (t === Number.NEGATIVE_INFINITY) continue;
      if (t % 1 !== 0) {
        piece[i] = PIECE_SLAB;
        topY[i] = Math.floor(t);
        continue;
      }
      topY[i] = t - 1;
      piece[i] = PIECE_FULL;
      if (under[i] === 1) continue;
      const lowTo = (d: Direction): boolean => t - topAt(x + STEP[d][0], z + STEP[d][1]) >= 1;
      const inRoof = (d: Direction): boolean =>
        topAt(x + STEP[d][0], z + STEP[d][1]) !== Number.NEGATIVE_INFINITY;
      if (ridged) {
        const up = way[i] as number;
        if (up < 0) {
          const [a, b]: [Direction, Direction] =
            axis[i] === 0 ? ['north', 'south'] : ['west', 'east'];
          if (lowTo(a) && lowTo(b)) piece[i] = PIECE_CAP;
          continue;
        }
        const rising = DIRECTIONS[up] as Direction;
        if (!lowTo(OPPOSITE[rising])) continue;
        if (inRoof(rising) && lowTo(rising)) {
          piece[i] = PIECE_CAP;
        } else {
          piece[i] = PIECE_STAIRS;
          facing[i] = up;
        }
        continue;
      }
      const lows = DIRECTIONS.filter(lowTo);
      if (lows.length === 0) {
        // A valley's corner: only the column across the corner is lower.
        for (const [ns, we] of [
          ['south', 'east'],
          ['south', 'west'],
          ['north', 'east'],
          ['north', 'west'],
        ] as const) {
          const dx = STEP[we][0];
          const dz = STEP[ns][1];
          if (t - topAt(x + dx, z + dz) >= 1) {
            piece[i] = PIECE_STAIRS;
            facing[i] = DIRECTIONS.indexOf(OPPOSITE[ns]);
            break;
          }
        }
      } else if (lows.length === 1) {
        piece[i] = PIECE_STAIRS;
        facing[i] = DIRECTIONS.indexOf(OPPOSITE[lows[0] as Direction]);
      } else if (lows.length === 2 && lows[0] !== OPPOSITE[lows[1] as Direction]) {
        // A corner of the roof: the stairs rise away from the lower column to the north or south.
        // Where two ridges meet, the column across the corner is lower too, and a slab caps it.
        const ns = lows.find((d) => d === 'north' || d === 'south') as Direction;
        const we = lows.find((d) => d === 'west' || d === 'east') as Direction;
        if (t - topAt(x - STEP[we][0], z - STEP[ns][1]) >= 1) {
          piece[i] = PIECE_CAP;
        } else {
          piece[i] = PIECE_STAIRS;
          facing[i] = DIRECTIONS.indexOf(OPPOSITE[ns]);
        }
      } else {
        piece[i] = PIECE_CAP;
      }
    }
  }

  // Each column is filled from where its lowest neighbour stops closing the side they share, so
  // the roof is a closed shell: above a full block, or above stairs whose high side is this way,
  // and level with a slab or with stairs turned another way. A roof with a ridge on straight
  // walls looks only along its slope: its ends hang over the gable walls one block thick, and the
  // walls close what is under them.
  const verges = ridged && outline.rects.length > 0;
  for (let z = 0; z < depth; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = z * width + x;
      if (piece[i] === PIECE_NONE) continue;
      let from = topY[i] as number;
      for (const d of DIRECTIONS) {
        if (verges && (axis[i] === 0) !== (d === 'north' || d === 'south')) continue;
        const nx = x + STEP[d][0];
        const nz = z + STEP[d][1];
        const n = nz * width + nx;
        const inside = nx >= 0 && nz >= 0 && nx < width && nz < depth && piece[n] !== PIECE_NONE;
        // Past the high edge of a shed there is nothing to close.
        if (!inside && verges && way[i] === DIRECTIONS.indexOf(d)) continue;
        if (!inside) {
          from = Math.min(from, base);
          continue;
        }
        const closed =
          piece[n] === PIECE_FULL ||
          (piece[n] === PIECE_STAIRS && DIRECTIONS[facing[n] as number] === OPPOSITE[d]);
        from = Math.min(from, (topY[n] as number) + (closed ? 1 : 0));
      }
      fromY[i] = Math.max(base, from);
    }
  }
  return field;
}
