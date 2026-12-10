/**
 * `pack.mcmeta` read leniently (ADR 0151 D2 and D4): a byte order mark, `//` and `/* *\/`
 * comments and trailing commas are taken, as many real packs have them. Every form of a format
 * is read: `pack_format`, `supported_formats` as a number, a `[min, max]` list or a
 * `{ min_inclusive, max_inclusive }` object, `min_format` and `max_format` as a number or a
 * `[major, minor]` list, the overlays' entries with their formats, the filter and the features.
 * No format number is named here; the caller compares with the targets' facts.
 *
 * @packageDocumentation
 */

import type { Json, PackFormat } from '@msm/plugin-api';

/** What the lenient reader had to look past. */
export interface LenientJsonNotes {
  /** A UTF-8 byte order mark at the start. */
  byteOrderMark: boolean;
  /** `//` or `/* *\/` comments, which are not kept. */
  comments: boolean;
  /** A comma before a closing `}` or `]`. */
  trailingCommas: boolean;
}

/** JSON read by {@link parseLenientJson}. */
export interface LenientJson extends LenientJsonNotes {
  value: Json;
}

/**
 * Reads JSON that may have a byte order mark, comments and trailing commas. Strings are left
 * exactly as written.
 *
 * @throws SyntaxError When the text is not JSON even so.
 */
export function parseLenientJson(text: string): LenientJson {
  const byteOrderMark = text.charCodeAt(0) === 0xfeff;
  const source = byteOrderMark ? text.slice(1) : text;
  let out = '';
  let comments = false;
  let trailingCommas = false;
  let at = 0;
  let copiedTo = 0;
  /** Where the last comma outside a string was written in `out`, while only space follows. */
  let pendingComma = -1;
  const n = source.length;
  while (at < n) {
    const c = source[at] as string;
    if (c === '"') {
      let end = at + 1;
      while (end < n && source[end] !== '"') end += source[end] === '\\' ? 2 : 1;
      at = Math.min(n, end + 1);
      pendingComma = -1;
      continue;
    }
    if (c === '/' && (source[at + 1] === '/' || source[at + 1] === '*')) {
      out += source.slice(copiedTo, at);
      const block = source[at + 1] === '*';
      let end: number;
      if (block) {
        const close = source.indexOf('*/', at + 2);
        if (close === -1) throw new SyntaxError('A comment is never closed.');
        end = close + 2;
      } else {
        const newline = source.indexOf('\n', at + 2);
        end = newline === -1 ? n : newline;
      }
      out += ' ';
      comments = true;
      at = end;
      copiedTo = end;
      continue;
    }
    if (c === ',') {
      out += source.slice(copiedTo, at);
      pendingComma = out.length;
      out += ',';
      at += 1;
      copiedTo = at;
      continue;
    }
    if ((c === '}' || c === ']') && pendingComma !== -1) {
      out += source.slice(copiedTo, at);
      out = `${out.slice(0, pendingComma)} ${out.slice(pendingComma + 1)}`;
      trailingCommas = true;
      copiedTo = at;
      pendingComma = -1;
    } else if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') {
      pendingComma = -1;
    }
    at += 1;
  }
  out += source.slice(copiedTo);
  const value = JSON.parse(out) as Json;
  return { value, byteOrderMark, comments, trailingCommas };
}

/** {@link parseLenientJson} over UTF-8 bytes. */
export function parseLenientJsonBytes(bytes: Uint8Array): LenientJson {
  return parseLenientJson(new TextDecoder('utf-8').decode(bytes));
}

/** A range of pack formats, both ends included. */
export interface PackFormatRange {
  min: PackFormat;
  max: PackFormat;
}

/** One overlay: a folder whose files win over the pack's own on the formats given. */
export interface PackOverlay {
  /** The overlay's folder at the pack's top. */
  directory: string;
  /** The formats it applies to, from `formats` or `min_format` and `max_format`. */
  formats: PackFormatRange | null;
}

