/**
 * The history's manifests and the timeline's index (ADR 0153 D2): one manifest a point at
 * `.msm/history/points/<sequence>.json` (core's format, sorted keys), and `index.json`, the
 * timeline's list, rebuilt from `points/` when it is missing, damaged or out of step. A damaged
 * manifest is listed as damaged and skipped, never deleted.
 *
 * @packageDocumentation
 */

import { readdir, rm } from 'node:fs/promises';
import {
  HISTORY_INDEX_FILE,
  HISTORY_POINTS_DIR,
  type HistoryPoint,
  parseJson,
  parsePoint,
  pointPath,
  sequenceOfPointFile,
  serialisePoint,
  stableStringify,
  utf8,
} from '@msm/core';
import type { Json } from '@msm/plugin-api';
import type { HistoryDamagedPoint, HistoryPointView } from '../../shared/history';
import { absoluteIn } from './blobs';
import { isMissingError, readOrNull, writeAtomic } from './files';

/** The format of `index.json`. */
const INDEX_FORMAT_VERSION = 1;

/** The timeline's row of a point: its manifest without its files. */
export function viewOf(point: HistoryPoint): HistoryPointView {
  let bytes = 0;
  for (const file of Object.values(point.files)) bytes += file.size;
  const view: HistoryPointView = {
    id: point.id,
    sequence: point.sequence,
    createdAt: point.createdAt,
    kind: point.kind,
    label: point.label,
    project: {
      name: point.project.name,
      targets: [...point.project.targets],
      namespaces: [...point.project.namespaces],
    },
    counts: structuredClone(point.counts),
    files: Object.keys(point.files).length,
    bytes,
  };
  if (point.name !== undefined) view.name = point.name;
  if (point.reason !== undefined) view.reason = point.reason;
  return view;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** One row of `index.json`, checked; `undefined` when anything is off (the index is rebuilt). */
function parseView(raw: unknown): HistoryPointView | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, sequence, createdAt, kind, label, name, reason, project, counts, files, bytes } = raw;
  if (typeof id !== 'string' || !isCount(sequence) || typeof createdAt !== 'string') return;
  if (typeof kind !== 'string' || typeof label !== 'string') return;
  if (!isRecord(project) || typeof project.name !== 'string') return;
  if (!isStrings(project.targets) || !isStrings(project.namespaces)) return;
  if (!isRecord(counts) || !isCount(files) || !isCount(bytes)) return;
  if (name !== undefined && typeof name !== 'string') return;
  if (reason !== undefined && typeof reason !== 'string') return;
  // The manifest format checks the rest; a row is the manifest's own words, copied.
  const view = {
    id,
    sequence,
    createdAt,
    kind,
    label,
    project: { name: project.name, targets: project.targets, namespaces: project.namespaces },
    counts,
    files,
    bytes,
  } as unknown as HistoryPointView;
  if (name !== undefined) view.name = name;
  if (reason !== undefined) view.reason = reason;
  return view;
}

function viewJson(view: HistoryPointView): Json {
  return JSON.parse(JSON.stringify(view)) as Json;
}

/** The manifests of one project's history. */
export class PointStore {
  readonly #root: string;
  #views: HistoryPointView[] | null = null;
  #damaged: HistoryDamagedPoint[] = [];
  #newest: HistoryPoint | null | undefined;

  /** @param root - The project's real path. */
  constructor(root: string) {
    this.#root = root;
  }

