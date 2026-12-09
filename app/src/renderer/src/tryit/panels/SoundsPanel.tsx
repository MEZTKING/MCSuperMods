/**
 * The side panel's **Sounds** switch (ADR 0147 D8). B1160's scaffold: `TryItView` mounts it;
 * B1164 fills it. The stub shows nothing.
 */
import type { TryItArea } from '../session-source';

/** Props of {@link SoundsPanel}. */
export interface SoundsPanelProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** Shows nothing until B1164. */
export function SoundsPanel(_props: SoundsPanelProps): null {
  return null;
}
