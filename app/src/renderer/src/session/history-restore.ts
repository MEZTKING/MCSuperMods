/**
 * Going back to a point and bringing back one thing (ADR 0153 D6; B1279), loaded by
 * `ProjectSession.restoreFromPoint`, `bringBackChoices` and `bringBackFromPoint` on first use,
 * so none of it is in first paint.
 *
 * Going back makes the present a point first ("Before going back to <label>"), then reads the
 * point's own files, checks each against the point's SHA-256 (main checks them too), loads the
 * point's project with core's loader over a memory file system and plans the commands and
 * asset writes that make the mod in memory equal it (core's `restorePlan`). Every file the plan
 * writes is read and checked before anything is written: a damaged file stops it with nothing
 * changed. The plan runs as one undo step carrying ADR 0045's asset effects.
 *
 * Bringing back one thing plans one element or one picture or sound with core's
 * `bringBackPlan`, turned into the change items and writes `applyChangeset` takes.
 *
 * @packageDocumentation
 */

import {
  type BringBackThing,
  bringBackPlan,
  type CommandEffect,
  type CommandStack,
  defaultAssetName,
  defaultElementName,
  type ElementKindRegistry,
  type HistoryPoint,
  inPoint,
  type PointFile,
  type ProjectFileSystem,
  planCommand,
  projectFilesOf,
  projectOfPointFiles,
  restorePlan,
  stableStringify,
} from '@msm/core';
import type { Element, Project } from '@msm/plugin-api';
import type { HistoryPlatform } from '../../../shared/history';
import type { ChangeAsset, NewChangeItem } from '../changeset/changeset';
import { flushPendingEdits } from './pending-edits';
import type { ProjectSession } from './project-session';

/** The most bytes asked of main in one read (well under `HISTORY_READ_MAX_BYTES`). */
const READ_CHUNK_BYTES = 32 * 1024 * 1024;

/** What going back and bringing back need of the session (`ProjectSession.#restore`). */
export interface RestoreHost {
  readonly session: Pick<
    ProjectSession,
    'applyChangeset' | 'flushAssetFiles' | 'registry' | 'availableTargets' | 'schemas'
  >;
  /** Main's history services, when history is kept. */
  readonly history: Pick<HistoryPlatform, 'record' | 'read'> | undefined;
  /** The open mod's undo stack. */
  readonly stack: CommandStack;
  /** The session's file system (the mod's folder). */
  readonly fs: ProjectFileSystem;
  /** Whether the mod it was made for is still open. */
  live(): boolean;
  /** The mod as a save writes it (its plugins in use). */
  saved(project: Project): Project;
  /** Keeps the bytes of asset writes for undo; their effects (ADR 0045). */
  stage(writes: readonly ChangeAsset[]): Promise<CommandEffect[]>;
  /** Waits for the points asked for before. */
  settle(): Promise<unknown>;
  /** Fills the kind defaults of the mod's target (after the targets changed). */
  fill(): Promise<void>;
}

/** Why going back or bringing back did not happen, in one sentence. */
export interface RestoreFailure {
  ok: false;
  message: string;
}

/** The outcome of `ProjectSession.restoreFromPoint` (ADR 0153 D6). */
export type RestoreFromPointOutcome =
  | {
      ok: true;
      /** The undo label, "Go back to <label>". */
      label: string;
      /** `false` when the mod was already as it was at the point. */
      changed: boolean;
      /** Whether the mod as it was is a point now. */
      presentKept: boolean;
    }
  | RestoreFailure;

/** One thing a point holds that can be brought back. */
export interface BringBackChoice {
  thing: BringBackThing;
  /** Its name in words ("Wave", "Ruby picture"). */
  name: string;
  /** How it stands now. */
  now: 'gone' | 'changed' | 'same';
}

/** The outcome of `ProjectSession.bringBackChoices`. */
export type BringBackChoicesOutcome = { ok: true; choices: BringBackChoice[] } | RestoreFailure;

/** The outcome of `ProjectSession.bringBackFromPoint`. */
export type BringBackOutcome =
  | {
      ok: true;
      /** The thing's name in words. */
      name: string;
      /** `false` when it was already as it was. */
      changed: boolean;
    }
  | RestoreFailure;

/** A point's manifest and its project, read from its own files. */
interface PointRead {
  point: HistoryPoint;
  project: Project;
}

