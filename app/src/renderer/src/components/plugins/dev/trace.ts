/**
 * What the plugin inspector records while dev mode is on (ADR 0137 D11, B859): every request
 * the host sent a plugin with its time against its deadline, the calls that reached a service
 * (the permissions used), each open view's current tree rebuilt from the answers the view kit
 * got, and each start after a change. Fed by the registry's trace seam
 * (`PluginRegistry.setTrace`); kept in memory only, a bounded number of each.
 *
 * @packageDocumentation
 */

import { APP_PLUGIN_DEADLINES_MS, type HostCallName, type ViewUpdate } from '@msm/plugin-api';
import type { RegistryTrace, TracedHostCall, TracedRequest } from '../../../plugins/registry';
import { applyViewUpdate, type HeldTree } from '../../../plugins/sandbox/view-tree';

/** Requests kept per plugin. */
export const TRACE_REQUESTS_KEPT = 200;

/** Open views kept per plugin. */
export const TRACE_VIEWS_KEPT = 16;

/** Starts after a change kept per plugin. */
export const TRACE_RESTARTS_KEPT = 20;

/** How often the inspector is told of new lines at most, in milliseconds. */
export const TRACE_NOTIFY_MS = 100;

/** One request as the inspector lists it. */
export interface TraceLine {
  /** When it was sent, in milliseconds since the epoch. */
  at: number;
  method: TracedRequest['method'];
  /** What it named: a command's, view's, hook's or kind's id, when it has one. */
  name: string | null;
  ms: number;
  deadlineMs: number;
  ok: boolean;
  code?: string;
  message?: string;
  /** A view's answer past the soft line of 100 ms (ADR 0137 D7: "This is slow"). */
  slow: boolean;
  /** Past its deadline, or stopped for it. */
  late: boolean;
}

/** The calls of one name that reached a service. */
export interface HostCallCount {
  name: HostCallName;
  count: number;
  /** How many the service itself refused (a bad key, no mod open). */
  failed: number;
  lastAt: number;
}

/** One open copy of a view, its tree as the host holds it. */
export interface TracedView {
  viewId: string;
  instance: string;
  at: number;
  held: HeldTree | null;
  /** Why its tree could not be followed (a patch against a tree not seen). */
  lost?: string;
}

/** One start after a change of the folder. */
export interface TraceRestart {
  /** When the first file event of the change came. */
  changedAt: number;
  /** From that event to the new worker answering, in milliseconds. */
  ms: number;
  /** File events folded into the one notice. */
  events: number;
  ok: boolean;
  /** Why it did not start, when not `ok`. */
  message?: string;
}

interface PluginTrace {
  requests: TraceLine[];
  calls: Map<HostCallName, HostCallCount>;
  views: Map<string, TracedView>;
  restarts: TraceRestart[];
}

const VIEW_METHODS = new Set(['render', 'viewEvent']);

/** The id a request names: its first argument when that is a string. */
function nameOf(request: TracedRequest): string | null {
  const first = request.args[0];
  return typeof first === 'string' ? first.slice(0, 200) : null;
}

/** The {@link RegistryTrace} the inspector reads from. */
export class InspectorTrace implements RegistryTrace {
  readonly #plugins = new Map<string, PluginTrace>();
  readonly #listeners = new Set<() => void>();
  #version = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;

  /** Counts the changes: a new number means read again. */
  get version(): number {
    return this.#version;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  request(request: TracedRequest): void {
    const plugin = this.#of(request.pluginId);
    const view = VIEW_METHODS.has(request.method);
    const line: TraceLine = {
      at: request.at,
      method: request.method,
      name: nameOf(request),
      ms: request.ms,
      deadlineMs: request.deadlineMs,
      ok: request.ok,
      slow: view && request.ms > APP_PLUGIN_DEADLINES_MS.viewSoft,
      late: request.ms > request.deadlineMs || request.code === 'plugin.timeout',
      ...(request.code === undefined ? {} : { code: request.code }),
      ...(request.message === undefined ? {} : { message: request.message.slice(0, 500) }),
    };
    plugin.requests.push(line);
    if (plugin.requests.length > TRACE_REQUESTS_KEPT) plugin.requests.shift();
    if (view && request.ok) this.#followView(plugin, request);
    this.#changed();
  }

  hostCall(call: TracedHostCall): void {
    const plugin = this.#of(call.pluginId);
    const count = plugin.calls.get(call.name) ?? {
      name: call.name,
      count: 0,
      failed: 0,
      lastAt: call.at,
    };
    count.count += 1;
    if (!call.ok) count.failed += 1;
    count.lastAt = call.at;
    plugin.calls.set(call.name, count);
    this.#changed();
  }

  /** Notes a start after a change of the folder. */
  restarted(pluginId: string, restart: TraceRestart): void {
    const plugin = this.#of(pluginId);
    plugin.restarts.push(restart);
    if (plugin.restarts.length > TRACE_RESTARTS_KEPT) plugin.restarts.shift();
    // A new worker knows none of the old views: they come back with new instances.
    plugin.views.clear();
    this.#changed();
  }

  /** The requests of a plugin, oldest first. */
  requests(pluginId: string): readonly TraceLine[] {
    return this.#plugins.get(pluginId)?.requests ?? [];
  }

  /** The calls of a plugin that reached a service, by name. */
  hostCalls(pluginId: string): readonly HostCallCount[] {
    return [...(this.#plugins.get(pluginId)?.calls.values() ?? [])].sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
  }

  /** The open views of a plugin, the latest first. */
  views(pluginId: string): readonly TracedView[] {
    return [...(this.#plugins.get(pluginId)?.views.values() ?? [])].sort((a, b) => b.at - a.at);
  }

  /** The starts after a change, oldest first. */
  restarts(pluginId: string): readonly TraceRestart[] {
    return this.#plugins.get(pluginId)?.restarts ?? [];
  }

  /** Forgets one plugin's lines (**Clear** in the inspector). */
  clear(pluginId: string): void {
    this.#plugins.delete(pluginId);
    this.#changed();
  }

  #of(pluginId: string): PluginTrace {
    let plugin = this.#plugins.get(pluginId);
    if (plugin === undefined) {
      plugin = { requests: [], calls: new Map(), views: new Map(), restarts: [] };
      this.#plugins.set(pluginId, plugin);
    }
    return plugin;
  }

  /** Applies a view's answer to the tree held for its instance, as the view kit did. */
  #followView(plugin: PluginTrace, request: TracedRequest): void {
    const [viewId, instance] = request.args;
    if (typeof viewId !== 'string' || typeof instance !== 'string') return;
    const update = (
      request.method === 'render'
        ? request.value
        : (request.value as { update?: unknown } | null | undefined)?.update
    ) as ViewUpdate | undefined;
    if (update === undefined || update === null) return;
    const before = plugin.views.get(instance);
    const view: TracedView = { viewId, instance, at: request.at, held: before?.held ?? null };
    try {
      view.held = applyViewUpdate(view.held, update);
    } catch (error) {
      view.lost = error instanceof Error ? error.message : String(error);
    }
    plugin.views.delete(instance);
    plugin.views.set(instance, view);
    while (plugin.views.size > TRACE_VIEWS_KEPT) {
      const oldest = plugin.views.keys().next().value;
      if (oldest === undefined) break;
      plugin.views.delete(oldest);
    }
  }

  #changed(): void {
    if (this.#timer !== null) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.#version += 1;
      for (const listener of [...this.#listeners]) listener();
    }, TRACE_NOTIFY_MS);
  }
}
