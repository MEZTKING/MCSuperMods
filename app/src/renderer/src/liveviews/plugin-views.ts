/**
 * The live views of third-party plugins' kinds (ADR 0137 D12, "Everything visible live, for
 * plugins too"; B853): the registry (`registry.ts`) is extended at run time from here. Each
 * running plugin's own kind has one entry: its `liveViews` contribution, or `fromFiles` when it
 * names none (the API's default). The entries and the host that serves them (lowering, the
 * plugin's worker, the call context) are set by `plugin-connect.ts` after the first paint; until
 * then, and without plugins, there are none.
 *
 * Kept small and free of the views' code and the plugin registry's, because `registry.ts` (and so
 * this file) sits in the first paint. The views (`FromFilesLiveView.tsx`, `plugin/`) read the
 * entry of their element's kind and the host through {@link usePluginLiveViews}.
 *
 * A plugin's view never replaces a built-in kind's: `registry.ts` asks here only for kinds it has
 * no view of.
 *
 * @packageDocumentation
 */

import type { CallContextData, Element, OutputFile } from '@msm/plugin-api';
import { useSyncExternalStore } from 'react';
import type { ViewChannel } from '../plugins/views/channel';

/** How a plugin kind is seen live (`LiveViewMode` of the plugin API). */
export type PluginLiveViewMode = 'fromFiles' | 'canvas' | 'view' | 'none';

/** One plugin kind's live view, as the host will show it. */
export interface PluginLiveViewEntry {
  /** The plugin's own kind. */
  readonly kind: string;
  readonly pluginId: string;
  /** The plugin's name, for the host's lines. */
  readonly pluginName: string;
  readonly mode: PluginLiveViewMode;
  /** True when the plugin named no `liveViews` entry for the kind (`fromFiles` by default). */
  readonly byDefault: boolean;
  /** For `none`: why there is nothing to see or hear, in the plugin's words. */
  readonly reason?: string;
  /** For `view`: the view (place `liveView`). */
  readonly view?: { readonly id: string; readonly title: string; readonly initialState?: unknown };
  /** For `canvas`: the size in pixels (1 to 1024). */
  readonly width?: number;
  readonly height?: number;
  /**
   * Set when the entry cannot be shown (a `view` naming a view the plugin does not have, an
   * unknown mode): the kind shows "No live preview" with this line and is reported.
   */
  readonly problem?: string;
}

/** What the plugin live views need of the app, set with the entries. */
export interface PluginLiveViewHost {
  /** Lowers an element of a plugin kind on the open mod's target (the plugin's worker). */
  lower(element: Element): Promise<readonly OutputFile[]>;
  /** The content folder of a registered kind (`ElementKindRegistry.folderFor`). */
  folderFor(kind: string): string | undefined;
  /** The open mod's target folder names (`target.folders`), or `null` without a mod. */
  folders(): {
    readonly data: Readonly<Record<string, string>>;
    readonly resource: Readonly<Record<string, string>>;
  } | null;
  /** Asks the plugin to draw one frame of a canvas live view (`liveViewDraw`). */
  draw(
    pluginId: string,
    args: [kind: string, instance: string, input: { element: Element; time: number }],
  ): Promise<unknown>;
  /** Hands a canvas to the plugin's worker (transferred). */
  handCanvas(pluginId: string, instance: string, nodeId: string, canvas: unknown): void;
  /** How a `view` live view reaches its plugin. */
  viewChannel(pluginId: string, viewId: string): ViewChannel;
  /** Whether the plugin was granted `project:read` (a `LiveView` node may show other things). */
  mayReadProject?(pluginId: string): boolean;
  /** The request context (target facts, settings, language), or `null` without a mod. */
  context(): CallContextData | null;
  /** Whether the plugin runs now. */
  running(pluginId: string): boolean;
  /** Tells `listener` when a plugin stops or starts again; returns the undo. */
  subscribe(listener: () => void): () => void;
}

