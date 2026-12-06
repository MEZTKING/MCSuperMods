/**
 * The speckle check of the picture quality checks (ADR 0140 D10): the share of seen pixels
 * unlike all four neighbours beyond a colour distance, the salt-and-pepper noise that reads as
 * dirt at 16 by 16. Neighbours wrap, as a block face tiles. Pure.
 *
 * @packageDocumentation
 */

import { labDistanceSquared, type QualityImage, toLab } from './colours';

/** The default OKLab distance past which a neighbour counts as unlike. */
export const SPECKLE_DISTANCE = 0.08;

/** What {@link speckleCheck} measures. */
export interface SpeckleMeasure {
  /** Speckled pixels over the seen pixels that have a seen neighbour (0 to 1). */
  readonly share: number;
  /** Speckled pixels. */
  readonly pixels: number;
}

/**
 * How speckled `image` is: a seen pixel is a speckle when every seen neighbour of its four
 * (wrapping round the edges) is farther than `distance` from it.
 */
export function speckleCheck(image: QualityImage, distance = SPECKLE_DISTANCE): SpeckleMeasure {
  const picture = toLab(image);
  const { width, height, opaque } = picture;
  const limit = distance * distance;
  let counted = 0;
  let speckled = 0;
  const check = (i: number, j: number): number => {
    if (j === i || opaque[j] === 0) return 0;
    return labDistanceSquared(picture, i, j) > limit ? 2 : 1;
  };
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const up = ((y + height - 1) % height) * width;
    const down = ((y + 1) % height) * width;
    for (let x = 0; x < width; x += 1) {
      const i = row + x;
      if (opaque[i] === 0) continue;
      // Each mark is 0 (no neighbour seen), 1 (a like neighbour) or 2 (an unlike one).
      const right = check(i, row + ((x + 1) % width));
      const left = check(i, row + ((x + width - 1) % width));
      const below = check(i, down + x);
      const above = check(i, up + x);
      if (right + left + below + above === 0) continue;
      counted += 1;
      if (right !== 1 && left !== 1 && below !== 1 && above !== 1) speckled += 1;
    }
  }
  return { share: counted === 0 ? 0 : speckled / counted, pixels: speckled };
}
