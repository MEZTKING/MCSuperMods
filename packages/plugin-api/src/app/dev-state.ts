/**
 * Dev mode's state handover (ADR 0137 D11, B859 and B860): what a plugin keeps in its own memory
 * across a restart while its maker is building it. Since 1.32.0.
 *
 * @packageDocumentation
 */

import type { Json } from '../json';

/**
 * A plugin's own memory, handed from the old worker to the new one when dev mode starts the
 * plugin again after its files changed (**Load a plugin I am building…**). The host calls
 * `save` in the worker that is about to stop and `restore` in the one that replaces it, each
 * with a deadline of one second; a failure in either is ignored and the plugin starts afresh.
 * Only dev mode calls them: an installed plugin never hears them, so keep nothing here a user
 * needs (that belongs in `context.storage`). The value crosses as JSON, at most the host's
 * message limit.
 *
 * @example
 * ```ts
 * let count = 0;
 * definePlugin({
 *   id: 'ann.counter',
 *   apiVersion: '^1.32.0',
 *   contributes: {
 *     devState: { save: () => count, restore: (value) => { count = Number(value) || 0; } },
 *   },
 * });
 * ```
 *
 * @experimental
 */
export interface DevStateContribution {
  /** Returns what the plugin wants back after a restart. */
  save(): Json;
  /** Receives what {@link DevStateContribution.save} returned in the worker before. */
  restore(value: Json): void;
}
