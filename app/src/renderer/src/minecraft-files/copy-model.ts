/**
 * The two ways in of ADR 0150 D3, and the way back, as changeset items the session applies in
 * one undo step (`session.applyChangeset(items, label, { writes })`, ADR 0045):
 *
 * - {@link startFrom}: **Start from Minecraft's …** copies one file into the user's own namespace
 *   under the name the user gives (the id made from it as **Add to your mod** makes it). The copy
 *   keeps naming Minecraft's own things; only a reference to the copied file itself is rewritten
 *   (through the injected {@link RewriteSelf}, the F2 rename's schema references). Nothing marks
 *   it as Minecraft's afterwards (D13).
 * - {@link changeOf}: **Change Minecraft's …** writes the file at Minecraft's own path in the
 *   `minecraft` namespace: the whole file when the game replaces it, an empty change when the
 *   game merges it by key (a language's lines, the sound events: B1227 fills them) or adds to
 *   Minecraft's (a tag with no entries and no `replace`, a font or atlas with no providers or
 *   sources). A file the project already changes opens instead.
 * - {@link putBack}: **Put Minecraft's back** removes a change: an element, a picture and its
 *   sidecar, one language line, one sound event, one tag change.
 *
 * Pure: the bytes come from the reader (B1221) and go only into the user's project, on the
 * user's pick, one file at a time (D9).
 *
 * The base (ADR 0151 D11, B1252): {@link changeOf} and {@link putBack} take the name of what is
 * changed in words (`base`, Minecraft by default) and work in the namespace of the entry's own
 * path, so an add-on changes a mod's files at the mod's own paths ("Change Lumen's Lamp", "Put
 * Lumen's back") with the same items, and Minecraft's changes are as before.
 *
 * @packageDocumentation
 */

import {
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  findElement,
  type IdSpacesLookup,
  type Json,
  type Project,
  type Reference,
  type ResourceLocation,
  spacesMeet,
  stableStringify,
} from '@msm/core';
import type { ChangeAsset, ChangeItem } from '../changeset/changeset';
import { textureChange } from '../components/ai-pictures/texture-write';
import { MINECRAFT_NAMESPACE, type MinecraftEntry, splitPackPath } from './catalogue';

/**
 * The id path made from a name in words, by the rule **Add to your mod** uses (`idFromName` of
 * `NewElementDialog`, which a test holds this to): lower case, spaces to `_`, other characters
 * outside an id dropped. Kept here so this module stays free of the dialog's React code.
 */
export function idFromName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.\-/]/g, '');
}

/** The first of `path`, `path_2`, `path_3`, … that `taken` does not hold (as Add numbers a clash). */
export function freePath(path: string, taken: (path: string) => boolean): string {
  let free = path;
  for (let number = 2; taken(free); number += 1) free = `${path}_${number}`;
  return free;
}

/** What the Studio opens after a change: an element (a sound event's key with it), or an asset. */
export type MinecraftOpen =
  | { readonly element: ResourceLocation; readonly kind: string; readonly key?: string }
  | { readonly asset: { readonly namespace: string; readonly path: string } };

/** One Start from or Change, ready for `session.applyChangeset(items, label, { writes })`. */
export interface MinecraftChange {
  readonly items: ChangeItem[];
  readonly writes: ChangeAsset[];
  /** What to open afterwards (the user's existing change when nothing is written). */
  readonly opens: MinecraftOpen;
  /** The undo label. */
  readonly label: string;
}

/**
 * Rewrites the references `data` (an element `from` of `kindId`) holds to itself so they name
 * `to`. The host builds it on the F2 rename's references ({@link selfRewriter}).
 */
export type RewriteSelf = (
  data: Json,
  kindId: string,
  from: ResourceLocation,
  to: ResourceLocation,
) => Json;

/** Turns a structure template's `.nbt` bytes into a `minecraft:structure_template` element's data. */
export type ImportStructure = (bytes: Uint8Array) => Json | null;

/** A file that cannot be copied, with the reason in plain words. */
export class MinecraftCopyError extends Error {
  override readonly name = 'MinecraftCopyError';
}

