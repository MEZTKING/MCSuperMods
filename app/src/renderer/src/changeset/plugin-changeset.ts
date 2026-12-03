/**
 * Changes by plugins (ADR 0137 D5; B847): a plugin's {@link Changeset} turned into the session's
 * changeset items and applied as **one undo step** named "<plugin>: <title>", through the same
 * planner as the AI helper's and the Creator's changes (`changeset.ts`).
 *
 * - **Checked whole first** ({@link pluginChangeItems}): an id taken or missing, a bad id, a
 *   kind the app does not know, a thing of another plugin's kind, a file outside the mod or one
 *   that is not a picture or sound refuses the whole changeset; nothing is changed then. The
 *   host has already refused a changeset without `project:write`, one that answers no user
 *   action and one past `CHANGESET_MAX_CHANGES` changes (`sandbox/host.ts`).
 * - **Shown first or applied** ({@link needsReview}, D5's rule): a changeset that touches more
 *   than the thing that is open, removes or renames anything, or touches more than ten things
 *   is shown in the review sheet first ("<plugin> wants to change n things", See it per thing,
 *   **Do it**, **Not now**); otherwise it is applied with an Undo toast.
 * - **Fixes** ({@link collectPluginFixes}, {@link runPluginFix}): a plugin's own problem codes get
 *   its plain sentence and its Fix it button; Fix it is a user action, so the fix's changeset is
 *   applied by the same rules.
 * - **Suggestions** ({@link PluginSuggestions}): what a hook suggests waits in Things to fix as
 *   "<plugin> suggests …" with **Do it** and **No thanks**, never applied by itself.
 *
 * No React, no DOM.
 *
 * @packageDocumentation
 */

import {
  type Element,
  isValidNamespace,
  type Json,
  type Problem,
  type Project,
  parseResourceLocation,
  type ResourceLocation,
} from '@msm/core';
import type { CallContextData, ChangeSetChange, Changeset } from '@msm/plugin-api';
import { assetImportError } from '../session/asset-files';
import { type ChangeAsset, type ChangeItem, planChangeItems } from './changeset';

/** A changeset a plugin gave back as the answer to the user (its command, fix or suggestion). */
export interface PluginChangeRequest {
  readonly pluginId: string;
  /** The plugin's name: the undo step is "<plugin>: <title>" (ADR 0137 D14). */
  readonly pluginName: string;
  readonly changeset: Changeset;
  /** The thing that is open (or the element of the menu the command came from). */
  readonly openElementId?: ResourceLocation | undefined;
}

/** The words after a change, for the app's message line; `undo` adds the toast's Undo button. */
export interface PluginChangeMessage {
  readonly kind: 'info' | 'error';
  readonly text: string;
  /** The change was applied: the toast offers Undo. */
  readonly undo?: boolean;
  /** For a change refused against the mod: `plugin.refused` (shown under More options). */
  readonly code?: string;
}

/** The owner of a kind that a third-party plugin adds, or `undefined` for the app's own kinds. */
export interface KindOwner {
  readonly pluginId: string;
  readonly pluginName: string;
}

/** What {@link pluginChangeItems} gives: the session's items and byte writes, or a refusal. */
export type PluginChangeItems =
  | { readonly ok: true; readonly items: ChangeItem[]; readonly writes: ChangeAsset[] }
  | { readonly ok: false; readonly reason: string };

// Planning -----------------------------------------------------------------------------------

function findElement(project: Project, id: string): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((element) => element.id === id);
    if (found !== undefined) return found;
  }
  return undefined;
}

