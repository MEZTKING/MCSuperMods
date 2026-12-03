/**
 * A plugin's own words in the app's screens (ADR 0137 D2 `text`, D10; B849): the names, titles,
 * labels and sentences a plugin shows on Home and in Settings > Plugins, in the language the
 * user reads. The worker's `context.text()` does the same inside the plugin (B842's bootstrap);
 * this is the host's side, for the words the app draws.
 *
 * - **Which language:** the app's language setting if one exists (none yet: the app's own words
 *   are English until the reserve brief B865), else the system's (`navigator.languages`), and
 *   the plugin's own words when it has none in that language.
 * - **Which words:** a plugin's `locales/<language>.json` (parsed by `manifest.ts`'s
 *   `parseLocales`) and its `text` entries from code; the file wins for the same key. A label is
 *   looked up by its own text (a plugin needs no special keys), the exact language first, then
 *   its base language (`de` for `de-AT`).
 * - **Whose words:** a plugin's words translate only that plugin's own text. They are kept by
 *   plugin id and looked up only for what that plugin gave; nothing here reaches the app's own
 *   words or another plugin's.
 *
 * @packageDocumentation
 */

/** One plugin's words: by language, then by the text or key they replace. */
export type PluginWords = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** No words: every text is shown as the plugin wrote it. */
export const NO_WORDS: PluginWords = Object.freeze({});

/** The longest text a plugin's word may be; a longer one is cut. */
export const PLUGIN_WORD_MAX = 2_000;

/**
 * The language the plugins' words are shown in: the app's own setting when one is given, else
 * the system's first language, else `en`.
 *
 * @param appSetting - The app's language setting (the app has none yet: `undefined`).
 * @param system - The system's languages (default `navigator.languages`, then `navigator.language`).
 */
export function pluginLanguage(
  appSetting?: string | null,
  system: readonly string[] = systemLanguages(),
): string {
  if (typeof appSetting === 'string' && appSetting.trim() !== '') return appSetting.trim();
  const first = system.find((language) => typeof language === 'string' && language !== '');
  return first ?? 'en';
}

/** The system's languages, most wanted first; `[]` without a `navigator`. */
export function systemLanguages(): string[] {
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } })
    .navigator;
  if (nav === undefined) return [];
  const list = [...(nav.languages ?? [])];
  if (list.length === 0 && typeof nav.language === 'string') list.push(nav.language);
  return list;
}

/** The language with the same base, case-folded (`de-at` and `de-AT` are one). */
function findLanguage(words: PluginWords, language: string): Readonly<Record<string, string>> {
  const exact = words[language];
  if (exact !== undefined) return exact;
  const lower = language.toLowerCase();
  for (const [tag, strings] of Object.entries(words)) {
    if (tag.toLowerCase() === lower) return strings;
  }
  return {};
}

/**
 * One of a plugin's own words in `language`: the exact language, then its base language, then
 * the text itself. `{name}` is replaced by `values.name` when given.
 */
export function translate(
  words: PluginWords,
  language: string,
  text: string,
  values?: Readonly<Record<string, string | number>>,
): string {
  const base = language.split('-')[0] ?? language;
  const exact = findLanguage(words, language);
  const found = Object.hasOwn(exact, text)
    ? exact[text]
    : Object.hasOwn(findLanguage(words, base), text)
      ? findLanguage(words, base)[text]
      : undefined;
  const chosen = typeof found === 'string' && found !== '' ? found.slice(0, PLUGIN_WORD_MAX) : text;
  if (values === undefined) return chosen;
  return chosen.replace(/\{([A-Za-z0-9_.-]+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole,
  );
}

/**
 * Joins a plugin's words from its locale files and its `text` entries from code (each
 * `{ language, strings }`); the files win for the same key. Entries that are not words are left
 * out.
 */
export function joinWords(
  files: PluginWords | undefined,
  fromCode: readonly { data: Readonly<Record<string, unknown>> }[] = [],
): PluginWords {
  const out: Record<string, Record<string, string>> = Object.create(null) as Record<
    string,
    Record<string, string>
  >;
  const add = (language: string, strings: Readonly<Record<string, unknown>>, wins: boolean) => {
    const into = out[language] ?? (Object.create(null) as Record<string, string>);
    out[language] = into;
    for (const [key, value] of Object.entries(strings)) {
      if (typeof value !== 'string') continue;
      if (!wins && Object.hasOwn(into, key)) continue;
      into[key] = value;
    }
  };
  for (const entry of fromCode) {
    const { language, strings } = entry.data;
    if (typeof language !== 'string' || language === '') continue;
    if (typeof strings !== 'object' || strings === null || Array.isArray(strings)) continue;
    add(language, strings as Record<string, unknown>, false);
  }
  for (const [language, strings] of Object.entries(files ?? {})) add(language, strings, true);
  return out;
}

/** Translates one plugin's words: `say(text)` in the language chosen. */
export interface PluginWordsReader {
  readonly language: string;
  say(text: string, values?: Readonly<Record<string, string | number>>): string;
}

/** A reader of one plugin's words in `language`. */
export function wordsReader(words: PluginWords, language: string): PluginWordsReader {
  return {
    language,
    say: (text, values) => translate(words, language, text, values),
  };
}
