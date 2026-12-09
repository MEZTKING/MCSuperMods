/**
 * The nearest block to a colour within a chosen set (ADR 0145 D5, D7): the colour rule of Match
 * my picture applied to blocks, in CIELAB.
 */
import { rgbToLab } from './lab';
import { type BlockColourTable, blockColourIndex } from './table';

/** Which of a block's colours a match looks at. */
export type MatchFace =
  /** The mean of the distances to the side and to the top colour (a block seen from all round). */
  'both' | 'side' | 'top';

/** Finds the nearest block of a set, again and again. */
export interface BlockMatcher {
  /** The set's blocks that the table knows, sorted. */
  readonly blocks: readonly string[];
  /**
   * The nearest block to an sRGB colour, or `undefined` when the set is empty. Equally near
   * blocks give the first by name.
   */
  nearest(r: number, g: number, b: number): string | undefined;
  /** The same as a place in {@link blocks}, or -1. */
  nearestIndex(r: number, g: number, b: number): number;
  /** The distance from a colour to one of {@link blocks}, by its place. */
  distance(r: number, g: number, b: number, index: number): number;
}

/**
 * Makes a matcher over a set of blocks.
 *
 * @param table - The block colour table.
 * @param within - The blocks to choose from; every block of the table when left out. A block
 *   the table lacks is not in the set.
 * @param face - Which colours count; `both` by default.
 */
export function createBlockMatcher(
  table: BlockColourTable,
  within?: Iterable<string>,
  face: MatchFace = 'both',
): BlockMatcher {
  const places =
    within === undefined
      ? table.blocks.map((_, index) => index)
      : [...new Set(within)]
          .map((block) => blockColourIndex(table, block))
          .filter((index) => index >= 0)
          .sort((a, b) => a - b);
  const blocks = places.map((index) => table.blocks[index] as string);
  const side = new Float64Array(places.length * 3);
  const top = new Float64Array(places.length * 3);
  places.forEach((index, at) => {
    const s = index * 3;
    side.set(
      rgbToLab(table.side[s] as number, table.side[s + 1] as number, table.side[s + 2] as number),
      at * 3,
    );
    top.set(
      rgbToLab(table.top[s] as number, table.top[s + 1] as number, table.top[s + 2] as number),
      at * 3,
    );
  });
  const far = (lab: readonly number[], colours: Float64Array, at: number): number =>
    Math.hypot(
      (lab[0] as number) - (colours[at] as number),
      (lab[1] as number) - (colours[at + 1] as number),
      (lab[2] as number) - (colours[at + 2] as number),
    );
  const distanceTo = (lab: readonly number[], index: number): number => {
    const at = index * 3;
    if (face === 'side') return far(lab, side, at);
    if (face === 'top') return far(lab, top, at);
    return (far(lab, side, at) + far(lab, top, at)) / 2;
  };
  const cache = new Map<number, number>();
  const nearestIndex = (r: number, g: number, b: number): number => {
    const key = ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
    const known = cache.get(key);
    if (known !== undefined) return known;
    const lab = rgbToLab(r & 255, g & 255, b & 255);
    let best = -1;
    let least = Infinity;
    for (let index = 0; index < blocks.length; index += 1) {
      const distance = distanceTo(lab, index);
      if (distance < least) {
        least = distance;
        best = index;
      }
    }
    cache.set(key, best);
    return best;
  };
  return {
    blocks,
    nearestIndex,
    nearest: (r, g, b) => blocks[nearestIndex(r, g, b)],
    distance: (r, g, b, index) => distanceTo(rgbToLab(r & 255, g & 255, b & 255), index),
  };
}

/**
 * The nearest block to a colour, once.
 *
 * @param table - The block colour table.
 * @param rgb - The colour as sRGB bytes.
 * @param within - The blocks to choose from; every block of the table when left out.
 * @param face - Which colours count; `both` by default.
 */
export function nearestBlock(
  table: BlockColourTable,
  rgb: readonly [number, number, number],
  within?: Iterable<string>,
  face: MatchFace = 'both',
): string | undefined {
  return createBlockMatcher(table, within, face).nearest(rgb[0], rgb[1], rgb[2]);
}