/** A point's words: its name, else its label. */
export function pointWords(point: { name?: string; label: string }): string {
  return point.name ?? point.label;
}

/** The label of the point made of the present before going back. */
export function beforeGoBackLabel(point: { name?: string; label: string }): string {
  return `Before going back to ${pointWords(point)}`;
}

/**
 * The sentence said before going back to a point on another Minecraft version (ADR 0153 D6),
 * or `null` when the point is on the mod's version.
 */
export function otherVersionWords(
  pointTargets: readonly string[],
  nowTargets: readonly string[],
  mcVersion: (targetId: string) => string | undefined,
): string | null {
  const then = pointTargets[0];
  if (then === undefined || then === nowTargets[0]) return null;
  const version = mcVersion(then) ?? then.replace(/^mc-/, '');
  return `This point is for Minecraft ${version}. Going back moves your mod back to ${version}.`;
}

function assetWords(path: string): string {
  return defaultAssetName({ assetPath: path.split('/').slice(2).join('/') });
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

function fail(message: string): RestoreFailure {
  return { ok: false, message };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const UNREAD = fail('History could not read that point.');
const NO_HISTORY = fail('History is not kept here.');
const MOVED = fail('Your mod changed meanwhile, so nothing was changed.');

/**
 * Reads `paths` of a point in reads of at most {@link READ_CHUNK_BYTES}, each file checked
 * against the point's SHA-256.
 *
 * @returns The bytes by path, or the failure naming a damaged file.
 */
export async function readCheckedFiles(
  history: Pick<HistoryPlatform, 'read'>,
  point: HistoryPoint,
  paths: readonly string[],
): Promise<Map<string, Uint8Array> | RestoreFailure> {
  const out = new Map<string, Uint8Array>();
  let start = 0;
  while (start < paths.length) {
    let end = start;
    let size = 0;
    while (end < paths.length && (end === start || size < READ_CHUNK_BYTES)) {
      size += point.files[paths[end] as string]?.size ?? 0;
      end++;
    }
    const part = paths.slice(start, end);
    start = end;
    const answer = await history.read({ id: point.id, paths: part }).catch(() => UNREAD);
    if (!answer.ok) return fail(answer.message);
    const got = new Map(answer.files.map((file) => [file.path, file.bytes]));
    for (const path of part) {
      const bytes = got.get(path);
      if (bytes === undefined || (await sha256(bytes)) !== point.files[path]?.sha256) {
        const name = path.startsWith('assets/') ? assetWords(path) : path.split('/').pop();
        return fail(`The file ${name} in that point is damaged, so nothing was changed.`);
      }
      out.set(path, bytes);
    }
  }
  return out;
}

/**
 * A point's manifest and its project, loaded from its own files in memory. A point holding a
 * file the loader cannot read now (a kind no plugin gives) is refused, so going back never
 * removes what it could not read.
 */
async function readPoint(
  history: Pick<HistoryPlatform, 'read'>,
  registry: ElementKindRegistry,
  id: string,
): Promise<PointRead | RestoreFailure> {
  const answer = await history.read({ id, paths: [] }).catch(() => UNREAD);
  if (!answer.ok) return fail(answer.message);
  const point = answer.point;
  const paths = Object.keys(point.files).sort();
  if (!paths.every(inPoint)) return fail('That point holds a file it should not.');
  const files = await readCheckedFiles(
    history,
    point,
    paths.filter((path) => !path.startsWith('assets/')),
  );
  if (!(files instanceof Map)) return files;
  try {
    const loaded = await projectOfPointFiles(files, registry);
    const unread = loaded.problems.filter((problem) => problem.severity === 'error').length;
    if (unread > 0) {
      return fail(
        `That point holds ${unread === 1 ? 'a thing' : `${unread} things`} MCSuperMods cannot read now, so nothing was changed.`,
      );
    }
    return { point, project: loaded.project };
  } catch (error) {
    return fail(`That point cannot be read: ${messageOf(error)}`);
  }
}

/**
 * Makes a point of the mod as it is now (ADR 0153 D6: the present a point first) and answers
 * its files' hashes; `null` when no point could be made (history off, read-only or failing).
 */
async function keepPresent(
  host: RestoreHost,
  history: Pick<HistoryPlatform, 'record' | 'read'>,
  state: Project,
  label: string,
  reason: string,
): Promise<Record<string, PointFile> | null> {
  try {
    const kindFolders: Record<string, string> = {};
    for (const kind of host.session.registry.all()) kindFolders[kind.folder] ??= kind.id;
    const answer = await history.record({
      kind: 'before',
      label,
      reason,
      contentFiles: [...projectFilesOf(host.saved(state), host.session.registry)].map(
        ([path, bytes]) => ({
          path,
          bytes,
        }),
      ),
      kindFolders,
    });
    if (!answer.ok || answer.point === null) return null;
    const read = await history.read({ id: answer.point.id, paths: [] });
    return read.ok ? read.point.files : null;
  } catch {
    return null;
  }
}

/** Goes back to point `id` (`ProjectSession.restoreFromPoint`). */
export async function goBack(host: RestoreHost, id: string): Promise<RestoreFromPointOutcome> {
  const history = host.history;
  if (history === undefined) return NO_HISTORY;
  await flushPendingEdits();
  await host.session.flushAssetFiles();
  // Points asked for before (a save's) are made first, so the present's point is the newest.
  await host.settle();
  const read = await readPoint(history, host.session.registry, id);
  if (!('project' in read)) return read;
  const { point, project } = read;
  const known = new Set(host.session.availableTargets.map((target) => target.id));
  if (!project.targets.every((target) => known.has(target))) {
    return fail(
      'That point is for a Minecraft version this MCSuperMods does not know, so nothing was changed.',
    );
  }
  const state = host.stack.state;
  const label = `Go back to ${pointWords(point)}`;
  const present = await keepPresent(host, history, state, beforeGoBackLabel(point), label);
  // Without the present's point, pictures and sounds are compared by their bytes when staged
  // (`#stageAssetWrites` leaves equal bytes out).
  const files: Record<string, PointFile> = {};
  for (const [path, file] of Object.entries(present ?? {})) {
    if (path.startsWith('assets/')) files[path] = file;
  }
  let plan: ReturnType<typeof restorePlan>;
  try {
    plan = restorePlan({ project: state, files }, { project, files: point.files });
  } catch (error) {
    return fail(`That point cannot be gone back to: ${messageOf(error)}`);
  }
  const outcome = { ok: true, label, presentKept: present !== null } as const;
  if (plan.empty) return { ...outcome, changed: false };
  const bytes = await readCheckedFiles(
    history,
    point,
    plan.assetWrites.map((write) => write.path),
  );
  if (!(bytes instanceof Map)) return bytes;
  if (!host.live() || host.stack.state !== state) return MOVED;
  const effects = await host.stage(
    plan.assetWrites.map((write) => ({
      namespace: write.namespace,
      path: write.assetPath,
      bytes: bytes.get(write.path) as Uint8Array,
    })),
  );
  if (!host.live() || host.stack.state !== state) return MOVED;
  host.stack.execute(planCommand(plan, label, effects));
  await host.session.flushAssetFiles();
  if (state.targets[0] !== project.targets[0]) {
    await host.fill();
    // Unavailable schemas are reported by the validation pass (`schema.unavailable`).
    await host.session.schemas().catch(() => {});
  }
  return { ...outcome, changed: true };
}

function elementsOf(project: Project): Map<string, Element> {
  const out = new Map<string, Element>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) out.set(`${element.kind} ${element.id}`, element);
  }
  return out;
}

