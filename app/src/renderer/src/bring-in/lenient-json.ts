/**
 * A brought-in JSON file read as the game would (ADR 0151 D4): strict JSON first, then B1238's
 * lenient reader (`parseLenientJson`, exported by `@msm/interop`, so `pack.mcmeta` and
 * every other file are read alike) for a byte order mark, `//` and `/* *\/` comments and trailing
 * commas. What reading loses is counted for the review: comments, and a key written twice in one
 * object (the last one wins, as in the game; the census met it in 139 resource pack files).
 * Pure.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { parseLenientJson } from '@msm/interop';

/** A JSON file as read. */
export type JsonFileRead =
  | {
      readonly ok: true;
      readonly value: Json;
      /** Read as strict JSON. */
      readonly strict: boolean;
      readonly byteOrderMark: boolean;
      /** Comments were looked past: they are not kept. */
      readonly comments: boolean;
      readonly trailingCommas: boolean;
      /** Keys written twice in one object: the earlier values are not kept. */
      readonly duplicateKeys: number;
    }
  | { readonly ok: false };

const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
const looseUtf8 = new TextDecoder('utf-8');

/** The text of `bytes`: UTF-8, with bad bytes replaced rather than refused. */
function textOf(bytes: Uint8Array): string {
  try {
    return strictUtf8.decode(bytes);
  } catch {
    return looseUtf8.decode(bytes);
  }
}

/**
 * The keys written twice in one object of JSON text (strings and comments stepped over). Counts
 * only; the text is the file as written, read by a scanner that never throws.
 */
export function duplicateKeysOf(text: string): number {
  const stack: (Set<string> | null)[] = [];
  let expectKey = false;
  let count = 0;
  const n = text.length;
  let at = 0;
  while (at < n) {
    const c = text[at] as string;
    if (c === '"') {
      let end = at + 1;
      while (end < n && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      const top = stack[stack.length - 1];
      if (expectKey && top instanceof Set) {
        let key: string;
        try {
          key = JSON.parse(text.slice(at, end + 1)) as string;
        } catch {
          key = text.slice(at, end + 1);
        }
        if (top.has(key)) count += 1;
        else top.add(key);
      }
      expectKey = false;
      at = end + 1;
      continue;
    }
    if (c === '/' && text[at + 1] === '/') {
      const newline = text.indexOf('\n', at);
      at = newline === -1 ? n : newline;
      continue;
    }
    if (c === '/' && text[at + 1] === '*') {
      const close = text.indexOf('*/', at + 2);
      at = close === -1 ? n : close + 2;
      continue;
    }
    if (c === '{') {
      stack.push(new Set());
      expectKey = true;
    } else if (c === '[') {
      stack.push(null);
      expectKey = false;
    } else if (c === '}' || c === ']') {
      stack.pop();
      expectKey = false;
    } else if (c === ',') {
      expectKey = stack[stack.length - 1] instanceof Set;
    }
    at += 1;
  }
  return count;
}

/** Reads a JSON file's bytes strictly, then leniently; `ok: false` when it is not JSON at all. */
export function readJsonFile(bytes: Uint8Array): JsonFileRead {
  const text = textOf(bytes);
  try {
    const value = JSON.parse(text) as Json;
    return {
      ok: true,
      value,
      strict: true,
      byteOrderMark: false,
      comments: false,
      trailingCommas: false,
      duplicateKeys: duplicateKeysOf(text),
    };
  } catch {
    // Not strict JSON: the lenient reader below.
  }
  try {
    const lenient = parseLenientJson(text);
    return {
      ok: true,
      value: lenient.value,
      strict: false,
      byteOrderMark: lenient.byteOrderMark,
      comments: lenient.comments,
      trailingCommas: lenient.trailingCommas,
      duplicateKeys: duplicateKeysOf(text),
    };
  } catch {
    return { ok: false };
  }
}
