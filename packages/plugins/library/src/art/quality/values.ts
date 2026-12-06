/**
 * The value range and ramp check of the picture quality checks (ADR 0140 D10): how many
 * lightness levels a picture uses, the largest gap between neighbouring levels and the spread
 * from darkest to lightest. A narrow spread looks flat; a large gap looks like a missing shade.
 * Pure.
 *
 * @packageDocumentation
 */

import { type QualityImage, toLab } from './colours';

/** Lightness levels closer than this (OKLab L) count as one level. */
export const VALUE_LEVEL_STEP = 0.01;

/** What {@link valueCheck} measures, lightness in OKLab L (0 black, 1 white). */
export interface ValueMeasure {
  /** Distinct lightness levels, each {@link VALUE_LEVEL_STEP} wide. */
  readonly levels: number;
  /** The largest gap between two neighbouring levels (0 with fewer than two). */
  readonly largestGap: number;
  /** Lightest minus darkest (0 for a flat or empty picture). */
  readonly spread: number;
  /** The darkest seen lightness (0 for an empty picture). */
  readonly darkest: number;
  /** The lightest seen lightness (0 for an empty picture). */
  readonly lightest: number;
}

/** The lightness levels of the seen pixels of `image`. */
export function valueCheck(image: QualityImage): ValueMeasure {
  const picture = toLab(image);
  const buckets = new Set<number>();
  const pixels = picture.width * picture.height;
  for (let i = 0; i < pixels; i += 1) {
    if (picture.opaque[i] === 0) continue;
    buckets.add(Math.round((picture.lab[i * 3] ?? 0) / VALUE_LEVEL_STEP));
  }
  if (buckets.size === 0) return { levels: 0, largestGap: 0, spread: 0, darkest: 0, lightest: 0 };
  const sorted = [...buckets].sort((a, b) => a - b);
  let largestGap = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    largestGap = Math.max(largestGap, (sorted[i] ?? 0) - (sorted[i - 1] ?? 0));
  }
  const darkest = (sorted[0] ?? 0) * VALUE_LEVEL_STEP;
  const lightest = (sorted[sorted.length - 1] ?? 0) * VALUE_LEVEL_STEP;
  return {
    levels: sorted.length,
    largestGap: largestGap * VALUE_LEVEL_STEP,
    spread: lightest - darkest,
    darkest,
    lightest,
  };
}
