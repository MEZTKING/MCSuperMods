/**
 * The face rule of the light engine (B1162, ADR 0147 A3): light does not cross between two cells
 * whose touching face shapes together cover the face. A state that blocks light by its shape has
 * six measured face shapes (`VanillaStateFacts.faceOcclusion`); each is drawn flat onto the face's
 * plane and kept here once, by an id: 0 is the empty face, 1 the full one.
 *
 * Two faces are compared exactly, on the grid their own edges make (every edge of either shape is
 * a line of the grid), so a shape on sixteenths of a block is compared on sixteenths and an
 * off-grid one as finely as it needs. Answers are kept per pair.
 */
import type { Box, Face } from '../types.js';

/** The six faces in the facts' order; a face's opposite is its index with the low bit flipped. */
export const LIGHT_FACES: readonly Face[] = Object.freeze([
  'down',
  'up',
  'north',
  'south',
  'west',
  'east',
]);

/** A rectangle on a face's plane `[u1, v1, u2, v2]`, in blocks. */
type Rect = readonly [number, number, number, number];

/** The id of the empty face. */
export const EMPTY_FACE = 0;
/** The id of the full face. */
export const FULL_FACE = 1;

/** The two box axes a face's plane keeps (down and up: x and z; north and south: x and y; west and east: z and y). */
const PLANE: readonly (readonly [number, number])[] = [
  [0, 2],
  [0, 2],
  [0, 1],
  [0, 1],
  [2, 1],
  [2, 1],
];

/** Face shapes by id, and whether two of them cover a face together. */
export class FaceShapes {
  private readonly rects: (readonly Rect[])[] = [[], [[0, 0, 1, 1]]];
  private readonly ids = new Map<string, number>([
    ['', EMPTY_FACE],
    ['0,0,1,1', FULL_FACE],
  ]);
  private readonly covers = new Map<number, boolean>();

  /** The id of a face shape (boxes in blocks) seen on face `face` (0 to 5). */
  idOf(boxes: readonly Box[] | undefined, face: number): number {
    if (boxes === undefined || boxes.length === 0) return EMPTY_FACE;
    const [u, v] = PLANE[face] as readonly [number, number];
    const rects: Rect[] = [];
    for (const box of boxes) {
      const u1 = Math.max(0, box[u] as number);
      const v1 = Math.max(0, box[v] as number);
      const u2 = Math.min(1, box[u + 3] as number);
      const v2 = Math.min(1, box[v + 3] as number);
      if (u2 > u1 && v2 > v1) rects.push([u1, v1, u2, v2]);
    }
    rects.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
    const key = rects.map((r) => r.join(',')).join(';');
    const known = this.ids.get(key);
    if (known !== undefined) return known;
    // A shape that covers the face by itself is the full face.
    const id = covered(rects, []) ? FULL_FACE : this.rects.length;
    if (id !== FULL_FACE) this.rects.push(rects);
    this.ids.set(key, id);
    return id;
  }

  /** Whether faces `a` and `b` (ids) cover the whole face together: then light does not cross. */
  blocks(a: number, b: number): boolean {
    if (a === FULL_FACE || b === FULL_FACE) return true;
    if (a === EMPTY_FACE && b === EMPTY_FACE) return false;
    const key = a < b ? a * 65536 + b : b * 65536 + a;
    let answer = this.covers.get(key);
    if (answer === undefined) {
      answer = covered(this.rects[a] ?? [], this.rects[b] ?? []);
      this.covers.set(key, answer);
    }
    return answer;
  }
}

/** Whether the rectangles of two shapes together cover the unit square, on their own edges' grid. */
function covered(a: readonly Rect[], b: readonly Rect[]): boolean {
  const all = [...a, ...b];
  if (all.length === 0) return false;
  const us = edges(all, 0);
  const vs = edges(all, 1);
  for (let i = 0; i + 1 < us.length; i += 1) {
    const u = ((us[i] as number) + (us[i + 1] as number)) / 2;
    for (let j = 0; j + 1 < vs.length; j += 1) {
      const v = ((vs[j] as number) + (vs[j + 1] as number)) / 2;
      if (!all.some((r) => r[0] <= u && u <= r[2] && r[1] <= v && v <= r[3])) return false;
    }
  }
  return true;
}

/** The sorted distinct edges along one axis, with the square's own 0 and 1. */
function edges(rects: readonly Rect[], axis: 0 | 1): number[] {
  const out = new Set<number>([0, 1]);
  for (const r of rects) {
    out.add(r[axis]);
    out.add(r[axis + 2] as number);
  }
  return [...out].filter((n) => n >= 0 && n <= 1).sort((x, y) => x - y);
}
