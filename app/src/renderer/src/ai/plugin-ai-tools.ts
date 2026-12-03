/**
 * The running plugins' tools for the AI helper (ADR 0137 D2 `aiTools`, D4, D8, D14; B854): which
 * are offered, which are left out and why, and running one in its plugin's worker.
 *
 * - **Offered** ({@link pluginAiToolSelection}): the `aiTools` of the running plugins (a plugin
 *   that is off, off for this mod or stopped has no worker, so none of its tools), only of a
 *   plugin granted `ai:tools`, then under the caps of `@msm/ai`'s `selectPluginTools`. What is
 *   left out keeps a sentence for its plugin's card in Settings > Plugins.
 * - **Run** ({@link pluginAiToolSourceFor}): the `aiTool` request with the checked input and a
 *   context of the target, the plugin's settings and language only: no user action (an AI tool
 *   answers the helper, not the user), no selection, nothing of the conversation. The host
 *   refuses the request without `ai:tools` (`sandbox/host.ts`); the run's Stop drops it without
 *   stopping the plugin.
 *
 * Loaded lazily from `main.tsx` once the plugins have started (`connectPluginAiTools`).
 *
 * @packageDocumentation
 */

import {
  type PluginToolCandidate,
  type PluginToolDropped,
  type PluginToolSelection,
  selectPluginTools,
} from '@msm/ai';
import type { CallContextData, Json } from '@msm/plugin-api';
import type { KindOwner } from '../changeset/plugin-changeset';
import type { PluginRegistry } from '../plugins/registry';
import { type PluginAiToolSource, setPluginAiToolSource } from './plugin-tool-source';

/** What the AI helper needs of the plugin registry. */
export type PluginAiToolRegistry = Pick<
  PluginRegistry,
  'appPoints' | 'states' | 'granted' | 'callApp' | 'subscribe'
>;

/** The sentence of a plugin's tools when it was not allowed to give the helper skills. */
export const NOT_GRANTED_REASON =
  'Not given to the AI helper: it was not allowed to give the helper skills when it was added.';

/** The tools the helper is offered now, and those left out with their sentences. */
export function pluginAiToolSelection(registry: PluginAiToolRegistry): PluginToolSelection {
  const names = new Map(registry.states.map((state) => [state.id, state.name]));
  const candidates: PluginToolCandidate[] = [];
  const notGranted: PluginToolDropped[] = [];
  for (const { pluginId, entry } of registry.appPoints('aiTools')) {
    const pluginName = names.get(pluginId) ?? pluginId;
    const data = entry.data;
    if (registry.granted(pluginId)?.codes.has('ai:tools') !== true) {
      notGranted.push({
        pluginId,
        pluginName,
        tool: String(data.name),
        reason: NOT_GRANTED_REASON,
      });
      continue;
    }
    candidates.push({
      pluginId,
      pluginName,
      tool: data.name,
      description: data.description,
      input: data.input,
    });
  }
  const selection = selectPluginTools(candidates);
  return { offered: selection.offered, dropped: [...notGranted, ...selection.dropped] };
}

/** The context an AI tool runs with: what the host gives every request, and nothing more. */
export type PluginAiToolContext = () => Omit<CallContextData, 'action' | 'selection' | 'elementId'>;

/** The plugin a kind belongs to: its namespace is the first part of the plugin's id. */
function kindOwnerOf(registry: PluginAiToolRegistry, kind: string): KindOwner | undefined {
  const namespace = kind.slice(0, kind.indexOf(':'));
  const state = registry.states.find((entry) => (entry.id.split('.')[0] ?? entry.id) === namespace);
  return state === undefined ? undefined : { pluginId: state.id, pluginName: state.name };
}

/** The helper's source of plugin tools over a registry. */
export function pluginAiToolSourceFor(
  registry: PluginAiToolRegistry,
  context: PluginAiToolContext,
): PluginAiToolSource {
  return {
    offers: () => pluginAiToolSelection(registry).offered,
    run: (tool, input, signal) => {
      // Only the plain context: the host fills the plugin's settings and language (B849).
      const data = context();
      const call: CallContextData = {
        target: data.target,
        settings: data.settings,
        language: data.language,
      };
      return registry.callApp(tool.pluginId, 'aiTool', [tool.tool, input as Json, call], {
        hooks: { signal, keepOnDeadline: true },
      });
    },
    kindOwner: (kind) => kindOwnerOf(registry, kind),
  };
}

/**
 * Gives the AI helper the plugins' tools and follows the registry: the left-out tools'
 * sentences are worked out again whenever the running plugins change.
 *
 * @returns Stops following and takes the source away.
 */
export function connectPluginAiTools(
  registry: PluginAiToolRegistry,
  context: PluginAiToolContext,
): () => void {
  const source = pluginAiToolSourceFor(registry, context);
  const update = (): void => {
    setPluginAiToolSource(source, pluginAiToolSelection(registry).dropped);
  };
  update();
  const off = registry.subscribe(update);
  return () => {
    off();
    setPluginAiToolSource(null);
  };
}
