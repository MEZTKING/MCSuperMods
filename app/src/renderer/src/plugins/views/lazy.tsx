/**
 * The view kit behind a lazy chunk (ADR 0137 D3; B851): the places that show a plugin's view
 * import {@link LazyViewHost} from here, so nothing of the kit is in the first paint.
 *
 * @packageDocumentation
 */

import { lazy, Suspense } from 'react';
import type { ViewHostProps } from './ViewHost';

const ViewHost = lazy(() => import('./ViewHost'));

export { registryViewChannel, type ViewChannel } from './channel';
/** {@link ViewHostProps} as the lazy host takes them. */
export type { ViewHostProps } from './ViewHost';

/** The view kit's host, loaded on first use. */
export function LazyViewHost(props: ViewHostProps) {
  return (
    <Suspense
      fallback={
        <p className="text-muted text-sm" data-testid="plugin-view-loading">
          Loading {props.view.title}…
        </p>
      }
    >
      <ViewHost {...props} />
    </Suspense>
  );
}
