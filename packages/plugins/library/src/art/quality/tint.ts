/**
 * The tint fidelity check of the picture quality checks (ADR 0140 D10): for a coloured look,
 * the hue drawn against the hue asked. The drawn hue is the chroma-weighted mean of the seen
 * pixels' OKLab hues, so grey pixels count for little. Pure.
 *
 * @packageDocumentation
 */

import type { Rgb } from '../../assets/png';
import { hueDelta, rgbToOklch } from '../colour';
import { type QualityImage, toLab } from './colours';

/** Below this mean chroma a picture is grey and has no hue to compare. */
export const TINT_GREY_CHROMA = 0.02;

/** What {@link tintCheck} measures. */
export interface TintMeasure {
  /** The hue asked, in degrees. */
  readonly askedHue: number;
  /** The drawn hue in degrees, or `undefined` when the picture is grey. */
  readonly drawnHue: number | undefined;
  /** The absolute turn from asked to drawn (0 to 180; 180 for a grey picture). */
  readonly hueError: number;
  /** The mean OKLab chroma of the seen pixels. */
  readonly chroma: number;
  /** 1 the hue asked, 0 the opposite hue or no hue at all. */
  readonly fidelity: number;
}

/** How close the hue of `image` is to `asked` (a colour, or a hue in degrees). */
export function tintCheck(image: QualityImage, asked: Rgb | number): TintMeasure {
  const askedHue = typeof asked === 'number' ? ((asked % 360) + 360) % 360 : rgbToOklch(asked)[2];
  const picture = toLab(image);
  let a = 0;
  let b = 0;
  let chroma = 0;
  const pixels = picture.width * picture.height;
  for (let i = 0; i < pixels; i += 1) {
    if (picture.opaque[i] === 0) continue;
    const pa = picture.lab[i * 3 + 1] ?? 0;
    const pb = picture.lab[i * 3 + 2] ?? 0;
    a += pa;
    b += pb;
    chroma += Math.hypot(pa, pb);
  }
  const meanChroma = picture.opaqueCount === 0 ? 0 : chroma / picture.opaqueCount;
  if (meanChroma < TINT_GREY_CHROMA || (a === 0 && b === 0)) {
    return { askedHue, drawnHue: undefined, hueError: 180, chroma: meanChroma, fidelity: 0 };
  }
  const drawnHue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const hueError = Math.abs(hueDelta(askedHue, drawnHue));
  return { askedHue, drawnHue, hueError, chroma: meanChroma, fidelity: 1 - hueError / 180 };
}
