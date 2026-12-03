/**
 * A plugin's own words in other languages (ADR 0137 D2 `text`, D10): `locales/<language>.json`
 * files in the package. The app's own words are not replaceable yet. Since 1.31.0.
 *
 * @packageDocumentation
 */

/**
 * The contents of one `locales/<language>.json` file: the plugin's own words by key.
 *
 * Keys are the plugin's own: either the words as the plugin writes them in its manifest and
 * contributions (a label is looked up by its own text, so labels need no special form), or
 * keys the plugin uses only through {@link PluginContext.text}. `{name}` in a value is replaced
 * by the value given for `name`.
 *
 * @example
 * ```json
 * { "Message": "Nachricht", "greeting.count": "{count} Grüße" }
 * ```
 *
 * @experimental
 */
export type PluginLocaleFile = Readonly<Record<string, string>>;

/**
 * One language of a plugin's words. Chosen by the app's language setting if one exists, else
 * the system's, falling back to the plugin's own words.
 *
 * @experimental
 */
export interface PluginLocale {
  /** A BCP 47 language tag, such as `de` or `en-GB`. */
  language: string;
  /** The words. */
  strings: PluginLocaleFile;
}
