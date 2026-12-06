/**
 * The seam score of the picture quality checks (ADR 0140 D10): how much a tile's wrapped edges
 * differ (the last column against the first, the last row against the first) against how much
 * neighbouring pixels differ inside it. 1.0 tiles seamlessly; towards 0 the repeat shows a hard
 * line. Pure.
 *
 * @packageDocumentation
 */

import { type LabPicture, labDistance, type QualityImage, toLab } from './colours';

/** Added to both sides of the ratio so that flat pictures score 1 and tiny noise does not count. */
const SEAM_EPSILON = 0.002;

/** What {@link seamCheck} measures. */
export interface SeamMeasure {
  /** The worse of the two directions: 1 is seamless, lower shows a seam. */
  readonly score: number;
  /** Left and right edges against the inside's horizontal neighbours. */
  readonly horizontal: number;
  /** Top and bottom edges against the inside's vertical neighbours. */
  readonly vertical: number;
}

interface PairMeans {
  readonly edge: number;
  readonly inside: number;
}

function means(picture: LabPicture, horizontal: boolean): PairMeans {
  const { width, height, opaque } = picture;
  let edge = 0;
  let edgePairs = 0;
  let inside = 0;
  let insidePairs = 0;
  const along = horizontal ? width : height;
  const across = horizontal ? height : width;
  for (let k = 0; k < across; k += 1) {
    for (let t = 0; t < along; t += 1) {
      const next = (t + 1) % along;
      const i = horizontal ? k * width + t : t * width + k;
      const j = horizontal ? k * width + next : next * width + k;
      if (opaque[i] === 0 || opaque[j] === 0) continue;
      const d = labDistance(picture, i, j);
      if (next === 0) {
        edge += d;
        edgePairs += 1;
      } else {
        inside += d;
        insidePairs += 1;
      }
    }
  }
  return {
    edge: edgePairs === 0 ? 0 : edge / edgePairs,
    inside: insidePairs === 0 ? 0 : inside / insidePairs,
  };
}

const ratio = ({ edge, inside }: PairMeans): number =>
  Math.min(1, (inside + SEAM_EPSILON) / (edge + SEAM_EPSILON));

/** How seamlessly `image` repeats side by side and top to bottom. */
export function seamCheck(image: QualityImage): SeamMeasure {
  const picture = toLab(image);
  const horizontal = ratio(means(picture, true));
  const vertical = ratio(means(picture, false));
  return { score: Math.min(horizontal, vertical), horizontal, vertical };
}