const isObject = (value: unknown): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `data` with `value` at `path` (missing objects are made); throws when the path cannot be. */
function setAt(data: Json, path: readonly (string | number)[], value: Json | undefined): Json {
  if (path.length === 0) {
    if (value === undefined) throw new Error('The whole value cannot be removed.');
    return structuredClone(value);
  }
  const root = structuredClone(data);
  let node: Json = root;
  for (let index = 0; index < path.length - 1; index += 1) {
    const step = path[index] as string | number;
    const next = path[index + 1] as string | number;
    const child = Array.isArray(node)
      ? typeof step === 'number'
        ? node[step]
        : undefined
      : isObject(node) && typeof step === 'string'
        ? node[step]
        : undefined;
    if (child === undefined || child === null || typeof child !== 'object') {
      if (value === undefined) return root;
      if (!isObject(node) || typeof step !== 'string') {
        throw new Error(`There is nothing at ${path.slice(0, index + 1).join('/')}.`);
      }
      node[step] = typeof next === 'number' ? [] : {};
    }
    node = (
      Array.isArray(node) ? node[step as number] : (node as Record<string, Json>)[step]
    ) as Json;
  }
  const last = path[path.length - 1] as string | number;
  if (Array.isArray(node) && typeof last === 'number') {
    if (value === undefined) {
      if (last < node.length) node.splice(last, 1);
    } else if (last <= node.length) node[last] = structuredClone(value);
    else throw new Error(`Item ${last} is past the end of the list.`);
  } else if (isObject(node) && typeof last === 'string') {
    if (value === undefined) delete node[last];
    else node[last] = structuredClone(value);
  } else {
    throw new Error(`${path.join('/')} is not a place in the value.`);
  }
  return root;
}

/** Why `id` cannot name a thing in a mod, or `undefined`. */
function idRefusal(id: unknown): string | undefined {
  if (typeof id !== 'string') return 'A change names a thing without an id.';
  try {
    parseResourceLocation(id);
    return undefined;
  } catch {
    return `${JSON.stringify(id)} is not a name a thing in a mod can have.`;
  }
}

/** Why an asset file cannot be written, or `undefined` (a file outside the mod among them). */
function assetRefusal(namespace: unknown, path: unknown, bytes: Uint8Array): string | undefined {
  if (typeof namespace !== 'string' || typeof path !== 'string' || !isValidNamespace(namespace)) {
    return 'A change names a file outside the mod.';
  }
  const slash = path.lastIndexOf('/');
  if (slash < 0) return `${namespace}/${path} is not in a folder of pictures or sounds.`;
  const reason = assetImportError(path.slice(0, slash), path.slice(slash + 1), bytes);
  return reason === undefined ? undefined : `${namespace}/${path}: ${reason}`;
}

const isBytes = (value: unknown): value is Uint8Array =>
  ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === '[object Uint8Array]';

/**
 * A plugin's changeset as the session's changeset items (one undo step through
 * `session.applyChangeset`), checked against `project` in order and refused whole when a change
 * does not fit: an id taken or missing, a bad id, a kind the app does not know, a thing of a kind
 * another plugin adds (`kindOwner`), a place that is not there, a file outside the mod or one
 * that is not a picture or sound. A plugin's own notes on a thing (`where: 'meta'`,
 * `pluginMeta`) and removed pictures are refused for now.
 *
 * @param kindOwner - The plugin a kind belongs to, `undefined` for the app's own kinds.
 */
