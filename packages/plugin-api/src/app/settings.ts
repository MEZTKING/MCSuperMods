/**
 * Settings pages (ADR 0137 D2 `settingsPages`, Tier 1): drawn by the host under
 * Settings > Plugins > the plugin; the values are kept by the host and handed to the plugin as
 * {@link PluginContext.settings}. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { Json } from '../json';

/**
 * One setting.
 *
 * - `boolean`: a switch.
 * - `number`: a number, with `min`, `max` and `step`.
 * - `string`: text, at most `maxLength` characters.
 * - `choice`: one of `choices`.
 * - `colour`: `#rrggbb`.
 *
 * @experimental
 */
export type SettingsField = SettingsFieldBase &
  (
    | { type: 'boolean'; default: boolean }
    | { type: 'number'; default: number; min?: number; max?: number; step?: number }
    | { type: 'string'; default: string; maxLength?: number }
    | { type: 'choice'; default: string; choices: readonly { value: string; label: string }[] }
    | { type: 'colour'; default: string }
  );

/**
 * What every setting shares.
 *
 * @experimental
 */
export interface SettingsFieldBase {
  /** The key in {@link PluginContext.settings}, unique in the plugin. */
  key: string;
  /** The label, in plain words. */
  label: string;
  /** One sentence under it. */
  help?: string;
  /** Shown under More options. */
  moreOptions?: boolean;
}

/**
 * A page of settings: either fields, or the mcdoc type of one of the plugin's own schemas
 * drawn with the schema form and labelled by `labels`.
 *
 * @example
 * ```ts
 * const page: SettingsPage = {
 *   id: 'sample.greetings.settings',
 *   title: 'Greetings',
 *   fields: [{ key: 'loud', label: 'Say it in bold', type: 'boolean', default: false }],
 * };
 * ```
 *
 * @experimental
 */
export interface SettingsPage {
  /** Unique in the plugin, starting with the plugin's namespace. */
  id: string;
  /** The page's title, in plain words. */
  title: string;
  /** One sentence under the title. */
  sentence?: string;
  /** The settings. One of `fields` and `schema`. */
  fields?: readonly SettingsField[];
  /** An mcdoc type path in the plugin's own schemas. One of `fields` and `schema`. */
  schema?: string;
  /** Plain labels for the schema's fields, by RFC 6901 pointer. */
  labels?: Readonly<Record<string, string>>;
  /** The values used before the user chose any, for `schema`. */
  defaults?: Readonly<Record<string, Json>>;
}