/** A plugin kind left without a live preview, for the plugin's card in Settings > Plugins. */
export interface NoLivePreviewNote {
  readonly pluginId: string;
  readonly kind: string;
  /** `plugin.no-live-view`. */
  readonly code: string;
  /** What is missing and why, in plain words. */
  readonly message: string;
}

/** The code of a {@link NoLivePreviewNote}. */
export const NO_LIVE_VIEW_CODE = 'plugin.no-live-view';

/** The words a kind without a view shows (the exit line of B853, and the catalogue's). */
export const NO_LIVE_PREVIEW_WORDS = 'No live preview';

/** The plugin live views now. */
export interface PluginLiveViews {
  readonly entries: ReadonlyMap<string, PluginLiveViewEntry>;
  readonly host: PluginLiveViewHost | null;
  /** Kinds reported without a live preview, by kind. */
  readonly notes: readonly NoLivePreviewNote[];
}

const EMPTY: PluginLiveViews = Object.freeze({
  entries: new Map<string, PluginLiveViewEntry>(),
  host: null,
  notes: Object.freeze([]) as readonly NoLivePreviewNote[],
});

let current: PluginLiveViews = EMPTY;
const listeners = new Set<() => void>();

function publish(next: PluginLiveViews): void {
  current = next;
  for (const listener of [...listeners]) listener();
}

/**
 * Replaces the entries and the host (`plugin-connect.ts`, tests); `null` empties them. Notes of
 * kinds still served are kept; a static problem of an entry becomes a note at once.
 */
export function setPluginLiveViews(
  next: { entries: readonly PluginLiveViewEntry[]; host: PluginLiveViewHost } | null,
): void {
  if (next === null) {
    publish(EMPTY);
    return;
  }
  const entries = new Map<string, PluginLiveViewEntry>();
  for (const entry of next.entries) {
    if (!entries.has(entry.kind)) entries.set(entry.kind, entry);
  }
  // A note stays while the same plugin serves the kind the same way.
  const notes = current.notes.filter((note) => {
    const before = current.entries.get(note.kind);
    const after = entries.get(note.kind);
    return (
      after !== undefined &&
      after.pluginId === note.pluginId &&
      after.mode === before?.mode &&
      after.problem === before?.problem
    );
  });
  for (const entry of entries.values()) {
    if (entry.problem === undefined || notes.some((note) => note.kind === entry.kind)) continue;
    notes.push(noteOf(entry, entry.problem));
  }
  publish({ entries, host: next.host, notes });
}

function noteOf(entry: PluginLiveViewEntry, why: string): NoLivePreviewNote {
  return {
    pluginId: entry.pluginId,
    kind: entry.kind,
    code: NO_LIVE_VIEW_CODE,
    message: `${NO_LIVE_PREVIEW_WORDS} for ${entry.kind}: ${why}`,
  };
}

/** The plugin live views now. */
export function pluginLiveViews(): PluginLiveViews {
  return current;
}

/** The entry of a plugin kind, or `undefined`. */
export function pluginLiveViewEntry(kind: string): PluginLiveViewEntry | undefined {
  return current.entries.get(kind);
}

/**
 * Reports a plugin kind that showed nothing (its files have no view the host knows): one note a
 * kind, kept until the plugin's entries change.
 */
export function reportNoLivePreview(kind: string, why: string): void {
  const entry = current.entries.get(kind);
  if (entry === undefined || current.notes.some((note) => note.kind === kind)) return;
  publish({ ...current, notes: [...current.notes, noteOf(entry, why)] });
}

/** Calls `listener` whenever the entries, the host or the notes change. */
export function subscribePluginLiveViews(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The plugin live views, following changes (React). */
export function usePluginLiveViews(): PluginLiveViews {
  return useSyncExternalStore(subscribePluginLiveViews, pluginLiveViews, pluginLiveViews);
}
