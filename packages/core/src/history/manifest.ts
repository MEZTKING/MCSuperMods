/**
 * What a history point is (ADR 0153 D1, D2): its manifest, read and written as JSON with
 * sorted keys, and the files a project in memory would put in it.
 *
 * Hashing is the host's (main hashes with Node's own crypto; the renderer may use Web Crypto):
 * this module takes hashes as given and never computes one.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, Project } from '@msm/plugin-api';
import { elementFilePath, PROJECT_FILE } from '../io/layout';
import { elementDocument, folderForKind, projectDocument } from '../io/save';
import type { ElementKindRegistry } from '../registry/element-kind-registry';
import { parseJson, stableStringify, utf8 } from '../serialise/stable-json';
import { assetOfPath, elementOfPath, inPoint, isSha256 } from './paths';

/** The version of the point manifest format. */
export const HISTORY_POINT_FORMAT_VERSION = 1;

/**
 * How a point came to be (ADR 0153 D3, D4, D8): on a save, before a big change, named by the
 * user, found on open after a change outside MSM, marked as published, or a git commit read
 * as a point (never stored).
 */
export type HistoryPointKind = 'save' | 'before' | 'named' | 'outside' | 'published' | 'git';

/** Every {@link HistoryPointKind}, in the order the ADR names them. */
export const HISTORY_POINT_KINDS: readonly HistoryPointKind[] = [
  'save',
  'before',
  'named',
  'outside',
  'published',
  'git',
];

/** One file of a point. */
export interface PointFile {
  /** SHA-256 of the file's bytes, lower-case hex; the blob's name in the store. */
  sha256: string;
  /** The file's size in bytes, uncompressed. */
  size: number;
  /**
   * Element files only: SHA-256 of the element document without its `id`
   * ({@link elementBodyBytes}), so a renamed element is found by the same body under a new
   * path. Optional: without it a rename shows as one thing removed and one added.
   */
  bodySha256?: string;
}

/** The project as a point records it: what `msm.project.json` says, without reading it. */
export interface PointProject {
  /** The project's name. */
  name: string;
  /** The target ids, primary first. */
  targets: string[];
  /** The namespace names, sorted. */
  namespaces: string[];
  /** The plugin ids the project requires, in the project's order. */
  plugins: string[];
  /** The project's settings. */
  settings: JsonObject;
}

/** Counts of things in a point, for the timeline's words. */
export interface PointCounts {
  /** Element files. */
  elements: number;
  /** Element files by kind id; elements in a folder no kind owns count under `''`. */
  kinds: Record<string, number>;
  /** `.png` files under `assets/`. */
  pictures: number;
  /** `.ogg` files under `assets/`. */
  sounds: number;
  /** Every other file under `assets/`. */
  otherAssets: number;
}

/** A point's manifest, `.msm/history/points/<sequence>.json`. */
export interface HistoryPoint {
  /** Always {@link HISTORY_POINT_FORMAT_VERSION}. */
  formatVersion: 1;
  /** The point's id: letters, digits, `.`, `_` and `-`, at most 128 characters. */
  id: string;
  /** Its place in the project's history, a non-negative integer; later points have higher ones. */
  sequence: number;
  /** When it was made, ISO 8601 with a `Z` or an offset. */
  createdAt: string;
  /** How it came to be. */
  kind: HistoryPointKind;
  /** What changed, in words (ADR 0153 D3), or the action it came before. */
  label: string;
  /** The name the user gave it; a named point is kept until the user deletes it. */
  name?: string;
  /** Why it was made, for example the undo label of the action a `before` point came before. */
  reason?: string;
  /** The project's name, targets, namespaces, plugins and settings. */
  project: PointProject;
  /** Every file in the point, by project-relative path ({@link inPoint}). */
  files: Record<string, PointFile>;
  /** Counts of things. */
  counts: PointCounts;
}

/** Thrown by {@link parsePoint} for a manifest it cannot read; the message names the field. */
export class HistoryPointFormatError extends Error {
  /**
   * @param message - What is wrong.
   */
  constructor(message: string) {
    super(message);
    this.name = 'HistoryPointFormatError';
  }
}

