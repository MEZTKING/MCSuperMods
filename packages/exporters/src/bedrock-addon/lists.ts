/**
 * The add-on's shared lists and their writers (ADR 0155 D8): JSON with sorted keys, the
 * language files' lines, `texts/languages.json` and `blocks.json`, and the grouping of every
 * element's shared entries by the part that writes them. The part modules (pictures, words,
 * sounds) use the same writers, so every list has one form.
 *
 * Owner: B1303.
 */

import type { BedrockAddonFacts, BedrockSharedEntry, Json } from '@msm/plugin-api';

const encoder = new TextEncoder();

/** A copy of a JSON value with every object's keys sorted. */
export function sortKeys(value: Json): Json {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    const out: { [key: string]: Json } = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key] as Json);
    return out;
  }
  return value;
}

/** A JSON document's bytes: keys sorted, two spaces, a newline at the end. @experimental */
export function jsonBytes(value: Json): Uint8Array {
  return encoder.encode(`${JSON.stringify(sortKeys(value), null, 2)}\n`);
}

/** Text as UTF-8 bytes. */
export function textBytes(text: string): Uint8Array {
  return encoder.encode(text);
}

/** One line of a `.lang` file. */
export interface LangLine {
  key: string;
  text: string;
}

/**
 * A `.lang` file: `key=words` lines sorted by key, one a key (the first wins), line breaks in
 * the words made spaces. @experimental
 */
export function langText(lines: readonly LangLine[]): string {
  const byKey = new Map<string, string>();
  for (const line of lines) {
    if (!byKey.has(line.key)) byKey.set(line.key, line.text.replace(/\r?\n/g, ' '));
  }
  const keys = [...byKey.keys()].sort();
  return keys.map((key) => `${key}=${byKey.get(key)}\n`).join('');
}

/** `texts/languages.json`: the language codes written, sorted. @experimental */
export function languagesJson(codes: Iterable<string>): Json {
  return [...new Set(codes)].sort();
}

/**
 * `blocks.json` (the resource pack's block list): each block's sound group, with the facts'
 * format version. @experimental
 */
export function blocksJson(
  entries: readonly Extract<BedrockSharedEntry, { kind: 'block_sound' }>[],
  facts: BedrockAddonFacts,
): Json {
  const out: { [key: string]: Json } = {};
  const version = facts.formatVersions.blocks_list;
  if (version !== null) out.format_version = version;
  for (const entry of entries) {
    if (out[entry.block] === undefined) out[entry.block] = { sound: entry.sound };
  }
  return out;
}

/** Which part of the add-on writes a shared entry. @experimental */
export type BedrockEntryPart = 'pictures' | 'sounds' | 'words' | 'blocks';

/** The part that writes an entry of this kind. */
export function partOfEntry(entry: BedrockSharedEntry): BedrockEntryPart {
  switch (entry.kind) {
    case 'picture':
    case 'flipbook':
      return 'pictures';
    case 'sound':
    case 'entity_sound':
      return 'sounds';
    case 'language':
      return 'words';
    case 'block_sound':
      return 'blocks';
  }
}

/** Entries grouped by the part that writes them, each in its given order. */
export function entriesByPart<T extends { entry: BedrockSharedEntry }>(
  entries: readonly T[],
): Record<BedrockEntryPart, T[]> {
  const out: Record<BedrockEntryPart, T[]> = { pictures: [], sounds: [], words: [], blocks: [] };
  for (const item of entries) out[partOfEntry(item.entry)].push(item);
  return out;
}
