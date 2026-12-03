/**
 * Export steps (ADR 0137 D2 `exportSteps`, permission `game:hooks`): run after lowering and
 * before the validation gate. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { OutputFile } from '../output';
import type { Problem } from '../problems';
import type { TargetFacts } from '../target';
import type { PluginContext } from './context';

/**
 * What an export step receives.
 *
 * @experimental
 */
export interface ExportStepInput {
  /** Every lowered file of the project, merged, in a stable order. Read only. */
  files: readonly OutputFile[];
  /** The paths of the files the step's own kinds produced: the only files it may replace. */
  ownFiles: readonly string[];
  /** The facts of the target being exported for. */
  target: TargetFacts;
  /** The id of the exporter running, such as `vanilla-packs`. */
  exporterId: string;
}

/**
 * What an export step returns. Everything still passes the validation gate.
 *
 * @experimental
 */
export interface ExportStepResult {
  /** New files; a path that already exists refuses the whole step. */
  add?: OutputFile[];
  /** Files that replace files of {@link ExportStepInput.ownFiles}; any other path refuses the whole step. */
  replace?: OutputFile[];
  /** Problems; an error blocks the export as a validator's does. */
  problems?: Problem[];
}

/**
 * A step between lowering and the validation gate. 30 s a step
 * ({@link APP_PLUGIN_DEADLINES_MS}`.exportStep`).
 *
 * @example
 * ```ts
 * const step: ExportStepContribution = {
 *   id: 'sample.greetings.credits',
 *   kinds: ['sample:greeting'],
 *   step: () => ({ problems: [] }),
 * };
 * ```
 *
 * @experimental
 */
export interface ExportStepContribution {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** The plugin's own kinds whose files the step may replace. */
  kinds: readonly string[];
  /**
   * Runs the step.
   *
   * @param input - The files, the step's own paths and the target.
   * @param context - The plugin's context.
   * @returns Files to add or replace, and problems.
   */
  step(input: ExportStepInput, context: PluginContext): MaybePromise<ExportStepResult>;
}
