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

/** What {@link mergeSharedList} gives. @experimental */
export interface SharedListMerge {
  /** The merged list: the add-on's own entries, then the project's that do not meet one. */
  json: Json;
  /** The places (JSON pointers into the add-on's list) where the project's file differs. */
  clashes: string[];
}

const isListObject = (value: Json | undefined): value is { [key: string]: Json } =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const sameJson = (a: Json, b: Json): boolean =>
  JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

function mergeListValue(
  msm: Json,
  own: Json,
  pointer: string,
  identity: string | undefined,
  clashes: string[],
): Json {
  if (isListObject(msm) && isListObject(own)) {
    const out: { [key: string]: Json } = { ...msm };
    for (const [key, value] of Object.entries(own)) {
      const at = `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
      out[key] = Object.hasOwn(msm, key)
        ? mergeListValue(msm[key] as Json, value, at, identity, clashes)
        : value;
    }
    return out;
  }
  if (pointer === '' && Array.isArray(msm) && Array.isArray(own)) {
    const keyOf = (item: Json): string =>
      identity !== undefined && isListObject(item) && typeof item[identity] === 'string'
        ? `${identity}:${item[identity]}`
        : JSON.stringify(sortKeys(item));
    const out = [...msm];
    for (const item of own) {
      const index = out.findIndex((other) => keyOf(other) === keyOf(item));
      if (index === -1) out.push(item);
      else if (!sameJson(out[index] as Json, item)) clashes.push(`/${index}`);
    }
    return out;
  }
  if (!sameJson(msm, own)) clashes.push(pointer);
  return msm;
}

/**
 * Merges a shared list the project gives as a file of its own (ADR 0160 D4 as found, BPQ5) with
 * the list the add-on writes from its elements: by key, the add-on's entries first. Objects merge
 * field by field; a list at the top (the flipbooks) takes the project's entries the add-on's do
 * not hold, matched by `identity`; wherever both give a different value, the add-on's is kept
 * and the place is named, so the assembler can warn.
 *
 * @param msm - The list the add-on writes.
 * @param own - The project's file, read as JSON.
 * @param identity - For a list at the top, the field that names an entry (`flipbook_texture`).
 * @experimental
 */
export function mergeSharedList(msm: Json, own: Json, identity?: string): SharedListMerge {
  const clashes: string[] = [];
  const json = mergeListValue(msm, own, '', identity, clashes);
  return { json, clashes };
}
