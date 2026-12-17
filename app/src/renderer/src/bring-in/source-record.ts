/**
 * The source record of a brought-in pack or mod (ADR 0151 D7 and D13): where it came from,
 * who made it, its licence and the file it was, kept in the project's settings under
 * `msm.source`. Pure: a reader that checks every field and a writer with sorted keys.
 *
 * The record is credit, not content: it holds names, links, ids and hashes, never a byte of
 * the brought-in file. The copy of the file itself lives in the project's `original/` folder
 * ({@link ORIGINAL_DIR}), which load and save leave alone and no export reads.
 *
 * @packageDocumentation
 */

import type { ModrinthModFile } from '@msm/interop';
import type { Json, JsonObject } from '@msm/plugin-api';

/** The project setting that holds the record. */
export const SOURCE_SETTING = 'msm.source';

/** The project folder that holds the copy of the original file (never exported). */
export const ORIGINAL_DIR = 'original';

/**
 * What the brought-in thing was, as B1238's reader names it (`PackKind` of `@msm/interop`),
 * less the kinds that are refused before anything is brought in (a modpack, a world, something
 * unknown). A Bedrock pack or add-on is `bedrock-pack` (ADR 0151 R4, B1344); a template added to
 * the mod is `template` (ADR 0161 D7, B1458), credited when its licence is CC BY 4.0. A mod kept
 * from working together's **Keep a copy…** is `shared-mod` (ADR 0163 D8, ADR 0162 F12; B1497):
 * its record names the mod, the person who shared it (the shown name, as `authors`), the time
 * and the mod's own licence and version, never an address; its `sha512` is of those words and its
 * `fileName` is `msm.project.json`, as no file was brought in.
 */
export type SourceKind =
  | 'datapack'
  | 'resourcepack'
  | 'datapack-and-resourcepack'
  | 'fabric-mod'
  | 'quilt-mod'
  | 'forge-mod'
  | 'neoforge-mod'
  | 'bedrock-pack'
  | 'template'
  | 'shared-mod';

/** Every {@link SourceKind}, in a fixed order. */
export const SOURCE_KINDS: readonly SourceKind[] = Object.freeze([
  'datapack',
  'resourcepack',
  'datapack-and-resourcepack',
  'fabric-mod',
  'quilt-mod',
  'forge-mod',
  'neoforge-mod',
  'bedrock-pack',
  'template',
  'shared-mod',
]);

/**
 * The licence as the source gave it: an SPDX id or `LicenseRef-…` (Modrinth, `fabric.mod.json`),
 * its name and a link to its words. Every member may be missing: an empty licence is "No licence
 * found" (ADR 0151 D13), which B1253 words.
 */
export interface SourceLicence {
  id?: string;
  name?: string;
  url?: string;
}

/**
 * The mod an add-on changes (ADR 0151 D11): its file pinned on Modrinth, or the copy in the
 * project's `original/` folder (a project-relative path that starts with `original/`).
 */
export type SourceBase = { modrinth: ModrinthModFile } | { original: string };

/** The record in `settings['msm.source']`. */
export interface SourceRecord {
  /** The pack's or mod's name. */
  name: string;
  /** Its authors, in the source's order; empty when none is named. */
  authors: string[];
  /** A web page for it (Modrinth's project page, the mod's home page), `http:` or `https:`. */
  link?: string;
  /** Its version as the source names it. */
  version?: string;
  licence: SourceLicence;
  /** The SHA-512 of the file brought in, 128 lower-case hexadecimal digits. */
  sha512: string;
  /** The file's name, one path segment (the copy is `original/<fileName>`). */
  fileName: string;
  kind: SourceKind;
  /** When it was brought in, an ISO 8601 date and time in UTC (`2026-12-10T12:00:00.000Z`). */
  broughtIn: string;
  /** For an add-on: the mod it changes. */
  base?: SourceBase;
  /** For a Bedrock pack (ADR 0151 R4): its manifest's UUID (its `version` is the manifest's). */
  uuid?: string;
}

/** What {@link readSourceRecord} found. */
export type SourceRecordRead =
  | { state: 'none' }
  | { state: 'ok'; record: SourceRecord }
  | { state: 'invalid'; field: string; reason: string };