/** The asset path of an entry below `assets/minecraft/` (`textures/block/stone.png`). */
export function assetPathOf(entry: Pick<MinecraftEntry, 'packPath'>): string {
  const split = splitPackPath(entry.packPath);
  if (split === null) throw new MinecraftCopyError(`${entry.packPath} is not a pack path.`);
  return split.rest;
}

/** The id's path of an entry (`minecraft:block/stone` is `block/stone`). */
function idPathOfEntry(entry: Pick<MinecraftEntry, 'id'>): string {
  return entry.id.slice(entry.id.indexOf(':') + 1);
}

/** The parent folders of an id path, with a trailing slash (`block/stone` is `block/`). */
function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash + 1);
}

/** The file name without its extension, `sounds.json` is `sounds`. */
function stem(name: string): string {
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot <= 0 ? base : base.slice(0, dot);
}

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The JSON of Minecraft's (or the base's) file. */
function parseFile(entry: MinecraftEntry, bytes: Uint8Array, base = BASE_MINECRAFT): Json {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Json;
  } catch {
    throw new MinecraftCopyError(`${base}'s ${entry.name} could not be read.`);
  }
}

/** The base's name when none is given: Minecraft itself. */
const BASE_MINECRAFT = 'Minecraft';

/** The namespace of an entry's own path (`minecraft` for Minecraft's, a mod's for a base). */
function namespaceOfEntry(entry: Pick<MinecraftEntry, 'packPath'>): string {
  return splitPackPath(entry.packPath)?.namespace ?? MINECRAFT_NAMESPACE;
}

/**
 * The element `id` of `kind` of the project, when it has one (ADR 0156 D7: a block state and an
 * item definition of one name are two things, so a change of one never opens the other).
 */
function elementOf(project: Project | null, id: ResourceLocation, kind: string) {
  return project === null ? undefined : findElement(project, id, kind);
}

/** Whether the project records the asset `namespace:path`. */
function hasAsset(project: Project | null, namespace: string, path: string): boolean {
  return (
    project?.namespaces
      .find((entry) => entry.name === namespace)
      ?.assets.some((asset) => asset.path === path) ?? false
  );
}

function createItem(id: ResourceLocation, kind: string, data: Json): ChangeItem {
  return {
    itemId: `minecraft-file:create:${kind} ${id}`,
    op: 'create',
    elementId: id,
    kind,
    after: data,
    accepted: true,
    problems: [],
  };
}

function updateItem(id: ResourceLocation, kind: string, before: Json, after: Json): ChangeItem {
  return {
    itemId: `minecraft-file:update:${kind} ${id}`,
    op: 'update',
    elementId: id,
    kind,
    before,
    after,
    accepted: true,
    problems: [],
  };
}

function deleteItem(id: ResourceLocation, kind: string, before: Json): ChangeItem {
  return {
    itemId: `minecraft-file:delete:${kind} ${id}`,
    op: 'delete',
    elementId: id,
    kind,
    before,
    accepted: true,
    problems: [],
  };
}

/** The items and writes that put `bytes` at `assets/<namespace>/<path>` (over a recorded file: a write). */
function assetWrite(
  project: Project | null,
  namespace: string,
  path: string,
  bytes: Uint8Array,
): { items: ChangeItem[]; writes: ChangeAsset[] } {
  const change = textureChange(project, namespace, path, bytes);
  return {
    items: change.items.map((item) => ({
      ...item,
      itemId: `minecraft-file:asset:${namespace}:${path}`,
    })),
    writes: change.writes,
  };
}

/** A picture with its sidecar (Minecraft's own `.png.mcmeta`, copied as it is, D4). */
function pictureWrite(
  project: Project | null,
  namespace: string,
  path: string,
  bytes: Uint8Array,
  sidecar: Uint8Array | null | undefined,
): { items: ChangeItem[]; writes: ChangeAsset[] } {
  const picture = assetWrite(project, namespace, path, bytes);
  if (sidecar === null || sidecar === undefined) return picture;
  const meta = assetWrite(project, namespace, `${path}.mcmeta`, sidecar);
  return { items: [...picture.items, ...meta.items], writes: [...picture.writes, ...meta.writes] };
}

