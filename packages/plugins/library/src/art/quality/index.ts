/**
 * The picture quality checks of ADR 0140 D10, exported from the library's art index as
 * `minecraftArt.quality` for the report tool (`tools/art-quality/`) and the tests only; the app
 * does not import them (D13). Each is a pure function of the pixels: they measure, they do not
 * judge beauty (L5).
 *
 * @packageDocumentation
 */

import { type ColourMeasure, colourCheck, type QualityImage } from './colours';
import { type SeamMeasure, seamCheck } from './seam';
import { type SpeckleMeasure, speckleCheck } from './speckle';
import { type ValueMeasure, valueCheck } from './values';

export { COHERENCE_BINS, type CoherenceMeasure, coherenceCheck } from './coherence';
export {
  type ColourMeasure,
  colourCheck,
  type LabPicture,
  labDistance,
  type QualityImage,
  toLab,
} from './colours';
export { type SeamMeasure, seamCheck } from './seam';
export { SPECKLE_DISTANCE, type SpeckleMeasure, speckleCheck } from './speckle';
export { TINT_GREY_CHROMA, type TintMeasure, tintCheck } from './tint';
export { VALUE_LEVEL_STEP, type ValueMeasure, valueCheck } from './values';

/** The single-face checks of one picture together. */
export interface FaceMeasure {
  readonly colours: ColourMeasure;
  readonly values: ValueMeasure;
  readonly seam: SeamMeasure;
  readonly speckle: SpeckleMeasure;
}

/** Every single-face check of `image` (top and side coherence and tint are measured apart). */
export function measureFace(image: QualityImage): FaceMeasure {
  return {
    colours: colourCheck(image),
    values: valueCheck(image),
    seam: seamCheck(image),
    speckle: speckleCheck(image),
  };
}
