/**
 * The building view's coarse mesh and its view test (B1128, ADR 0145 A8): what keeps a large
 * building smooth to turn where no graphics card helps (B1125 measured the 500,000-block town at
 * a 95th-percentile frame of 817 ms under SwiftShader, every piece drawn in full each frame).
 *
 * - {@link coarseMesh} makes a piece again from its own quads as cells of
 *   {@link COARSE_CELL} blocks: a cell is filled where a face of the piece lies inside it, takes
 *   the average colour of those faces (their shade taken out) and shows the faces it turns to an
 *   empty cell, shaded as the mesher shades them. The view draws it for pieces whose blocks are
 *   small on the screen while the camera moves, and the full mesh again once it rests.
 * - {@link outside} says whether a piece's box is wholly outside the picture, so it is not drawn.
 *
 * Pure: no WebGL, no DOM.
 *
 * @packageDocumentation
 */

import type { CopyBuildingVec3 } from '../../../../shared/copy-building';
import { MESH_UNITS } from './mesh-set';

/** A coarse cell's side, in blocks. */
export const COARSE_CELL = 4;

/** A face's shade by the axis it looks along and its sign: x, down, up, z (`@msm/buildings/mesh`). */
const shadeOf = (axis: number, sign: number): number =>
  axis === 1 ? (sign > 0 ? 1 : 0.5) : axis === 0 ? 0.6 : 0.8;

/** A mesh as the view uploads it. */
export interface CoarseMesh {
  quads: number;
  positions: Int16Array;
  colours: Uint8Array;
}

/** The corners of a face in its own two axes, counter-clockwise. */
const AROUND = [0, 0, 1, 0, 1, 1, 0, 1];

/**
 * The coarse mesh of one piece's quads (`positions` in sixteenths from the piece's corner,
 * counter-clockwise seen from outside, four corners a quad).
 */
export function coarseMesh(
  size: CopyBuildingVec3,
  quads: number,
  positions: Int16Array,
  colours: Uint8Array,
): CoarseMesh {
  const unit = COARSE_CELL * MESH_UNITS;
  const dims = Int32Array.from(size, (side) => Math.max(1, Math.ceil(side / COARSE_CELL)));
  const nx = dims[0] as number;
  const ny = dims[1] as number;
  const nz = dims[2] as number;
  const sums = new Float32Array(nx * ny * nz * 4);
  const at = (x: number, y: number, z: number) => ((y * nz + z) * nx + x) * 4;
  const p = Float64Array.from(positions);
  const n = new Float64Array(3);
  const cell = new Int32Array(3);
  for (let q = 0; q < quads; q += 1) {
    const o = q * 12;
    const d = (corner: number, k: number) =>
      (p[o + corner * 3 + k] as number) - (p[o + k] as number);
    const ax = d(1, 0);
    const ay = d(1, 1);
    const az = d(1, 2);
    const bx = d(2, 0);
    const by = d(2, 1);
    const bz = d(2, 2);
    n[0] = ay * bz - az * by;
    n[1] = az * bx - ax * bz;
    n[2] = ax * by - ay * bx;
    let axis = 0;
    for (let k = 1; k < 3; k += 1) {
      if (Math.abs(n[k] as number) > Math.abs(n[axis] as number)) axis = k;
    }
    const sign = Math.sign(n[axis] as number) || 1;
    // The middle of the face, one sixteenth inside the block it belongs to.
    for (let k = 0; k < 3; k += 1) {
      const mid = ((p[o + k] as number) + (p[o + 6 + k] as number)) / 2 - (k === axis ? sign : 0);
      cell[k] = Math.min((dims[k] as number) - 1, Math.max(0, Math.floor(mid / unit)));
    }
    const i = at(cell[0] as number, cell[1] as number, cell[2] as number);
    const shade = shadeOf(axis, sign);
    for (let k = 0; k < 3; k += 1) {
      sums[i + k] = (sums[i + k] as number) + (colours[q * 16 + k] as number) / shade;
    }
    sums[i + 3] = (sums[i + 3] as number) + 1;
  }
  const outP: number[] = [];
  const outC: number[] = [];
  const filled = (c: Int32Array) =>
    (c[0] as number) >= 0 &&
    (c[1] as number) >= 0 &&
    (c[2] as number) >= 0 &&
    (c[0] as number) < nx &&
    (c[1] as number) < ny &&
    (c[2] as number) < nz &&
    (sums[at(c[0] as number, c[1] as number, c[2] as number) + 3] as number) > 0;
  const next = new Int32Array(3);
  for (let y = 0; y < ny; y += 1) {
    for (let z = 0; z < nz; z += 1) {
      for (let x = 0; x < nx; x += 1) {
        const i = at(x, y, z);
        const count = sums[i + 3] as number;
        if (count === 0) continue;
        cell.set([x, y, z]);
        for (let face = 0; face < 6; face += 1) {
          const axis = face >> 1;
          const sign = face & 1 ? 1 : -1;
          next.set(cell);
          next[axis] = (next[axis] as number) + sign;
          if (filled(next)) continue;
          // The face's two other axes, turned so the corners go round counter-clockwise seen
          // from outside.
          const u = (axis + (sign > 0 ? 1 : 2)) % 3;
          const v = (axis + (sign > 0 ? 2 : 1)) % 3;
          const shade = shadeOf(axis, sign);
          for (let k = 0; k < 8; k += 2) {
            next.set(cell);
            next[axis] = (next[axis] as number) + (sign > 0 ? 1 : 0);
            next[u] = (next[u] as number) + (AROUND[k] as number);
            next[v] = (next[v] as number) + (AROUND[k + 1] as number);
            for (let c = 0; c < 3; c += 1) {
              outP.push(
                Math.min((next[c] as number) * COARSE_CELL, size[c] as number) * MESH_UNITS,
              );
            }
            for (let c = 0; c < 3; c += 1) {
              outC.push(Math.min(255, Math.round(((sums[i + c] as number) / count) * shade)));
            }
            outC.push(255);
          }
        }
      }
    }
  }
  return {
    quads: outP.length / 12,
    positions: Int16Array.from(outP),
    colours: Uint8Array.from(outC),
  };
}

/**
 * Whether the box from `min` to `max` (blocks) is wholly outside the picture of `m` (projection
 * times view, column-major): wholly behind one of the six planes of the view.
 */
export function outside(m: Float32Array, min: readonly number[], max: readonly number[]): boolean {
  for (let plane = 0; plane < 6; plane += 1) {
    const row = plane >> 1;
    const s = plane & 1 ? -1 : 1;
    // The plane's normal and offset, and the box's corner furthest along that normal.
    let d = (m[15] as number) + s * (m[12 + row] as number);
    for (let k = 0; k < 3; k += 1) {
      const c = (m[k * 4 + 3] as number) + s * (m[k * 4 + row] as number);
      d += c * (c >= 0 ? (max[k] as number) : (min[k] as number));
    }
    if (d < 0) return true;
  }
  return false;
}