const MAX_TEXT = 256;
const MAX_AUTHORS = 64;
const MAX_URL = 2048;
const MAX_FILE_NAME = 255;
const HEX_512 = /^[0-9a-f]{128}$/;
const HEX_160 = /^[0-9a-f]{40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses.
const CONTROL = /[\u0000-\u001f\u007f]/;

class Invalid extends Error {
  readonly field: string;
  readonly reason: string;

  constructor(field: string, reason: string) {
    super(`${field}: ${reason}`);
    this.field = field;
    this.reason = reason;
  }
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: Json | undefined, field: string, max = MAX_TEXT): string {
  if (typeof value !== 'string') throw new Invalid(field, 'is not text');
  if (value.trim() === '') throw new Invalid(field, 'is empty');
  if (value.length > max) throw new Invalid(field, `is longer than ${max} characters`);
  if (CONTROL.test(value)) throw new Invalid(field, 'holds a control character');
  return value;
}

function optionalText(value: Json | undefined, field: string): string | undefined {
  return value === undefined ? undefined : text(value, field);
}

function webLink(value: Json | undefined, field: string, httpsOnly = false): string {
  const link = text(value, field, MAX_URL);
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    throw new Invalid(field, 'is not a web address');
  }
  const allowed = httpsOnly ? ['https:'] : ['https:', 'http:'];
  if (!allowed.includes(url.protocol)) {
    throw new Invalid(field, `is not an ${httpsOnly ? 'https' : 'http or https'} address`);
  }
  return link;
}

function optionalLink(value: Json | undefined, field: string): string | undefined {
  return value === undefined ? undefined : webLink(value, field);
}

/**
 * True for a file name that is one safe path segment: not empty, no `/` or `\`, not `.` or
 * `..`, no control character, at most 255 characters.
 */
export function isSafeFileName(name: string): boolean {
  return (
    name.trim() !== '' &&
    name.length <= MAX_FILE_NAME &&
    !name.includes('/') &&
    !name.includes('\\') &&
    name !== '.' &&
    name !== '..' &&
    !CONTROL.test(name)
  );
}

function fileName(value: Json | undefined, field: string): string {
  const name = text(value, field, MAX_FILE_NAME);
  if (!isSafeFileName(name)) throw new Invalid(field, 'is not a single file name');
  return name;
}

/**
 * The project-relative path of the copy of a file in `original/`, or `undefined` when the name
 * is not one safe path segment.
 *
 * @param name - The file's name, such as `made-up-pack.zip`.
 */
export function originalCopyPath(name: string): string | undefined {
  return isSafeFileName(name) ? `${ORIGINAL_DIR}/${name}` : undefined;
}

function originalPath(value: Json | undefined, field: string): string {
  const path = text(value, field, MAX_URL);
  const segments = path.split('/');
  if (
    segments[0] !== ORIGINAL_DIR ||
    segments.length < 2 ||
    !segments.slice(1).every((segment) => isSafeFileName(segment))
  ) {
    throw new Invalid(field, `is not a file in ${ORIGINAL_DIR}/`);
  }
  return path;
}

function readLicence(value: Json | undefined): SourceLicence {
  if (!isObject(value)) throw new Invalid('licence', 'is not an object');
  const licence: SourceLicence = {};
  const id = optionalText(value.id, 'licence.id');
  const name = optionalText(value.name, 'licence.name');
  const url = optionalLink(value.url, 'licence.url');
  if (id !== undefined) licence.id = id;
  if (name !== undefined) licence.name = name;
  if (url !== undefined) licence.url = url;
  return licence;
}

function readModrinthFile(value: Json | undefined): ModrinthModFile {
  if (!isObject(value)) throw new Invalid('base.modrinth', 'is not an object');
  const sha1 = text(value.sha1, 'base.modrinth.sha1');
  if (!HEX_160.test(sha1)) throw new Invalid('base.modrinth.sha1', 'is not a SHA-1');
  const sha512 = text(value.sha512, 'base.modrinth.sha512');
  if (!HEX_512.test(sha512)) throw new Invalid('base.modrinth.sha512', 'is not a SHA-512');
  const size = value.size;
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
    throw new Invalid('base.modrinth.size', 'is not a whole number of bytes');
  }
  return {
    projectId: text(value.projectId, 'base.modrinth.projectId'),
    versionId: text(value.versionId, 'base.modrinth.versionId'),
    title: text(value.title, 'base.modrinth.title'),
    fileName: fileName(value.fileName, 'base.modrinth.fileName'),
    url: webLink(value.url, 'base.modrinth.url', true),
    sha1,
    sha512,
    size,
  };
}

