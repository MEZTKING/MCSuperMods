/**
 * The structure Studios (plan D7), discovered by `studio-registry.ts`: the Structure Studio
 * for `minecraft:structure_template`, the Template Pool Studio for
 * `minecraft:worldgen/template_pool` and the Building Studio for `msm:building` (ADR 0145; B1128,
 * a lazy chunk of its own).
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';
import { STRUCTURE_TEMPLATE_KIND, TEMPLATE_POOL_KIND } from './connections';
import { StructureStudio } from './StructureStudio';
import { TemplatePoolStudio } from './TemplatePoolStudio';

const BuildingStudio = lazy(() => import('./BuildingStudio'));

/** The Building Studio behind its loading line. */
function LazyBuildingStudio(props: StudioProps) {
  return (
    <Suspense fallback={null}>
      <BuildingStudio {...props} />
    </Suspense>
  );
}

/** The Studios of this area, in priority order. */
export const studios: StudioEntry[] = [
  { id: 'msm.structure-template', kindId: STRUCTURE_TEMPLATE_KIND, component: StructureStudio },
  { id: 'msm.template-pool', kindId: TEMPLATE_POOL_KIND, component: TemplatePoolStudio },
  { id: 'msm.building', kindId: 'msm:building', component: LazyBuildingStudio },
];
