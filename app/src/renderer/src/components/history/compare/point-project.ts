/**
 * The two sides of **Compare** (ADR 0153 D7; B1280): a point's mod or the mod now, each loaded
 * in memory (core's own loader over a memory file system for a point, the session's state for
 * now), never written to disk, and kept while the compare is open. Each side has its files as a
 * point lists them, so core's `diffPoints` says what changed, and a reader of its files'
 * bytes for the pairs (a point's pictures and sounds are read only when a pair opens).
 *
 * @packageDocumentation
 */

import {
  type ElementKindRegistry,
  elementBodyBytes,
  elementOfPath,
  type PointFile,
  type PointSide,
  projectFilesOf,
  projectOfPointFiles,
  summaryOf,
} from '@msm/core';
import type { Project } from '@msm/plugin-api';
import type { HistoryPlatform, HistoryPointView } from '../../../../../shared/history';
import type { ProjectSession } from '../../../session/project-session';
import { timeWords } from '../history-words';

/** One side of a compare: a point of the history, or the mod as it is now. */
export type CompareSide =
  | { readonly type: 'point'; readonly point: HistoryPointView }
  | { readonly type: 'now' };

/** A side loaded in memory. */
export interface LoadedSide {
  readonly side: CompareSide;
  /** Its name in words ("Before the new mob, 14:05" or "Your mod now"). */
  readonly label: string;
  /** The mod at that side. */
  readonly project: Project;
  /** Its files as a point lists them, and its project's summary (for `diffPoints`). */
  readonly manifest: PointSide;
  /** A file of the side by project-relative path, or `null` when it has none there. */
  readBytes(path: string): Promise<Uint8Array | null>;
}

/** The words of a side. */
export function sideLabel(side: CompareSide): string {
  if (side.type === 'now') return 'Your mod now';
  const { point } = side;
  return `${point.name ?? point.label}, ${timeWords(new Date(point.createdAt))}`;
}

/** Orders two sides older first (now is the newest). */
export function olderFirst(a: CompareSide, b: CompareSide): [CompareSide, CompareSide] {
  const rank = (side: CompareSide): number =>
    side.type === 'now' ? Number.POSITIVE_INFINITY : side.point.sequence;
  return rank(a) <= rank(b) ? [a, b] : [b, a];
}

/** Whether a path is the project file or an element file (what a point's project loads from). */
const isProjectPath = (path: string): boolean =>
  path === 'msm.project.json' || path.startsWith('content/');

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

async function pointFile(bytes: Uint8Array, element: boolean): Promise<PointFile> {
  const file: PointFile = { sha256: await sha256(bytes), size: bytes.byteLength };
  const body = element ? elementBodyBytes(bytes) : undefined;
  if (body !== undefined) file.bodySha256 = await sha256(body);
  return file;
}

/** Loads a point's side: its manifest, its project files and its project in memory. */
export async function loadPointSide(
  history: Pick<HistoryPlatform, 'read'>,
  registry: ElementKindRegistry,
  side: Extract<CompareSide, { type: 'point' }>,
): Promise<LoadedSide> {
  const id = side.point.id;
  const head = await history.read({ id, paths: [] });
  if (!head.ok) throw new Error(head.message);
  const paths = Object.keys(head.point.files).filter(isProjectPath);
  const read = await history.read({ id, paths });
  if (!read.ok) throw new Error(read.message);
  const bytes = new Map(read.files.map((file) => [file.path, file.bytes]));
  const loaded = await projectOfPointFiles(bytes, registry);
  return {
    side,
    label: sideLabel(side),
    project: loaded.project,
    manifest: { files: head.point.files, project: head.point.project },
    async readBytes(path) {
      const known = bytes.get(path);
      if (known !== undefined) return known;
      if (head.point.files[path] === undefined) return null;
      const answer = await history.read({ id, paths: [path] });
      if (!answer.ok) throw new Error(answer.message);
      const file = answer.files.find((entry) => entry.path === path);
      if (file !== undefined) bytes.set(path, file.bytes);
      return file?.bytes ?? null;
    },
  };
}

/**
 * Loads the mod now: the elements as save would write them (core's own writer, hashed here)
 * and the pictures and sounds as they are on disk (assets are written at once).
 */
export async function loadNowSide(
  session: Pick<ProjectSession, 'snapshot' | 'registry' | 'readAsset'>,
): Promise<LoadedSide> {
  const project = session.snapshot.project;
  if (project === null) throw new Error('Open a mod first.');
  const bytes = new Map(projectFilesOf(project, session.registry));
  const files: Record<string, PointFile> = {};
  for (const [path, file] of bytes) {
    files[path] = await pointFile(file, elementOfPath(path, session.registry) !== undefined);
  }
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      const path = `assets/${namespace.name}/${asset.path}`;
      const file = await session.readAsset(namespace.name, asset.path).catch(() => null);
      if (file === null) continue;
      bytes.set(path, file);
      files[path] = await pointFile(file, false);
    }
  }
  const side: CompareSide = { type: 'now' };
  return {
    side,
    label: sideLabel(side),
    project,
    manifest: { files, project: summaryOf(project) },
    readBytes: async (path) => bytes.get(path) ?? null,
  };
}

/** The sides of one open compare, each loaded once. */
export function sideCache(
  history: Pick<HistoryPlatform, 'read'>,
  session: Pick<ProjectSession, 'snapshot' | 'registry' | 'readAsset'>,
): (side: CompareSide) => Promise<LoadedSide> {
  const kept = new Map<string, Promise<LoadedSide>>();
  return (side) => {
    const key = side.type === 'now' ? 'now' : `point:${side.point.id}`;
    let loading = kept.get(key);
    if (loading === undefined) {
      loading =
        side.type === 'now' ? loadNowSide(session) : loadPointSide(history, session.registry, side);
      kept.set(key, loading);
      // A side that failed is read again next time.
      loading.catch(() => kept.delete(key));
    }
    return loading;
  };
}