/** What the thing holds decides (its notes and times stay as they are now). */
function sameData(a: Element | undefined, b: Element): boolean {
  return a !== undefined && stableStringify(a.data) === stableStringify(b.data);
}

/** The hash of a file under `assets/` now, when there is one. */
async function presentAsset(host: RestoreHost, path: string): Promise<PointFile | undefined> {
  if (!(await host.fs.exists(path))) return undefined;
  const bytes = await host.fs.readFile(path);
  return { sha256: await sha256(bytes), size: bytes.byteLength };
}

/** Everything point `id` holds, things gone or changed first (`bringBackChoices`). */
export async function choicesOf(host: RestoreHost, id: string): Promise<BringBackChoicesOutcome> {
  if (host.history === undefined) return NO_HISTORY;
  await host.session.flushAssetFiles();
  const read = await readPoint(host.history, host.session.registry, id);
  if (!('project' in read)) return read;
  const now = elementsOf(host.stack.state);
  const choices: BringBackChoice[] = [];
  for (const [key, element] of elementsOf(read.project)) {
    const present = now.get(key);
    choices.push({
      thing: { type: 'element', id: element.id, kind: element.kind },
      name: defaultElementName(element),
      now: present === undefined ? 'gone' : sameData(present, element) ? 'same' : 'changed',
    });
  }
  for (const [path, file] of Object.entries(read.point.files)) {
    if (!path.startsWith('assets/')) continue;
    const present = await presentAsset(host, path);
    choices.push({
      thing: { type: 'asset', path },
      name: assetWords(path),
      now: present === undefined ? 'gone' : present.sha256 === file.sha256 ? 'same' : 'changed',
    });
  }
  const order = { gone: 0, changed: 1, same: 2 } as const;
  choices.sort((a, b) => order[a.now] - order[b.now] || a.name.localeCompare(b.name));
  return { ok: true, choices };
}

