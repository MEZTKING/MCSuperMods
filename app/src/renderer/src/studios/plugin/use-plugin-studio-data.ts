/**
 * B850: React's view of the plugin Studio data. Kept apart from `plugin-studio-host.ts` so that
 * file stays free of React and can be type-checked with the session code.
 */

import { useSyncExternalStore } from 'react';
import {
  type PluginStudioData,
  pluginStudioData,
  subscribePluginStudioData,
} from './plugin-studio-host';

/** The data, re-rendering when it changes. */
export function usePluginStudioData(): PluginStudioData {
  return useSyncExternalStore(subscribePluginStudioData, pluginStudioData, pluginStudioData);
}
