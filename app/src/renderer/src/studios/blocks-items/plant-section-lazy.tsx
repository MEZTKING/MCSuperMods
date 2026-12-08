/**
 * The Block Studio's plant sections (`PlantSection.tsx`, B272, B452, B516) as a chunk of their
 * own (B1077, ADR 0138 D18): about 32 kB that only a plant block shows, out of the first-paint
 * chunk. Unlike `React.lazy`, the section renders at once when its module is already loaded
 * (it is never behind a Suspense boundary), so a plant block opened a second time shows no
 * loading line; the first time, the line "Loading the plant section…" stands in for a moment.
 * Component tests load the module in `beforeAll` with {@link loadPlantSection}.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import { type BlockTypeName, blockTypeOfData } from './block-type-model';
import type { PlantSectionProps } from './PlantSection';

/** The module `PlantSection.tsx`. */
type PlantModule = typeof import('./PlantSection');

/**
 * The block types `PlantSection` shows a section for; for every other type it renders nothing,
 * so its chunk is not loaded (`test/components/studios/blocks-items/plant-section-lazy.test.tsx`
 * checks this list against `PlantSection` for every block type).
 */
export const PLANT_SECTION_TYPES: ReadonlySet<BlockTypeName> = new Set<BlockTypeName>([
  'crop',
  'sapling',
  'leaves',
  'cake',
  'berry_bush',
  'tall_plant',
  'potted_plant',
  'vine',
  'stem',
  'cocoa',
  'growing_plant',
  'column_plant',
  'multiface',
  'dripleaf',
  'flower_pot',
]);

let loaded: PlantModule | null = null;
let loading: Promise<PlantModule> | null = null;

/** Loads `PlantSection.tsx` once (a failed load is tried again on the next call). */
export function loadPlantSection(): Promise<PlantModule> {
  loading ??= import('./PlantSection').then(
    (module) => {
      loaded = module;
      return module;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/** The plant section of the element's type, loaded on first use; nothing for other types. */
export function LazyPlantSection(props: PlantSectionProps) {
  const type = blockTypeOfData(props.element.data);
  const wanted = type !== undefined && PLANT_SECTION_TYPES.has(type);
  const [module, setModule] = useState<PlantModule | null>(loaded);
  useEffect(() => {
    if (!wanted || module !== null) return;
    let live = true;
    loadPlantSection().then(
      (next) => {
        if (live) setModule(next);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [wanted, module]);
  if (!wanted) return null;
  if (module === null) {
    return (
      <p className="text-muted text-xs" data-testid="block-plant-loading">
        Loading the plant section…
      </p>
    );
  }
  return <module.PlantSection {...props} />;
}
