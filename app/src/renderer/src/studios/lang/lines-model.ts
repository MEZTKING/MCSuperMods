/**
 * **Minecraft's lines** (ADR 0150 D5; B1227), as pure code: Minecraft's own lines of a language
 * beside the user's change of them. A change of Minecraft's words is the language element of the
 * `minecraft` namespace (`minecraft:<code>`), and it holds only the lines the user changed: the
 * game merges a language file line by line across packs (verify at implementation, the spike
 * B1223 S1), so Minecraft's other lines stay the game's own.
 *
 * Where Minecraft's language file is: English in the client jar (`assets/minecraft/<lang>/en_us.json`),
 * every other language in the launcher's asset store (`minecraft/<lang>/<code>.json`). Both are
 * read from the user's own game when asked (ADR 0150 D2) and never kept beyond this run's memory.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The language Minecraft keeps in its jar; the others come from the asset store. */
export const JAR_LANGUAGE = 'en_us';

/** The language code of a language element (`minecraft:de_de` is `de_de`). */
export function languageCodeOf(id: string): string {
  return id.slice(id.indexOf(':') + 1);
}

/**
 * Where Minecraft's file of language `code` is, as the reader takes it: the jar path first (only
 * English is there today), then the asset store's key. `langFolder` is the target's folder record
 * for languages (`folders.resource.lang`).
 */
export function minecraftLanguagePaths(code: string, langFolder: string): string[] {
  const jar = `assets/minecraft/${langFolder}/${code}.json`;
  const store = `minecraft/${langFolder}/${code}.json`;
  return code === JAR_LANGUAGE ? [jar, store] : [store, jar];
}

/** The pack path of Minecraft's language file (what a change at its place replaces line by line). */
export function minecraftLanguagePackPath(code: string, langFolder: string): string {
  return `assets/minecraft/${langFolder}/${code}.json`;
}

/** The lines of a language file's bytes (only text lines), or `null` when it is not one. */
export function parseLanguage(bytes: Uint8Array | null): Record<string, string> | null {
  if (bytes === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (!isObject(parsed)) return null;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

/** One line of the list: Minecraft's text and the user's. */
export interface LanguageLine {
  readonly key: string;
  /** Minecraft's text, or `null` for a line Minecraft does not have (one the user adds). */
  readonly minecraft: string | null;
  /** The user's text, or `null` where the change keeps Minecraft's. */
  readonly yours: string | null;
}

/**
 * Every line of Minecraft's (in Minecraft's order), then the change's lines Minecraft does not
 * have, each with both texts.
 */
export function languageLines(
  minecraft: Readonly<Record<string, string>> | null,
  change: Json,
): LanguageLine[] {
  const own = isObject(change) ? change : {};
  const out: LanguageLine[] = [];
  for (const [key, text] of Object.entries(minecraft ?? {})) {
    const yours = own[key];
    out.push({ key, minecraft: text, yours: typeof yours === 'string' ? yours : null });
  }
  for (const [key, value] of Object.entries(own)) {
    if (minecraft !== null && Object.hasOwn(minecraft, key)) continue;
    out.push({ key, minecraft: null, yours: typeof value === 'string' ? value : null });
  }
  return out;
}

/** What a search looks at besides a line's key and texts: the thing it names, in words. */
export type LineName = (key: string) => string;

/**
 * The lines matching every word of `query` in the key, Minecraft's text, the user's text or the
 * name of the thing it names; with `changedOnly`, only the lines the user changed.
 */
export function filterLines(
  lines: readonly LanguageLine[],
  query: string,
  nameOf: LineName,
  changedOnly = false,
): LanguageLine[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return lines.filter((line) => {
    if (changedOnly && line.yours === null) return false;
    if (words.length === 0) return true;
    const haystack =
      `${line.key} ${line.minecraft ?? ''} ${line.yours ?? ''} ${nameOf(line.key)}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * The value a line edit writes into the change: the text, or `undefined` (the line goes, so
 * Minecraft's is used) when it is Minecraft's own text or left empty. The element holds only
 * changed lines (D5).
 */
export function lineValue(text: string, minecraft: string | null): string | undefined {
  if (text === '') return undefined;
  if (minecraft !== null && text === minecraft) return undefined;
  return text;
}

/** How many of the change's lines differ from Minecraft's. */
export function changedCount(lines: readonly LanguageLine[]): number {
  return lines.filter((line) => line.yours !== null && line.yours !== line.minecraft).length;
}

/** How many lines the list shows at first, and adds each time Show more is pressed. */
export const LINES_PAGE = 100;
