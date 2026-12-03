/**
 * The app's part in the plugins' coded screens (B852), set by `App.tsx`: a change beyond an
 * ordinary edit of the open thing goes through the review sheet and the Undo toast of ADR 0137
 * D5, and the words after it go to the message line. Kept to a slot so it costs the first paint
 * next to nothing; the views read it from their own chunks (`view-mount.tsx`).
 *
 * @packageDocumentation
 */

import type { PluginChangeMessage, PluginChangeRequest } from '../../changeset/plugin-changeset';

/** The app's part. */
export interface PluginViewApp {
  /** A change beyond an ordinary edit of the open thing: the sheet or the Undo toast. */
  applyChange(request: PluginChangeRequest): void;
  /** Words for the message line. */
  say(message: PluginChangeMessage): void;
}

/** The app's part now (`null` before `App.tsx` set it, and in tests that do not). */
export let pluginViewApp: PluginViewApp | null = null;

/** Sets the app's part; returns the undo. */
export function setPluginViewApp(app: PluginViewApp): () => void {
  pluginViewApp = app;
  return () => {
    if (pluginViewApp === app) pluginViewApp = null;
  };
}