function readBase(value: Json | undefined): SourceBase {
  if (!isObject(value)) throw new Invalid('base', 'is not an object');
  const keys = Object.keys(value).filter((key) => key === 'modrinth' || key === 'original');
  if (keys.length !== 1) throw new Invalid('base', 'names neither one Modrinth file nor one copy');
  return keys[0] === 'modrinth'
    ? { modrinth: readModrinthFile(value.modrinth) }
    : { original: originalPath(value.original, 'base.original') };
}

/** Checks a whole record; throws {@link Invalid} at the first field that is wrong. */
function checkRecord(value: Json | undefined): SourceRecord {
  if (!isObject(value)) throw new Invalid(SOURCE_SETTING, 'is not an object');
  const authorsValue = value.authors;
  if (!Array.isArray(authorsValue)) throw new Invalid('authors', 'is not a list');
  if (authorsValue.length > MAX_AUTHORS) {
    throw new Invalid('authors', `names more than ${MAX_AUTHORS} authors`);
  }
  const authors = authorsValue.map((author, index) => text(author, `authors[${index}]`));
  const sha512 = text(value.sha512, 'sha512');
  if (!HEX_512.test(sha512)) throw new Invalid('sha512', 'is not a SHA-512');
  const kind = value.kind;
  if (typeof kind !== 'string' || !SOURCE_KINDS.includes(kind as SourceKind)) {
    throw new Invalid('kind', 'is not a kind of pack or mod');
  }
  const broughtIn = text(value.broughtIn, 'broughtIn');
  if (!ISO_UTC.test(broughtIn) || Number.isNaN(Date.parse(broughtIn))) {
    throw new Invalid('broughtIn', 'is not a date and time');
  }
  const record: SourceRecord = {
    name: text(value.name, 'name'),
    authors,
    licence: readLicence(value.licence),
    sha512,
    fileName: fileName(value.fileName, 'fileName'),
    kind: kind as SourceKind,
    broughtIn,
  };
  const link = optionalLink(value.link, 'link');
  if (link !== undefined) record.link = link;
  const version = optionalText(value.version, 'version');
  if (version !== undefined) record.version = version;
  if (value.base !== undefined) record.base = readBase(value.base);
  if (value.uuid !== undefined) {
    const uuid = text(value.uuid, 'uuid');
    if (!UUID.test(uuid)) throw new Invalid('uuid', 'is not a UUID');
    record.uuid = uuid;
  }
  return record;
}

/**
 * Reads the record from a project's settings, checking every field. Members it does not know
 * are ignored (a newer MSM may add some); a member it knows with a wrong value makes the whole
 * record `invalid`, naming the first such field.
 *
 * @param settings - The project's settings.
 */
export function readSourceRecord(settings: Readonly<Record<string, Json>>): SourceRecordRead {
  const value = settings[SOURCE_SETTING];
  if (value === undefined) return { state: 'none' };
  try {
    return { state: 'ok', record: checkRecord(value) };
  } catch (error) {
    if (error instanceof Invalid) {
      return { state: 'invalid', field: error.field, reason: error.reason };
    }
    throw error;
  }
}

function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const key of Object.keys(value).sort()) {
    const member = value[key];
    if (member !== undefined) out[key] = sorted(member);
  }
  return out;
}

/**
 * The record as JSON with its keys sorted at every level and no missing members written.
 * Throws when a field is wrong, as {@link readSourceRecord} would find it.
 *
 * @param record - The record to write.
 */
export function sourceRecordJson(record: SourceRecord): JsonObject {
  const json = sorted(JSON.parse(JSON.stringify(record)) as Json) as JsonObject;
  try {
    checkRecord(json);
  } catch (error) {
    if (error instanceof Invalid) {
      throw new Error(`The source record's ${error.field} ${error.reason}.`);
    }
    throw error;
  }
  return json;
}

/**
 * New settings with the record written under {@link SOURCE_SETTING}; the other settings are
 * kept as they are. The given settings are not changed.
 *
 * @param settings - The project's settings.
 * @param record - The record to write.
 */
export function writeSourceRecord(
  settings: Readonly<Record<string, Json>>,
  record: SourceRecord,
): Record<string, Json> {
  return { ...settings, [SOURCE_SETTING]: sourceRecordJson(record) };
}

/**
 * New settings without the record (only on the user's word, ADR 0151 D13). The given settings
 * are not changed.
 *
 * @param settings - The project's settings.
 */
export function removeSourceRecord(settings: Readonly<Record<string, Json>>): Record<string, Json> {
  const { [SOURCE_SETTING]: _removed, ...rest } = settings;
  return rest;
}
