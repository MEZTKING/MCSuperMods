/**
 * The structure Studios (plan D7), discovered by `studio-registry.ts`: the Structure Studio
 * for `minecraft:structure_template`, the Template Pool Studio for
 * `minecraft:worldgen/template_pool` and the Building Studio for `msm:building` (ADR 0145; B1128,
 * a lazy chunk of its own).
 *
 * The Structure and Template Pool Studios have a `common` list (ADR 0148 D1, B1197): their live
 * views (Chests and containers, Command blocks, Redstone in this building, the processor view's
 * link; See it assembled with Assemble from here) are in the main area, and their other sections
 * show their title, their why and a More options holding the rest. The 3D view is the preview
 * dock beside them. The Building Studio is plain already (ADR 0145).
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

/**
 * The Structure Studio's parts in the main area (their test ids): Chests and containers, Command
 * blocks, Redstone in this building and Try a processor list on it. What it is made of and
 * Jigsaw blocks are in their More options.
 */
export const STRUCTURE_COMMON_SECTIONS: readonly string[] = [
  'structure-containers',
  'structure-command-blocks',
  'structure-redstone',
  'structure-processors',
];

/**
 * The Template Pool Studio's parts in the main area: See it assembled (Assemble from here). When
 * nothing fits, Pieces, Connections and Used by are in their More options.
 */
export const POOL_COMMON_SECTIONS: readonly string[] = ['pool-assembled'];

/** The Studios of this area, in priority order. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.structure-template',
    kindId: STRUCTURE_TEMPLATE_KIND,
    component: StructureStudio,
    common: STRUCTURE_COMMON_SECTIONS,
  },
  {
    id: 'msm.template-pool',
    kindId: TEMPLATE_POOL_KIND,
    component: TemplatePoolStudio,
    common: POOL_COMMON_SECTIONS,
  },
  { id: 'msm.building', kindId: 'msm:building', component: LazyBuildingStudio },
];
