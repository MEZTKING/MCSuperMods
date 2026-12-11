/**
 * Opening **History** (ADR 0153 D5; B1278) from File, the palette and the status bar's link:
 * whether the timeline covers the editor area, and what it was opened for. Tiny on purpose: it
 * is in the window's first paint (zustand only); the timeline is a lazy chunk
 * (`HistoryView.tsx`).
 *
 * @packageDocumentation
 */

import { create } from 'zustand';

/** What the timeline was opened for: just to look, to save a named point, or to compare. */
export type HistoryIntent = 'look' | 'name' | 'compare';

/** The timeline's store: open or not, and what for (`asked` counts the requests). */
export const useHistoryView = create<{ open: boolean; intent: HistoryIntent; asked: number }>(
  () => ({ open: false, intent: 'look', asked: 0 }),
);

/** Shows the timeline; `intent` also opens **Save a point…** or asks for a point to compare. */
export const showHistory = (intent: HistoryIntent = 'look'): void =>
  useHistoryView.setState((s) => ({ open: true, intent, asked: s.asked + 1 }));

/** Hides the timeline. */
export const hideHistory = (): void => useHistoryView.setState({ open: false, intent: 'look' });