const POINT_ID = /^[A-Za-z0-9._-]{1,128}$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: Json | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isStringArray(value: Json | undefined): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** Whether `value` is an ISO 8601 time a point may carry. */
export function isPointTime(value: unknown): value is string {
  return typeof value === 'string' && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * Reads a point's manifest, checking every field. Unknown fields are dropped, as format 1
 * drops them everywhere in a project.
 *
 * @param input - The manifest's text or its parsed JSON.
 * @returns The point.
 * @throws {@link HistoryPointFormatError} If the text is not JSON, the format version is not 1,
 *   or any field is missing or wrong; the message names the field.
 */
export function parsePoint(input: string | Json): HistoryPoint {
  let raw: Json;
  if (typeof input === 'string') {
    try {
      raw = parseJson(input);
    } catch (error) {
      throw new HistoryPointFormatError(
        `The point is not JSON: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  } else {
    raw = input;
  }
  const fail = (field: string, expected: string): never => {
    throw new HistoryPointFormatError(`The point's ${field} must be ${expected}.`);
  };
  if (!isObject(raw)) return fail('manifest', 'a JSON object');
  if (raw.formatVersion !== HISTORY_POINT_FORMAT_VERSION) {
    return fail('formatVersion', `${HISTORY_POINT_FORMAT_VERSION}`);
  }
  const { id, sequence, createdAt, kind, label, name, reason, project, files, counts } = raw;
  if (typeof id !== 'string' || !POINT_ID.test(id)) {
    return fail('id', 'letters, digits, ".", "_" or "-" (1 to 128)');
  }
  if (!isCount(sequence)) return fail('sequence', 'a non-negative integer');
  if (!isPointTime(createdAt)) return fail('createdAt', 'an ISO 8601 time');
  if (typeof kind !== 'string' || !(HISTORY_POINT_KINDS as readonly string[]).includes(kind)) {
    return fail('kind', `one of ${HISTORY_POINT_KINDS.join(', ')}`);
  }
  if (typeof label !== 'string') return fail('label', 'a string');
  if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
    return fail('name', 'a non-empty string when present');
  }
  if (reason !== undefined && typeof reason !== 'string') {
    return fail('reason', 'a string when present');
  }

  if (!isObject(project)) return fail('project', 'an object');
  if (typeof project.name !== 'string') return fail('project.name', 'a string');
  if (!isStringArray(project.targets)) return fail('project.targets', 'a list of strings');
  if (!isStringArray(project.namespaces)) return fail('project.namespaces', 'a list of strings');
  if (!isStringArray(project.plugins)) return fail('project.plugins', 'a list of strings');
  if (!isObject(project.settings)) return fail('project.settings', 'an object');

  if (!isObject(files)) return fail('files', 'an object');
  const parsedFiles: Record<string, PointFile> = {};
  for (const path of Object.keys(files).sort()) {
    const entry = files[path];
    const where = `files[${JSON.stringify(path)}]`;
    if (!inPoint(path))
      return fail(where, 'a path a point holds (msm.project.json, content/, assets/)');
    if (!isObject(entry)) return fail(where, 'an object');
    if (!isSha256(entry.sha256)) return fail(`${where}.sha256`, 'a lower-case hex SHA-256');
    if (!isCount(entry.size)) return fail(`${where}.size`, 'a non-negative integer');
    const file: PointFile = { sha256: entry.sha256, size: entry.size };
    if (entry.bodySha256 !== undefined) {
      if (!isSha256(entry.bodySha256)) {
        return fail(`${where}.bodySha256`, 'a lower-case hex SHA-256 when present');
      }
      file.bodySha256 = entry.bodySha256;
    }
    parsedFiles[path] = file;
  }
  if (parsedFiles[PROJECT_FILE] === undefined) return fail('files', `to hold ${PROJECT_FILE}`);

  if (!isObject(counts)) return fail('counts', 'an object');
  for (const field of ['elements', 'pictures', 'sounds', 'otherAssets'] as const) {
    if (!isCount(counts[field])) return fail(`counts.${field}`, 'a non-negative integer');
  }
  if (!isObject(counts.kinds) || !Object.values(counts.kinds).every(isCount)) {
    return fail('counts.kinds', 'an object of non-negative integers');
  }

  const point: HistoryPoint = {
    formatVersion: HISTORY_POINT_FORMAT_VERSION,
    id,
    sequence,
    createdAt,
    kind: kind as HistoryPointKind,
    label,
    project: {
      name: project.name,
      targets: [...project.targets],
      namespaces: [...project.namespaces],
      plugins: [...project.plugins],
      settings: structuredClone(project.settings),
    },
    files: parsedFiles,
    counts: {
      elements: counts.elements as number,
      kinds: { ...(counts.kinds as Record<string, number>) },
      pictures: counts.pictures as number,
      sounds: counts.sounds as number,
      otherAssets: counts.otherAssets as number,
    },
  };
  if (name !== undefined) point.name = name as string;
  if (reason !== undefined) point.reason = reason as string;
  return point;
}

/**
 * Writes a point's manifest: JSON, 2-space, sorted keys, a trailing newline. Optional fields
 * that are absent are not written.
 *
 * @param point - The point.
 * @returns The manifest's text; {@link parsePoint} reads it back to an equal point.
 */
export function serialisePoint(point: HistoryPoint): string {
  const files: JsonObject = {};
  for (const path of Object.keys(point.files).sort()) {
    const file = point.files[path] as PointFile;
    const entry: JsonObject = { sha256: file.sha256, size: file.size };
    if (file.bodySha256 !== undefined) entry.bodySha256 = file.bodySha256;
    files[path] = entry;
  }
  const document: JsonObject = {
    counts: {
      elements: point.counts.elements,
      kinds: { ...point.counts.kinds },
      otherAssets: point.counts.otherAssets,
      pictures: point.counts.pictures,
      sounds: point.counts.sounds,
    },
    createdAt: point.createdAt,
    files,
    formatVersion: point.formatVersion,
    id: point.id,
    kind: point.kind,
    label: point.label,
    project: {
      name: point.project.name,
      namespaces: [...point.project.namespaces],
      plugins: [...point.project.plugins],
      settings: structuredClone(point.project.settings),
      targets: [...point.project.targets],
    },
    sequence: point.sequence,
  };
  if (point.name !== undefined) document.name = point.name;
  if (point.reason !== undefined) document.reason = point.reason;
  return stableStringify(document);
}

/**
 * The project as a point records it.
 *
 * @param project - A project in memory.
 */
export function summaryOf(project: Project): PointProject {
  return {
    name: project.name,
    targets: [...project.targets],
    namespaces: project.namespaces.map((namespace) => namespace.name).sort(),
    plugins: [...project.plugins],
    settings: structuredClone(project.settings) as JsonObject,
  };
}

/**
 * The project as a point records it, read from the bytes of `msm.project.json` (for a point
 * made of files, such as one found on disk or a git commit). Fields that are missing or of the
 * wrong type read as empty, as the loader reads them.
 *
 * @param bytes - The bytes of `msm.project.json`.
 * @throws Error If the bytes are not a JSON object.
 */
export function summaryOfProjectFile(bytes: Uint8Array): PointProject {
  const raw = parseJson(utf8.decode(bytes));
  if (!isObject(raw)) throw new Error(`${PROJECT_FILE} must contain a JSON object.`);
  const strings = (value: Json | undefined): string[] => (isStringArray(value) ? [...value] : []);
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    targets: strings(raw.targets),
    namespaces: strings(raw.namespaces).sort(),
    plugins: strings(raw.plugins),
    settings: isObject(raw.settings) ? structuredClone(raw.settings) : {},
  };
}

/**
 * The files a project in memory puts in a point that are not assets: `msm.project.json` and
 * one file per element, with exactly the bytes `saveProject` writes (core's own writer), so a
 * point made before a big change needs no save (ADR 0153 D3). Assets are on disk at once and
 * are the host's to hash.
 *
 * @param project - The project in memory.
 * @param registry - The kind registry, for kind-folders.
 * @returns The files by project-relative path, sorted.
 * @throws Error If two elements map to the same file, as `saveProject` does.
 */
export function projectFilesOf(
  project: Project,
  registry: ElementKindRegistry,
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  files.set(PROJECT_FILE, utf8.encode(stableStringify(projectDocument(project))));
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const path = elementFilePath(element, folderForKind(registry, element.kind));
      if (files.has(path)) {
        throw new Error(`Two elements would be saved to ${JSON.stringify(path)}.`);
      }
      files.set(path, utf8.encode(stableStringify(elementDocument(element))));
    }
  }
  return new Map([...files.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * The bytes whose SHA-256 is an element file's {@link PointFile.bodySha256}: the element
 * document without its `id`, written as save writes JSON.
 *
 * @param bytes - An element file's bytes.
 * @returns The body's bytes, or `undefined` when the file is not a JSON object.
 */
export function elementBodyBytes(bytes: Uint8Array): Uint8Array | undefined {
  let raw: Json;
  try {
    raw = parseJson(utf8.decode(bytes));
  } catch {
    return undefined;
  }
  if (!isObject(raw)) return undefined;
  const { id: _id, ...body } = raw;
  return utf8.encode(stableStringify(body));
}

/**
 * Counts the things in a point's files.
 *
 * @param paths - The point's project-relative paths.
 * @param registry - The kind registry, for the kinds of element files.
 */
export function countsOf(paths: Iterable<string>, registry: ElementKindRegistry): PointCounts {
  const counts: PointCounts = { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 };
  for (const path of paths) {
    const element = elementOfPath(path, registry);
    if (element !== undefined) {
      counts.elements++;
      const kind = element.kind ?? '';
      counts.kinds[kind] = (counts.kinds[kind] ?? 0) + 1;
      continue;
    }
    const asset = assetOfPath(path);
    if (asset === undefined) continue;
    const lower = asset.assetPath.toLowerCase();
    if (lower.endsWith('.png')) counts.pictures++;
    else if (lower.endsWith('.ogg')) counts.sounds++;
    else counts.otherAssets++;
  }
  return counts;
}

/** What {@link createPoint} needs; `formatVersion` and `counts` are filled in. */
export interface CreatePointInput {
  /** The point's id. */
  id: string;
  /** Its sequence number. */
  sequence: number;
  /** When it was made. */
  createdAt: string;
  /** How it came to be. */
  kind: HistoryPointKind;
  /** Its label. */
  label: string;
  /** A name the user gave it. */
  name?: string;
  /** Why it was made. */
  reason?: string;
  /** The project, from {@link summaryOf} or {@link summaryOfProjectFile}. */
  project: PointProject;
  /** Every file, by project-relative path. */
  files: Readonly<Record<string, PointFile>>;
}

/**
 * Makes a point's manifest, checked as {@link parsePoint} checks a read one.
 *
 * @param input - The point's fields.
 * @param registry - The kind registry, for the counts.
 * @throws {@link HistoryPointFormatError} If a field is wrong.
 */
export function createPoint(input: CreatePointInput, registry: ElementKindRegistry): HistoryPoint {
  const files: Record<string, PointFile> = {};
  for (const path of Object.keys(input.files).sort()) {
    const file = input.files[path] as PointFile;
    files[path] =
      file.bodySha256 === undefined
        ? { sha256: file.sha256, size: file.size }
        : { sha256: file.sha256, size: file.size, bodySha256: file.bodySha256 };
  }
  const draft: HistoryPoint = {
    formatVersion: HISTORY_POINT_FORMAT_VERSION,
    id: input.id,
    sequence: input.sequence,
    createdAt: input.createdAt,
    kind: input.kind,
    label: input.label,
    project: structuredClone(input.project),
    files,
    counts: countsOf(Object.keys(files), registry),
  };
  if (input.name !== undefined) draft.name = input.name;
  if (input.reason !== undefined) draft.reason = input.reason;
  return parsePoint(parseJson(serialisePoint(draft)));
}

/**
 * Whether pruning keeps a point whatever its age (ADR 0153 D9): a named or published point.
 *
 * @param point - The point.
 */
export function isKeptPoint(point: Pick<HistoryPoint, 'kind' | 'name'>): boolean {
  return point.kind === 'named' || point.kind === 'published' || point.name !== undefined;
}
