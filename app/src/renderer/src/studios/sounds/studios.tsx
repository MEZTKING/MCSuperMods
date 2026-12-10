/**
 * The Sounds Studio (ADR 0150 D4; B1227), discovered by `studios/studio-registry.ts`: for
 * `minecraft:sounds`, loaded with `React.lazy` as a chunk of its own. Its main area is the change
 * of Minecraft's sounds (or the user's own sounds) and the search of Minecraft's; the whole file
 * is under the shared Every setting. Kept small: this file is in the window's first paint.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';

/** The Studio, a chunk of its own. */
const SoundsStudio = lazy(() => import('./SoundsStudio'));

/** The sounds area's Studio entries. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.sounds',
    kindId: 'minecraft:sounds',
    component: (props: StudioProps) => (
      <Suspense fallback={null}>
        <SoundsStudio {...props} />
      </Suspense>
    ),
    // The main area's sections.
    common: ['sounds-changes', 'sounds-find', 'sounds-own'],
    // An event the picker opens comes as a pointer to it; the Studio shows it itself.
    handlesFocus: true,
  },
];
