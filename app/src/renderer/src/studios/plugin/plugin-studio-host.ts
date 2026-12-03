/**
 * What the Studios read of the third-party plugins' Tier 1 Studio data (ADR 0137 D2
 * `studioLayouts` and `studioSections`, B850): the layouts of the plugins' own kinds and the data
 * sections on any kind, with each plugin's name, and the one way a section writes a plugin's own
 * bag (`meta.plugins.<pluginId>`). Kept small and free of the registry's code, so it sits in the
 * first paint: `main.tsx` connects the registry after the first paint
 * ({@link connectPluginStudios}); until then, and without plugins, it is empty.
 *
 * The entries are the plugins' data as they gave it: their shape is checked where they are drawn
 * (`widgets.ts`), never trusted here.
 *
 * @packageDocumentation
 */

import type { Json, ResourceLocation } from '@msm/core';

/** One plugin's layout for one of its own kinds, as the plugin gave it. */
export interface PluginLayoutEntry {
  pluginId: string;
  /** The plugin's name, for "From <plugin>" and refusals. */
  pluginName: string;
  /** The kind the layout is for (one of the plugin's own). */
  kind: string;
  /** The `studioLayouts` entry, unchecked. */
  data: Readonly<Record<string, unknown>>;
}

/** One plugin's data section on a kind, as the plugin gave it. */
export interface PluginSectionEntry {
  pluginId: string;
  pluginName: string;
  /** The kind whose Studio shows it. */
  kind: string;
  /** The `studioSections` entry, unchecked. */
  data: Readonly<Record<string, unknown>>;
}

/** Writes one value in a plugin's own bag on an element: one ordinary undoable edit. */
export type PluginValueWriter = (
  elementId: ResourceLocation,
  pluginId: string,
  pointer: string,
  value: Json | undefined,
  options?: { coalesce?: string },
) => void;

/** The plugins' Studio data the Studios read. */
export interface PluginStudioData {
  readonly layouts: readonly PluginLayoutEntry[];
  readonly sections: readonly PluginSectionEntry[];
  /** Absent: a section with `where: 'meta'` is shown but cannot change anything. */
  readonly setPluginValue?: PluginValueWriter;
}

const EMPTY: PluginStudioData = Object.freeze({ layouts: [], sections: [] });

let current: PluginStudioData = EMPTY;
const listeners = new Set<() => void>();

/** Replaces the data (tests, and {@link connectPluginStudios}); `null` empties it. */
export function setPluginStudioData(data: PluginStudioData | null): void {
  current = data ?? EMPTY;
  for (const listener of [...listeners]) listener();
}

/** The data now. */
export function pluginStudioData(): PluginStudioData {
  return current;
}

/** Calls `listener` whenever the data changes (React's hook is in `use-plugin-studio-data.ts`). */
export function subscribePluginStudioData(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The layout entry for `kind`, if a plugin gave one. */
export function layoutEntryFor(
  data: PluginStudioData,
  kind: string,
): PluginLayoutEntry | undefined {
  return data.layouts.find((entry) => entry.kind === kind);
}

/** The data sections on `kind`, in plugin order. */
export function sectionEntriesFor(
  data: PluginStudioData,
  kind: string,
): readonly PluginSectionEntry[] {
  return data.sections.filter((entry) => entry.kind === kind);
}

/** What {@link connectPluginStudios} reads of the plugin registry. */
export interface PluginStudioSource {
  appPoints(point: 'studioLayouts' | 'studioSections'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
  readonly states: readonly { id: string; name: string }[];
  /** The facades: a layout counts only for one of its plugin's own kinds. */
  readonly plugins: readonly {
    id: string;
    contributes: { elementKinds?: readonly { id: string }[] };
  }[];
  subscribe(listener: () => void): () => void;
}

/** Builds the data from the registry's running plugins. */
export function pluginStudioDataFrom(
  source: Omit<PluginStudioSource, 'subscribe'>,
  setPluginValue?: PluginValueWriter,
): PluginStudioData {
  const names = new Map(source.states.map((state) => [state.id, state.name]));
  const ownKinds = new Map<string, string>();
  for (const plugin of source.plugins) {
    for (const kind of plugin.contributes.elementKinds ?? []) ownKinds.set(kind.id, plugin.id);
  }
  const nameOf = (pluginId: string) => names.get(pluginId) ?? pluginId;
  const layouts: PluginLayoutEntry[] = [];
  const taken = new Set<string>();
  for (const { pluginId, entry } of source.appPoints('studioLayouts')) {
    const kind = entry.data.kind;
    if (typeof kind !== 'string' || ownKinds.get(kind) !== pluginId || taken.has(kind)) continue;
    taken.add(kind);
    layouts.push({ pluginId, pluginName: nameOf(pluginId), kind, data: entry.data });
  }
  const sections: PluginSectionEntry[] = [];
  for (const { pluginId, entry } of source.appPoints('studioSections')) {
    const kind = entry.data.kind;
    // Tier 3 sections (`view`) are drawn by the view kit (B852), not here.
    if (typeof kind !== 'string' || !Array.isArray(entry.data.items)) continue;
    sections.push({ pluginId, pluginName: nameOf(pluginId), kind, data: entry.data });
  }
  return {
    layouts,
    sections,
    ...(setPluginValue === undefined ? {} : { setPluginValue }),
  };
}

/**
 * Follows the plugin registry: the data is rebuilt whenever its plugins change. Returns the
 * undo.
 *
 * @param source - The plugin registry.
 * @param session - Writes the plugins' own bags (`ProjectSession.setElementPluginValue`).
 */
export function connectPluginStudios(
  source: PluginStudioSource,
  session: { setElementPluginValue: PluginValueWriter },
): () => void {
  const writer: PluginValueWriter = (elementId, pluginId, pointer, value, options) =>
    session.setElementPluginValue(elementId, pluginId, pointer, value, options);
  const update = () => setPluginStudioData(pluginStudioDataFrom(source, writer));
  update();
  const stop = source.subscribe(update);
  return () => {
    stop();
    setPluginStudioData(null);
  };
}
