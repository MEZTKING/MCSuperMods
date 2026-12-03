/**
 * Studios from the plugins (ADR 0137 D2 `studioLayouts`, B850, and `views`, B852), discovered by
 * `studios/studio-registry.ts`: one entry that edits every element of a plugin's own kind with a
 * layout or a coded Studio (`plugin-studio-host.ts`), drawn by `LayoutStudio` from a chunk of its
 * own (a coded Studio wins, `ViewStudio`). A plugin cannot replace a built-in kind's Studio: only
 * its own kinds' layouts and coded Studios are kept, and the area Studios before this one are
 * tried first.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';
import { layoutEntryFor, pluginStudioData, viewStudioFor } from './plugin-studio-host';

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

/** The Studio of the plugin kinds with a layout or a coded Studio. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.plugin-layout',
    matches: (element) => {
      const data = pluginStudioData();
      return (
        layoutEntryFor(data, element.kind) !== undefined ||
        viewStudioFor(data, element.kind) !== undefined
      );
    },
    component: LazyLayoutStudio,
  },
];
