/**
 * The work of points made by themselves (ADR 0153 D3, D4, D11; B1277), loaded by
 * `history-points.ts` on the first point so none of it is in first paint.
 *
 * A point's `msm.project.json` and `content/` files are the mod in memory written by core's
 * own writer (`projectFilesOf`, the bytes a save writes), so a point made before a big change
 * needs no save; main reads the pictures and sounds from disk. Its label is what changed since
 * the newest point, in words: the files are hashed here and compared with the newest point's
 * manifest, the pictures and sounds by the paths the session wrote since (main alone hashes
 * them). Main makes no save, before or outside point when nothing differs from the newest one.
 *
 * On open, the first point of a mod is made ("History starts here"); after that, a point
 * "Changed outside MCSuperMods" when the files differ from the newest point that was on disk
 * (a save or an outside point): a point made from memory and never saved (before a change that
 * was then left unsaved) is not what the folder holds, so it is not compared with.
 *
 * @packageDocumentation
 */

import {
  diffPoints,
  type ElementKindRegistry,
  elementBodyBytes,
  type HistoryPoint,
  labelOf,
  type PointFile,
  projectFilesOf,
  summaryOf,
} from '@msm/core';
import type { Project } from '@msm/plugin-api';
import type {
  HistoryContentFile,
  HistoryFailure,
  HistoryPlatform,
  HistoryPointView,
  HistoryRecordRequest,
} from '../../../shared/history';
import { useUiStore } from '../store/ui-store';
import { type PruneClock, pruneAfterSave } from './history-keep';
import { HISTORY_SETTING } from './history-points';

/** The label of a mod's first point. */
export const FIRST_POINT_LABEL = 'History starts here';

/** The label of a point made on open when the files changed outside MCSuperMods (ADR 0153 D3). */
export const OUTSIDE_POINT_LABEL = 'Changed outside MCSuperMods';

/** The label of a save that changed only what main alone can see (pictures and sounds). */
export const FILES_ONLY_LABEL = 'Pictures or sounds changed';

/** The label of a named point made when nothing changed since the point before. */
export const NOTHING_CHANGED_LABEL = 'Nothing changed since the point before';

/** The label of a save whose changes could not be put in words. */
export const SAVED_LABEL = 'Changes saved';

/** The label of the point a publish sent (ADR 0152 D10). */
export function publishedLabel(version: string, site: string): string {
  return `Published ${version} to ${site}`;
}

/** What a session's history keeps between points; made by `HistoryPoints`. */
export interface HistoryRunState extends PruneClock {
  readonly history: HistoryPlatform;
  readonly registry: ElementKindRegistry;
  /** Files the session wrote or removed since the last point (its pictures and sounds count). */
  readonly touched: Set<string>;
  /** Sentences already shown for the open mod (each once). */
  told?: Set<string>;
  /** SHA-256 of the files last hashed, with their bytes, so unchanged ones are not hashed again. */
  hashes?: Map<string, { bytes: Uint8Array; sha256: string }>;
  /** Whether main was told history is on for the open mod. */
  enabled?: boolean;
  /** The newest point's id as last answered, or `null` in an empty history. */
  newestId?: string | null;
  /** That point's manifest, once read. */
  newest?: HistoryPoint;
  /** Stops listening to main's changes. */
  unlisten?: () => void;
}

/** Whether the mod's setting leaves history on (ADR 0153 D9: `{ "enabled": false }` is off). */
export function historyEnabled(project: Pick<Project, 'settings'>): boolean {
  const setting = project.settings[HISTORY_SETTING];
  return !(
    typeof setting === 'object' &&
    setting !== null &&
    !Array.isArray(setting) &&
    setting.enabled === false
  );
}

/** Shows `text` once for the open mod, as one status line. */
function tell(state: HistoryRunState, text: string, kind: 'info' | 'error' = 'error'): void {
  state.told ??= new Set();
  if (state.told.has(text)) return;
  state.told.add(text);
  useUiStore.getState().setMessage({ kind, text });
}

