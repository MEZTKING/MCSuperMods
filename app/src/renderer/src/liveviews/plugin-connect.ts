/**
 * Connects the plugin registry to the plugin live views (ADR 0137 D12; B853): every own kind of
 * a running plugin gets an entry (`plugin-views.ts`), its `liveViews` contribution or
 * `fromFiles` by default, and the host that lowers, draws and reaches views through the
 * registry. Rebuilt whenever the registry's plugins change. Loaded after the first paint
 * (`main.tsx`).
 *
 * @packageDocumentation
 */

import type { CallContextData, Element, OutputFile, Plugin, Target } from '@msm/plugin-api';
import type { AppPointEntry, PluginRegistry } from '../plugins/registry';
import { registryViewChannel } from '../plugins/views/channel';
import {
  type PluginLiveViewEntry,
  type PluginLiveViewHost,
  type PluginLiveViewMode,
  setPluginLiveViews,
} from './plugin-views';

/** What is read of the plugin registry. */
export type PluginLiveViewSource = Pick<
  PluginRegistry,
  | 'appPoints'
  | 'states'
  | 'plugins'
  | 'subscribe'
  | 'callApp'
  | 'handCanvas'
  | 'userAction'
  | 'reload'
  | 'granted'
>;

/** What is read of the project session. */
export interface PluginLiveViewSession {
  readonly registry: {
    get(kind: string): { lower(element: Element, target: Target): unknown } | undefined;
    folderFor(kind: string): string | undefined;
  };
  readonly target: Target;
}

const MODES: readonly PluginLiveViewMode[] = ['fromFiles', 'canvas', 'view', 'none'];

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

const number = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/**
 * The entries of the plugins' own kinds: the plugin's `liveViews` entry, else `fromFiles`. An
 * entry that cannot be shown carries the reason (`problem`). A plugin that is not running (its
 * app points are not read) keeps the entries it had (`previous`), so its canvas or view says the
 * plugin is off rather than turning into another kind of view.
 */
export function pluginLiveViewEntries(
  source: Pick<PluginLiveViewSource, 'appPoints' | 'states' | 'plugins'>,
  previous: ReadonlyMap<string, PluginLiveViewEntry> = new Map(),
): PluginLiveViewEntry[] {
  const running = new Set(
    source.states
      .filter((state) => state.state === 'loaded' && state.stopped === undefined)
      .map((state) => state.id),
  );
  const names = new Map(source.states.map((state) => [state.id, state.name]));
  const live = new Map<string, AppPointEntry>();
  for (const item of source.appPoints('liveViews')) {
    const kind = item.entry.data.kind;
    if (typeof kind === 'string' && !live.has(kind)) live.set(kind, item);
  }
  const views = new Map<string, AppPointEntry>();
  for (const item of source.appPoints('views')) {
    const id = item.entry.data.id;
    if (typeof id === 'string') views.set(`${item.pluginId} ${id}`, item);
  }
  const out: PluginLiveViewEntry[] = [];
  for (const plugin of source.plugins as readonly Plugin[]) {
    const pluginName = names.get(plugin.id) ?? plugin.id;
    for (const kind of plugin.contributes.elementKinds ?? []) {
      const before = previous.get(kind.id);
      if (!running.has(plugin.id) && before !== undefined && before.pluginId === plugin.id) {
        out.push(before);
        continue;
      }
      const item = live.get(kind.id);
      const base = { kind: kind.id, pluginId: plugin.id, pluginName };
      if (item === undefined || item.pluginId !== plugin.id) {
        out.push({ ...base, mode: 'fromFiles', byDefault: true });
        continue;
      }
      const data = item.entry.data;
      const mode = MODES.find((candidate) => candidate === data.mode);
      if (mode === undefined) {
        out.push({
          ...base,
          mode: 'none',
          byDefault: false,
          problem: `Its live view has the mode ${String(data.mode)}, which MSM does not know.`,
        });
        continue;
      }
      const entry: PluginLiveViewEntry = { ...base, mode, byDefault: false };
      if (mode === 'none') {
        const reason = text(data.reason);
        out.push(
          reason === undefined
            ? { ...entry, problem: 'It says there is nothing to see but not why.' }
            : { ...entry, reason },
        );
        continue;
      }
      if (mode === 'canvas') {
        const width = number(data.width);
        const height = number(data.height);
        out.push({
          ...entry,
          ...(width === undefined ? {} : { width }),
          ...(height === undefined ? {} : { height }),
        });
        continue;
      }
      if (mode === 'view') {
        const viewId = text(data.view);
        const view = viewId === undefined ? undefined : views.get(`${plugin.id} ${viewId}`);
        if (view === undefined) {
          out.push({
            ...entry,
            problem: `Its live view names the view ${String(data.view)}, which ${pluginName} does not have.`,
          });
          continue;
        }
        if (view.entry.data.place !== 'liveView') {
          out.push({
            ...entry,
            problem: `Its view ${String(viewId)} is not made for a live view.`,
          });
          continue;
        }
        out.push({
          ...entry,
          view: {
            id: String(viewId),
            title: text(view.entry.data.title) ?? pluginName,
            ...(view.entry.data.initialState === undefined
              ? {}
              : { initialState: view.entry.data.initialState }),
          },
        });
        continue;
      }
      out.push(entry);
    }
  }
  return out;
}

