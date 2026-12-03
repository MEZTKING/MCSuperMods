/**
 * B852: React's view of the plugin views' state. Kept apart from `plugin-views.ts` so the chunks
 * that only set the state (`connect-views.ts`, `view-data.ts`) do not reach React.
 *
 * @packageDocumentation
 */

import { useSyncExternalStore } from 'react';
import { type PluginViewsState, pluginViewsState, subscribePluginViews } from './plugin-views';

/** React's view of the state. */
export function usePluginViews(): PluginViewsState {
  return useSyncExternalStore(subscribePluginViews, pluginViewsState, pluginViewsState);
}
