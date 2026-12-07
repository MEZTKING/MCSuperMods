/**
 * What a drawn still needs beyond its first paint (ADR 0143 D8; B1053), loaded with the first
 * still (`drawn-still.ts` and `card-picture.ts` import it lazily):
 *
 * - **P4 Blocks as blocks**: {@link blockCube} draws a block face as a small cube, the top at full
 *   shade and the two sides at 80 and 64 %, every pixel one face pixel (no smoothing).
 * - **P2 and P3 Distinct**: {@link stillLikeness} and {@link stillsAlike} tell whether two stills
 *   are alike, and {@link markStillShown} and {@link alikeShownStill} keep what is shown, so a
 *   card does not show pictures another card already shows.
 *
 * Pure but for the record of what is shown.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import type { ArtLook } from '@msm/plugin-library';
import type { RgbaImage } from '../components/texture-editor/pixels';
import {
  composeStill,
  firstFrame,
  ownStill,
  STILL_PICTURES,
  type StillCodec,
  type StillSize,
  stillGap,
} from './drawn-still';
import type { FlowCard } from './flow-clips';

/** Whether a picture is a whole block face: square and every pixel opaque. */
export function isBlockFace(image: RgbaImage): boolean {
  if (image.width !== image.height || image.width === 0) return false;
  for (let at = 3; at < image.data.length; at += 4) if ((image.data[at] ?? 0) !== 255) return false;
  return true;
}

/** The shades of a cube's faces: the top, the left side, the right side. */
export const CUBE_SHADES = Object.freeze([1, 0.8, 0.64] as const);

/**
 * A cube drawn from one block face of `size` by `size` pixels, each face pixel `unit` pixels
 * across: the top as a diamond at full shade, the left and right sides at 80 and 64 %, the
 * slopes two pixels across for one down. The picture is `2 * size * unit` pixels square, clear
 * round the cube; every output pixel takes the colour of one face pixel.
 */
export function cubeOf(face: RgbaImage, unit: number): RgbaImage {
  const n = face.width;
  const edge = n * unit;
  const side = 2 * edge;
  const data = new Uint8ClampedArray(side * side * 4);
  const half = edge / 2;
  const put = (x: number, y: number, u: number, v: number, shade: number): void => {
    const tu = Math.min(n - 1, Math.max(0, Math.floor(u)));
    const tv = Math.min(n - 1, Math.max(0, Math.floor(v)));
    const from = (tv * n + tu) * 4;
    const to = (y * side + x) * 4;
    data[to] = Math.round((face.data[from] ?? 0) * shade);
    data[to + 1] = Math.round((face.data[from + 1] ?? 0) * shade);
    data[to + 2] = Math.round((face.data[from + 2] ?? 0) * shade);
    data[to + 3] = 255;
  };
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      // The top: a diamond from (edge, 0) through (2 edge, half), (edge, edge) and (0, half).
      const dx = (px - edge) / unit;
      const dy = (2 * py) / unit;
      const a = (dx + dy) / 2;
      const b = (dy - dx) / 2;
      if (a >= 0 && a < n && b >= 0 && b < n) {
        put(x, y, a, b, CUBE_SHADES[0]);
        continue;
      }
      // A side: its top edge runs from (0, half) down to (edge, edge), then up to (2 edge, half).
      const left = px < edge;
      const top = left ? half + px / 2 : edge - (px - edge) / 2;
      const v = (py - top) / unit;
      if (v >= 0 && v < n) {
        put(x, y, (left ? px : px - edge) / unit, v, CUBE_SHADES[left ? 1 : 2]);
      }
    }
  }
  return { width: side, height: side, data };
}

/** `composeStill`'s cube: a block face as a cube ({@link cubeOf}), else `null`. */
export function blockCube(face: RgbaImage, unit: number): RgbaImage | null {
  return isBlockFace(face) ? cubeOf(face, unit) : null;
}

/**
 * A still's likeness (P3): its colours in OKLab at a grid of {@link LIKENESS_COLUMNS} by
 * {@link LIKENESS_ROWS} points, enough to tell two stills apart by the share of points that
 * differ and their mean difference without keeping the still's pixels.
 */
export interface StillLikeness {
  readonly lab: Float32Array;
}

/** The likeness grid. */
export const LIKENESS_COLUMNS = 48;
export const LIKENESS_ROWS = 30;
/** P3's limits: a share of differing points and a mean OKLab difference. */
export const NEAR_SHARE = 0.25;
export const NEAR_MEAN = 0.08;
/** The OKLab distance from which two colours count as different (about one noticeable step). */
export const COLOUR_DIFFERS = 0.02;
/**
 * How much more eagerly the run-time check calls two stills alike than P3's test does: the grid
 * samples a still, so a pair just past the limits is treated as alike (a card then shows its
 * look, which is never alike to anything on its screen).
 */
