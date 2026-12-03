/**
 * Studios from the plugins' data (ADR 0137 D2 `studioLayouts`, B850), discovered by
 * `studios/studio-registry.ts`: one entry that edits every element of a plugin's own kind with a
 * layout (`plugin-studio-host.ts`), drawn by `LayoutStudio` from a chunk of its own. A plugin
 * cannot replace a built-in kind's Studio: only its own kinds' layouts are kept, and the area
 * Studios before this one are tried first.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';
import { layoutEntryFor, pluginStudioData } from './plugin-studio-host';

const LayoutStudio = lazy(() => import('./LayoutStudio'));

/** The layout Studio behind its loading line. */
function LazyLayoutStudio(props: StudioProps) {
  return (
    <Suspense
      fallback={
        <p className="text-muted text-sm" data-testid="plugin-layout-studio-loading">
          Loading the Studio…
        </p>
      }
    >
      <LayoutStudio {...props} />
    </Suspense>
  );
}

/** The Studio of the plugin kinds with a layout. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.plugin-layout',
    matches: (element) => layoutEntryFor(pluginStudioData(), element.kind) !== undefined,
    component: LazyLayoutStudio,
  },
];