/**
 * The start of a change of a file the game adds to (D3): Minecraft's file with every list
 * emptied and no `replace`, so it adds nothing and takes nothing out until the user says
 * (a tag's `values`, a font's `providers`, an atlas's `sources`).
 */
export function emptied(data: Json): Json {
  if (!isObject(data)) return {};
  const out: { [key: string]: Json } = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === 'replace') continue;
    out[key] = Array.isArray(value) ? [] : structuredClone(value);
  }
  return out;
}

/** A tag value's id (`{ id, required }` or a string), with `minecraft:` written out. */
export function tagValueId(value: Json): string {
  const raw = isObject(value) && typeof value.id === 'string' ? value.id : String(value);
  const tag = raw.startsWith('#');
  const id = tag ? raw.slice(1) : raw;
  return `${tag ? '#' : ''}${id.includes(':') ? id : `${MINECRAFT_NAMESPACE}:${id}`}`;
}

/** A tag change and the entries of Minecraft's it takes out. */
export interface TagChange {
  /** The element's data: `{ values }`, with `replace: true` only when something is taken out. */
  readonly data: Json;
  /** Minecraft's entries the change takes out (then other mods' additions go too, D3). */
  readonly takenOut: readonly string[];
}

/**
 * The data of a tag change that makes Minecraft's list `minecraftValues` into `wanted` (D3): the
 * user's additions without `replace` while every entry of Minecraft's stays (the game merges it
 * with Minecraft's and other mods' lists), else the whole wanted list with `replace: true`, which
 * also takes out what other mods add.
 */
