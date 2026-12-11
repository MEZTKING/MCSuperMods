/**
 * Connects the plugins' coded screens to the running plugins and the open mod (B852), from a
 * chunk of its own: `main.tsx` loads it after the plugins started.
 *
 * - The views and coded sections, by `view-data.ts`'s rules, follow the registry (kept with the
 *   Studio data of `plugin-studio-host.ts`).
 * - One channel per view for the whole run, so a Studio, a section, a panel or a dialog that
 *   shows a view keeps it through the plugin's stop and reload (the view loop follows the
 *   plugin's state and draws afresh once it runs again).
 * - The request context: the project's target, the open thing (the view's element, else the
 *   selected one), the language.
 * - Whether a plugin may read the whole mod, from main's record of what the user granted.
 * - A plugin dialog closes when the mod is closed or another one opened.
 *
 * @packageDocumentation
 */

import type { CallContextData, Target } from '@msm/plugin-api';
import type { PluginsPlatform } from '../../../../shared/platform';
import type { PluginRegistry } from '../../plugins/registry';
import { registryViewChannel, type ViewChannel } from '../../plugins/views/channel';
import type { PluginStudioData } from './plugin-studio-host';
import { closePluginDialog, type PluginViewServices, setPluginViewsState } from './plugin-views';
import { type PluginViewSource, pluginViewDataFrom } from './view-data';

/** What the services read of the session. */
export interface PluginViewSession {
  readonly snapshot: { readonly root: string | null; readonly project: unknown };
  /** The open project's target; throws without one. */
  readonly target: Target;
  subscribe(listener: (snapshot: { root: string | null; project: unknown }) => void): () => void;
}

/**
 * What the views need of the first paint's modules, handed in by `main.tsx` so this chunk does
 * not import them (which would split them out of it): the Studio data the checked views ride on
 * (`plugin-studio-host.ts`), and the selection and the right dock (`store/ui-store.ts`).
 */
export interface PluginViewHost {
  get(): PluginStudioData;
  set(data: PluginStudioData): void;
  /** The selected element's id. */
  selectedId(): string | null;
  /** The selected element's kind (two things may share an id, ADR 0156 D7). */
  selectedKind?(): string | null;
  /** Shows the right dock's Plugins tab. */
  showPanels(): void;
}

/** The language of the plugins' words (the app's own words are British English, ADR 0137 D10). */
const LANGUAGE = 'en-GB';

/**
 * Sets the views' services over `registry` and `session`; returns the undo.
 *
 * @param studio - The Studio data the views are kept with, the selection and the dock.
 * @param platform - Main's plugin service, for what the user granted (absent in tests: no plugin
 *   may read the whole mod).
 */
export function connectPluginViews(
  registry: Pick<
    PluginRegistry,
    'callApp' | 'handCanvas' | 'userAction' | 'states' | 'subscribe' | 'reload'
  > &
    PluginViewSource,
  session: PluginViewSession,
  studio: PluginViewHost,
  platform?: Pick<PluginsPlatform, 'state'>,
): () => void {
  const channels = new Map<string, ViewChannel>();
  const listeners = new Set<() => void>();
  const tell = (): void => {
    for (const listener of [...listeners]) listener();
  };
  let readers: ReadonlySet<string> = new Set();
  let asked = 0;
  const readPermissions = async (): Promise<void> => {
    const ask = platform?.state;
    if (ask === undefined) return;
    asked += 1;
    const turn = asked;
    try {
      const overview = await ask();
      const { grantedPermissions } = await import('../../plugins/host-services/permissions');
      const next = new Set<string>();
      for (const plugin of overview.plugins) {
        if (plugin.manifest === null) continue;
        if (grantedPermissions(plugin.manifest, plugin.granted).codes.has('project:read')) {
          next.add(plugin.id);
        }
      }
      if (turn !== asked) return;
      const changed = next.size !== readers.size || [...next].some((id) => !readers.has(id));
      readers = next;
      if (changed) tell();
    } catch {
      // No record: no plugin reads the whole mod.
    }
  };

  const services: PluginViewServices = {
    channel: (pluginId, viewId) => {
      const key = `${pluginId}\u0000${viewId}`;
      let channel = channels.get(key);
      if (channel === undefined) {
        channel = registryViewChannel(registry, pluginId, viewId);
        channels.set(key, channel);
      }
      return channel;
    },
    context: (openElementId, openElementKind): CallContextData | null => {
      if (session.snapshot.project == null) return null;
      let target: Target;
      try {
        target = session.target;
      } catch {
        return null;
      }
      const open = openElementId ?? studio.selectedId() ?? undefined;
      const kind =
        openElementId === undefined ? (studio.selectedKind?.() ?? undefined) : openElementKind;
      return {
        target,
        settings: {},
        language: LANGUAGE,
        selection:
          open === undefined
            ? { elementIds: [] }
            : kind === undefined
              ? { openElementId: open as never, elementIds: [open as never] }
              : {
                  openElementId: open as never,
                  openElementKind: kind,
                  elementIds: [open as never],
                  elementKinds: [kind],
                },
      };
    },
    mayReadProject: (pluginId) => readers.has(pluginId),
    projectRevision: () => session.snapshot.project,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    views: () => studio.get().views ?? [],
    showPanels: () => studio.showPanels(),
  };
  // The checked views ride on the Studio data (`plugin-studio-host.ts`), which the first paint has.
  const readViews = (): void => {
    const now = studio.get();
    const next = pluginViewDataFrom(registry, {
      views: now.views ?? [],
      viewSections: now.viewSections ?? [],
    });
    studio.set({ ...now, ...next });
  };

  let root = session.snapshot.root;
  let project = session.snapshot.project;
  const stopSession = session.subscribe((snapshot) => {
    if (snapshot.root !== root) {
      root = snapshot.root;
      // A dialog was about the mod that was open.
      closePluginDialog();
    }
    if (snapshot.project !== project) {
      project = snapshot.project;
      tell();
    }
  });
  const stopRegistry = registry.subscribe(() => {
    readViews();
    void readPermissions();
  });
  readViews();
  void readPermissions();
  setPluginViewsState({ services });
  return () => {
    stopSession();
    stopRegistry();
    listeners.clear();
    setPluginViewsState({ services: null, dialog: null });
    studio.set({ ...studio.get(), views: [], viewSections: [] });
  };
}
