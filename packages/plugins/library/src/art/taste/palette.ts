/**
 * Match my picture (ADR 0140 D6): up to eight colours taken from a picture the user gives
 * (median cut in OKLab over its opaque pixels), and a drawing's shades mapped onto them by
 * lightness rank with its alpha kept exactly. MSM's own code, run after Blockloom has drawn;
 * it never reads a Minecraft file (ADR 0092 D12). Pure and deterministic.
 *
 * @packageDocumentation
 */

import type { Rgb } from '../../assets/png';
import { type Oklab, oklabToRgb, packRgb, rgbToOklab, unpackRgb } from '../colour';
import { type ArtPalette, MAX_PALETTE_COLOURS } from './types';

/** Pixels from this alpha up count as opaque when colours are taken from a picture. */
export const OPAQUE_ALPHA = 128;

/** Above this many pixels a picture is read on an even grid of about this many. */
const SAMPLE_PIXELS = 512 * 512;

const HEX = /^#[0-9a-f]{6}$/;

/** `rgb` as `#rrggbb`, lower case. */
export function hexOfRgb(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of `#rrggbb` (either case), or `undefined` when it is not one. */
export function rgbOfHex(hex: string): Rgb | undefined {
  const value = hex.toLowerCase();
  if (!HEX.test(value)) return undefined;
  return [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ];
}

/** Whether `value` is a `#rrggbb` colour (lower case, as the style file keeps them). */
export function isPaletteColour(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

interface Shade {
  readonly key: number;
  readonly rgb: Rgb;
  readonly lab: Oklab;
  readonly count: number;
}

const byLightness = (a: Shade, b: Shade): number => a.lab[0] - b.lab[0] || a.key - b.key;

/**
 * `colours` as a palette: valid colours only, lower case, each once, darkest first (by OKLab
 * lightness, then by value), at most eight (the darkest and lightest kept, the rest evenly).
 */
export function normalisePalette(colours: readonly string[]): ArtPalette {
  const shades = new Map<number, Shade>();
  for (const colour of colours) {
    const rgb = rgbOfHex(colour);
    if (rgb === undefined) continue;
    const key = packRgb(rgb);
    if (!shades.has(key)) shades.set(key, { key, rgb, lab: rgbToOklab(rgb), count: 1 });
  }
  const sorted = [...shades.values()].sort(byLightness);
  const kept =
    sorted.length <= MAX_PALETTE_COLOURS
      ? sorted
      : Array.from(
          { length: MAX_PALETTE_COLOURS },
          (_, index) =>
            sorted[Math.round((index * (sorted.length - 1)) / (MAX_PALETTE_COLOURS - 1))] as Shade,
        );
  return Object.freeze(kept.map((shade) => hexOfRgb(shade.rgb)));
}

/**
 * The distinct colours of a picture's pixels with alpha `alphaFrom` or more, with their pixel
 * counts; with `sample`, a large picture is read on an even grid.
 */
function opaqueShades(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  alphaFrom: number,
  sample: boolean,
): Shade[] {
  const pixels = width * height;
  const step = sample && pixels > SAMPLE_PIXELS ? Math.ceil(Math.sqrt(pixels / SAMPLE_PIXELS)) : 1;
  const counts = new Map<number, number>();
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if ((rgba[i + 3] ?? 0) < alphaFrom) continue;
      const key = ((rgba[i] ?? 0) << 16) | ((rgba[i + 1] ?? 0) << 8) | (rgba[i + 2] ?? 0);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([key, count]) => {
      const rgb = unpackRgb(key);
      return { key, rgb, lab: rgbToOklab(rgb), count };
    });
}

/** The widest of a box's three OKLab axes and how wide it is. */
function widestAxis(box: readonly Shade[]): { axis: 0 | 1 | 2; range: number } {
  let best: { axis: 0 | 1 | 2; range: number } = { axis: 0, range: -1 };
  for (const axis of [0, 1, 2] as const) {
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    for (const shade of box) {
      lo = Math.min(lo, shade.lab[axis]);
      hi = Math.max(hi, shade.lab[axis]);
    }
    if (hi - lo > best.range) best = { axis, range: hi - lo };
  }
  return best;
}

/** A box cut at its weighted median along its widest axis; both halves keep a shade. */
function cut(box: readonly Shade[], axis: 0 | 1 | 2): [Shade[], Shade[]] {
  const sorted = [...box].sort((a, b) => a.lab[axis] - b.lab[axis] || a.key - b.key);
  const total = sorted.reduce((sum, shade) => sum + shade.count, 0);
  let running = 0;
  let at = 1;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    running += (sorted[i] as Shade).count;
    at = i + 1;
    if (running * 2 >= total) break;
  }
  return [sorted.slice(0, at), sorted.slice(at)];
}

