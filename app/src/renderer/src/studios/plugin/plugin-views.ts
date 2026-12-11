/**
 * The plugins' coded screens (ADR 0137 D2 `views`, D3; B852): what the places that show them
 * share once the plugins run. Imported only from chunks loaded after the first paint; the first
 * paint holds only the checked views (`plugin-studio-host.ts`) and the app's slot (`view-app.ts`).
 *
 * - **Services** ({@link PluginViewServices}): how a view reaches its plugin (a channel per view,
 *   kept for the whole run so a view follows its plugin through a reload), the request context,
 *   whether a plugin may read the whole mod. `connect-views.ts` sets them.
 * - **The open dialog and the chosen panel** (`view-data.ts` opens them).
 *
 * Free of React (its hook is in `use-plugin-views.ts`), so the chunks of `connect-views.ts` and
 * `view-data.ts` do not reach React and split its chunk.
 *
 * @packageDocumentation
 */

import type { CallContextData } from '@msm/plugin-api';
import type { ViewChannel } from '../../plugins/views/channel';
import type { PluginViewEntry } from './plugin-studio-host';

/** How the host reaches the plugins' views (set by `connect-views.ts`). */
export interface PluginViewServices {
  /** The channel of one view, the same object for the whole run. */
  channel(pluginId: string, viewId: string): ViewChannel;
  /**
   * The request context with the open thing (`openElementKind` when another thing shares its
   * id, ADR 0156 D7); `null` when no mod is open.
   */
  context(openElementId?: string, openElementKind?: string): CallContextData | null;
  /** Whether the user let the plugin read the whole mod (`project:read`). */
  mayReadProject(pluginId: string): boolean;
  /** The mod as it is now: a new value renders the views that may read it again. */
  projectRevision(): unknown;
  /** Tells `listener` when the mod or the plugins' permissions changed; returns the undo. */
  subscribe(listener: () => void): () => void;
  /** The checked views now. */
  views(): readonly PluginViewEntry[];
  /** Shows the right dock's Plugins tab. */
  showPanels(): void;
}

/** A panel by plugin and view. */
export interface PluginPanelChoice {
  pluginId: string;
  viewId: string;
}

/** What the places that show views read. */
export interface PluginViewsState {
  readonly services: PluginViewServices | null;
  /** The plugin dialog open now. */
  readonly dialog: PluginViewEntry | null;
  /** The panel chosen in the right dock (the first panel when `null`). */
  readonly panel: PluginPanelChoice | null;
}

let state: PluginViewsState = Object.freeze({ services: null, dialog: null, panel: null });
const listeners = new Set<() => void>();

/** Changes the state and tells the listeners. */
export function setPluginViewsState(patch: Partial<PluginViewsState>): void {
  state = Object.freeze({ ...state, ...patch });
  for (const listener of [...listeners]) listener();
}

/** The state now. */
export function pluginViewsState(): PluginViewsState {
  return state;
}

/** Calls `listener` when the state changes; returns the undo. */
export function subscribePluginViews(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Closes the plugin dialog. */
export function closePluginDialog(): void {
  if (state.dialog !== null) setPluginViewsState({ dialog: null });
}
