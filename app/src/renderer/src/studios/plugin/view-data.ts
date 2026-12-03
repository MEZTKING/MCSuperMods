/**
 * The rules of the plugins' coded screens (ADR 0137 D2 `views`, B852), loaded after the first
 * paint with `connect-views.ts`:
 *
 * - Which views count ({@link pluginViewDataFrom}): a coded Studio only for one of the plugin's own
 *   kinds, one per kind (a plugin cannot replace a built-in kind's Studio); coded sections on any
 *   kind; panels and dialogs. A stopped plugin keeps its views, so what shows them stays and
 *   follows the plugin back.
 * - How one opens ({@link openPluginView}): only as the answer to the plugin's own command (the
 *   host refuses a command's `openView` without the user's action), only one of the plugin's own
 *   dialogs or panels, and a dialog never over another window: the question before install,
 *   Settings, the AI helper's key card or any other dialog that is open. One plugin dialog at a
 *   time.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { PluginChangeMessage } from '../../changeset/plugin-changeset';
import type {
  PluginViewEntry,
  PluginViewPlace,
  PluginViewSectionEntry,
} from './plugin-studio-host';
import { pluginViewsState, setPluginViewsState } from './plugin-views';

/** The longest title the host shows; a longer one is cut. */
const TITLE_MAX = 120;

const PLACES: ReadonlySet<string> = new Set(['studio', 'section', 'panel', 'dialog']);

/**
 * A `views` entry as the host mounts it, or `undefined` when it is not one it shows here: an id
 * and a place it knows (`liveView` is B853's), a plain title (the id when absent, cut at
 * {@link TITLE_MAX} characters), a kind for a Studio.
 */
export function checkViewEntry(
  pluginId: string,
  pluginName: string,
  data: Readonly<Record<string, unknown>>,
): PluginViewEntry | undefined {
  const { id, place, title, kind, initialState } = data;
  if (typeof id !== 'string' || id === '' || typeof place !== 'string' || !PLACES.has(place)) {
    return undefined;
  }
  if (place === 'studio' && typeof kind !== 'string') return undefined;
  const plain = typeof title === 'string' && title.trim() !== '' ? title.trim() : id;
  return {
    pluginId,
    pluginName,
    id,
    place: place as PluginViewPlace,
    title: plain.length > TITLE_MAX ? `${plain.slice(0, TITLE_MAX - 1)}…` : plain,
    ...(place === 'studio' ? { kind: kind as string } : {}),
    ...(initialState === undefined ? {} : { initialState: initialState as Json }),
  };
}

/** What {@link pluginViewDataFrom} reads of the plugin registry. */
export interface PluginViewSource {
  appPoints(point: 'views' | 'studioSections'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
  /** Every plugin folder's state; a plugin with `stopped` keeps its views. */
  readonly states: readonly { id: string; name: string; stopped?: unknown }[];
  /** The facades: a coded Studio counts only for one of its plugin's own kinds. */
  readonly plugins: readonly {
    id: string;
    contributes: { elementKinds?: readonly { id: string }[] };
  }[];
}

/** The views and coded sections. */
export interface PluginViewData {
  views: readonly PluginViewEntry[];
  viewSections: readonly PluginViewSectionEntry[];
}

/**
 * Builds the views and coded sections from the registry's running plugins.
 *
 * @param previous - The data before: the views of a plugin that has stopped since (turned off,
 *   crashed, reloading) are kept from it.
 */
export function pluginViewDataFrom(
  source: PluginViewSource,
  previous?: PluginViewData,
): PluginViewData {
  const names = new Map(source.states.map((state) => [state.id, state.name]));
  const nameOf = (pluginId: string) => names.get(pluginId) ?? pluginId;
  const ownKinds = new Map<string, string>();
  for (const plugin of source.plugins) {
    for (const kind of plugin.contributes.elementKinds ?? []) ownKinds.set(kind.id, plugin.id);
  }
  const views: PluginViewEntry[] = [];
  const running = new Set<string>();
  const studioKinds = new Set<string>();
  for (const { pluginId, entry } of source.appPoints('views')) {
    running.add(pluginId);
    const view = checkViewEntry(pluginId, nameOf(pluginId), entry.data);
    if (view === undefined) continue;
    if (view.place === 'studio') {
      if (view.kind === undefined || ownKinds.get(view.kind) !== pluginId) continue;
      if (studioKinds.has(view.kind)) continue;
      studioKinds.add(view.kind);
    }
    views.push(view);
  }
  const stopped = new Set(
    source.states.filter((state) => state.stopped !== undefined).map((state) => state.id),
  );
  const kept = (pluginId: string) => stopped.has(pluginId) && !running.has(pluginId);
  for (const view of previous?.views ?? []) {
    if (!kept(view.pluginId)) continue;
    if (view.place === 'studio' && view.kind !== undefined) {
      if (studioKinds.has(view.kind)) continue;
      studioKinds.add(view.kind);
    }
    views.push(view);
  }
  const viewSections: PluginViewSectionEntry[] = [];
  for (const { pluginId, entry } of source.appPoints('studioSections')) {
    const { kind, view } = entry.data;
    if (typeof kind !== 'string' || typeof view !== 'string' || entry.data.items !== undefined) {
      continue;
    }
    viewSections.push({
      pluginId,
      pluginName: nameOf(pluginId),
      kind,
      data: entry.data,
      view: views.find(
        (item) => item.pluginId === pluginId && item.id === view && item.place === 'section',
      ),
    });
  }
  for (const section of previous?.viewSections ?? []) {
    if (kept(section.pluginId)) viewSections.push(section);
  }
  return { views, viewSections };
}

/**
 * Whether a window of the app is open: a dialog (the question before install, Settings, the AI
 * helper's key card, any other) or an alert dialog. A plugin's dialog never opens over one.
 */
export function anotherWindowOpen(root: ParentNode | undefined = globalThis.document): boolean {
  if (root === undefined) return false;
  return (
    root.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
    ) !== null
  );
}

/**
 * Opens a plugin's view as the answer to its command (`CommandResult.openView`; the runner calls
 * this only for a command the user ran, after the host checked the answer came with the user's
 * action). A dialog never opens over another window; a panel is shown in the right dock.
 * Gives the words to say when nothing was opened, `null` when it was.
 */
export function openPluginView(
  command: { pluginId: string; pluginName: string },
  viewId: string,
): PluginChangeMessage | null {
  const { pluginId, pluginName } = command;
  const now = pluginViewsState();
  if (now.services === null) {
    return { kind: 'error', text: `${pluginName} cannot open its window yet. Try again.` };
  }
  const view = now.services
    .views()
    .find((item) => item.pluginId === pluginId && item.id === viewId);
  if (view === undefined || (view.place !== 'dialog' && view.place !== 'panel')) {
    return {
      kind: 'error',
      text: `${pluginName} wanted to open a window it does not have. Nothing was opened.`,
    };
  }
  if (view.place === 'panel') {
    setPluginViewsState({ panel: { pluginId, viewId } });
    now.services.showPanels();
    return null;
  }
  if (now.dialog !== null || anotherWindowOpen()) {
    return {
      kind: 'error',
      text: `${pluginName} wanted to open ${view.title} while another window was open, so it was not opened.`,
    };
  }
  setPluginViewsState({ dialog: view });
  return null;
}