/** One rule of `filter.block`: files of the packs below it that match are hidden. */
export interface PackFilterRule {
  /** A regular expression over namespaces, as the pack wrote it. */
  namespace?: string;
  /** A regular expression over paths, as the pack wrote it. */
  path?: string;
}

/** `pack.mcmeta` as read. */
export interface PackMeta {
  /** `pack.pack_format`. */
  packFormat: PackFormat | null;
  /** `pack.supported_formats`, in whichever form it was written. */
  supportedFormats: PackFormatRange | null;
  /** `pack.min_format`. */
  minFormat: PackFormat | null;
  /** `pack.max_format`. */
  maxFormat: PackFormat | null;
  /**
   * The formats the pack says it works on: `min_format` to `max_format` when present, else
   * `supported_formats`, else `pack_format` alone.
   */
  range: PackFormatRange | null;
  /** `pack.description` as written (text or a text component). */
  description: Json | null;
  /** The description's plain words. */
  descriptionText: string;
  /** `overlays.entries`. */
  overlays: PackOverlay[];
  /** `filter.block`. */
  filter: PackFilterRule[];
  /** `features.enabled`. */
  features: string[];
  /** What the lenient reader looked past. */
  lenient: LenientJsonNotes;
  /** Parts written in a form MSM does not read, one sentence each. */
  problems: string[];
  /** The whole file as read, for keeping its other sections. */
  json: Json;
}

