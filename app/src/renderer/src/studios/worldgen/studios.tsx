/**
 * The worldgen Studios (plan D7, B80), discovered by `studios/studio-registry.ts`: the Biome
 * Studio, the Placed Feature Studio, the Tree Feature Studio (ADR 0068 D5) for configured
 * features of type `minecraft:tree` and the Dimension Type Studio (ADR 0100 D1), each loaded with
 * `React.lazy` inside a `Suspense` fallback so its code is a chunk of its own. Other configured
 * features stay on the schema form.
 *
 * Each has a `common` list (ADR 0148 D1, B1193): its On the map section (See it on the map and
 * Walk in it) and the sections a first-timer sets; the others show their title, their why and a
 * More options holding the rest.
 *
 * @packageDocumentation
 */

import { type ComponentType, lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';
import { DIMENSION_TYPE_KIND } from './dimension-type-model';
import { FEATURE_KIND, isTreeFeature } from './tree-model';
import { BIOME_KIND, PLACED_FEATURE_KIND } from './worldgen-model';

/**
 * A Studio of this area as a chunk of its own behind its loading line (B1193: the Biome, Placed
 * Feature and Tree Feature Studios too, as the Dimension Type Studio since ADR 0100, so their
 * plain parts stay out of the first paint).
 */
function lazyStudio(
  load: () => Promise<{ default: ComponentType<StudioProps> }>,
  name: string,
  testId: string,
): ComponentType<StudioProps> {
  const Studio = lazy(load);
  return function LazyStudio(props: StudioProps) {
    return (
      <Suspense
        fallback={
          <p className="text-muted text-xs" data-testid={testId}>
            Loading the {name}…
          </p>
        }
      >
        <Studio {...props} />
      </Suspense>
    );
  };
}

const LazyBiomeStudio = lazyStudio(
  () => import('./BiomeStudio').then((module) => ({ default: module.BiomeStudio })),
  'Biome Studio',
  'biome-studio-loading',
);
const LazyPlacedFeatureStudio = lazyStudio(
  () => import('./PlacedFeatureStudio').then((module) => ({ default: module.PlacedFeatureStudio })),
  'Placed Feature Studio',
  'placed-feature-studio-loading',
);
const LazyTreeFeatureStudio = lazyStudio(
  () => import('./TreeFeatureStudio').then((module) => ({ default: module.TreeFeatureStudio })),
  'Tree Feature Studio',
  'tree-feature-studio-loading',
);
/** The Dimension Type Studio (ADR 0100 D1). */
const LazyDimensionTypeStudio = lazyStudio(
  () => import('./DimensionTypeStudio'),
  'Dimension Type Studio',
  'dimension-type-studio-loading',
);

/*
 * The common lists name the sections' test ids written out (the On the map sections are
 * `biome-map`, `placed-feature-map`, `tree-map` and `dimension-map` in the Studios), so these
 * lists do not load the Studios' chunks.
 */

/** The Biome Studio's sections in the main area; the carvers are in their More options. */
export const BIOME_COMMON_SECTIONS: readonly string[] = [
  'biome-map',
  'biome-climate',
  'biome-colours',
  'biome-features',
  'biome-spawns',
];

/** The Placed Feature Studio's sections in the main area. */
export const PLACED_FEATURE_COMMON_SECTIONS: readonly string[] = [
  'placed-feature-map',
  'placed-feature-feature-section',
  'placed-feature-modifiers',
  'placed-feature-used-in',
];

/** The Tree Feature Studio's sections in the main area; the decorators are in their More options. */
export const TREE_COMMON_SECTIONS: readonly string[] = [
  'tree-map',
  'tree-trunk-section',
  'tree-leaves-section',
  'tree-below-section',
];

/** The Dimension Type Studio's sections in the main area; Spawning is in its More options. */
export const DIMENSION_TYPE_COMMON_SECTIONS: readonly string[] = [
  'dimension-map',
  'dimension-sky',
  'dimension-light',
  'dimension-time',
  'dimension-rules',
  'dimension-height',
];

export const studios: StudioEntry[] = [
  {
    id: 'msm.worldgen.biome',
    kindId: BIOME_KIND,
    component: LazyBiomeStudio,
    common: BIOME_COMMON_SECTIONS,
  },
  {
    id: 'msm.worldgen.placed-feature',
    kindId: PLACED_FEATURE_KIND,
    component: LazyPlacedFeatureStudio,
    common: PLACED_FEATURE_COMMON_SECTIONS,
  },
  {
    id: 'msm.worldgen.tree-feature',
    kindId: FEATURE_KIND,
    matches: (element) => isTreeFeature(element.data),
    component: LazyTreeFeatureStudio,
    common: TREE_COMMON_SECTIONS,
  },
  {
    id: 'msm.worldgen.dimension-type',
    kindId: DIMENSION_TYPE_KIND,
    component: LazyDimensionTypeStudio,
    common: DIMENSION_TYPE_COMMON_SECTIONS,
  },
];
