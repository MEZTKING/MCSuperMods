/**
 * Saplings grow into trees in the view (ADR 0147 D12). B1160's scaffold: {@link treeGrowerFor}
 * gives the source its tree grower (`LocalWorldSource.setTreeGrower`); B1172 places the feature
 * through the terrain worker. Until then there is none, so Grow says a tree grows only in the
 * game, as today.
 */
import type { TreeGrower } from '@msm/sim';
import type { TryItArea } from './session-source';

/** The tree grower of an area; `undefined` until B1172. */
export function treeGrowerFor(_area: TryItArea): TreeGrower | undefined {
  return undefined;
}
