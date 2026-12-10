/**
 * MCSuperMods' own `multipart/form-data` writer (ADR 0152 D11: no new dependency) for the
 * requests a publish sends to Modrinth: a JSON part (`data`) and file parts, each with its name,
 * file name and media type, CRLF exact. A fixed boundary gives the same bytes every time (the
 * tests and the dry run's lengths); without one a random boundary of the same length is drawn.
 *
 * @packageDocumentation
 */

import { ModrinthError } from './api';

/** A form field holding JSON text (Modrinth's `data` part). */
export interface MultipartJsonPart {
  kind: 'json';
  name: string;
  /** Written as canonical JSON: keys sorted, no spaces. */
  value: unknown;
}

/** A form field holding a file. */
export interface MultipartFilePart {
  kind: 'file';
  name: string;
  fileName: string;
  mediaType: string;
  bytes: Uint8Array;
}

/** One part of a multipart body. */
export type MultipartPart = MultipartJsonPart | MultipartFilePart;

/** A written body with the `Content-Type` header that goes with it. */
export interface MultipartBody {
  body: Uint8Array;
  boundary: string;
  /** `multipart/form-data; boundary=<boundary>`. */
  contentType: string;
}

/** The start of every boundary MCSuperMods draws; 32 hex characters follow it. */
export const MULTIPART_BOUNDARY_PREFIX = '----MCSuperModsFormBoundary';

/** The length of every boundary {@link multipartBody} draws (and of a fixed one made alike). */
export const MULTIPART_BOUNDARY_LENGTH = MULTIPART_BOUNDARY_PREFIX.length + 32;

/** RFC 2046: 1 to 70 characters from this set, not ending in a space. */
const BOUNDARY = /^[0-9A-Za-z'()+_,\-./:=?]{1,70}$/;

/** A media type such as `application/zip` or `image/png`. */
const MEDIA_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/;

/**
 * Whether `text` may stand between the quotes of a `Content-Disposition` value: not empty, at
 * most 255 characters, no quote, backslash, line break or other control character.
 */
export function safeDispositionValue(text: string): boolean {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
  return text.length > 0 && text.length <= 255 && !/["\\\u0000-\u001f\u007f]/.test(text);
}

/** JSON with every object's keys sorted and no spaces: the same value, the same text. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortedValue(value));
}

/** JSON with every object's keys sorted and two-space indents, for people to read. */
export function prettyJson(value: unknown): string {
  return JSON.stringify(sortedValue(value), null, 2);
}

function sortedValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedValue);
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) out[key] = sortedValue(record[key]);
    }
    return out;
  }
  return value;
}

/** A boundary of {@link MULTIPART_BOUNDARY_LENGTH} characters from Web Crypto's random bytes. */
export function randomBoundary(): string {
  const crypto = (globalThis as { crypto?: { getRandomValues(array: Uint8Array): Uint8Array } })
    .crypto;
  if (crypto === undefined) throw new Error('Web Crypto is not available.');
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `${MULTIPART_BOUNDARY_PREFIX}${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function refused(message: string): ModrinthError {
  return new ModrinthError('bad-request', message);
}

function checkPart(part: MultipartPart): void {
  if (!safeDispositionValue(part.name)) {
    throw refused('A part of the upload has a name MCSuperMods cannot send.');
  }
  if (part.kind === 'file') {
    if (!safeDispositionValue(part.fileName) || /[/:]/.test(part.fileName)) {
      throw refused(`The file name "${printable(part.fileName)}" cannot be sent to Modrinth.`);
    }
    if (!MEDIA_TYPE.test(part.mediaType)) {
      throw refused('A file of the upload has a type MCSuperMods cannot send.');
    }
  }
}

/** `text` without control characters, at most 80 characters, for a sentence. */
function printable(text: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are dropped.
  return text.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
}

/** The bytes of each part's head and content, without the boundaries. */
const encoder = new TextEncoder();

function partChunks(part: MultipartPart): Uint8Array[] {
  if (part.kind === 'json') {
    return [
      encoder.encode(`Content-Disposition: form-data; name="${part.name}"\r\n\r\n`),
      encoder.encode(canonicalJson(part.value)),
    ];
  }
  return [
    encoder.encode(
      `Content-Disposition: form-data; name="${part.name}"; filename="${part.fileName}"\r\n` +
        `Content-Type: ${part.mediaType}\r\n\r\n`,
    ),
    part.bytes,
  ];
}

function contains(haystack: Uint8Array, needle: Uint8Array): boolean {
  const first = needle[0];
  outer: for (let i = haystack.indexOf(first as number); i !== -1; ) {
    if (i + needle.length > haystack.length) return false;
    for (let j = 1; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        i = haystack.indexOf(first as number, i + 1);
        continue outer;
      }
    }
    return true;
  }
  return false;
}

/**
 * Writes `parts` as a `multipart/form-data` body: `--boundary` CRLF, each part's
 * `Content-Disposition` (with `filename` and `Content-Type` for a file) CRLF CRLF, its bytes,
 * CRLF, and `--boundary--` CRLF at the end. A JSON part has no `Content-Type`, as a plain form
 * field.
 *
 * @param boundary A fixed boundary (tests and lengths); a random one when left out.
 * @throws ModrinthError `bad-request` for no part, a name, file name or media type that cannot be
 *   sent, a malformed boundary, or a fixed boundary that occurs in a part's bytes.
 */
export function multipartBody(parts: readonly MultipartPart[], boundary?: string): MultipartBody {
  if (parts.length === 0) throw refused('An upload needs at least one part.');
  for (const part of parts) checkPart(part);
  if (boundary !== undefined && !BOUNDARY.test(boundary)) {
    throw refused('That boundary cannot be used in an upload.');
  }
  const chunks = parts.map((part) => partChunks(part));
  for (let attempt = 0; ; attempt++) {
    const chosen = boundary ?? randomBoundary();
    const marker = encoder.encode(`--${chosen}`);
    if (chunks.some((list) => list.some((chunk) => contains(chunk, marker)))) {
      if (boundary !== undefined || attempt >= 3) {
        throw refused('The boundary of the upload occurs in one of its files.');
      }
      continue;
    }
    const pieces: Uint8Array[] = [];
    for (const list of chunks) {
      pieces.push(encoder.encode(`--${chosen}\r\n`), ...list, encoder.encode('\r\n'));
    }
    pieces.push(encoder.encode(`--${chosen}--\r\n`));
    const body = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.byteLength, 0));
    let offset = 0;
    for (const piece of pieces) {
      body.set(piece, offset);
      offset += piece.byteLength;
    }
    return { body, boundary: chosen, contentType: `multipart/form-data; boundary=${chosen}` };
  }
}

/**
 * The length in bytes of the body {@link multipartBody} writes for `parts` with any boundary of
 * {@link MULTIPART_BOUNDARY_LENGTH} characters, without copying the files.
 */
export function multipartLength(parts: readonly MultipartPart[]): number {
  const marker = 2 + MULTIPART_BOUNDARY_LENGTH;
  let length = marker + 4; // the closing `--boundary--` CRLF
  for (const part of parts) {
    length += marker + 2; // `--boundary` CRLF
    for (const chunk of partChunks(part)) length += chunk.byteLength;
    length += 2; // CRLF after the content
  }
  return length;
}
