/**
 * Fixes for a plugin's own problems (ADR 0137 D2 `fixes`): Things to fix shows Show me and
 * Fix it for them as for the app's own. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { Problem } from '../problems';
import type { Changeset } from './changeset';
import type { PluginContext } from './context';

/**
 * The plain sentence and one-step fix of one of the plugin's own problem codes. Fix it is a
 * user action: the changeset is applied by ADR 0137 D5's rules (`project:write`).
 *
 * @example
 * ```ts
 * const fix: FixContribution = {
 *   code: 'sample.empty-message',
 *   sentence: 'This greeting says nothing.',
 *   button: 'Say hello',
 *   fix: (problem) =>
 *     problem.elementId === undefined
 *       ? null
 *       : { title: 'Say hello', changes: [{ op: 'set', elementId: problem.elementId, path: ['message'], value: 'Hello' }] },
 * };
 * ```
 *
 * @experimental
 */
export interface FixContribution {
  /** A problem code of the plugin's own (it starts with the plugin's namespace). */
  code: string;
  /** What is wrong, in one plain sentence, shown in place of the problem's message. */
  sentence: string;
  /** The Fix it button's label, in plain words. */
  button: string;
  /**
   * Works out the fix; `null` when this problem cannot be fixed in one step after all.
   *
   * @param problem - The problem, as reported.
   * @param context - The plugin's context.
   * @returns The changes, or `null`.
   */
  fix(problem: Problem, context: PluginContext): MaybePromise<Changeset | null>;
}
