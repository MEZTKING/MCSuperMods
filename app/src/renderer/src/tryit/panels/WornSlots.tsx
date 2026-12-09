/**
 * The four armour slots and the off hand beside the hotbar (ADR 0147 D6). B1160's scaffold:
 * `TryItView` mounts it; B1166 fills it. The stub shows nothing.
 */
import type { TryItArea } from '../session-source';

/** Props of {@link WornSlots}. */
export interface WornSlotsProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** Shows nothing until B1166. */
export function WornSlots(_props: WornSlotsProps): null {
  return null;
}
