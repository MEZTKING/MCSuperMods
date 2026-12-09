/**
 * Portal travel in the view (ADR 0147 D9). B1160's scaffold: the view listens to the source's
 * `onTravel` through {@link followTravel} and makes the destination's land with
 * `TryItArea.requestGeneratedWindow` (B1169 fills it, with **Back** and the area kept to come
 * back to). Until then nothing travels, so nothing is done.
 */
import type { TravelRequest } from '@msm/sim';
import type { TryItArea } from './session-source';

/** Follows the area's portal travel; returns a function that stops it. */
export function followTravel(
  area: TryItArea,
  _changed: (travel: TravelRequest) => void = () => {},
): () => void {
  return area.source.onTravel(() => {});
}
