/**
 * Changes a brought-in pack makes to the open mod, each one undo step through the session's
 * `applyChangeset` (ADR 0151 D6, D7; B1246):
 *
 * - **Add to my open mod** (under More options): the review's plan as one step, with **Keep
 *   mine**, **Use the pack's** and **Keep both** for each id the mod already holds in a space the
 *   pack's thing meets (ADR 0156: a pack's item definition beside the mod's own block state of
 *   one name is no clash). Keep both renames the pack's thing with `freePath` and rewrites the
 *   pack's own references to it as F2 rename does. A point is made before it (ADR 0153's B1277:
 *   "Before adding <pack>"), and the source record joins a list in `settings['msm.source']`.
 * - **Make it editable**: a file kept as is (one MSM thinks is wrong, or a structure template
 *   brought in as bytes) becomes an element of its kind, its kept copy taken out in the same step.
 * - **Put the original back**: one element or file as it was in the pack, read from the copy in
 *   the mod's `original/` folder through main's reader (B1240's `open` and `read`).
 *
 * The bytes of pictures, sounds and kept files come from main's `read` in parts of at most
 * 32 MB, and only for the files that go into the changeset.
 *
 * @packageDocumentation
 */

import {
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  type Element,
  type IdSpacesLookup,
  type Json,
  type Project,
  type Reference,
  type ResourceLocation,
  spacesMeet,
} from '@msm/core';
import type { ElementKind, PackHistory, TargetFacts } from '@msm/plugin-api';
import {
  BRING_IN_READ_MAX_PATHS,
  type BringInOpened,
  type BringInPlatform,
} from '../../../shared/bring-in';
import type { ChangeAsset, ChangeItem } from '../changeset/changeset';
import type { KindPlace } from '../minecraft-files/catalogue';
import { freePath } from '../minecraft-files/copy-model';
import { assetImportError } from '../session/asset-files';
import type { ApplyChangesetOptions, ApplyChangesetResult } from '../session/project-session';
import { readJsonFile } from './lenient-json';
import {
  type BringInPlan,
  type BringInStructureImporter,
  type ElementOutcome,
  type FileOutcome,
  mapPack,
} from './map';
import { type BringInPlaces, bringInPlaces, PACK_META_FILE, placePackFile } from './places';
import {
  originalCopyPath,
  readSourceRecord,
  SOURCE_SETTING,
  type SourceRecord,
  sourceRecordJson,
} from './source-record';
import { KEPT_DIR, keptAssetPathOf, openedForMapping } from './write';

// Reading the pack's files ------------------------------------------------------------------

/** What {@link readPackFiles} read, and the files it could not. */
export interface PackFilesRead {
  readonly files: Map<string, Uint8Array>;
  readonly failed: readonly { readonly path: string; readonly message: string }[];
}

/**
 * Reads files of an opened pack through main (`bringIn:read`): at most 64 a call, a file larger
 * than an answer in parts, a file the answer had no room for asked again.
 */
export async function readPackFiles(
  bringIn: Pick<BringInPlatform, 'read'>,
  handle: string,
  paths: readonly string[],
): Promise<PackFilesRead> {
  const parts = new Map<string, Uint8Array[]>();
  const failed: { path: string; message: string }[] = [];
  let queue = [...new Set(paths)].map((path) => ({ path, from: 0 }));
  while (queue.length > 0) {
    const batch = queue.slice(0, BRING_IN_READ_MAX_PATHS);
    const rest = queue.slice(BRING_IN_READ_MAX_PATHS);
    const answers = await bringIn.read({
      handle,
      files: batch.map((file) => (file.from === 0 ? { path: file.path } : file)),
    });
    const again: { path: string; from: number }[] = [];
    let progress = false;
    for (const asked of batch) {
      const answer = answers.find((each) => each.path === asked.path);
      if (answer === undefined || (!answer.ok && answer.reason === 'later')) {
        again.push(asked);
        continue;
      }
      progress = true;
      if (!answer.ok) {
        failed.push({ path: asked.path, message: answer.message });
        continue;
      }
      const list = parts.get(asked.path) ?? [];
      list.push(answer.bytes);
      parts.set(asked.path, list);
      const next = answer.from + answer.bytes.byteLength;
      if (next < answer.size && answer.bytes.byteLength > 0) {
        again.push({ path: asked.path, from: next });
      }
    }
    if (!progress) {
      for (const asked of again) {
        failed.push({ path: asked.path, message: 'The pack could not be read.' });
      }
      again.length = 0;
    }
    queue = [...again, ...rest];
  }
  const files = new Map<string, Uint8Array>();
  for (const [path, list] of parts) {
    if (failed.some((entry) => entry.path === path)) continue;
    if (list.length === 1) files.set(path, list[0] as Uint8Array);
    else {
      const out = new Uint8Array(list.reduce((sum, part) => sum + part.byteLength, 0));
      let at = 0;
      for (const part of list) {
        out.set(part, at);
        at += part.byteLength;
      }
      files.set(path, out);
    }
  }
  return { files, failed };
}