/**
 * Brings one thing back from point `id` (`bringBackFromPoint`): added if it is gone, set to
 * the point's content if it is there, as one `applyChangeset` after a point of the present.
 */
export async function bringBack(
  host: RestoreHost,
  id: string,
  thing: BringBackThing,
): Promise<BringBackOutcome> {
  const history = host.history;
  if (history === undefined) return NO_HISTORY;
  await flushPendingEdits();
  await host.session.flushAssetFiles();
  const read = await readPoint(history, host.session.registry, id);
  if (!('project' in read)) return read;
  const state = host.stack.state;
  const asset = thing.type === 'asset' ? await presentAsset(host, thing.path) : undefined;
  let plan: ReturnType<typeof bringBackPlan>;
  try {
    plan = bringBackPlan(
      {
        project: state,
        files: thing.type === 'asset' && asset !== undefined ? { [thing.path]: asset } : {},
      },
      { project: read.project, files: read.point.files },
      thing,
    );
  } catch (error) {
    return fail(messageOf(error));
  }
  let name: string;
  const items: NewChangeItem[] = [];
  const writes: ChangeAsset[] = [];
  if (thing.type === 'asset') {
    name = assetWords(thing.path);
    const bytes = await readCheckedFiles(
      history,
      read.point,
      plan.assetWrites.map((write) => write.path),
    );
    if (!(bytes instanceof Map)) return bytes;
    for (const write of plan.assetWrites) {
      const change = {
        namespace: write.namespace,
        path: write.assetPath,
        bytes: bytes.get(write.path) as Uint8Array,
      };
      // A file the mod records is written over in the undo step; a gone one is added.
      const recorded = state.namespaces.some(
        (namespace) =>
          namespace.name === write.namespace &&
          namespace.assets.some((entry) => entry.path === write.assetPath),
      );
      if (recorded) writes.push(change);
      else items.push({ op: 'asset', asset: change });
    }
  } else {
    const key = `${thing.kind} ${thing.id}`;
    const element = elementsOf(read.project).get(key) as Element;
    const present = elementsOf(state).get(key);
    name = defaultElementName(element);
    if (!plan.empty && !sameData(present, element)) {
      const { notes, tags, creator } = element.meta;
      items.push(
        present === undefined
          ? {
              op: 'create',
              elementId: element.id,
              kind: element.kind,
              after: structuredClone(element.data),
              meta: structuredClone({
                ...(notes === undefined ? {} : { notes }),
                ...(tags === undefined ? {} : { tags }),
                ...(creator === undefined ? {} : { creator }),
              }),
            }
          : {
              op: 'update',
              elementId: element.id,
              kind: element.kind,
              before: structuredClone(present.data),
              after: structuredClone(element.data),
            },
      );
    }
  }
  if (items.length === 0 && writes.length === 0) return { ok: true, name, changed: false };
  const result = await host.session.applyChangeset(
    items.map((item, index) => ({
      ...item,
      itemId: `bring-back-${index + 1}`,
      accepted: true,
      problems: [],
    })),
    `Bring back ${name}`,
    { writes, history: { before: `Before bringing back ${name}` } },
  );
  if (result.skipped.length > 0) {
    return fail(`${name} cannot come back now, so nothing was changed.`);
  }
  return { ok: true, name, changed: true };
}
