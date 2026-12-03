/**
 * How a view reaches its plugin (ADR 0137 D3; B851): the requests `render` and `viewEvent`, the
 * canvas hand-over, a user action token, and whether the plugin runs. No runtime imports, so the
 * places that mount a view can make a channel without loading the kit.
 *
 * @packageDocumentation
 */

import type { CallContextData, ViewEventInput, ViewRenderData } from '@msm/plugin-api';
import type { PluginRegistry } from '../registry';

/** How the host reaches one view of one plugin. */
export interface ViewChannel {
  /** Asks for a tree (`render`); resolves with a `ViewUpdate`. */
  render(instance: string, input: ViewRenderData, context: CallContextData): Promise<unknown>;
  /** Sends an event (`viewEvent`); resolves with `{ result, update }`. */
  event(instance: string, input: ViewEventInput, context: CallContextData): Promise<unknown>;
  /** Hands a `Canvas` node's `OffscreenCanvas` to the worker. */
  handCanvas(instance: string, nodeId: string, canvas: unknown): void;
  /** A fresh user action token for an event. */
  userAction(): string;
  /** Whether the plugin is running. */
  running(): boolean;
  /** Tells `listener` when the plugin stops or starts again; returns the undo. */
  subscribe(listener: () => void): () => void;
  /** Starts the plugin again (**Turn it back on**). */
  turnBackOn(): Promise<void>;
}

/** A {@link ViewChannel} over the running plugins (`plugins/registry.ts`). */
export function registryViewChannel(
  registry: Pick<
    PluginRegistry,
    'callApp' | 'handCanvas' | 'userAction' | 'states' | 'subscribe' | 'reload'
  >,
  pluginId: string,
  viewId: string,
): ViewChannel {
  return {
    render: (instance, input, context) =>
      registry.callApp(pluginId, 'render', [viewId, instance, input, context]),
    event: (instance, input, context) =>
      registry.callApp(pluginId, 'viewEvent', [viewId, instance, input, context]),
    handCanvas: (instance, nodeId, canvas) =>
      registry.handCanvas(pluginId, instance, nodeId, canvas),
    userAction: () => registry.userAction(),
    running: () =>
      registry.states.some(
        (state) => state.id === pluginId && state.state === 'loaded' && state.stopped === undefined,
      ),
    subscribe: (listener) => registry.subscribe(listener),
    turnBackOn: async () => {
      await registry.reload(pluginId);
    },
  };
}