/** The status line of a point that could not be made (ADR 0153 D11), or none. */
export function failureWords(failure: Pick<HistoryFailure, 'code' | 'message'>): {
  text: string;
  kind: 'info' | 'error';
} | null {
  switch (failure.code) {
    case 'off':
    case 'no-project':
      return null;
    case 'locked':
    case 'read-only':
      return { text: failure.message, kind: 'info' };
    default: {
      const reason = failure.message.trim();
      if (reason === '' || reason === 'History could not finish that.') {
        return { text: 'History could not save a point.', kind: 'error' };
      }
      return {
        text: `History could not save a point: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
        kind: 'error',
      };
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Tells main whether history is on for the open mod when that changed; returns it. */
async function enabledFor(state: HistoryRunState, project: Project): Promise<boolean> {
  const enabled = historyEnabled(project);
  if (state.enabled !== enabled) {
    try {
      const answer = await state.history.setEnabled({ enabled });
      if (answer.ok) state.enabled = enabled;
    } catch {
      // Main is told again with the next point.
    }
  }
  return enabled;
}

/** Folder to kind id, for the point's counts. */
function kindFoldersOf(registry: ElementKindRegistry): Record<string, string> {
  const folders: Record<string, string> = {};
  for (const kind of registry.all()) folders[kind.folder] ??= kind.id;
  return folders;
}

/** `msm.project.json` and every `content/` file as a save writes them. */
function contentOf(state: HistoryRunState, project: Project): Map<string, Uint8Array> {
  return projectFilesOf(project, state.registry);
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a === b) return true;
  if (a.byteLength !== b.byteLength) return false;
  for (let index = 0; index < a.byteLength; index++) if (a[index] !== b[index]) return false;
  return true;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/**
 * The mod in memory as a point's files, to compare with `base`: the content files hashed (a
 * file's hash kept while its bytes are the same), the bodies of files `base` lacks for renames,
 * and the pictures and sounds the project records at `base`'s hash unless the session wrote
 * them since (then a hash no point has).
 */
async function presentFiles(
  state: HistoryRunState,
  project: Project,
  content: ReadonlyMap<string, Uint8Array>,
  base: HistoryPoint,
): Promise<Record<string, PointFile>> {
  const files: Record<string, PointFile> = {};
  const hashes = new Map<string, { bytes: Uint8Array; sha256: string }>();
  for (const [path, bytes] of content) {
    const known = state.hashes?.get(path);
    const hash =
      known !== undefined && sameBytes(known.bytes, bytes) ? known.sha256 : await sha256(bytes);
    hashes.set(path, { bytes, sha256: hash });
    const file: PointFile = { sha256: hash, size: bytes.byteLength };
    if (base.files[path] === undefined) {
      const body = elementBodyBytes(bytes);
      if (body !== undefined) file.bodySha256 = await sha256(body);
    }
    files[path] = file;
  }
  state.hashes = hashes;
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      const path = `assets/${namespace.name}/${asset.path}`;
      const was = base.files[path];
      files[path] =
        was !== undefined && !state.touched.has(path)
          ? was
          : { sha256: `written since: ${path}`, size: 0 };
    }
  }
  return files;
}

/** The newest point's manifest, or `null` in an empty history. */
async function newestPoint(state: HistoryRunState): Promise<HistoryPoint | null> {
  if (state.newestId === undefined) {
    const list = await state.history.list();
    if (!list.ok) throw new Error(list.message);
    state.newestId = list.points[0]?.id ?? null;
  }
  if (state.newestId === null) return null;
  if (state.newest?.id === state.newestId) return state.newest;
  const read = await state.history.read({ id: state.newestId, paths: [] });
  if (!read.ok) throw new Error(read.message);
  state.newest = read.point;
  return read.point;
}

/**
 * What changed from the newest point to the mod in memory, in words; `empty` when the
 * difference cannot be seen here.
 */
async function changedWords(
  state: HistoryRunState,
  project: Project,
  content: ReadonlyMap<string, Uint8Array>,
  empty: string,
): Promise<string> {
  try {
    const newest = await newestPoint(state);
    if (newest === null) return FIRST_POINT_LABEL;
    const present = {
      files: await presentFiles(state, project, content, newest),
      project: summaryOf(project),
    };
    const diff = diffPoints(newest, present, state.registry);
    return diff.empty ? empty : labelOf(diff);
  } catch {
    return SAVED_LABEL;
  }
}

/** Starts following main's changes made elsewhere (a point deleted, the history pruned). */
function listen(state: HistoryRunState): void {
  if (state.unlisten !== undefined) return;
  let off: unknown;
  try {
    off = state.history.onChanged((change) => {
      if (change.reason === 'recorded' && change.id === state.newestId) return;
      if (change.reason === 'named' || change.reason === 'enabled') return;
      delete state.newestId;
      delete state.newest;
    });
  } catch {
    return;
  }
  // A history service that cannot follow changes (one that throws or answers with a rejected
  // promise) leaves the points made without it, never an unhandled rejection.
  if (typeof off === 'function') state.unlisten = off as () => void;
  else Promise.resolve(off).catch(() => {});
}

/** Asks main for a point; the made point, or `null` with the failure shown. */
async function record(
  state: HistoryRunState,
  request: Omit<HistoryRecordRequest, 'kindFolders'>,
): Promise<HistoryPointView | null> {
  listen(state);
  const touched = [...state.touched];
  let answer: Awaited<ReturnType<HistoryPlatform['record']>>;
  try {
    answer = await state.history.record({ ...request, kindFolders: kindFoldersOf(state.registry) });
  } catch (error) {
    tell(state, `History could not save a point: ${messageOf(error)}`);
    return null;
  }
  if (!answer.ok) {
    const words = failureWords(answer);
    if (words !== null) tell(state, words.text, words.kind);
    return null;
  }
  for (const path of touched) state.touched.delete(path);
  if (answer.point !== null && answer.point.id !== state.newestId) {
    state.newestId = answer.point.id;
    delete state.newest;
  }
  return answer.made ? answer.point : null;
}

function contentFiles(content: ReadonlyMap<string, Uint8Array>): HistoryContentFile[] {
  return [...content].map(([path, bytes]) => ({ path, bytes }));
}

/** The kinds of point that hold what was on disk; the others were made from memory. */
const ON_DISK: ReadonlySet<string> = new Set(['save', 'outside']);

/** A mod was opened or made: the first point, or a point when it changed outside MCSuperMods. */
export async function opened(state: HistoryRunState, project: Project): Promise<void> {
  state.touched.clear();
  delete state.told;
  delete state.hashes;
  delete state.enabled;
  delete state.newestId;
  delete state.newest;
  delete state.lastPruned;
  if (!(await enabledFor(state, project))) return;
  const list = await state.history.list();
  if (!list.ok) {
    const words = failureWords(list);
    if (words !== null) tell(state, words.text, words.kind);
    return;
  }
  if (!list.writable) {
    if (list.notice !== null) tell(state, list.notice, 'info');
    return;
  }
  state.newestId = list.points[0]?.id ?? null;
  const content = contentOf(state, project);
  const newest = list.points[0];
  if (newest === undefined) {
    await record(state, {
      kind: 'save',
      label: FIRST_POINT_LABEL,
      contentFiles: contentFiles(content),
    });
    return;
  }
  if (!ON_DISK.has(newest.kind)) {
    // The newest point was made from memory: compare with the newest one that was on disk.
    const base = list.points.find((point) => ON_DISK.has(point.kind)) ?? newest;
    const read = await state.history.read({ id: base.id, paths: [] });
    if (!read.ok) return;
    const present = {
      files: await presentFiles(state, project, content, read.point),
      project: summaryOf(project),
    };
    if (diffPoints(read.point, present, state.registry).empty) return;
  }
  await record(state, {
    kind: 'outside',
    label: OUTSIDE_POINT_LABEL,
    contentFiles: contentFiles(content),
  });
}

/** After a save: a point of the saved files, labelled with what changed. */
export async function afterSave(state: HistoryRunState, project: Project): Promise<void> {
  if (!(await enabledFor(state, project))) return;
  const content = contentOf(state, project);
  const label = await changedWords(state, project, content, FILES_ONLY_LABEL);
  await record(state, { kind: 'save', label, contentFiles: contentFiles(content) });
  // ADR 0153 D9 (B1282): pruning after a save, at most once an hour.
  await pruneAfterSave(state, state.history);
}

/** Before a big change: a point of the mod in memory and the pictures and sounds on disk. */
export async function before(
  state: HistoryRunState,
  project: Project,
  label: string,
  reason: string,
): Promise<void> {
  if (!(await enabledFor(state, project))) return;
  let content: Map<string, Uint8Array>;
  try {
    content = contentOf(state, project);
  } catch (error) {
    tell(state, `History could not save a point: ${messageOf(error)}`);
    return;
  }
  await record(state, { kind: 'before', label, reason, contentFiles: contentFiles(content) });
}

/** A point the user names, from memory, labelled with what changed since the point before. */
export async function named(
  state: HistoryRunState,
  project: Project,
  name: string,
): Promise<HistoryPointView | null> {
  if (!(await enabledFor(state, project))) return null;
  const content = contentOf(state, project);
  const label = await changedWords(state, project, content, NOTHING_CHANGED_LABEL);
  return record(state, { kind: 'named', label, name, contentFiles: contentFiles(content) });
}

/** The point a publish sent, from memory, kept until the user deletes it. */
export async function published(
  state: HistoryRunState,
  project: Project,
  version: string,
  site: string,
): Promise<HistoryPointView | null> {
  if (!(await enabledFor(state, project))) return null;
  return record(state, {
    kind: 'published',
    label: publishedLabel(version, site),
    contentFiles: contentFiles(contentOf(state, project)),
  });
}

/** Nothing: resolves once the points asked for before it are made (before another mod opens). */
export async function settle(): Promise<void> {}
