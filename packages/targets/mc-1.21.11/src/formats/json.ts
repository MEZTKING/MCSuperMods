/**
 * Small helpers shared by the format converters: JSON shapes, ids, and the notes a conversion
 * keeps of what it dropped or refused.
 */

import type { Json, JsonObject } from '@msm/plugin-api';

/** Whether `value` is a JSON object (not an array, not null). */
export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `id` without a `minecraft:` prefix, for comparing vanilla ids written either way. */
export const bare = (id: unknown): string =>
  typeof id === 'string' ? id.replace(/^minecraft:/, '') : '';

/** `id` with its namespace, `minecraft:` when it has none. */
export const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** `value` as a list: a list as it is, anything else as a list of one. */
export const asList = (value: Json): Json[] => (Array.isArray(value) ? value : [value]);

/** A copy of `object` with each key of `renames` renamed, in the same key order. */
export function renameKeys(
  object: JsonObject,
  renames: Readonly<Record<string, string>>,
): JsonObject {
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(object)) out[renames[key] ?? key] = value;
  return out;
}

/** A copy of `object` without `keys`. */
export function without(object: JsonObject, ...keys: string[]): JsonObject {
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(object)) if (!keys.includes(key)) out[key] = value;
  return out;
}

/** Thrown inside a converter when the whole file cannot come to the target. */
export class Refused extends Error {
  readonly what: string;

  constructor(what: string) {
    super(what);
    this.name = 'Refused';
    this.what = what;
  }
}

/**
 * What one file's conversion left out: each `drop` is a part kept out of the file, each
 * `refuse` (thrown as {@link Refused}) keeps the whole file out. `what` is a plain phrase that
 * starts a sentence, such as `The dragon fight of a dimension type`.
 */
export class Notes {
  readonly dropped: string[] = [];

  /** Notes `what` as left out of the file. */
  drop(what: string): void {
    if (!this.dropped.includes(what)) this.dropped.push(what);
  }

  /** Stops the conversion: the file cannot come, because of `what`. */
  refuse(what: string): never {
    throw new Refused(what);
  }
}

/** Converts each item of a list, or the one value given as a list of one. */
export function mapList(value: Json, convert: (item: Json) => Json): Json[] {
  return asList(value).map(convert);
}
