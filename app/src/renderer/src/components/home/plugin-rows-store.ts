/**
 * What Home shows of the plugins' rows (ADR 0137 D2 `homeRows`, B849): the rows as the host
 * checked them, in plugin order. Kept small and free of the registry's code so Home can read it
 * in the first paint; `main.tsx` connects the registry after the first paint
 * (`connectPluginHome` in `PluginRows.tsx`), and until then, and without plugins, it is empty.
 *
 * @packageDocumentation
 */

import { useSyncExternalStore } from 'react';

/** What a card opens: one of its plugin's own starters, examples or commands. */
export interface PluginHomeOpens {
  readonly type: 'starter' | 'example' | 'command';
  readonly id: string;
}

/** One card of a plugin's row, checked and in the user's language. */
export interface PluginHomeCard {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly title: string;
  readonly sentence?: string;
  readonly opens: PluginHomeOpens;
  /** A `data:image/png;base64,…` URL of the plugin's own PNG, checked by the host; absent: a drawn stand-in. */
  readonly picture?: string;
}

/** One plugin's row. */
export interface PluginHomeRow {
  readonly pluginId: string;
  /** The plugin's name, always shown (ADR 0137 D14). */
  readonly pluginName: string;
  /** The row's own heading, when it has one other than the plugin's name. */
  readonly title?: string;
  readonly cards: readonly PluginHomeCard[];
}

/** Something of a plugin's row the host left out, for its card in Settings > Plugins. */
export interface PluginHomeNote {
  readonly pluginId: string;
  /** What was left out and why, in plain words. */
  readonly text: string;
}

const NO_ROWS: readonly PluginHomeRow[] = Object.freeze([]);
const NO_NOTES: readonly PluginHomeNote[] = Object.freeze([]);

let current: readonly PluginHomeRow[] = NO_ROWS;
let notes: readonly PluginHomeNote[] = NO_NOTES;
const listeners = new Set<() => void>();

/** Replaces the rows and notes (`connectPluginHome`, tests); `null` empties them. */
export function setPluginHomeRows(
  rows: readonly PluginHomeRow[] | null,
  leftOut: readonly PluginHomeNote[] = NO_NOTES,
): void {
  current = rows === null || rows.length === 0 ? NO_ROWS : rows;
  notes = leftOut.length === 0 ? NO_NOTES : leftOut;
  for (const listener of [...listeners]) listener();
}

/** What was left out of the rows now. */
export function pluginHomeNotes(): readonly PluginHomeNote[] {
  return notes;
}

/** The rows now. */
export function pluginHomeRows(): readonly PluginHomeRow[] {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The rows, re-rendering when they change. */
export function usePluginHomeRows(): readonly PluginHomeRow[] {
  return useSyncExternalStore(subscribe, pluginHomeRows, pluginHomeRows);
}

/** What was left out, re-rendering when it changes. */
export function usePluginHomeNotes(): readonly PluginHomeNote[] {
  return useSyncExternalStore(subscribe, pluginHomeNotes, pluginHomeNotes);
}
