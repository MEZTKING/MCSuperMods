/**
 * Live views of a plugin's kinds (ADR 0137 D2 `liveViews` and D12, "Everything visible
 * live"): every plugin kind a player can see or hear names how it is seen live, and the host
 * re-asks on every edit (debounced, with a deadline), keeping the last good picture with
 * "Catching up". Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { Element } from '../model';
import type { PluginContext } from './context';
import type { PluginCanvas } from './views';

/**
 * How a kind is seen live.
 *
 * - `fromFiles` (the default for a kind without an entry): the host lowers the element and
 *   shows its own live views of the files it lowers to (a function, a loot table, a tag...).
 * - `canvas`: the worker draws on a canvas ({@link LiveViewContribution.draw}).
 * - `view`: one of the plugin's views with place `liveView` ({@link LiveViewContribution.view}).
 * - `none`: nothing a player sees or hears; {@link LiveViewContribution.reason} says why.
 *
 * @experimental
 */
export type LiveViewMode = 'fromFiles' | 'canvas' | 'view' | 'none';

/**
 * What a canvas live view's `draw` receives.
 *
 * @experimental
 */
export interface LiveViewDrawInput {
  /** The element as it is now. */
  element: Element;
  /** Milliseconds since the view was shown, for moving pictures. */
  time: number;
}

/**
 * How one of the plugin's kinds is seen live. Shown in the preview panel, the Creator's Live
 * tab and the changeset sheet's See it. `msm-plugin check` and the catalogue report a visible
 * kind without one.
 *
 * @example
 * ```ts
 * const live: LiveViewContribution = { kind: 'sample:greeting', mode: 'fromFiles' };
 * ```
 *
 * @experimental
 */
export interface LiveViewContribution {
  /** The plugin's own kind. */
  kind: string;
  /** How it is seen. */
  mode: LiveViewMode;
  /** For `view`: the id of a view with place `liveView`. */
  view?: string;
  /** For `none`: why there is nothing to see, in plain words. */
  reason?: string;
  /** For `canvas`: width in pixels, at most 1024. */
  width?: number;
  /** For `canvas`: height in pixels, at most 1024. */
  height?: number;
  /**
   * For `canvas`: draws one frame. Called on every edit and, while shown, at most 30 times a
   * second when the drawing moves.
   *
   * @param input - The element and the time.
   * @param canvas - The canvas to draw on.
   * @param context - The plugin's context.
   */
  draw?(input: LiveViewDrawInput, canvas: PluginCanvas, context: PluginContext): MaybePromise<void>;
}
