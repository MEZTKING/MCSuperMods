/**
 * The side panel's **Light** switch and its line "Light here: 12 from blocks, 15 from the sky"
 * (ADR 0147 D7). B1160's scaffold: `TryItView` mounts it; B1163 fills it. The stub shows nothing.
 */
import type { TryItArea } from '../session-source';

/** Props of {@link LightPanel}. */
export interface LightPanelProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** Shows nothing until B1163. */
export function LightPanel(_props: LightPanelProps): null {
  return null;
}