export function pluginChangeItems(
  project: Project,
  pluginId: string,
  changeset: Changeset,
  knownKind: (kind: string) => boolean,
  kindOwner: (kind: string) => KindOwner | undefined = () => undefined,
): PluginChangeItems {
  const refuse = (reason: string): PluginChangeItems => ({ ok: false, reason });
  /** Why a thing of `kind` is not this plugin's to change, or `undefined`. */
  const notItsOwn = (kind: string, id: string): string | undefined => {
    const owner = kindOwner(kind);
    return owner === undefined || owner.pluginId === pluginId
      ? undefined
      : `Things like ${id} belong to ${owner.pluginName}; only ${owner.pluginName} may add or change them.`;
  };
  // The data of each element as the earlier changes leave it (`null`: removed).
  const working = new Map<string, { kind: string; data: Json } | null>();
  const current = (id: string): { kind: string; data: Json } | null => {
    if (working.has(id)) return working.get(id) ?? null;
    const element = findElement(project, id);
    return element === undefined ? null : { kind: element.kind, data: element.data };
  };
  const items: ChangeItem[] = [];
  const writes: ChangeAsset[] = [];
  const item = (fields: Omit<ChangeItem, 'itemId' | 'accepted' | 'problems'>): void => {
    items.push({
      ...fields,
      itemId: `${pluginId}-${items.length + 1}`,
      accepted: true,
      problems: [],
    });
  };
  for (const change of changeset.changes as readonly ChangeSetChange[]) {
    switch (change.op) {
      case 'add': {
        const bad = idRefusal(change.id);
        if (bad !== undefined) return refuse(bad);
        if (current(change.id) !== null) return refuse(`${change.id} already exists.`);
        if (typeof change.kind !== 'string' || !knownKind(change.kind)) {
          return refuse(`MCSuperMods does not know ${String(change.kind)}.`);
        }
        const other = notItsOwn(change.kind, change.id);
        if (other !== undefined) return refuse(other);
        if (change.pluginMeta !== undefined) {
          return refuse('It keeps notes of its own on a thing, which this version cannot do yet.');
        }
        if (change.data === undefined) return refuse(`${change.id} has nothing in it.`);
        item({ op: 'create', elementId: change.id, kind: change.kind, after: change.data as Json });
        working.set(change.id, { kind: change.kind, data: change.data as Json });
        break;
      }
      case 'set':
      case 'unset': {
        if (change.where === 'meta') {
          return refuse('It keeps notes of its own on a thing, which this version cannot do yet.');
        }
        const element = current(change.elementId);
        if (element === null) return refuse(`${change.elementId} is not in the mod.`);
        const other = notItsOwn(element.kind, change.elementId);
        if (other !== undefined) return refuse(other);
        if (!Array.isArray(change.path)) return refuse('A change does not say where.');
        if (change.op === 'unset' && change.path.length === 0) {
          return refuse('A change removes a whole thing without saying so.');
        }
        let after: Json;
        try {
          after = setAt(
            element.data,
            change.path,
            change.op === 'set' ? (change.value as Json) : undefined,
          );
        } catch (error) {
          return refuse(
            `${change.elementId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        item({
          op: 'update',
          elementId: change.elementId,
          kind: element.kind,
          before: element.data,
          after,
        });
        working.set(change.elementId, { kind: element.kind, data: after });
        break;
      }
      case 'rename': {
        const element = current(change.elementId);
        if (element === null) return refuse(`${change.elementId} is not in the mod.`);
        const other = notItsOwn(element.kind, change.elementId);
        if (other !== undefined) return refuse(other);
        const bad = idRefusal(change.to);
        if (bad !== undefined) return refuse(bad);
        if (current(change.to) !== null) return refuse(`${change.to} already exists.`);
        item({
          op: 'rename',
          elementId: change.to,
          from: change.elementId as ResourceLocation,
          to: change.to as ResourceLocation,
          kind: element.kind,
          before: element.data,
        });
        working.set(change.elementId, null);
        working.set(change.to, element);
        break;
      }
      case 'remove': {
        const element = current(change.elementId);
        if (element === null) return refuse(`${change.elementId} is not in the mod.`);
        const other = notItsOwn(element.kind, change.elementId);
        if (other !== undefined) return refuse(other);
        item({
          op: 'delete',
          elementId: change.elementId,
          kind: element.kind,
          before: element.data,
        });
        working.set(change.elementId, null);
        break;
      }
      case 'write-asset': {
        if (!isBytes(change.bytes)) return refuse('A picture or sound has no bytes.');
        const bad = assetRefusal(change.namespace, change.path, change.bytes);
        if (bad !== undefined) return refuse(bad);
        const asset: ChangeAsset = {
          namespace: change.namespace,
          path: change.path,
          bytes: change.bytes,
        };
        const recorded = project.namespaces
          .find((namespace) => namespace.name === change.namespace)
          ?.assets.some((entry) => entry.path === change.path);
        if (recorded === true) writes.push(asset);
        else item({ op: 'asset', asset });
        break;
      }
      case 'remove-asset':
        return refuse('It removes a picture or sound, which this version cannot do yet.');
      default:
        return refuse('It asks for a change MCSuperMods does not know.');
    }
  }
  return { ok: true, items, writes };
}

// What the sheet shows -----------------------------------------------------------------------

/** One thing a changeset touches, as the review sheet lists it. */
export interface PluginChangeThing {
  /** Unique in the changeset. */
  readonly key: string;
  /** `add`, `change`, `rename`, `remove` an element; `picture`: a file written. */
  readonly what: 'add' | 'change' | 'rename' | 'remove' | 'picture';
  /** The element (for a rename its new id). */
  readonly elementId?: ResourceLocation;
  /** A rename's old id. */
  readonly from?: ResourceLocation;
  /** A file's `<namespace>/<path>`. */
  readonly file?: string;
}

/**
 * The things a changeset touches, one per element or file, in the order of their first change:
 * several changes of one element are one thing.
 */
export function changeThings(changeset: Changeset): PluginChangeThing[] {
  const out = new Map<string, PluginChangeThing>();
  const put = (key: string, thing: PluginChangeThing): void => {
    const before = out.get(key);
    // An added thing stays "add" when it is changed after; a removal wins over a change.
    if (before === undefined || thing.what === 'remove' || thing.what === 'rename') {
      out.set(key, before?.what === 'add' && thing.what !== 'remove' ? before : thing);
    }
  };
  for (const change of changeset.changes as readonly ChangeSetChange[]) {
    switch (change.op) {
      case 'add':
        put(`e:${change.id}`, { key: `e:${change.id}`, what: 'add', elementId: change.id });
        break;
      case 'set':
      case 'unset':
        put(`e:${change.elementId}`, {
          key: `e:${change.elementId}`,
          what: 'change',
          elementId: change.elementId,
        });
        break;
      case 'rename':
        put(`e:${change.elementId}`, {
          key: `e:${change.elementId}`,
          what: 'rename',
          elementId: change.to,
          from: change.elementId,
        });
        break;
      case 'remove':
        put(`e:${change.elementId}`, {
          key: `e:${change.elementId}`,
          what: 'remove',
          elementId: change.elementId,
        });
        break;
      case 'write-asset':
      case 'remove-asset': {
        const file = `${change.namespace}/${change.path}`;
        put(`f:${file}`, { key: `f:${file}`, what: 'picture', file });
        break;
      }
    }
  }
  return [...out.values()];
}

/** More than this many things is shown first (ADR 0137 D5). */
export const DIRECT_CHANGE_MAX_THINGS = 10;

/**
 * D5's rule: whether the changeset is shown first. It is when it touches more than the thing
 * that is open (any other element, any file, or anything at all when nothing is open), removes
 * or renames anything, or touches more than {@link DIRECT_CHANGE_MAX_THINGS} things.
 */
export function needsReview(changeset: Changeset, openElementId?: ResourceLocation): boolean {
  const things = changeThings(changeset);
  if (things.length > DIRECT_CHANGE_MAX_THINGS) return true;
  for (const change of changeset.changes as readonly ChangeSetChange[]) {
    if (change.op === 'remove' || change.op === 'rename' || change.op === 'remove-asset') {
      return true;
    }
  }
  return things.some((thing) => thing.elementId === undefined || thing.elementId !== openElementId);
}

/** What the review sheet shows: the changes as they would be applied. */
export interface PluginChangeReview {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly title: string;
  /** The mod as it is now. */
  readonly project: Project;
  /** The session's items (See it draws the mod with them applied). */
  readonly items: readonly ChangeItem[];
  /** One row per thing. */
  readonly things: readonly PluginChangeThing[];
}

/** The sheet's heading: "<plugin> wants to change 4 things". */
export function reviewHeading(review: Pick<PluginChangeReview, 'pluginName' | 'things'>): string {
  const count = review.things.length;
  return `${review.pluginName} wants to change ${count} ${count === 1 ? 'thing' : 'things'}`;
}

// Applying -----------------------------------------------------------------------------------

/** What {@link applyPluginChange} needs of the app. */
export interface PluginChangeHost {
  readonly snapshot: { readonly project: Project | null };
  /** Whether the app knows the kind (a built-in's or a plugin's). */
  knownKind(kind: string): boolean;
  /** The plugin a kind belongs to (default: every kind is the app's own). */
  kindOwner?(kind: string): KindOwner | undefined;
  applyChangeset(
    items: readonly ChangeItem[],
    label: string,
    options: { writes?: readonly ChangeAsset[] },
  ): Promise<{ applied: readonly string[]; skipped: readonly string[] }>;
  /**
   * Shows the review sheet; resolves `true` on **Do it**, `false` on **Not now**. Without it a
   * changeset that must be shown first is not applied.
   */
  review?(review: PluginChangeReview): Promise<boolean>;
}

/**
 * Applies a plugin's changeset by ADR 0137 D5: checked whole against the mod
 * ({@link pluginChangeItems}, then the planner), shown first in the review sheet when
 * {@link needsReview} says so, and applied as one undo step named "<plugin>: <title>". Never
 * rejects for a refused change: the words say what happened.
 */
export async function applyPluginChange(
  host: PluginChangeHost,
  request: PluginChangeRequest,
): Promise<PluginChangeMessage> {
  const { changeset, pluginName: name } = request;
  const refused = (reason: string): PluginChangeMessage => ({
    kind: 'error',
    code: 'plugin.refused',
    text: `${name} could not change your mod. ${reason} Nothing was changed.`,
  });
  /** The items against `project`, or the words of a refusal. */
  const plan = (project: Project): PluginChangeItems => {
    const planned = pluginChangeItems(
      project,
      request.pluginId,
      changeset,
      (kind) => host.knownKind(kind),
      (kind) => host.kindOwner?.(kind),
    );
    if (!planned.ok) return planned;
    const skipped = planChangeItems(project, planned.items).skipped[0];
    return skipped === undefined ? planned : { ok: false, reason: skipped.reason };
  };
  const project = host.snapshot.project;
  if (project === null) {
    return { kind: 'error', text: `${name} cannot change anything: no mod is open.` };
  }
  if (changeset.changes.length === 0) {
    return { kind: 'info', text: `${name}: ${changeset.title}. Nothing needed changing.` };
  }
  let planned = plan(project);
  if (!planned.ok) return refused(planned.reason);
  if (needsReview(changeset, request.openElementId)) {
    if (host.review === undefined) {
      return {
        kind: 'error',
        text: `${name} wants to change more than MCSuperMods can show you here. Nothing was changed.`,
      };
    }
    const agreed = await host.review({
      pluginId: request.pluginId,
      pluginName: name,
      title: changeset.title,
      project,
      items: planned.items,
      things: changeThings(changeset),
    });
    if (!agreed)
      return { kind: 'info', text: `Nothing was changed. ${name} left your mod as it was.` };
    // The mod may have changed while the sheet was open: check again before applying.
    const now = host.snapshot.project;
    if (now === null) return { kind: 'error', text: 'The mod was closed. Nothing was changed.' };
    if (now !== project) {
      planned = plan(now);
      if (!planned.ok) return refused(planned.reason);
    }
  }
  const result = await host.applyChangeset(planned.items, `${name}: ${changeset.title}`, {
    writes: planned.writes,
  });
  if (result.skipped.length > 0 && result.applied.length === 0 && planned.writes.length === 0) {
    return refused('The mod changed in the meantime.');
  }
  return { kind: 'info', text: `${name}: ${changeset.title}.`, undo: true };
}

// Fixes --------------------------------------------------------------------------------------

/** A plugin's words and button for one of its own problem codes (ADR 0137 D2 `fixes`). */
export interface PluginFixWords {
  readonly pluginId: string;
  readonly pluginName: string;
  readonly code: string;
  /** What is wrong, in one plain sentence (shown in place of the problem's message). */
  readonly sentence: string;
  /** The Fix it button's label. */
  readonly button: string;
}

/** One `fixes` app point entry as the registry lists it. */
export interface PluginFixEntry {
  readonly pluginId: string;
  readonly entry: { readonly data: Readonly<Record<string, unknown>> };
}

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/**
 * The fixes of the running plugins by problem code: a code must start with its plugin's
 * namespace (the plugin id's first part and a dot), so a plugin cannot speak for the app's
 * problems or another plugin's; the first plugin to name a code keeps it.
 */
export function collectPluginFixes(
  entries: readonly PluginFixEntry[],
  names: ReadonlyMap<string, string>,
): Map<string, PluginFixWords> {
  const out = new Map<string, PluginFixWords>();
  for (const { pluginId, entry } of entries) {
    const code = textOf(entry.data.code);
    const sentence = textOf(entry.data.sentence);
    const button = textOf(entry.data.button);
    if (code === undefined || sentence === undefined || button === undefined) continue;
    const namespace = pluginId.split('.')[0] ?? pluginId;
    if (!code.startsWith(`${namespace}.`) || out.has(code)) continue;
    out.set(code, {
      pluginId,
      pluginName: names.get(pluginId) ?? pluginId,
      code,
      sentence,
      button,
    });
  }
  return out;
}

/** What {@link runPluginFix} needs of the registry. */
export interface PluginFixCaller {
  callApp(
    pluginId: string,
    method: 'fix',
    args: [code: string, problem: Problem, context: CallContextData],
  ): Promise<unknown>;
  /** A fresh user action token: Fix it is the user's action. */
  userAction(): string;
}

/**
 * Fix it on a plugin's problem: asks the plugin for its fix with a fresh user action token, then
 * applies the changeset by D5's rules. Never rejects.
 *
 * @param context - The context's data (target, settings, language, selection), without the token.
 */
export async function runPluginFix(
  caller: PluginFixCaller,
  host: PluginChangeHost,
  fix: PluginFixWords,
  problem: Problem,
  context: Omit<CallContextData, 'action'>,
): Promise<PluginChangeMessage> {
  let answer: unknown;
  try {
    answer = await caller.callApp(fix.pluginId, 'fix', [
      fix.code,
      problem,
      {
        ...context,
        action: caller.userAction(),
        ...(problem.elementId === undefined ? {} : { elementId: problem.elementId }),
      },
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: 'error', text: `${fix.pluginName} could not fix it. ${message}` };
  }
  if (answer === null || answer === undefined) {
    return { kind: 'info', text: `${fix.pluginName} cannot fix this in one step.` };
  }
  if (!isChangesetShape(answer)) {
    return { kind: 'error', text: `${fix.pluginName} gave back a fix MCSuperMods cannot read.` };
  }
  return applyPluginChange(host, {
    pluginId: fix.pluginId,
    pluginName: fix.pluginName,
    changeset: answer,
    ...(problem.elementId === undefined ? {} : { openElementId: problem.elementId }),
  });
}

/** Whether `value` looks like a {@link Changeset} (a worker's answer is only cloneable data). */
export function isChangesetShape(value: unknown): value is Changeset {
  if (typeof value !== 'object' || value === null) return false;
  const changeset = value as { title?: unknown; changes?: unknown };
  return (
    typeof changeset.title === 'string' &&
    Array.isArray(changeset.changes) &&
    changeset.changes.every(
      (change) =>
        typeof change === 'object' &&
        change !== null &&
        typeof (change as { op?: unknown }).op === 'string',
    )
  );
}

// Suggestions --------------------------------------------------------------------------------

/** One suggestion waiting in Things to fix. */
export interface PluginSuggestion {
  /** Unique while it waits. */
  readonly id: string;
  readonly pluginId: string;
  readonly pluginName: string;
  /** What it would do, in one plain sentence (after "<plugin> suggests"). */
  readonly sentence: string;
  readonly changeset: Changeset;
}

/** At most this many suggestions wait at once; the oldest give way. */
export const SUGGESTIONS_KEPT = 20;

/**
 * The suggestions of plugins' hooks (ADR 0137 D2 `hooks`, D5): they wait in Things to fix until
 * the user says **Do it** or **No thanks**, and are never applied by themselves. The same
 * plugin's same sentence replaces the one before. Subscribe to follow {@link list}.
 */
export class PluginSuggestions {
  #list: readonly PluginSuggestion[] = Object.freeze([]);
  #next = 1;
  readonly #listeners = new Set<() => void>();

  /** The suggestions waiting, oldest first. */
  get list(): readonly PluginSuggestion[] {
    return this.#list;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /**
   * Adds what a hook of `pluginId` suggested; entries without a sentence or a changeset are left
   * out. Returns the suggestions added.
   */
  add(
    pluginId: string,
    pluginName: string,
    suggestions: readonly { sentence?: unknown; changeset?: unknown }[],
  ): PluginSuggestion[] {
    const added: PluginSuggestion[] = [];
    let list = [...this.#list];
    for (const suggestion of suggestions) {
      const sentence = textOf(suggestion.sentence);
      if (sentence === undefined || !isChangesetShape(suggestion.changeset)) continue;
      list = list.filter((entry) => !(entry.pluginId === pluginId && entry.sentence === sentence));
      const entry: PluginSuggestion = {
        id: `suggestion-${this.#next++}`,
        pluginId,
        pluginName,
        sentence,
        changeset: suggestion.changeset,
      };
      list.push(entry);
      added.push(entry);
    }
    if (added.length > 0) this.#set(list.slice(-SUGGESTIONS_KEPT));
    return added;
  }

  /** The suggestion with `id`. */
  get(id: string): PluginSuggestion | undefined {
    return this.#list.find((entry) => entry.id === id);
  }

  /** Takes a suggestion away (**No thanks**, or once **Do it** applied it). */
  remove(id: string): void {
    const next = this.#list.filter((entry) => entry.id !== id);
    if (next.length !== this.#list.length) this.#set(next);
  }

  /** Takes away every suggestion of a plugin (turned off or removed). */
  removePlugin(pluginId: string): void {
    const next = this.#list.filter((entry) => entry.pluginId !== pluginId);
    if (next.length !== this.#list.length) this.#set(next);
  }

  /** Takes every suggestion away (another mod opened). */
  clear(): void {
    if (this.#list.length > 0) this.#set([]);
  }

  #set(list: PluginSuggestion[]): void {
    this.#list = Object.freeze(list);
    for (const listener of [...this.#listeners]) listener();
  }
}

/** The line Things to fix shows for a suggestion: "<plugin> suggests <sentence>". */
export function suggestionLine(
  suggestion: Pick<PluginSuggestion, 'pluginName' | 'sentence'>,
): string {
  const sentence = suggestion.sentence;
  const lowered = sentence.charAt(0).toLowerCase() + sentence.slice(1);
  return `${suggestion.pluginName} suggests ${lowered}`;
}

/**
 * **Do it** on a suggestion: the user's action, so the changeset is applied by D5's rules (the
 * sheet when it must be shown first); the suggestion leaves the list once applied or refused.
 */
export async function doSuggestion(
  suggestions: PluginSuggestions,
  id: string,
  host: PluginChangeHost,
  openElementId?: ResourceLocation,
): Promise<PluginChangeMessage | null> {
  const suggestion = suggestions.get(id);
  if (suggestion === undefined) return null;
  const words = await applyPluginChange(host, {
    pluginId: suggestion.pluginId,
    pluginName: suggestion.pluginName,
    changeset: suggestion.changeset,
    ...(openElementId === undefined ? {} : { openElementId }),
  });
  // Kept when the user said Not now in the sheet.
  if (words.kind === 'error' || words.undo === true) suggestions.remove(id);
  return words;
}