// The source records ---------------------------------------------------------------------------

/**
 * Every source record of a mod (D13): `settings['msm.source']` holds one record for a mod
 * brought in whole, and a list once packs have been added to it. Records that do not read are
 * left out.
 */
export function sourceRecordsOf(settings: Readonly<Record<string, Json>>): SourceRecord[] {
  const value = settings[SOURCE_SETTING];
  if (value === undefined) return [];
  const entries = Array.isArray(value) ? value : [value];
  const out: SourceRecord[] = [];
  for (const entry of entries) {
    const read = readSourceRecord({ [SOURCE_SETTING]: entry });
    if (read.state === 'ok') out.push(read.record);
  }
  return out;
}

/**
 * The value of `settings['msm.source']` with `record` added (D7): a list of the records already
 * there (one record becomes the first of the list) and this one.
 */
export function sourceListWith(
  settings: Readonly<Record<string, Json>>,
  record: SourceRecord,
): Json[] {
  const value = settings[SOURCE_SETTING];
  const before: Json[] = value === undefined ? [] : Array.isArray(value) ? [...value] : [value];
  return [...before, sourceRecordJson(record)];
}

// The session the changes go through -----------------------------------------------------------

/**
 * `applyChangeset`'s options as Add to my open mod passes them: `settings` are the project
 * settings set in the same undo step (the source list), which the session's `applyChangeset`
 * writes; {@link AddToModResult.recordWritten} says whether it did.
 */
export interface AddToModApplyOptions extends ApplyChangesetOptions {
  readonly settings?: Readonly<Record<string, Json>>;
}

/** What these changes need of the session (`ProjectSession` is one). */
export interface BringInSessionHost {
  readonly snapshot: { readonly project: Project | null; readonly root: string | null };
  /** The kinds' id spaces (ADR 0156 D2). */
  readonly registry: { idSpacesFor(kindId: string): readonly string[] };
  /** The references a rename of `oldId` rewrites in `project` (F2 rename's). */
  referencesForRename(project: Project, oldId: ResourceLocation, kind?: string): Reference[];
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  applyChangeset(
    items: readonly ChangeItem[],
    label?: string,
    options?: AddToModApplyOptions,
  ): Promise<ApplyChangesetResult>;
}

let itemCounter = 0;

/** A change item, accepted, with an id of its own. */
function item(fields: Omit<ChangeItem, 'itemId' | 'accepted' | 'problems'>): ChangeItem {
  itemCounter += 1;
  return { itemId: `bring-in-${itemCounter}`, accepted: true, problems: [], ...fields };
}

function idNamespace(id: string): string {
  return id.slice(0, id.indexOf(':'));
}

function idPath(id: string): string {
  return id.slice(id.indexOf(':') + 1);
}

function elementsOf(project: Project): Element[] {
  return project.namespaces.flatMap((namespace) => namespace.elements);
}

/** Whether `id` of `kind` and `other` clash (ADR 0156 D1); the template model's clash rule too. */
export function meets(
  spaces: IdSpacesLookup,
  kind: string,
  other: { id: string; kind: string },
): boolean {
  return other.kind === kind || spacesMeet(spaces(kind), spaces(other.kind));
}

// Add to my open mod --------------------------------------------------------------------------

/** What the user chooses for a name the mod already has (D7). */
export type AddChoice = 'mine' | 'pack' | 'both';