export function tagChange(minecraftValues: readonly Json[], wanted: readonly Json[]): TagChange {
  const kept = new Set(wanted.map(tagValueId));
  const theirs = new Set(minecraftValues.map(tagValueId));
  const takenOut = [...theirs].filter((id) => !kept.has(id));
  if (takenOut.length === 0) {
    const seen = new Set<string>();
    const added = wanted.filter((value) => {
      const id = tagValueId(value);
      if (theirs.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return { data: { values: added.map((value) => structuredClone(value)) }, takenOut };
  }
  return {
    data: { replace: true, values: wanted.map((value) => structuredClone(value)) },
    takenOut,
  };
}

/**
 * The element ids a project holds that an element of `kind` may not take (ADR 0156 D1): with
 * `spaces`, those of the same kind or a kind whose spaces meet; without, every id (the rule
 * before ADR 0156).
 */
function takenIds(project: Project | null, kind: string, spaces?: IdSpacesLookup): Set<string> {
  const meets = (other: string): boolean =>
    spaces === undefined || other === kind || spacesMeet(spaces(kind), spaces(other));
  return new Set(
    (project?.namespaces ?? []).flatMap((entry) =>
      entry.elements.filter((element) => meets(element.kind)).map((element) => element.id),
    ),
  );
}

/** A sound's name with `minecraft:` written out, so it still names Minecraft's file in another namespace. */
function minecraftSound(sound: Json): Json {
  if (typeof sound === 'string')
    return sound.includes(':') ? sound : `${MINECRAFT_NAMESPACE}:${sound}`;
  if (isObject(sound) && typeof sound.name === 'string' && !sound.name.includes(':')) {
    return { ...sound, name: `${MINECRAFT_NAMESPACE}:${sound.name}` };
  }
  return structuredClone(sound);
}

/** Options of {@link startFrom}. */
export interface StartFromOptions {
  /** The user's namespace the copy goes to. */
  readonly namespace: string;
  /** The name in words the user gives; the id is made from it. */
  readonly name: string;
  readonly project: Project | null;
  /** For a picture: Minecraft's `.png.mcmeta`, copied beside it. */
  readonly sidecar?: Uint8Array | null;
  /** For a structure template: the importer (`importStructureFile` with the target's data version). */
  readonly importStructure?: ImportStructure;
  /** Rewrites the copy's references to itself ({@link selfRewriter}); without it none are. */
  readonly rewriteSelf?: RewriteSelf;
  /**
   * The id spaces of a kind (ADR 0156 D2; the session's `registry.idSpacesFor`): with it, the
   * new name is free when only things whose spaces do not meet have it; without it, any thing
   * with the name takes it.
   */
  readonly spaces?: IdSpacesLookup;
}

/**
 * **Start from Minecraft's …** (D3): the items that copy `entry` (its file's `bytes`; for a sound
 * event the whole `sounds.json`) into `options.namespace` as a new element or asset named after
 * `options.name`, or `null` for a file that can only be changed (a language, a `texts/` file, a
 * shader's source: the game reads only Minecraft's own path).
 *
 * @throws MinecraftCopyError When the name makes no id, or the file cannot be read.
 */
export function startFrom(
  entry: MinecraftEntry,
  bytes: Uint8Array,
  options: StartFromOptions,
): MinecraftChange | null {
  const { namespace, project } = options;
  if (entry.role === 'language' || entry.role === 'texts' || entry.role === 'source') return null;
  if (entry.role === 'texture-meta') return null;
  const made = idFromName(options.name);
  if (made === '' || made.replaceAll('/', '') === '') {
    throw new MinecraftCopyError('Give it a name first.');
  }
  const label = `Start from Minecraft's ${entry.name}`;
  if (entry.role === 'texture') {
    const old = assetPathOf(entry);
    const prefix = folderOf(old);
    const path = `${prefix}${freePath(made, (candidate) => hasAsset(project, namespace, `${prefix}${candidate}.png`))}.png`;
    const change = pictureWrite(project, namespace, path, bytes, options.sidecar);
    return { ...change, opens: { asset: { namespace, path } }, label };
  }
  const kind = entry.kindId;
  if (kind === undefined) return null;
  if (entry.role === 'sound-event') {
    const sounds = parseFile(entry, bytes);
    const event = entry.key === undefined || !isObject(sounds) ? undefined : sounds[entry.key];
    if (!isObject(event))
      throw new MinecraftCopyError(`Minecraft's ${entry.name} could not be read.`);
    const copy: { [key: string]: Json } = structuredClone(event);
    if (Array.isArray(event.sounds)) copy.sounds = event.sounds.map(minecraftSound);
    delete copy.replace;
    const id = `${namespace}:${stem(entry.packPath)}` as ResourceLocation;
    const existing = elementOf(project, id, kind);
    const before = isObject(existing?.data) ? existing.data : {};
    const key = freePath(made.replaceAll('/', '.'), (candidate) => candidate in before);
    const after = { ...structuredClone(before), [key]: copy };
    return {
      items: [
        existing === undefined ? createItem(id, kind, after) : updateItem(id, kind, before, after),
      ],
      writes: [],
      opens: { element: id, kind, key },
      label,
    };
  }
  const oldPath = idPathOfEntry(entry);
  const prefix = folderOf(oldPath);
  const taken = takenIds(project, kind, options.spaces);
  const path = `${prefix}${freePath(made, (candidate) => taken.has(`${namespace}:${prefix}${candidate}`))}`;
  const id = `${namespace}:${path}` as ResourceLocation;
  let data: Json;
  if (entry.packPath.endsWith('.json')) {
    data = parseFile(entry, bytes);
  } else {
    const imported = options.importStructure?.(bytes) ?? null;
    if (imported === null)
      throw new MinecraftCopyError(`Minecraft's ${entry.name} could not be read.`);
    data = imported;
  }
  const from = entry.id as ResourceLocation;
  const rewritten =
    options.rewriteSelf === undefined ? data : options.rewriteSelf(data, kind, from, id);
  return {
    items: [createItem(id, kind, rewritten)],
    writes: [],
    opens: { element: id, kind },
    label,
  };
}

/** Options of {@link changeOf}. */
export interface ChangeOfOptions {
  /** For a picture: Minecraft's `.png.mcmeta`, copied beside it (D4). */
  readonly sidecar?: Uint8Array | null;
  /** For a structure template: the importer. */
  readonly importStructure?: ImportStructure;
  /**
   * What is changed, in words (ADR 0151 D11: a mod's name for an add-on); Minecraft when absent.
   * The change is written at the entry's own path whatever its namespace.
   */
  readonly base?: string;
}

/**
 * **Change Minecraft's …** (D3): the items that write `entry` at Minecraft's own path in the
 * `minecraft` namespace, or none (and what to open) when the project already changes it. `bytes`
 * is Minecraft's file; a language or sound event change starts empty and does not read it.
 *
 * @throws MinecraftCopyError When the file cannot be read.
 */
export function changeOf(
  entry: MinecraftEntry,
  bytes: Uint8Array | null,
  project: Project | null,
  options: ChangeOfOptions = {},
): MinecraftChange {
  const base = options.base ?? BASE_MINECRAFT;
  const namespace = namespaceOfEntry(entry);
  const label = `Change ${base}'s ${entry.name}`;
  const need = (): Uint8Array => {
    if (bytes === null) throw new MinecraftCopyError(`${base}'s ${entry.name} could not be read.`);
    return bytes;
  };
  if (entry.role === 'texture' || entry.role === 'texts' || entry.role === 'source') {
    const path = assetPathOf(entry);
    const opens = { asset: { namespace, path } };
    if (hasAsset(project, namespace, path)) return { items: [], writes: [], opens, label };
    const change =
      entry.role === 'texture'
        ? pictureWrite(project, namespace, path, need(), options.sidecar)
        : assetWrite(project, namespace, path, need());
    return { ...change, opens, label };
  }
  const kind = entry.kindId;
  if (kind === undefined)
    throw new MinecraftCopyError(`${base}'s ${entry.name} cannot be changed.`);
  if (entry.role === 'sound-event') {
    const id = `${namespace}:${stem(entry.packPath)}` as ResourceLocation;
    const opens = { element: id, kind, ...(entry.key === undefined ? {} : { key: entry.key }) };
    const items = elementOf(project, id, kind) === undefined ? [createItem(id, kind, {})] : [];
    return { items, writes: [], opens, label };
  }
  const id = entry.id as ResourceLocation;
  const opens = { element: id, kind };
  if (elementOf(project, id, kind) !== undefined) return { items: [], writes: [], opens, label };
  let data: Json;
  if (entry.role === 'language' || entry.how === 'by-key') {
    data = {};
  } else if (entry.packPath.endsWith('.json')) {
    const parsed = parseFile(entry, need(), base);
    data = entry.how === 'adds-to' ? emptied(parsed) : parsed;
  } else {
    const imported = options.importStructure?.(need()) ?? null;
    if (imported === null)
      throw new MinecraftCopyError(`${base}'s ${entry.name} could not be read.`);
    data = imported;
  }
  return { items: [createItem(id, kind, data)], writes: [], opens, label };
}

/**
 * What {@link putBack} puts back. An element's `kind` names it when another thing shares its
 * name (ADR 0156 D7); without it, a shared name puts nothing back.
 */
export type PutBackTarget =
  /** A whole change: an element in the `minecraft` namespace (a tag change included). */
  | { readonly element: ResourceLocation; readonly kind?: string }
  /**
   * A changed picture or file at this path, with its sidecar: in the `minecraft` namespace, or
   * in `namespace` (a mod an add-on changes, ADR 0151 D11).
   */
  | { readonly asset: string; readonly namespace?: string }
  /** One line of a language change. */
  | { readonly element: ResourceLocation; readonly kind?: string; readonly line: string }
  /** One sound event of the sound change. */
  | { readonly element: ResourceLocation; readonly kind?: string; readonly event: string };

/** The words of a Put back that cannot tell which thing to put back (ADR 0156 D7). */
export const CHOOSE_WHICH_TO_PUT_BACK = 'Choose which one to put back';

/** The way back: items, and the assets whose records go in the same step. */
export interface PutBack {
  readonly items: ChangeItem[];
  readonly writes: ChangeAsset[];
  /**
   * Assets to remove in the same undo step (a picture and its sidecar). `applyChangeset` has no
   * asset removal yet: the brief that adds **Put Minecraft's back** to the UI (B1225) gives it one.
   */
  readonly removeAssets: readonly { readonly namespace: string; readonly path: string }[];
  readonly label: string;
}

/** Options of {@link putBack}. */
export interface PutBackOptions {
  /** What is put back, in words (a mod's name for an add-on, ADR 0151 D11); Minecraft when absent. */
  readonly base?: string;
}

/**
 * **Put Minecraft's back** (D3, D8): removes one change. Nothing when the project does not have
 * it. `name` is the thing's name in words, for the undo label. With `options.base`, **Put
 * <mod>'s back** (ADR 0151 D11): the same, in the words of the mod an add-on changes.
 */
export function putBack(
  project: Project,
  target: PutBackTarget,
  name?: string,
  options: PutBackOptions = {},
): PutBack {
  const base = options.base ?? BASE_MINECRAFT;
  const label = name === undefined ? `Put ${base}'s back` : `Put ${base}'s ${name} back`;
  const none: PutBack = { items: [], writes: [], removeAssets: [], label };
  if ('asset' in target) {
    const namespace = target.namespace ?? MINECRAFT_NAMESPACE;
    const paths = [target.asset, `${target.asset}.mcmeta`].filter((path) =>
      hasAsset(project, namespace, path),
    );
    if (!paths.includes(target.asset)) return none;
    return { ...none, removeAssets: paths.map((path) => ({ namespace, path })) };
  }
  const element = putBackElement(project, target.element, target.kind);
  if (element === 'shared') return { ...none, label: CHOOSE_WHICH_TO_PUT_BACK };
  if (element === undefined) return none;
  const key = 'line' in target ? target.line : 'event' in target ? target.event : undefined;
  if (key === undefined) {
    return { ...none, items: [deleteItem(element.id, element.kind, element.data)] };
  }
  if (!isObject(element.data) || !(key in element.data)) return none;
  const after: { [key: string]: Json } = structuredClone(element.data);
  delete after[key];
  const item =
    Object.keys(after).length === 0
      ? deleteItem(element.id, element.kind, element.data)
      : updateItem(element.id, element.kind, element.data, after);
  return { ...none, items: [item] };
}

/**
 * The element a Put back names: of `kind` when given; without one, the one element of the name,
 * or `'shared'` when two things have it (nothing is put back then).
 */
function putBackElement(project: Project, id: ResourceLocation, kind: string | undefined) {
  if (kind !== undefined) return findElement(project, id, kind);
  const named = project.namespaces.flatMap((entry) =>
    entry.elements.filter((element) => element.id === id),
  );
  return named.length > 1 ? 'shared' : named[0];
}

/** The namespace of an id. */
function namespaceOf(id: string): string {
  return id.slice(0, id.indexOf(':'));
}

/**
 * A {@link RewriteSelf} over the F2 rename's references (`session.referencesForRename`): the copy
 * alone in a scratch project is renamed from Minecraft's id to the new one, so the references
 * the schema says name the copied file itself follow, and nothing else does (a model's parent,
 * a painting's picture and the other things of Minecraft's it names stay).
 */
export function selfRewriter(
  referencesForRename: (project: Project, id: ResourceLocation) => readonly Reference[],
): RewriteSelf {
  return (data, kindId, from, to) => {
    const scratch = createEmptyProject('copy');
    scratch.namespaces.push({
      name: namespaceOf(from),
      elements: [createElement({ id: from, kind: kindId, data: structuredClone(data) })],
      assets: [],
    });
    const references = referencesForRename(scratch, from).filter((entry) => entry.from === from);
    if (references.length === 0) return data;
    const stack = new CommandStack(scratch, { limit: 1 });
    if (namespaceOf(to) !== namespaceOf(from))
      stack.execute(commands.addNamespace(namespaceOf(to)));
    stack.execute(commands.renameElement(from, to, references, { kind: kindId }));
    return structuredClone(findElement(stack.state, to, kindId)?.data ?? data);
  };
}

/** Whether `a` and `b` are the same JSON (key order ignored), for "the same as Minecraft's". */
export function sameAsMinecraft(a: Json, b: Json): boolean {
  return stableStringify(a) === stableStringify(b);
}