const EAGER = 1.15;

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** sRGB (0 to 255 a channel) as OKLab. */
export function oklab(r: number, g: number, b: number): [number, number, number] {
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The likeness of a still. */
export function stillLikeness(image: RgbaImage): StillLikeness {
  const lab = new Float32Array(LIKENESS_COLUMNS * LIKENESS_ROWS * 3);
  let o = 0;
  for (let row = 0; row < LIKENESS_ROWS; row += 1) {
    const y = Math.floor(((row + 0.5) * image.height) / LIKENESS_ROWS);
    for (let column = 0; column < LIKENESS_COLUMNS; column += 1) {
      const x = Math.floor(((column + 0.5) * image.width) / LIKENESS_COLUMNS);
      const at = (y * image.width + x) * 4;
      lab.set(oklab(image.data[at] ?? 0, image.data[at + 1] ?? 0, image.data[at + 2] ?? 0), o);
      o += 3;
    }
  }
  return { lab };
}

/** Whether two stills are alike by P3 (with the run-time check's margin). */
export function stillsAlike(a: StillLikeness, b: StillLikeness): boolean {
  const points = a.lab.length / 3;
  let differing = 0;
  let total = 0;
  for (let o = 0; o < a.lab.length; o += 3) {
    const dl = (a.lab[o] ?? 0) - (b.lab[o] ?? 0);
    const da = (a.lab[o + 1] ?? 0) - (b.lab[o + 1] ?? 0);
    const db = (a.lab[o + 2] ?? 0) - (b.lab[o + 2] ?? 0);
    const d = Math.sqrt(dl * dl + da * da + db * db);
    total += d;
    if (d >= COLOUR_DIFFERS) differing += 1;
  }
  return differing / points < NEAR_SHARE * EAGER && total / points < NEAR_MEAN * EAGER;
}

/**
 * The example stills shown so far, by size, each with who shows it (`still:<example id>` for a
 * Showcase card's still, `card:<flow id>` for a gallery card): what a card's own pictures are
 * checked against before it shows them (`card-picture.ts`).
 */
const shown = new Map<string, Map<string, StillLikeness>>();

const sizeKey = (size: StillSize): string => `${size.width}x${size.height}`;

/** Records that `owner` shows a still of `size` with `likeness`. */
export function markStillShown(owner: string, size: StillSize, likeness: StillLikeness): void {
  const key = sizeKey(size);
  const at = shown.get(key) ?? new Map<string, StillLikeness>();
  at.set(owner, likeness);
  shown.set(key, at);
}

/** Who else shows a still of `size` alike to `likeness`, or `null`. */
export function alikeShownStill(
  owner: string,
  size: StillSize,
  likeness: StillLikeness,
): string | null {
  for (const [other, one] of shown.get(sizeKey(size)) ?? []) {
    if (other !== owner && stillsAlike(one, likeness)) return other;
  }
  return null;
}

/** Forgets what was shown (tests). */
export function clearShownStills(): void {
  shown.clear();
}

/**
 * The URL of the example's own still when the gallery card of `flowCard` may show it, else `null`
 * (it shows its look): not when its clip is a Showcase card's (Featured shows that still), nor
 * when the example has no pictures, nor when a card or Showcase card already shows one alike (P2,
 * P3). When it may, the still is recorded as shown (`card:<flow id>`).
 */
export async function flowExampleStill(
  flowCard: FlowCard,
  example: ExampleProject,
  target: Target,
  codec: StillCodec | undefined,
  size: StillSize,
): Promise<string | null> {
  if (flowCard.clip !== null && !flowCard.clip.id.startsWith('flow-')) return null;
  const own = await ownStill(example, target, codec, size);
  const owner = `card:${flowCard.flowId}`;
  if (own === null || alikeShownStill(owner, size, own.likeness) !== null) return null;
  markStillShown(owner, size, own.likeness);
  return own.url;
}

/** A drawn still's image and likeness: a leading block face as a cube when `block` (P4). */
export function composeDrawn(
  pictures: readonly RgbaImage[],
  size: StillSize,
  block: boolean,
): [RgbaImage, StillLikeness] {
  const image = (block ? composeCubed : composeStill)(pictures, size.width, size.height);
  return [image, stillLikeness(image)];
}

/**
 * {@link composeStill} with its first picture drawn as a cube when it is a block face (ADR 0143
 * D8 P4), at the largest whole unit that fits its share, on the face's own tint. Pure.
 */
export function composeCubed(
  pictures: readonly RgbaImage[],
  width: number,
  height: number,
): RgbaImage {
  const count = Math.min(pictures.length, STILL_PICTURES);
  const first = pictures[0];
  if (first === undefined) return composeStill(pictures, width, height);
  const lead = firstFrame(first);
  const gap = stillGap(width);
  const cell = Math.min(Math.floor((width - gap * (count + 1)) / count), height - gap * 2);
  const cube = blockCube(lead, Math.max(1, Math.floor(cell / (2 * lead.width))));
  return cube === null
    ? composeStill(pictures, width, height)
    : composeStill([cube, ...pictures.slice(1)], width, height, lead);
}

/** A look's still: a block face as a cube (P4), from the library's recipe table. */
export async function composeLook(
  look: ArtLook,
  image: RgbaImage,
  size: StillSize,
): Promise<RgbaImage> {
  const { artRecipeInfo } = await import('@msm/plugin-library');
  const compose = artRecipeInfo(look.recipe).kind === 'block' ? composeCubed : composeStill;
  return compose([image], size.width, size.height);
}