/** One thing of the pack that meets one of the mod's own. */
export interface AddClash {
  /** Names the clash in {@link AddToModRequest.choices}. */
  readonly key: string;
  /** The pack's file. */
  readonly path: string;
  readonly thing:
    | {
        readonly type: 'element';
        readonly id: ResourceLocation;
        readonly kindId: string;
        /** The mod's own thing with the name. */
        readonly mine: { readonly id: ResourceLocation; readonly kind: string };
      }
    | {
        readonly type: 'file';
        /** Where the mod's own file is. */
        readonly namespace: string;
        readonly assetPath: string;
      };
  /** Keep both only where renaming keeps the thing working (not a language file or the pack settings). */
  readonly choices: readonly AddChoice[];
}

/** One thing the plan brings into a mod. */
type Incoming =
  | { readonly type: 'element'; readonly outcome: ElementOutcome; readonly data: Json }
  | {
      readonly type: 'file';
      readonly outcome: FileOutcome;
      readonly namespace: string;
      readonly assetPath: string;
      /** A kept file, which meets a kept file of any namespace at the same place. */
      readonly kept: boolean;
    };

/** What the plan brings into `project`, and what it leaves out, with why. */
function incomingOf(
  plan: BringInPlan,
  project: Project,
  keptNamespace: string,
): { incoming: Incoming[]; leftOut: { path: string; reason: string }[] } {
  const incoming: Incoming[] = [];
  const leftOut: { path: string; reason: string }[] = [];
  const kinds = new Set(elementsOf(project).map((element) => element.kind));
  const hasPicture = project.namespaces.some((namespace) =>
    namespace.assets.some((asset) => asset.path === 'pack.png'),
  );
  for (const outcome of plan.files) {
    if (outcome.outcome === 'element') {
      if (outcome.packPath === PACK_META_FILE && kinds.has(outcome.kindId)) {
        leftOut.push({ path: outcome.path, reason: 'The mod keeps its own pack settings.' });
        continue;
      }
      if (outcome.data === undefined) {
        const layer = outcome.packPath.startsWith('assets/') ? 'resourcepack' : 'datapack';
        incoming.push({
          type: 'file',
          outcome,
          namespace: keptNamespace,
          assetPath: keptAssetPathOf(layer, outcome.packPath),
          kept: true,
        });
        continue;
      }
      incoming.push({ type: 'element', outcome, data: outcome.data });
    } else if (outcome.outcome === 'asset') {
      if (outcome.role === 'pack-picture' && hasPicture) {
        leftOut.push({ path: outcome.path, reason: 'The mod keeps its own picture.' });
        continue;
      }
      incoming.push({
        type: 'file',
        outcome,
        namespace: outcome.namespace,
        assetPath: outcome.assetPath,
        kept: false,
      });
    } else if (outcome.outcome === 'kept') {
      incoming.push({
        type: 'file',
        outcome,
        namespace: keptNamespace,
        assetPath: keptAssetPathOf(outcome.layer, outcome.keptPath),
        kept: true,
      });
    }
  }
  return { incoming, leftOut };
}

/** The namespace kept files go below in `project`: the pack's own, else the mod's first. */
function keptNamespaceFor(plan: BringInPlan, project: Project): string {
  if (plan.mainNamespace !== null) return plan.mainNamespace;
  const own = project.namespaces.find((namespace) => namespace.name !== 'minecraft');
  return own?.name ?? project.namespaces[0]?.name ?? plan.namespaces[0] ?? 'minecraft';
}

function clashKeyOf(entry: Incoming): string {
  return entry.type === 'element'
    ? `element ${entry.outcome.kindId} ${entry.outcome.id}`
    : `file ${entry.assetPath}${entry.kept ? '' : ` ${entry.namespace}`}`;
}

/** The mod's file `entry` meets: the same path in its namespace, or a kept file anywhere. */
function fileClash(project: Project, entry: Extract<Incoming, { type: 'file' }>) {
  for (const namespace of project.namespaces) {
    if (!entry.kept && namespace.name !== entry.namespace) continue;
    if (namespace.assets.some((asset) => asset.path === entry.assetPath)) {
      return { namespace: namespace.name, assetPath: entry.assetPath };
    }
  }
  return undefined;
}

