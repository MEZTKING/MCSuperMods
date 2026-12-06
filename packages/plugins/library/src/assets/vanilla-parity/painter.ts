/**
 * A small painter for the vanilla parity pictures (B459, ADR 0141 D6): the shapes and layouts
 * the game reads, filled with the placeholder palette's flat shades (`placeholderShade`: dark,
 * deep, the colour, light and shine). No hue-shifted ramps, no noise, no outline rules: these
 * are stand-ins until Blockloom draws such pictures. Everything here is MSM's own; output
 * depends only on the arguments.
 *
 * @packageDocumentation
 */

import { encodePng, placeholderShade, type Rgb } from '../png';

/** A ramp of shades, darkest first. */
export type Ramp = readonly Rgb[];

/**
 * A 16 by 16 silhouette, 16 rows of 16 characters: `.` clear, `M` the material, `0` to `5` the
 * material at a fixed shade of its six-shade ramp (0 darkest), `*` its shine, and any other
 * letter a part in its own colour.
 */
export type Silhouette = readonly string[];

/** An RGBA picture being painted. */
export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
  }

  /** Paints one pixel; outside the picture nothing happens. */
  set(x: number, y: number, rgb: Rgb, alpha = 255): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    this.data[i] = rgb[0];
    this.data[i + 1] = rgb[1];
    this.data[i + 2] = rgb[2];
    this.data[i + 3] = alpha;
  }

  /** The picture as a byte-stable PNG. */
  png(): Uint8Array {
    return encodePng(this.data, this.width, this.height);
  }
}

/**
 * `count` flat shades of `colour`, darkest first, with `colour` itself at `anchor`: the
 * placeholder palette's shades one step apart (the ends repeat when `count` is more than five).
 */
export function rampOf(colour: Rgb, count = 5, anchor = Math.floor((count - 1) / 2)): Ramp {
  return Array.from({ length: count }, (_, index) => placeholderShade(colour, index - anchor));
}

/** The shade at `index` of `ramp`, clamped. */
export function shade(ramp: Ramp, index: number): Rgb {
  return ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(index)))] as Rgb;
}

/** `from` moved towards `to` by `amount` (0 to 1), channel by channel. */
export function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((index) =>
    Math.round((from[index] ?? 0) + ((to[index] ?? 0) - (from[index] ?? 0)) * amount),
  ) as unknown as Rgb;
}

/** `colour` lighter (towards white, `amount` > 0) or darker (towards black, `amount` < 0). */
export function lighten(colour: Rgb, amount: number): Rgb {
  return amount >= 0
    ? mix(colour, [255, 255, 255], Math.min(1, amount * 2))
    : mix(colour, [0, 0, 0], Math.min(1, -amount * 2));
}

/**
 * A 16 by 16 item picture from a silhouette in flat shades: `M` in `material`, `0` to `5` at
 * that shade of its six-shade ramp, `*` its shine, every other letter in its colour in `parts`
 * (the material when it has none).
 */
export function spritePng(
  rows: Silhouette,
  material: Rgb,
  parts: Readonly<Record<string, Rgb>>,
): Uint8Array {
  const ramp = rampOf(material, 6, 3);
  const canvas = new Canvas(16, 16);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const ch = rows[y]?.[x] ?? '.';
      if (ch === '.') continue;
      if (ch === '*') canvas.set(x, y, shade(ramp, 5));
      else if (/[0-5]/.test(ch)) canvas.set(x, y, shade(ramp, Number(ch)));
      else canvas.set(x, y, ch === 'M' ? material : (parts[ch] ?? material));
    }
  }
  return canvas.png();
}
