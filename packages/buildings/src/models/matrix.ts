/** 4 by 4 matrices in column order, as glTF writes them: just what the readers need. */

export type Mat4 = Float64Array;

export function identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

/** `a * b`: `b` is applied to a point first. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float64Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum += (a[k * 4 + row] as number) * (b[column * 4 + k] as number);
      }
      out[column * 4 + row] = sum;
    }
  }
  return out;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

/** A translation, a turn (a quaternion x, y, z, w) and a scale as one matrix. */
export function compose(t: readonly number[], q: readonly number[], s: readonly number[]): Mat4 {
  const [x, y, z, w] = [q[0] ?? 0, q[1] ?? 0, q[2] ?? 0, q[3] ?? 1];
  const [sx, sy, sz] = [s[0] ?? 1, s[1] ?? 1, s[2] ?? 1];
  const m = identity();
  m[0] = (1 - 2 * (y * y + z * z)) * sx;
  m[1] = 2 * (x * y + z * w) * sx;
  m[2] = 2 * (x * z - y * w) * sx;
  m[4] = 2 * (x * y - z * w) * sy;
  m[5] = (1 - 2 * (x * x + z * z)) * sy;
  m[6] = 2 * (y * z + x * w) * sy;
  m[8] = 2 * (x * z + y * w) * sz;
  m[9] = 2 * (y * z - x * w) * sz;
  m[10] = (1 - 2 * (x * x + y * y)) * sz;
  m[12] = t[0] ?? 0;
  m[13] = t[1] ?? 0;
  m[14] = t[2] ?? 0;
  return m;
}

const DEGREES = Math.PI / 180;

/** `Rz * Ry * Rx` for angles in degrees: x is applied first. */
export function rotationZyx(x: number, y: number, z: number): Mat4 {
  const [cx, sx] = [Math.cos(x * DEGREES), Math.sin(x * DEGREES)];
  const [cy, sy] = [Math.cos(y * DEGREES), Math.sin(y * DEGREES)];
  const [cz, sz] = [Math.cos(z * DEGREES), Math.sin(z * DEGREES)];
  const m = identity();
  m[0] = cz * cy;
  m[1] = sz * cy;
  m[2] = -sy;
  m[4] = cz * sy * sx - sz * cx;
  m[5] = sz * sy * sx + cz * cx;
  m[6] = cy * sx;
  m[8] = cz * sy * cx + sz * sx;
  m[9] = sz * sy * cx - cz * sx;
  m[10] = cy * cx;
  return m;
}

/** Whether a matrix turns anticlockwise corners clockwise (a mirror). */
export function mirrors(m: Mat4): boolean {
  const det =
    (m[0] as number) *
      ((m[5] as number) * (m[10] as number) - (m[9] as number) * (m[6] as number)) -
    (m[4] as number) *
      ((m[1] as number) * (m[10] as number) - (m[9] as number) * (m[2] as number)) +
    (m[8] as number) * ((m[1] as number) * (m[6] as number) - (m[5] as number) * (m[2] as number));
  return det < 0;
}