/**
 * The things of `plan` that meet the mod's own (D7, ADR 0156 D8): an element of the same id in
 * a space its kind's meets, or a file at the same place.
 */
export function addToModClashes(
  plan: BringInPlan,
  project: Project,
  spaces: IdSpacesLookup,
): AddClash[] {
  const keptNamespace = keptNamespaceFor(plan, project);
  const { incoming } = incomingOf(plan, project, keptNamespace);
  const mine = elementsOf(project);
  const clashes: AddClash[] = [];
  for (const entry of incoming) {
    if (entry.type === 'element') {
      const { outcome } = entry;
      const held = mine.find(
        (element) => element.id === outcome.id && meets(spaces, outcome.kindId, element),
      );
      if (held === undefined) continue;
      const renamable = outcome.role === undefined && outcome.packPath !== PACK_META_FILE;
      clashes.push({
        key: clashKeyOf(entry),
        path: outcome.path,
        thing: {
          type: 'element',
          id: outcome.id,
          kindId: outcome.kindId,
          mine: { id: held.id, kind: held.kind },
        },
        choices: renamable ? ['mine', 'pack', 'both'] : ['mine', 'pack'],
      });
    } else {
      const held = fileClash(project, entry);
      if (held === undefined) continue;
      clashes.push({
        key: clashKeyOf(entry),
        path: entry.outcome.path,
        thing: { type: 'file', namespace: held.namespace, assetPath: held.assetPath },
        choices: ['mine', 'pack'],
      });
    }
  }
  return clashes;
}

/** What {@link addToMod} is given. */
export interface AddToModRequest {
  readonly plan: BringInPlan;
  /** The pack's name, for the undo label and the point before it. */
  readonly packName: string;
  /** Reads files of the pack by their paths in it ({@link readPackFiles} over main). */
  readonly read: (paths: readonly string[]) => Promise<PackFilesRead>;
  /** The user's choice for each clash by its key; a clash with none keeps the mod's own. */
  readonly choices?: ReadonlyMap<string, AddChoice>;
  /** The source record to add to the mod's list, or `null`. */
  readonly source: SourceRecord | null;
  /**
   * More project settings set in the same undo step: the mod's loaders with NeoForge added before
   * a NeoForge mod's files go in (ADR 0159 D7, `write-step.ts`' `neoforgeOffer`); absent: none.
   */
  readonly settings?: Readonly<Record<string, Json>>;
}

/** What {@link addToMod} did. */
export interface AddToModResult {
  /** Change items applied, and those the mod no longer fitted. */
  readonly applied: number;
  readonly skipped: number;
  /** Things of the pack renamed for Keep both, with their references. */
  readonly renamed: readonly {
    readonly from: string;
    readonly to: string;
    readonly kindId: string;
  }[];
  /** Clashes where the mod's own was kept. */
  readonly keptMine: number;
  /** Files of the pack not brought in, with why. */
  readonly leftOut: readonly { readonly path: string; readonly reason: string }[];
  /** Whether the source record is in the mod's settings after the step. */
  readonly recordWritten: boolean;
}

/** The undo label of Add to my open mod. */
export function addToModLabel(packName: string): string {
  return `Add ${packName}`;
}

/** The label of the point made before it (ADR 0153 D3; B1277). */
export function addToModPointLabel(packName: string): string {
  return `Before adding ${packName}`;
}

/**
 * **Add to my open mod** (D7): the plan's elements, assets and kept files into the open mod as
 * one undo step, each clash as the user chose.
 *
 * @throws Error If no mod is open.
 */
