/**
 * AI helper tools from plugins (ADR 0137 D2 `aiTools`, D8): offered to the helper as
 * `plugin_<id>_<name>` with permission `ai:tools`, outside its pinned prompt and under a cap
 * of their own. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { MaybePromise } from '../async';
import type { Json, JsonObject } from '../json';
import type { Changeset } from './changeset';
import type { PluginContext } from './context';

/**
 * What an AI tool returns: data the helper reads (wrapped and marked as data from a plugin,
 * never instructions), or a changeset that becomes a card in the helper's tray for the user to
 * accept.
 *
 * @experimental
 */
export type AiToolResult = { data: Json } | { changeset: Changeset };

/**
 * A skill a plugin gives the AI helper. A tool sees only its input and what its permissions
 * give; never the key, the conversation or other tools' results. Descriptions and schemas count
 * toward 1,500 characters a plugin ({@link APP_PLUGIN_LIMITS}).
 *
 * @example
 * ```ts
 * const tool: AiToolContribution = {
 *   name: 'count_greetings',
 *   description: 'Counts the greetings in the mod.',
 *   input: { type: 'object', properties: {}, additionalProperties: false },
 *   run: async (_input, context) => ({ data: (await context.project.list({ kinds: ['sample:greeting'] })).total }),
 * };
 * ```
 *
 * @experimental
 */
export interface AiToolContribution {
  /** The tool's name, `/^[a-z][a-z0-9_]{0,39}$/`; offered as `plugin_<id>_<name>`. */
  name: string;
  /** What the tool does and when to use it, for the helper. */
  description: string;
  /** A JSON schema (object) of the input; the host checks the input before the worker sees it. */
  input: JsonObject;
  /**
   * Runs the tool.
   *
   * @param input - The checked input.
   * @param context - The plugin's context.
   * @returns Data, or a changeset.
   */
  run(input: Json, context: PluginContext): MaybePromise<AiToolResult>;
}
