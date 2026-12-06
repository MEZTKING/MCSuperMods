/**
 * The top and side coherence check of the picture quality checks (ADR 0140 D10): whether a
 * block's top and side read as one block, by the OKLab distance between their mean colours and
 * the overlap of their lightness histograms. Pure.
 *
 * @packageDocumentation
 */

import { type LabPicture, type QualityImage, toLab } from './colours';

/** Lightness histogram bins over OKLab L 0 to 1. */
export const COHERENCE_BINS = 20;

/** What {@link coherenceCheck} measures. */
export interface CoherenceMeasure {
  /** OKLab distance between the two faces' mean colours (0 the same; about 0.02 just visible). */
  readonly meanDistance: number;
  /** Shared share of the two lightness histograms: 1 the same spread of values, 0 none shared. */
  readonly overlap: number;
}

function meanLab(picture: LabPicture): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  if (picture.opaqueCount === 0) return sum;
  const pixels = picture.width * picture.height;
  for (let i = 0; i < pixels; i += 1) {
    if (picture.opaque[i] === 0) continue;
    sum[0] += picture.lab[i * 3] ?? 0;
    sum[1] += picture.lab[i * 3 + 1] ?? 0;
    sum[2] += picture.lab[i * 3 + 2] ?? 0;
  }
  return [sum[0] / picture.opaqueCount, sum[1] / picture.opaqueCount, sum[2] / picture.opaqueCount];
}

function histogram(picture: LabPicture): Float64Array {
  const bins = new Float64Array(COHERENCE_BINS);
  if (picture.opaqueCount === 0) return bins;
  const pixels = picture.width * picture.height;
  for (let i = 0; i < pixels; i += 1) {
    if (picture.opaque[i] === 0) continue;
    const l = Math.max(0, Math.min(1, picture.lab[i * 3] ?? 0));
    const bin = Math.min(COHERENCE_BINS - 1, Math.floor(l * COHERENCE_BINS));
    bins[bin] = (bins[bin] ?? 0) + 1 / picture.opaqueCount;
  }
  return bins;
}

/** How well `top` and `side` belong to one block. */
export function coherenceCheck(top: QualityImage, side: QualityImage): CoherenceMeasure {
  const a = toLab(top);
  const b = toLab(side);
  const ma = meanLab(a);
  const mb = meanLab(b);
  const ha = histogram(a);
  const hb = histogram(b);
  let overlap = 0;
  for (let i = 0; i < COHERENCE_BINS; i += 1) overlap += Math.min(ha[i] ?? 0, hb[i] ?? 0);
  return {
    meanDistance: Math.hypot(ma[0] - mb[0], ma[1] - mb[1], ma[2] - mb[2]),
    overlap: Math.min(1, overlap),
  };
}