export async function addToMod(
  host: BringInSessionHost,
  request: AddToModRequest,
): Promise<AddToModResult> {
  const project = host.snapshot.project;
  if (project === null) throw new Error('Open a mod first.');
  const spaces: IdSpacesLookup = (kind) => host.registry.idSpacesFor(kind);
  const { plan } = request;
  const keptNamespace = keptNamespaceFor(plan, project);
  const { incoming, leftOut } = incomingOf(plan, project, keptNamespace);
  const clashes = new Map(
    addToModClashes(plan, project, spaces).map((clash) => [clash.key, clash]),
  );
  const choiceOf = (entry: Incoming): AddChoice | undefined => {
    const clash = clashes.get(clashKeyOf(entry));
    if (clash === undefined) return undefined;
    const chosen = request.choices?.get(clash.key) ?? 'mine';
    return clash.choices.includes(chosen) ? chosen : 'mine';
  };

  // The pack's elements that go in, in a scratch project, so Keep both renames them there with
  // their own references, as F2 rename does.
  const scratch = createEmptyProject('bring-in');
  const going: Extract<Incoming, { type: 'element' }>[] = [];
  let keptMine = 0;
  for (const entry of incoming) {
    if (entry.type !== 'element') continue;
    const choice = choiceOf(entry);
    if (choice === 'mine') {
      keptMine += 1;
      continue;
    }
    going.push(entry);
  }
  const byNamespace = new Map<string, Element[]>();
  for (const entry of going) {
    const element = createElement({
      id: entry.outcome.id,
      kind: entry.outcome.kindId,
      data: structuredClone(entry.data),
      now: () => '1970-01-01T00:00:00.000Z',
    });
    const list = byNamespace.get(idNamespace(element.id)) ?? [];
    list.push(element);
    byNamespace.set(idNamespace(element.id), list);
  }
  scratch.namespaces = [...byNamespace].map(([name, elements]) => ({ name, elements, assets: [] }));
  const stack = new CommandStack(scratch);
  const renamed: { from: string; to: string; kindId: string }[] = [];
  for (const entry of going) {
    if (choiceOf(entry) !== 'both') continue;
    const { id, kindId } = entry.outcome;
    const namespace = idNamespace(id);
    const taken = (path: string): boolean => {
      const candidate = `${namespace}:${path}`;
      return [...elementsOf(project), ...elementsOf(stack.state)].some(
        (element) => element.id === candidate && meets(spaces, kindId, element),
      );
    };
    const to = `${namespace}:${freePath(idPath(id), taken)}` as ResourceLocation;
    const references = host.referencesForRename(stack.state, id, kindId);
    stack.execute(commands.renameElement(id, to, references, { kind: kindId, spaces }));
    renamed.push({ from: id, to, kindId });
  }

  // The change items: the mod's own taken out, the mod's own changed, the pack's added.
  const deletes: ChangeItem[] = [];
  const updates: ChangeItem[] = [];
  const creates: ChangeItem[] = [];
  const deleted = new Set<string>();
  const renamedTo = new Map(renamed.map((entry) => [`${entry.kindId} ${entry.from}`, entry.to]));
  const mine = elementsOf(project);
  for (const entry of going) {
    const { outcome } = entry;
    const id = (renamedTo.get(`${outcome.kindId} ${outcome.id}`) ?? outcome.id) as ResourceLocation;
    const element = elementsOf(stack.state).find(
      (each) => each.id === id && each.kind === outcome.kindId,
    );
    if (element === undefined) continue;
    if (choiceOf(entry) === 'pack') {
      const held = mine.find(
        (each) => each.id === outcome.id && meets(spaces, outcome.kindId, each),
      );
      if (held !== undefined && held.kind === outcome.kindId) {
        updates.push(
          item({
            op: 'update',
            elementId: held.id,
            kind: held.kind,
            before: held.data,
            after: structuredClone(element.data),
          }),
        );
        continue;
      }
      if (held !== undefined && !deleted.has(`${held.kind} ${held.id}`)) {
        deleted.add(`${held.kind} ${held.id}`);
        deletes.push(
          item({ op: 'delete', elementId: held.id, kind: held.kind, before: held.data }),
        );
      }
    }
    creates.push(
      item({
        op: 'create',
        elementId: id,
        kind: outcome.kindId,
        after: structuredClone(element.data),
      }),
    );
  }

  // The files: new ones as asset items, the pack's over the mod's as writes.
  const files = incoming.filter(
    (entry): entry is Extract<Incoming, { type: 'file' }> => entry.type === 'file',
  );
  const wanted: { entry: Extract<Incoming, { type: 'file' }>; over?: { namespace: string } }[] = [];
  for (const entry of files) {
    const choice = choiceOf(entry);
    if (choice === 'mine') {
      keptMine += 1;
      continue;
    }
    const held = choice === 'pack' ? fileClash(project, entry) : undefined;
    wanted.push(held === undefined ? { entry } : { entry, over: { namespace: held.namespace } });
  }
  const read = await request.read(wanted.map((want) => want.entry.outcome.path));
  for (const failure of read.failed) {
    leftOut.push({ path: failure.path, reason: failure.message });
  }
  const assets: ChangeItem[] = [];
  const writes: ChangeAsset[] = [];
  for (const want of wanted) {
    const bytes = read.files.get(want.entry.outcome.path);
    if (bytes === undefined) continue;
    if (want.over === undefined) {
      assets.push(
        item({
          op: 'asset',
          asset: { namespace: want.entry.namespace, path: want.entry.assetPath, bytes },
        }),
      );
      continue;
    }
    const slash = want.entry.assetPath.lastIndexOf('/');
    const refused =
      slash < 0
        ? 'not a file in a folder'
        : assetImportError(
            want.entry.assetPath.slice(0, slash),
            want.entry.assetPath.slice(slash + 1),
            bytes,
          );
    if (refused !== undefined) {
      leftOut.push({
        path: want.entry.outcome.path,
        reason: 'The mod’s own file was kept: this one’s name cannot replace it.',
      });
      continue;
    }
    writes.push({ namespace: want.over.namespace, path: want.entry.assetPath, bytes });
  }

  const settings =
    request.source === null && request.settings === undefined
      ? undefined
      : {
          ...request.settings,
          ...(request.source === null
            ? {}
            : { [SOURCE_SETTING]: sourceListWith(project.settings, request.source) }),
        };
  const result = await host.applyChangeset(
    [...deletes, ...updates, ...creates, ...assets],
    addToModLabel(request.packName),
    {
      writes,
      history: { before: addToModPointLabel(request.packName) },
      ...(settings === undefined ? {} : { settings }),
    },
  );
  const after = host.snapshot.project?.settings[SOURCE_SETTING];
  return {
    applied: result.applied.length,
    skipped: result.skipped.length,
    renamed,
    keptMine,
    leftOut,
    recordWritten:
      settings?.[SOURCE_SETTING] !== undefined &&
      JSON.stringify(after) === JSON.stringify(settings[SOURCE_SETTING]),
  };
}

