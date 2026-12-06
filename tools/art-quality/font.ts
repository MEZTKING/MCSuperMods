/**
 * MSM's own 3 by 5 pixel font for the labels of the quality sheets: capitals, digits and a few
 * marks, drawn here row by row (`#` is ink). Lower-case letters draw as capitals; anything else
 * draws as a blank.
 *
 * @packageDocumentation
 */

/** Each glyph as five rows of three cells. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '##.'],
  _: ['...', '...', '...', '...', '###'],
  '-': ['...', '...', '###', '...', '...'],
  '.': ['...', '...', '...', '...', '.#.'],
  ':': ['...', '.#.', '...', '.#.', '...'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  '(': ['.#.', '#..', '#..', '#..', '.#.'],
  ')': ['.#.', '..#', '..#', '..#', '.#.'],
});

/** Glyph width and height in cells, and the cells between glyphs. */
export const GLYPH_WIDTH = 3;
export const GLYPH_HEIGHT = 5;
export const GLYPH_GAP = 1;

/** Whether `ch` has a glyph of its own (a space and unknown marks draw as blanks). */
export function hasGlyph(ch: string): boolean {
  const rows = GLYPHS[ch.toUpperCase()];
  return rows !== undefined && rows.length === GLYPH_HEIGHT;
}

/** The width in pixels of `text` drawn at `scale`. */
export function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return (text.length * (GLYPH_WIDTH + GLYPH_GAP) - GLYPH_GAP) * scale;
}

/** A picture to draw text on: RGBA, row-major. */
export interface Canvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** Draws `text` at (`x`, `y`) in `colour`, each cell `scale` pixels; clipped to the canvas. */
export function drawText(
  canvas: Canvas,
  text: string,
  x: number,
  y: number,
  scale: number,
  colour: readonly [number, number, number],
): void {
  let left = x;
  for (const ch of text) {
    const rows = GLYPHS[ch.toUpperCase()];
    if (rows !== undefined && rows.length === GLYPH_HEIGHT) {
      rows.forEach((row, gy) => {
        for (let gx = 0; gx < GLYPH_WIDTH; gx += 1) {
          if (row[gx] !== '#') continue;
          for (let py = 0; py < scale; py += 1) {
            for (let px = 0; px < scale; px += 1) {
              const cx = left + gx * scale + px;
              const cy = y + gy * scale + py;
              if (cx < 0 || cy < 0 || cx >= canvas.width || cy >= canvas.height) continue;
              const o = (cy * canvas.width + cx) * 4;
              canvas.data[o] = colour[0];
              canvas.data[o + 1] = colour[1];
              canvas.data[o + 2] = colour[2];
              canvas.data[o + 3] = 255;
            }
          }
        }
      });
    }
    left += (GLYPH_WIDTH + GLYPH_GAP) * scale;
  }
}
