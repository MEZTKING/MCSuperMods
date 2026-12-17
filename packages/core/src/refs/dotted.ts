/**
 * The dotted form of an id and its rewrite (ADR 0163 D10): what the rename needs of dotted
 * references, apart from the finder (`./dotted-references`), so the first paint carries only
 * this.
 *
 * @packageDocumentation
 */

import { normaliseReferenceId } from './reference-index';

/**
 * The dotted form of an id: `ns:a/b` as `ns.a.b`.
 *
 * @param id - The id, with or without a namespace.
 */
export function dottedId(id: string): string {
  return normaliseReferenceId(id).replace(':', '.').replaceAll('/', '.');
}

/**
 * `text` with the dotted form of `oldId` at `range` replaced by the dotted form of `newId`, or
 * `undefined` when the text there no longer is `oldId`'s dotted form.
 *
 * @param text - The string or key holding the reference.
 * @param range - The reference's range within `text`.
 * @param oldId - The renamed id.
 * @param newId - Its new id.
 */
export function rewriteDotted(
  text: string,
  range: { readonly start: number; readonly end: number },
  oldId: string,
  newId: string,
): string | undefined {
  if (text.slice(range.start, range.end) !== dottedId(oldId)) return undefined;
  return `${text.slice(0, range.start)}${dottedId(newId)}${text.slice(range.end)}`;
}
