/**
 * Where the AI helper finds the plugins' tools (ADR 0137 `aiTools`; B854): one source, set once
 * the plugins have started (`connectPluginAiTools` of `plugin-ai-tools.ts`, a lazy chunk, from
 * `main.tsx`), and read by the controller when a run starts. Kept tiny and free of runtime
 * imports, so the first paint carries only this.
 *
 * Also the sentences of the tools left out, for the plugins' cards in Settings > Plugins.
 *
 * @packageDocumentation
 */

import type { AiPluginTool, PluginToolDropped } from '@msm/ai';
import type { KindOwner } from '../changeset/plugin-changeset';

/** What the AI helper needs of the running plugins' tools. */
export interface PluginAiToolSource {
  /** The tools a run offers now: running plugins granted `ai:tools`, under the caps. */
  offers(): readonly AiPluginTool[];
  /**
   * Runs one tool with its checked input; resolves with the plugin's answer (`{ data }` or
   * `{ changeset }`, as it crossed from the worker), rejects with the host's error.
   */
  run(tool: AiPluginTool, input: unknown, signal: AbortSignal): Promise<unknown>;
  /** The plugin a kind belongs to, `undefined` for the app's own kinds. */
  kindOwner(kind: string): KindOwner | undefined;
}

let current: PluginAiToolSource | null = null;
let notes: readonly PluginToolDropped[] = [];
const listeners = new Set<() => void>();

/** Sets (or with `null` clears) the source and the left-out tools' sentences. */
export function setPluginAiToolSource(
  source: PluginAiToolSource | null,
  dropped: readonly PluginToolDropped[] = [],
): void {
  current = source;
  notes = dropped;
  for (const listener of listeners) listener();
}

/** The source, or `null` before the plugins started (or in hosts without them). */
export function pluginAiToolSource(): PluginAiToolSource | null {
  return current;
}

/** The tools left out of the helper, each with its sentence for the plugin's card. */
export function pluginAiToolNotes(): readonly PluginToolDropped[] {
  return notes;
}

/** Follows {@link pluginAiToolNotes}; returns the unsubscribe function. */
export function subscribePluginAiToolNotes(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
