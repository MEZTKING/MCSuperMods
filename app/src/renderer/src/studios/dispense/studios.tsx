/**
 * The dispense behaviour Studio (ADR 0149 D4; B1212), discovered by `studios/studio-registry.ts`:
 * for `minecraft:dispense_behavior`, loaded with `React.lazy` as a chunk of its own. Its main area
 * is what the dispenser does and the items that use it; the id and the raw list are the shared
 * Name, Where it goes and Every setting.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';

/** The Studio, a chunk of its own. */
const DispenseStudio = lazy(() => import('./DispenseStudio'));

/** The Studio behind its loading fallback. */
function LazyDispenseStudio(props: StudioProps) {
  return (
    <Suspense
      fallback={
        <p className="text-muted text-sm" data-testid="dispense-studio-loading">
          Loading the Dispense behaviour Studio…
        </p>
      }
    >
      <DispenseStudio {...props} />
    </Suspense>
  );
}

/** The Studio's sections in the main area. */
export const DISPENSE_COMMON_SECTIONS: readonly string[] = ['dispense-steps', 'dispense-users'];

/** The dispense area's Studio entries. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.dispense.behaviour',
    kindId: 'minecraft:dispense_behavior',
    component: LazyDispenseStudio,
    common: DISPENSE_COMMON_SECTIONS,
  },
];
