/**
 * Hooks (ADR 0137 D2 `hooks`): notifications with a 2 s deadline. They cannot stop or delay
 * opening or saving; `beforeExport` and `beforePlay` may return problems (an error blocks, as a
 * validator's does); any hook may return suggestions, shown in Things to fix as
 * "<plugin> suggests …" and never applied by themselves. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { ResourceLocation } from '../json';
import type { Problem } from '../problems';
import type { Changeset } from './changeset';
import type { PluginContext } from './context';

/**
 * When a hook runs. `beforeExport`, `beforePlay`, `exported` and `playStarted` need
 * `game:hooks`.
 *
 * - `opened`: a project was opened.
 * - `saved`: the project was saved.
 * - `elementChanged`: elements of {@link HookContribution.kinds} changed (500 ms after the last
 *   edit).
 * - `beforeExport`, `exported`: before and after an export.
 * - `beforePlay`, `playStarted`: before Play starts the game, and once it has.
 *
 * @experimental
 */
export type HookName =
  | 'opened'
  | 'saved'
  | 'elementChanged'
  | 'beforeExport'
  | 'exported'
  | 'beforePlay'
  | 'playStarted';

/**
 * What a hook receives.
 *
 * @experimental
 */
export type HookEvent =
  | { hook: 'opened' }
  | { hook: 'saved' }
  | { hook: 'elementChanged'; elementIds: readonly ResourceLocation[] }
  | { hook: 'beforeExport'; exporterId: string }
  | { hook: 'exported'; exporterId: string; ok: boolean }
  | { hook: 'beforePlay' }
  | { hook: 'playStarted' };

/**
 * A change a hook suggests; the user sees it in Things to fix with Do it and No thanks.
 *
 * @experimental
 */
export interface HookSuggestion {
  /** What it would do, in one plain sentence, after "<plugin> suggests". */
  sentence: string;
  /** The changes made on Do it (`project:write`). */
  changeset: Changeset;
}

/**
 * What a hook may return.
 *
 * @experimental
 */
export interface HookResult {
  /** For `beforeExport` and `beforePlay` only: an error blocks the export or Play. */
  problems?: Problem[];
  /** Changes suggested to the user. */
  suggestions?: HookSuggestion[];
}

/**
 * A hook. A slow hook is skipped with a line in the inspector, never waited for on open or save.
 *
 * @example
 * ```ts
 * const hook: HookContribution = {
 *   id: 'sample.greetings.check-before-export',
 *   on: 'beforeExport',
 *   run: () => ({ problems: [] }),
 * };
 * ```
 *
 * @experimental
 */
export interface HookContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** When it runs. */
  on: HookName;
  /** For `elementChanged`: the kinds whose elements it watches (required for that hook). */
  kinds?: readonly string[];
  /**
   * Runs the hook.
   *
   * @param event - What happened.
   * @param context - The plugin's context; a hook is not a user action, so it cannot change the
   *   project, only suggest.
   * @returns Problems and suggestions, or nothing.
   */
  run(event: HookEvent, context: PluginContext): MaybePromise<HookResult | undefined>;
}