/** The host over the registry and the session. */
export function pluginLiveViewHost(
  source: PluginLiveViewSource,
  session: PluginLiveViewSession,
): PluginLiveViewHost {
  const context = (): CallContextData => ({
    target: session.target,
    settings: {},
    language: 'en-GB',
  });
  return {
    // In the current formats and folder names on every target, older ones too (B1377c): the
    // view reads the files back into stand-in elements, which are in the current formats like
    // every element (ADR 0158 A5), and finds their kinds by the kinds' own folders.
    async lower(element) {
      const kind = session.registry.get(element.kind);
      if (kind === undefined) throw new Error('This kind is not loaded.');
      return (await kind.lower(element, session.target)) as readonly OutputFile[];
    },
    folderFor: (kind) => session.registry.folderFor(kind),
    folders: () => session.target.folders,
    draw: (pluginId, [kind, instance, input]) =>
      source.callApp(pluginId, 'liveViewDraw', [kind, instance, input, context()]),
    handCanvas: (pluginId, instance, nodeId, canvas) =>
      source.handCanvas(pluginId, instance, nodeId, canvas),
    viewChannel: (pluginId, viewId) => registryViewChannel(source, pluginId, viewId),
    mayReadProject: (pluginId) => source.granted(pluginId)?.codes.has('project:read') ?? false,
    context,
    running: (pluginId) =>
      source.states.some(
        (state) => state.id === pluginId && state.state === 'loaded' && state.stopped === undefined,
      ),
    subscribe: (listener) => source.subscribe(listener),
  };
}

/**
 * Follows the plugin registry: the entries are rebuilt whenever its plugins change. Returns the
 * undo.
 */
export function connectPluginLiveViews(
  source: PluginLiveViewSource,
  session: PluginLiveViewSession,
): () => void {
  const host = pluginLiveViewHost(source, session);
  let previous = new Map<string, PluginLiveViewEntry>();
  let shown = '';
  const update = (): void => {
    const entries = pluginLiveViewEntries(source, previous);
    previous = new Map(entries.map((entry) => [entry.kind, entry]));
    // The registry tells of every state change: publish only a real change of entries.
    const key = JSON.stringify(entries);
    if (key === shown) return;
    shown = key;
    setPluginLiveViews({ entries, host });
  };
  update();
  const stop = source.subscribe(update);
  return () => {
    stop();
    setPluginLiveViews(null);
  };
}