// Make it editable and Put the original back --------------------------------------------------

/** A function file's lines: a byte order mark and the last empty lines taken off (as `mapPack`). */
function linesOf(bytes: Uint8Array): string[] {
  const text = new TextDecoder('utf-8').decode(bytes);
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Whether a kind's element holds text lines (a function), from its starting data. */
function holdsLines(kind: ElementKind | undefined): boolean {
  const start = kind?.defaultData;
  return (
    typeof start === 'object' &&
    start !== null &&
    !Array.isArray(start) &&
    Array.isArray((start as { lines?: unknown }).lines)
  );
}

/** How an element's data is read from a file of its kind. */
export interface ElementReading {
  readonly kinds: readonly ElementKind[];
  /** The mod's version, for structure templates. */
  readonly target: TargetFacts;
  /** Reads structure templates (the app's `bringInStructureImporter`). */
  readonly importStructure: BringInStructureImporter;
}

/** The data of an element of `place`'s kind from its file's bytes, or `null` when it does not read. */
async function dataOf(
  bytes: Uint8Array,
  place: KindPlace,
  reading: ElementReading,
): Promise<Json | null> {
  if (place.binary) {
    try {
      return await reading.importStructure(bytes, reading.target);
    } catch {
      return null;
    }
  }
  if (place.extension === '.json' || place.extension.endsWith('.json')) {
    const parsed = readJsonFile(bytes);
    return parsed.ok ? parsed.value : null;
  }
  if (holdsLines(reading.kinds.find((kind) => kind.id === place.kindId))) {
    return { lines: linesOf(bytes) };
  }
  return null;
}

/** The outcome of Make it editable or Put the original back. */
export type BringInEditOutcome =
  | {
      readonly ok: true;
      readonly element?: { readonly id: ResourceLocation; readonly kind: string };
    }
  | { readonly ok: false; readonly reason: string };

/** The undo label of Make it editable. */
export const MAKE_EDITABLE_LABEL = 'Make it editable';

/** The undo label of Put the original back. */
export const PUT_ORIGINAL_BACK_LABEL = 'Put the original back';

/**
 * **Make it editable** (D6): the kept file at `assets/<namespace>/<path>` (`kept/<layer>/…`)
 * becomes an element of the kind its place in the pack names, read as bring in reads it, and
 * its kept copy is taken out, as one undo step. Its problems then show in Things to fix.
 */
export async function makeEditable(
  host: BringInSessionHost,
  file: { readonly namespace: string; readonly path: string },
  places: BringInPlaces,
  reading: ElementReading,
): Promise<BringInEditOutcome> {
  const project = host.snapshot.project;
  if (project === null) return { ok: false, reason: 'Open a mod first.' };
  const prefix = `${KEPT_DIR}/`;
  const rest = file.path.startsWith(prefix) ? file.path.slice(prefix.length) : '';
  const slash = rest.indexOf('/');
  const layer = rest.slice(0, slash);
  const packPath = rest.slice(slash + 1);
  if (slash < 0 || (layer !== 'datapack' && layer !== 'resourcepack')) {
    return { ok: false, reason: 'This is not a file kept as it was brought in.' };
  }
  const placement = placePackFile(packPath, places, { isMod: false, rootLayer: layer });
  if (placement.place !== 'element') {
    return {
      ok: false,
      reason: 'MCSuperMods has no editor for this file, so it stays as it is.',
    };
  }
  const id = `${placement.namespace}:${placement.idPath}` as ResourceLocation;
  const kind = placement.kind.kindId;
  const spaces: IdSpacesLookup = (each) => host.registry.idSpacesFor(each);
  if (elementsOf(project).some((element) => element.id === id && meets(spaces, kind, element))) {
    return {
      ok: false,
      reason: 'Something in the mod already has this name. Rename it first, then try again.',
    };
  }
  const data = await dataOf(
    await host.readAsset(file.namespace, file.path),
    placement.kind,
    reading,
  );
  if (data === null) {
    return { ok: false, reason: 'MCSuperMods could not read this file, so it stays as it is.' };
  }
  const result = await host.applyChangeset(
    [item({ op: 'create', elementId: id, kind, after: data })],
    MAKE_EDITABLE_LABEL,
    { removes: [{ namespace: file.namespace, path: file.path }] },
  );
  if (result.applied.length === 0) {
    return { ok: false, reason: 'The mod changed meanwhile. Try again.' };
  }
  return { ok: true, element: { id, kind } };
}

/** What Put the original back needs besides the session. */
export interface PutBackDeps extends ElementReading {
  readonly bringIn: Pick<BringInPlatform, 'open' | 'read' | 'close'>;
  readonly targets: readonly TargetFacts[];
  readonly defaultTargetId: string;
  readonly history: PackHistory | null;
  /** The places on a target (cached by the caller); `mapPack`'s own without it. */
  readonly placesFor?: (target: TargetFacts) => Promise<BringInPlaces>;
}

/** The thing to put back: one element, or one file (an asset or a kept file). */
export type PutBackThing =
  | { readonly element: { readonly id: ResourceLocation; readonly kind: string } }
  | { readonly asset: { readonly namespace: string; readonly path: string } };

/** The original file of a mod, from its first source record that names one. */
function originalOf(project: Project): SourceRecord | undefined {
  return sourceRecordsOf(project.settings).find(
    (record) => record.base === undefined && originalCopyPath(record.fileName) !== undefined,
  );
}

/**
 * **Put the original back** (D7, vetoable default 6): one element or file as it is in the copy
 * of the original in `original/`, read through main (the pack opened, mapped without reading,
 * the one file read), as one undo step.
 */
export async function putOriginalBack(
  host: BringInSessionHost,
  thing: PutBackThing,
  deps: PutBackDeps,
): Promise<BringInEditOutcome> {
  const { project, root } = host.snapshot;
  if (project === null || root === null) return { ok: false, reason: 'Open a mod first.' };
  const record = originalOf(project);
  const copy = record === undefined ? undefined : originalCopyPath(record.fileName);
  if (copy === undefined) {
    return {
      ok: false,
      reason: 'This mod keeps no copy of the original, so nothing can be put back.',
    };
  }
  // Main makes the path its own (on Windows, `/` is a separator too).
  const opened = await deps.bringIn.open({ source: { type: 'path', path: `${root}/${copy}` } });
  if (!opened.ok) {
    return { ok: false, reason: `The copy of the original could not be opened. ${opened.reason}` };
  }
  try {
    return await putBackFrom(host, project, thing, opened.opened, deps);
  } finally {
    await deps.bringIn.close({ handle: opened.opened.handle });
  }
}

async function putBackFrom(
  host: BringInSessionHost,
  project: Project,
  thing: PutBackThing,
  opened: BringInOpened,
  deps: PutBackDeps,
): Promise<BringInEditOutcome> {
  // Every file's place without reading one: a reader that refuses leaves each element's file
  // kept with what it would be, its path in the pack beside it.
  const plan = await mapPack(
    openedForMapping(opened),
    async () => {
      throw new Error('not read');
    },
    {
      kinds: deps.kinds,
      targets: deps.targets,
      defaultTargetId: deps.defaultTargetId,
      history: deps.history,
      ...(project.targets[0] === undefined ? {} : { openModTargetId: project.targets[0] }),
      ...(deps.placesFor === undefined ? {} : { placesFor: deps.placesFor }),
    },
  );
  const notThere = {
    ok: false as const,
    reason: 'This was not in the original, so there is nothing to put back.',
  };
  if ('element' in thing) {
    const { id, kind } = thing.element;
    const found = plan.files.find(
      (outcome) =>
        (outcome.outcome === 'element' && outcome.id === id && outcome.kindId === kind) ||
        (outcome.outcome === 'kept' &&
          outcome.wouldBe?.id === id &&
          outcome.wouldBe.kindId === kind),
    );
    if (found === undefined) return notThere;
    const places = await (deps.placesFor ?? ((each) => bringInPlaces(deps.kinds, each)))(
      deps.target,
    );
    const place = places.minecraft.kinds.find((each) => each.kindId === kind);
    const read = await readPackFiles(deps.bringIn, opened.handle, [found.path]);
    const bytes = read.files.get(found.path);
    const data =
      bytes === undefined || place === undefined ? null : await dataOf(bytes, place, deps);
    if (data === null) return { ok: false, reason: 'The original of this could not be read.' };
    const held = elementsOf(project).find((each) => each.id === id && each.kind === kind);
    const change =
      held === undefined
        ? item({ op: 'create', elementId: id, kind, after: data })
        : item({ op: 'update', elementId: id, kind, before: held.data, after: data });
    const result = await host.applyChangeset([change], PUT_ORIGINAL_BACK_LABEL);
    if (result.applied.length === 0) {
      return { ok: false, reason: 'The mod changed meanwhile. Try again.' };
    }
    return { ok: true, element: { id, kind } };
  }
  const { namespace, path } = thing.asset;
  const keptPrefix = `${KEPT_DIR}/`;
  const found = plan.files.find((outcome) => {
    if (outcome.outcome === 'asset') {
      return outcome.namespace === namespace && outcome.assetPath === path;
    }
    if (outcome.outcome === 'kept' && path.startsWith(keptPrefix)) {
      return keptAssetPathOf(outcome.layer, outcome.keptPath) === path;
    }
    if (outcome.outcome === 'element' && outcome.data === undefined) {
      const layer = outcome.packPath.startsWith('assets/') ? 'resourcepack' : 'datapack';
      return keptAssetPathOf(layer, outcome.packPath) === path;
    }
    return false;
  });
  if (found === undefined) return notThere;
  const read = await readPackFiles(deps.bringIn, opened.handle, [found.path]);
  const bytes = read.files.get(found.path);
  if (bytes === undefined) return { ok: false, reason: 'The original of this could not be read.' };
  const slash = path.lastIndexOf('/');
  const refused =
    slash < 0
      ? 'not in a folder'
      : assetImportError(path.slice(0, slash), path.slice(slash + 1), bytes);
  if (refused !== undefined) {
    return { ok: false, reason: 'This file’s name cannot be written back by MCSuperMods.' };
  }
  await host.applyChangeset([], PUT_ORIGINAL_BACK_LABEL, {
    writes: [{ namespace, path, bytes }],
  });
  return { ok: true };
}