  /** The sequences of the manifests on disk, by file name; other names are left alone. */
  async #files(): Promise<Map<number, string>> {
    let names: string[];
    try {
      names = await readdir(absoluteIn(this.#root, HISTORY_POINTS_DIR));
    } catch (error) {
      if (!isMissingError(error)) throw error;
      return new Map();
    }
    const files = new Map<number, string>();
    for (const name of names) {
      const sequence = sequenceOfPointFile(name);
      if (sequence !== undefined) files.set(sequence, name);
    }
    return files;
  }

  /** One manifest, checked; the file's sequence must be the point's. */
  async read(sequence: number): Promise<HistoryPoint> {
    const bytes = await readOrNull(absoluteIn(this.#root, pointPath(sequence)));
    if (bytes === null) throw new Error(`Point ${sequence} is missing.`);
    const point = parsePoint(utf8.decode(bytes));
    if (point.sequence !== sequence) {
      throw new Error(`The manifest ${sequence}.json names sequence ${point.sequence}.`);
    }
    return point;
  }

  /** Every readable manifest, oldest first, and the damaged ones. */
  async readAll(): Promise<{ points: HistoryPoint[]; damaged: HistoryDamagedPoint[] }> {
    const points: HistoryPoint[] = [];
    const damaged: HistoryDamagedPoint[] = [];
    const files = await this.#files();
    for (const sequence of [...files.keys()].sort((a, b) => a - b)) {
      try {
        points.push(await this.read(sequence));
      } catch (error) {
        damaged.push({
          file: files.get(sequence) as string,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { points, damaged };
  }

  /**
   * The timeline's rows, oldest first: from `index.json` when it names exactly the manifests on
   * disk, else rebuilt from the manifests and written again.
   */
  async views(): Promise<{ views: HistoryPointView[]; damaged: HistoryDamagedPoint[] }> {
    if (this.#views !== null) return { views: this.#views, damaged: this.#damaged };
    const files = await this.#files();
    const fromIndex = await this.#readIndex();
    if (fromIndex !== undefined) {
      const named = new Set(fromIndex.views.map((view) => view.sequence));
      const damagedFiles = new Set(fromIndex.damaged.map((entry) => entry.file));
      const matches =
        [...files.entries()].every(
          ([sequence, file]) => named.has(sequence) || damagedFiles.has(file),
        ) && [...named].every((sequence) => files.has(sequence));
      if (matches) {
        this.#views = fromIndex.views;
        this.#damaged = fromIndex.damaged;
        return fromIndex;
      }
    }
    const { points, damaged } = await this.readAll();
    this.#views = points.map(viewOf);
    this.#damaged = damaged;
    this.#newest = points[points.length - 1] ?? null;
    try {
      await this.#writeIndex();
    } catch {
      // A folder that cannot be written still lists its points; the index waits.
    }
    return { views: this.#views, damaged };
  }

  async #readIndex(): Promise<
    { views: HistoryPointView[]; damaged: HistoryDamagedPoint[] } | undefined
  > {
    const bytes = await readOrNull(absoluteIn(this.#root, HISTORY_INDEX_FILE));
    if (bytes === null) return undefined;
    try {
      const raw = parseJson(utf8.decode(bytes)) as unknown;
      if (!isRecord(raw) || raw.formatVersion !== INDEX_FORMAT_VERSION) return undefined;
      if (!Array.isArray(raw.points) || !Array.isArray(raw.damaged)) return undefined;
      const views: HistoryPointView[] = [];
      for (const row of raw.points) {
        const view = parseView(row);
        if (view === undefined) return undefined;
        views.push(view);
      }
      const damaged: HistoryDamagedPoint[] = [];
      for (const row of raw.damaged) {
        if (!isRecord(row) || typeof row.file !== 'string' || typeof row.reason !== 'string') {
          return undefined;
        }
        damaged.push({ file: row.file, reason: row.reason });
      }
      views.sort((a, b) => a.sequence - b.sequence);
      return { views, damaged };
    } catch {
      return undefined;
    }
  }

  async #writeIndex(): Promise<void> {
    const views = this.#views ?? [];
    const document: Json = {
      damaged: this.#damaged.map((entry) => ({ file: entry.file, reason: entry.reason })),
      formatVersion: INDEX_FORMAT_VERSION,
      points: views.map(viewJson),
    };
    await writeAtomic(absoluteIn(this.#root, HISTORY_INDEX_FILE), stableStringify(document));
  }

  /** The newest readable point, or `null` in an empty history. */
  async newest(): Promise<HistoryPoint | null> {
    if (this.#newest !== undefined) return this.#newest;
    const { views } = await this.views();
    for (let at = views.length - 1; at >= 0; at--) {
      try {
        this.#newest = await this.read((views[at] as HistoryPointView).sequence);
        return this.#newest;
      } catch {
        // A damaged newest manifest: the one before it.
      }
    }
    this.#newest = null;
    return null;
  }

  /** The next sequence number: one past every manifest's, damaged ones included. */
  async nextSequence(): Promise<number> {
    const files = await this.#files();
    let next = 0;
    for (const sequence of files.keys()) next = Math.max(next, sequence + 1);
    return next;
  }

  /** The point with this id, or `undefined`. */
  async find(id: string): Promise<HistoryPoint | undefined> {
    const { views } = await this.views();
    const view = views.find((row) => row.id === id);
    if (view === undefined) return undefined;
    return this.read(view.sequence);
  }

  /** Writes a manifest (its blobs must be written first) and its row in the index. */
  async write(point: HistoryPoint): Promise<void> {
    await writeAtomic(absoluteIn(this.#root, pointPath(point.sequence)), serialisePoint(point));
    const { views } = await this.views();
    const rest = views.filter((view) => view.sequence !== point.sequence);
    rest.push(viewOf(point));
    rest.sort((a, b) => a.sequence - b.sequence);
    this.#views = rest;
    if (this.#newest === undefined || this.#newest === null) this.#newest = point;
    else if (point.sequence >= this.#newest.sequence) this.#newest = point;
    await this.#writeIndex();
  }

  /** Deletes manifests and their rows. */
  async remove(sequences: readonly number[]): Promise<void> {
    if (sequences.length === 0) return;
    const gone = new Set(sequences);
    for (const sequence of gone) {
      await rm(absoluteIn(this.#root, pointPath(sequence)), { force: true });
    }
    const { views } = await this.views();
    this.#views = views.filter((view) => !gone.has(view.sequence));
    if (this.#newest !== undefined && this.#newest !== null && gone.has(this.#newest.sequence)) {
      this.#newest = undefined;
    }
    await this.#writeIndex();
  }
}
