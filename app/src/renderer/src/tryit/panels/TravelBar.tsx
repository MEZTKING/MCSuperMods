/**
 * The portal travel bar and **Back** (ADR 0147 D9). B1160's scaffold: `TryItView` mounts it;
 * B1169 fills it. The stub shows nothing.
 */
import type { TryItArea } from '../session-source';

/** Props of {@link TravelBar}. */
export interface TravelBarProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** Shows nothing until B1169. */
export function TravelBar(_props: TravelBarProps): null {
  return null;
}
