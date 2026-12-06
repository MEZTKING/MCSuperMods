/**
 * The World designer's Studio entry (ADR 0139 D7; B926), discovered by
 * `studios/studio-registry.ts`: the screen edits `msm:world_design` and is loaded with
 * `React.lazy` as a chunk of its own, so the first paint does not grow. Nothing heavy is
 * imported here.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';

/** The World designer, a chunk of its own. */
const WorldDesigner = lazy(() => import('./WorldDesigner'));

/** The World designer behind its loading fallback. */
function LazyWorldDesigner(props: StudioProps) {
  return (
    <Suspense
      fallback={
        <p className="text-muted text-sm" data-testid="world-designer-loading">
          Loading the World designer…
        </p>
      }
    >
      <WorldDesigner {...props} />
    </Suspense>
  );
}

/** The world design kind (`@msm/plugin-worldgen`, ADR 0139 D1). */
const WORLD_DESIGN_KIND = 'msm:world_design';

/** The World designer's Studio entry. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.world-designer',
    kindId: WORLD_DESIGN_KIND,
    component: LazyWorldDesigner,
    // A release saves the changed fields of the design as one undo step (`WorldDesigner.tsx`).
    coalesceKeys: ['world-designer'],
  },
];