/** The colour of a box: its one shade exactly, or the pixel-weighted mean in OKLab. */
function boxColour(box: readonly Shade[]): Rgb {
  if (box.length === 1) return (box[0] as Shade).rgb;
  let l = 0;
  let a = 0;
  let b = 0;
  let total = 0;
  for (const shade of box) {
    l += shade.lab[0] * shade.count;
    a += shade.lab[1] * shade.count;
    b += shade.lab[2] * shade.count;
    total += shade.count;
  }
  return oklabToRgb([l / total, a / total, b / total]);
}

/**
 * Up to `max` colours of a picture (ADR 0140 D6), darkest first: median cut in OKLab over its
 * opaque pixels (alpha {@link OPAQUE_ALPHA} or more), each box's colour the pixel-weighted mean
 * (or its one colour exactly). A picture with fewer distinct colours gives exactly those; one
 * with no opaque pixel gives none. A large picture is read on an even grid of about 262,144
 * pixels. The same pixels always give the same palette.
 */
export function paletteFromPicture(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  max: number = MAX_PALETTE_COLOURS,
): ArtPalette {
  const limit = Math.max(1, Math.trunc(max));
  const shades = opaqueShades(rgba, Math.trunc(width), Math.trunc(height), OPAQUE_ALPHA, true);
  if (shades.length === 0) return Object.freeze([]);
  const boxes: Shade[][] = [shades];
  while (boxes.length < limit) {
    let pick = -1;
    let pickAxis: 0 | 1 | 2 = 0;
    let widest = -1;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      const { axis, range } = widestAxis(box);
      if (range > widest) {
        widest = range;
        pick = index;
        pickAxis = axis;
      }
    });
    if (pick < 0) break;
    const [low, high] = cut(boxes[pick] as Shade[], pickAxis);
    boxes.splice(pick, 1, low, high);
  }
  const colours = new Map<number, Shade>();
  for (const box of boxes) {
    const rgb = boxColour(box);
    const key = packRgb(rgb);
    if (!colours.has(key)) colours.set(key, { key, rgb, lab: rgbToOklab(rgb), count: 1 });
  }
  return Object.freeze([...colours.values()].sort(byLightness).map((shade) => hexOfRgb(shade.rgb)));
}

/**
 * A drawing in `palette`'s colours (ADR 0140 D6): its distinct visible shades (alpha above 0)
 * ranked by OKLab lightness and mapped by rank onto the palette ranked the same way, so the
 * darkest shade takes the darkest colour and the lightest the lightest (a drawing of one shade
 * takes the palette's middle colour). Every alpha byte is kept exactly and fully clear pixels
 * are left as they are. A new array; `rgba` is not changed. An empty palette changes nothing.
 */
export function applyPalette(rgba: ArrayLike<number>, palette: ArtPalette): Uint8Array {
  const out = Uint8Array.from(rgba as ArrayLike<number>);
  const colours = normalisePalette(palette).map((hex) => rgbOfHex(hex) as Rgb);
  if (colours.length === 0) return out;
  const pixels = Math.floor(out.length / 4);
  const shades = opaqueShades(out, pixels, 1, 1, false).sort(byLightness);
  if (shades.length === 0) return out;
  const last = colours.length - 1;
  const mapped = new Map<number, Rgb>();
  shades.forEach((shade, rank) => {
    const index =
      shades.length === 1 ? Math.round(last / 2) : Math.round((rank * last) / (shades.length - 1));
    mapped.set(shade.key, colours[index] as Rgb);
  });
  for (let i = 0; i < pixels; i += 1) {
    const at = i * 4;
    if ((out[at + 3] ?? 0) === 0) continue;
    const key = ((out[at] ?? 0) << 16) | ((out[at + 1] ?? 0) << 8) | (out[at + 2] ?? 0);
    const colour = mapped.get(key);
    if (colour === undefined) continue;
    out[at] = colour[0];
    out[at + 1] = colour[1];
    out[at + 2] = colour[2];
  }
  return out;
}
