/**
 * Dev mode's state for one page (ADR 0137 D11, B859), without the panel (`connect.tsx` draws it,
 * so the main side's tests can run this with the real service):
 *
 * - the registry's trace seam goes to an {@link InspectorTrace};
 * - main's notice that a folder changed starts that plugin again (`PluginRegistry.restart`: the
 *   open Studio and the host-held field values and view state are kept), and the time from the
 *   save to the new worker is noted;
 * - the permissions a folder's manifest asks for that were not asked yet make one question
 *   (once for each permission).
 *
 * @packageDocumentation
 */

import type { PluginPermission } from '@msm/plugin-api';
import type { DevPlugin, DevPluginChange, PluginsPlatform } from '../../../../../shared/platform';
import type { PluginRegistry } from '../../../plugins/registry';
import { InspectorTrace } from './trace';

/** What dev mode needs of the running plugins. */
export type DevModeRegistry = Pick<
  PluginRegistry,
  | 'states'
  | 'plugins'
  | 'appPoints'
  | 'permissionLog'
  | 'granted'
  | 'setTrace'
  | 'restart'
  | 'load'
  | 'unload'
  | 'subscribe'
  | 'storedValues'
  | 'inspectorSources'
>;

/** What dev mode needs of main. */
export type DevModePlatform = Pick<
  PluginsPlatform,
  'devList' | 'devAdd' | 'devAnswer' | 'devRemove' | 'onDevChange'
>;

/** The question about a folder's new permissions (asked once for each). */
export interface DevQuestion {
  pluginId: string;
  name: string;
  permissions: PluginPermission[];
}

/** What the panel and Settings' section draw. */
export interface DevModeSnapshot {
  /** The folders loaded in dev mode. */
  plugins: readonly DevPlugin[];
  question: DevQuestion | null;
  /** Whether the inspector panel is open. */
  open: boolean;
  /** The plugin the inspector shows. */
  selected: string | null;
}

/** Options of {@link DevMode}. */
export interface DevModeOptions {
  /** The clock, in milliseconds since the epoch. */
  now?: () => number;
}

const errorText = (problem: unknown): string =>
  problem instanceof Error
    ? problem.message.replace(/^Error invoking remote method '[^']*': /, '')
    : String(problem);

/** Dev mode for one page: see the module comment. */
export class DevMode {
  readonly trace = new InspectorTrace();
  readonly registry: DevModeRegistry;
  readonly #platform: DevModePlatform;
  readonly #now: () => number;
  #snapshot: DevModeSnapshot = { plugins: [], question: null, open: false, selected: null };
  readonly #listeners = new Set<() => void>();
  /** Changes are handled one after another. */
  #queue: Promise<unknown> = Promise.resolve();
  readonly #undo: (() => void)[] = [];

  constructor(registry: DevModeRegistry, platform: DevModePlatform, options: DevModeOptions = {}) {
    this.registry = registry;
    this.#platform = platform;
    this.#now = options.now ?? Date.now;
    registry.setTrace(this.trace);
    const off = platform.onDevChange?.((change) => {
      void this.#enqueue(() => this.#changed(change));
    });
    if (off !== undefined) this.#undo.push(off);
  }

  get snapshot(): DevModeSnapshot {
    return this.#snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Reads main's folders again; a folder with permissions not asked yet makes the question. */
  async refresh(): Promise<void> {
    const plugins = (await this.#platform.devList?.()) ?? [];
    this.#set({ plugins, question: this.#questionOf(plugins) });
  }

  /**
   * **Load a plugin I am building…**: main asks for the folder; the plugin starts at once, or
   * after the question when its manifest asks for permissions. Resolves with a sentence when it
   * did not work, `null` otherwise (also when the dialog was cancelled).
   */
  async load(): Promise<string | null> {
    let result: Awaited<ReturnType<NonNullable<DevModePlatform['devAdd']>>>;
    try {
      result = (await this.#platform.devAdd?.()) ?? null;
    } catch (problem) {
      return `That folder cannot be loaded. ${errorText(problem)}`;
    }
    if (result === null) return null;
    if (!result.ok) return `That folder cannot be loaded. ${result.message}`;
    const plugin = result.plugin;
    await this.refresh();
    this.#set({ open: true, selected: plugin.id });
    if (plugin.newPermissions.length === 0) await this.registry.load(plugin.id);
    return null;
  }

  /** Answers the question: the plugin starts again with what was allowed. */
  async answer(agreed: boolean): Promise<void> {
    const question = this.#snapshot.question;
    if (question === null) return;
    const plugins =
      (await this.#platform.devAnswer?.(question.pluginId, question.permissions, agreed)) ?? [];
    this.#set({ plugins, question: this.#questionOf(plugins) });
    await this.#enqueue(() => this.registry.restart(question.pluginId));
  }

  /** **Stop loading it**: main forgets the folder (its files stay) and the plugin stops. */
  async stopLoading(pluginId: string): Promise<void> {
    await this.#platform.devRemove?.(pluginId);
    await this.registry.unload(pluginId);
    await this.refresh();
    if (this.#snapshot.selected === pluginId) this.#set({ selected: null });
  }

  /** Opens the inspector, on `pluginId` when given. */
  open(pluginId?: string): void {
    this.#set({ open: true, ...(pluginId === undefined ? {} : { selected: pluginId }) });
  }

  close(): void {
    this.#set({ open: false });
  }

  select(pluginId: string): void {
    this.#set({ selected: pluginId });
  }

  /** Runs `undo` when dev mode stops (the panel's root, `connect.tsx`). */
  onDispose(undo: () => void): void {
    this.#undo.push(undo);
  }

  /** Stops the trace, the notices and the panel. */
  dispose(): void {
    this.registry.setTrace(null);
    for (const undo of this.#undo.splice(0)) undo();
    this.#listeners.clear();
  }

  /** Resolves once the changes handled so far are done (tests). */
  async settled(): Promise<void> {
    await this.#queue;
  }

  #enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(work, work);
    this.#queue = next.catch(() => undefined);
    return next;
  }

  #questionOf(plugins: readonly DevPlugin[]): DevQuestion | null {
    const asking = plugins.find(
      (plugin) => plugin.manifest !== null && plugin.newPermissions.length > 0,
    );
    if (asking === undefined) return null;
    return {
      pluginId: asking.id,
      name: asking.manifest?.name ?? asking.id,
      permissions: asking.newPermissions,
    };
  }

  /** A folder changed: the plugin starts again, its time noted. */
  async #changed(change: DevPluginChange): Promise<void> {
    const plugin = change.plugin;
    const plugins = [
      ...this.#snapshot.plugins.filter(
        (item) => item.path !== plugin.path && item.id !== change.id,
      ),
      plugin,
    ];
    this.#set({ plugins, question: this.#questionOf(plugins) });
    if (change.id !== plugin.id) await this.registry.unload(change.id);
    const state = await this.registry.restart(plugin.id);
    const ok = state !== undefined && state.state === 'loaded' && state.stopped === undefined;
    const failure =
      state?.problems.find((problem) => problem.severity === 'error') ??
      plugin.problems.find((problem) => problem.severity === 'error');
    this.trace.restarted(plugin.id, {
      changedAt: change.changedAt,
      ms: Math.max(0, this.#now() - change.changedAt),
      events: change.events,
      ok,
      ...(ok || failure === undefined ? {} : { message: failure.message }),
    });
    if (this.#snapshot.selected === change.id && change.id !== plugin.id) {
      this.#set({ selected: plugin.id });
    }
  }

  #set(patch: Partial<DevModeSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...patch };
    for (const listener of [...this.#listeners]) listener();
  }
}