/** {@link readPackMeta}'s answer. */
export type ReadPackMetaResult = { ok: true; meta: PackMeta } | { ok: false; reason: string };

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWhole(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** A format written as a number or as `[major]` or `[major, minor]`; `null` otherwise. */
export function packFormatOf(value: unknown): PackFormat | null {
  if (isWhole(value)) return { major: value, minor: 0 };
  if (Array.isArray(value) && (value.length === 1 || value.length === 2)) {
    const [major, minor = 0] = value;
    if (isWhole(major) && isWhole(minor)) return { major, minor };
  }
  return null;
}

/**
 * A range written as a number, a `[min, max]` list of numbers or of `[major, minor]` lists, or a
 * `{ min_inclusive, max_inclusive }` object; `null` otherwise.
 */
export function packFormatRangeOf(value: unknown): PackFormatRange | null {
  const single = isWhole(value) ? packFormatOf(value) : null;
  if (single !== null) return { min: single, max: single };
  let min: PackFormat | null = null;
  let max: PackFormat | null = null;
  if (Array.isArray(value) && value.length === 2) {
    min = packFormatOf(value[0]);
    max = packFormatOf(value[1]);
  } else if (isObject(value)) {
    min = packFormatOf(value.min_inclusive);
    max = packFormatOf(value.max_inclusive);
  }
  if (min === null || max === null || compareFormats(min, max) > 0) return null;
  return { min, max };
}

/** Negative, zero or positive as `a` is before, equal to or after `b`. */
export function compareFormats(a: PackFormat, b: PackFormat): number {
  return a.major !== b.major ? a.major - b.major : a.minor - b.minor;
}

/** Whether `format` lies inside `range`. */
export function formatInRange(format: PackFormat, range: PackFormatRange): boolean {
  return compareFormats(range.min, format) <= 0 && compareFormats(format, range.max) <= 0;
}

/** A text component's plain words (`text`, `translate`'s key, `extra` and lists in order). */
export function plainTextOf(value: Json | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((part) => plainTextOf(part)).join('');
  const own =
    typeof value.text === 'string'
      ? value.text
      : typeof value.translate === 'string'
        ? typeof value.fallback === 'string'
          ? value.fallback
          : value.translate
        : '';
  const extra = Array.isArray(value.extra) ? plainTextOf(value.extra) : '';
  return own + extra;
}

function rangeFromMinMax(
  minValue: unknown,
  maxValue: unknown,
  what: string,
  problems: string[],
): { min: PackFormat | null; max: PackFormat | null; range: PackFormatRange | null } {
  const min = minValue === undefined ? null : packFormatOf(minValue);
  const max = maxValue === undefined ? null : packFormatOf(maxValue);
  if (minValue !== undefined && min === null)
    problems.push(`The ${what} lowest format is not a format number.`);
  if (maxValue !== undefined && max === null)
    problems.push(`The ${what} highest format is not a format number.`);
  if (min !== null && max !== null) {
    if (compareFormats(min, max) > 0) {
      problems.push(`The ${what} lowest format is above its highest.`);
      return { min, max, range: null };
    }
    return { min, max, range: { min, max } };
  }
  return { min, max, range: null };
}

/**
 * Reads `pack.mcmeta`'s bytes. Fields in a form MSM does not read are left `null` with a
 * sentence in `problems`; only a file that is not JSON, or has no `pack` section, is refused.
 */
export function readPackMeta(bytes: Uint8Array): ReadPackMetaResult {
  let parsed: LenientJson;
  try {
    parsed = parseLenientJsonBytes(bytes);
  } catch {
    return { ok: false, reason: 'The pack’s pack.mcmeta file is not readable JSON.' };
  }
  const { value: json, ...lenient } = parsed;
  if (!isObject(json) || !isObject(json.pack)) {
    return { ok: false, reason: 'The pack’s pack.mcmeta file has no pack section.' };
  }
  const pack = json.pack;
  const problems: string[] = [];
  const packFormat = pack.pack_format === undefined ? null : packFormatOf(pack.pack_format);
  if (pack.pack_format !== undefined && packFormat === null) {
    problems.push('The pack’s format is not a format number.');
  }
  const supportedFormats =
    pack.supported_formats === undefined ? null : packFormatRangeOf(pack.supported_formats);
  if (pack.supported_formats !== undefined && supportedFormats === null) {
    problems.push('The pack’s list of supported formats is not in a form MSM reads.');
  }
  const minMax = rangeFromMinMax(pack.min_format, pack.max_format, 'pack’s', problems);
  let range: PackFormatRange | null = minMax.range ?? supportedFormats;
  if (range === null && minMax.min !== null && minMax.max === null) {
    range = { min: minMax.min, max: minMax.min };
  }
  if (range === null && packFormat !== null) range = { min: packFormat, max: packFormat };

  const overlays: PackOverlay[] = [];
  const overlayEntries = isObject(json.overlays) ? json.overlays.entries : undefined;
  if (Array.isArray(overlayEntries)) {
    for (const entry of overlayEntries) {
      if (!isObject(entry) || typeof entry.directory !== 'string') {
        problems.push('An overlay has no folder named.');
        continue;
      }
      let formats = entry.formats === undefined ? null : packFormatRangeOf(entry.formats);
      if (entry.formats !== undefined && formats === null) {
        problems.push(
          `The overlay ${entry.directory} names its formats in a form MSM does not read.`,
        );
      }
      if (formats === null && (entry.min_format !== undefined || entry.max_format !== undefined)) {
        formats = rangeFromMinMax(entry.min_format, entry.max_format, 'overlay’s', problems).range;
      }
      overlays.push({ directory: entry.directory, formats });
    }
  }

  const filter: PackFilterRule[] = [];
  const blocks = isObject(json.filter) ? json.filter.block : undefined;
  if (Array.isArray(blocks)) {
    for (const rule of blocks) {
      if (!isObject(rule)) continue;
      const out: PackFilterRule = {};
      if (typeof rule.namespace === 'string') out.namespace = rule.namespace;
      if (typeof rule.path === 'string') out.path = rule.path;
      filter.push(out);
    }
  }

  const enabled = isObject(json.features) ? json.features.enabled : undefined;
  const features = Array.isArray(enabled)
    ? enabled.filter((id): id is string => typeof id === 'string')
    : [];

  const description = pack.description ?? null;
  return {
    ok: true,
    meta: {
      packFormat,
      supportedFormats,
      minFormat: minMax.min,
      maxFormat: minMax.max,
      range,
      description,
      descriptionText: plainTextOf(description ?? undefined),
      overlays,
      filter,
      features,
      lenient,
      problems,
      json,
    },
  };
}
