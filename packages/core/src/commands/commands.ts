/**
 * The built-in project commands.
 *
 * @packageDocumentation
 */

import type {
  Asset,
  Element,
  Json,
  JsonObject,
  Namespace,
  Project,
  ResourceLocation,
} from '@msm/plugin-api';
import type { Draft } from 'immer';
import { assertProjectRelativePath } from '../fs/paths';
import {
  AmbiguousElementError,
  compareElements,
  type ElementRef,
  elementKey,
  type IdSpacesLookup,
  refsClash,
} from '../model/element-ref';
import { isValidNamespace, parseResourceLocation } from '../model/resource-location';
import { rewriteDotted } from '../refs/dotted';
import { normaliseReferenceId, type Reference } from '../refs/reference-index';
import type { ProjectCommand } from './command-stack';
import { parseJsonPointer } from './json-pointer';

/** Thrown when adding an element whose id is already used in the project. */
export class DuplicateElementError extends Error {
  /**
   * @param id - The duplicated id.
   */
  constructor(id: string) {
    super(`An element with id "${id}" already exists.`);
    this.name = 'DuplicateElementError';
  }
}

/** Thrown when a command targets an element that does not exist. */
export class ElementNotFoundError extends Error {
  /**
   * @param id - The missing id.
   * @param kind - The kind asked for, when one was.
   */
  constructor(id: string, kind?: string) {
    super(
      kind === undefined
        ? `No element with id "${id}" exists.`
        : `No element with id "${id}" and kind "${kind}" exists.`,
    );
    this.name = 'ElementNotFoundError';
  }
}

type DraftNamespace = Draft<Namespace>;

function findNamespace(draft: Draft<Project>, name: string): DraftNamespace | undefined {
  return draft.namespaces.find((namespace) => namespace.name === name);
}

/**
 * Finds an element by id and, optionally, kind (ADR 0156 D4). Without a kind, an id two
 * elements share is refused with {@link AmbiguousElementError}: a write never lands on the wrong
 * element silently.
 */
function locate(
  draft: Draft<Project>,
  id: ResourceLocation,
  kind?: string,
): { namespace: DraftNamespace; index: number } {
  const { namespace: name } = parseResourceLocation(id);
  const namespace = findNamespace(draft, name);
  if (namespace === undefined) throw new ElementNotFoundError(id, kind);
  if (kind !== undefined) {
    const index = namespace.elements.findIndex(
      (element) => element.id === id && element.kind === kind,
    );
    if (index < 0) throw new ElementNotFoundError(id, kind);
    return { namespace, index };
  }
  let index = -1;
  const kinds: string[] = [];
  namespace.elements.forEach((element, at) => {
    if (element.id !== id) return;
    if (index < 0) index = at;
    kinds.push(element.kind);
  });
  if (index < 0) throw new ElementNotFoundError(id);
  if (kinds.length > 1) throw new AmbiguousElementError(id, kinds);
  return { namespace, index };
}

/** Every element of the draft with this id, in project order. */
function withId(draft: Draft<Project>, id: string): Draft<Element>[] {
  const found: Draft<Element>[] = [];
  for (const namespace of draft.namespaces) {
    for (const element of namespace.elements) if (element.id === id) found.push(element);
  }
  return found;
}

/**
 * Whether `ref` may not be added beside the draft's elements: without a spaces lookup, any
 * element with the id refuses it (the rule before ADR 0156); with one, only an element that
 * clashes. `except` is not counted.
 */
function taken(
  draft: Draft<Project>,
  ref: ElementRef,
  spaces: IdSpacesLookup | undefined,
  except?: ElementRef,
): boolean {
  return withId(draft, ref.id).some((other) => {
    if (except !== undefined && other.id === except.id && other.kind === except.kind) {
      return false;
    }
    return spaces === undefined || refsClash(ref, other, spaces);
  });
}

/** The index at which an element of this id and kind goes in a list sorted by id, then kind. */
function elementIndex(elements: readonly Element[], ref: ElementRef): number {
  let index = 0;
  while (index < elements.length && compareElements(elements[index] as Element, ref) < 0) index++;
  return index;
}

/** Options shared by the element data commands. */
export interface EditOptions {
  /**
   * Coalescing key. Consecutive commands with the same key merge into one undo step while
   * they arrive within the command stack's coalescing window, for example `typing:/name`.
   * With {@link EditOptions.kind} the command's key also names the element (its kind and id),
   * so edits of two elements that share an id never merge.
   */
  coalesce?: string;
  /**
   * The element's kind (ADR 0156 D4). Required when another element shares the id: a command
   * given only an id for a shared id throws `AmbiguousElementError` on execute.
   */
  kind?: string;
}

/** The command's coalescing key: the caller's, with the element named when a kind is given. */
function coalesceKey(id: ResourceLocation, options: EditOptions): { coalesce?: string } {
  if (options.coalesce === undefined) return {};
  if (options.kind === undefined) return { coalesce: options.coalesce };
  return { coalesce: `${options.coalesce}\u0000${elementKey({ id, kind: options.kind })}` };
}

/** Options of the commands that add or rename an element (ADR 0156 D4). */
export interface SpacesOptions {
  /**
   * The id spaces of a kind, for example `(kind) => idSpacesOf(registry, kind)`. With it, an id
   * is refused only when an element of a kind whose spaces meet holds it; without it, any
   * element with the id refuses it (the rule before ADR 0156).
   */
  spaces?: IdSpacesLookup;
}

const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

function isContainer(value: unknown): value is JsonObject | Json[] {
  return typeof value === 'object' && value !== null;
}

/** The pointer to the first `count` segments, quoted, for error messages. */
function describe(segments: readonly string[], count: number): string {
  return JSON.stringify(
    segments
      .slice(0, count)
      .map((segment) => `/${segment.replaceAll('~', '~0').replaceAll('/', '~1')}`)
      .join(''),
  );
}

/** A new empty container for a member whose next pointer segment is `next`. */
function containerFor(next: string): JsonObject | Json[] {
  return next === '-' || ARRAY_INDEX.test(next) ? [] : {};
}

/**
 * The array index a pointer segment names: a non-negative integer no greater than the
 * length, or the length itself for `-` (the append position).
 */
function arrayIndex(array: readonly Json[], segment: string, where: string): number {
  if (segment === '-') return array.length;
  if (!ARRAY_INDEX.test(segment)) {
    throw new Error(`${where} is an array; ${JSON.stringify(segment)} is not an array index.`);
  }
  const index = Number(segment);
  if (index > array.length) {
    throw new Error(`${where}: index ${index} is beyond the end of the array (${array.length}).`);
  }
  return index;
}

/**
 * Sets (or with `undefined`, deletes) the value at `segments` inside `root`, creating
 * missing intermediate containers. Mutates `root` in place and returns the new root, which
 * differs from `root` only when `segments` is empty.
 */
function setAt(root: Json, segments: readonly string[], value: Json | undefined): Json {
  if (segments.length === 0) {
    if (value === undefined) throw new Error('The whole element data cannot be deleted.');
    return value;
  }
  if (!isContainer(root)) {
    throw new Error('The element data is not an object or array, so it has no members.');
  }
  let container: JsonObject | Json[] = root;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i] as string;
    const next = segments[i + 1] as string;
    let child: Json | undefined;
    if (Array.isArray(container)) {
      const index = arrayIndex(container, segment, describe(segments, i));
      if (index === container.length) {
        if (value === undefined) return root;
        container.push(containerFor(next));
      }
      child = container[index];
    } else {
      if (!Object.hasOwn(container, segment)) {
        if (value === undefined) return root;
        container[segment] = containerFor(next);
      }
      child = container[segment];
    }
    if (!isContainer(child)) {
      throw new Error(
        `${describe(segments, i + 1)} is not an object or array, so it has no members.`,
      );
    }
    container = child;
  }
  const last = segments[segments.length - 1] as string;
  if (Array.isArray(container)) {
    const index = arrayIndex(container, last, describe(segments, segments.length - 1));
    if (value === undefined) {
      if (index < container.length) container.splice(index, 1);
    } else if (index === container.length) {
      container.push(value);
    } else {
      container[index] = value;
    }
  } else if (value === undefined) {
    delete container[last];
  } else {
    container[last] = value;
  }
  return root;
}

function sortedIndex<T>(items: readonly T[], key: (item: T) => string, value: string): number {
  let index = 0;
  while (index < items.length && key(items[index] as T) < value) index++;
  return index;
}

/** The value at `segments` inside `root`, or `undefined` when the path does not exist. */
function getAt(root: Json, segments: readonly string[]): Json | undefined {
  let current: Json | undefined = root;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      if (!ARRAY_INDEX.test(segment)) return undefined;
      current = current[Number(segment)];
    } else if (isContainer(current)) {
      current = Object.hasOwn(current, segment) ? current[segment] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}

/**
 * The string that replaces `written` (a reference to the renamed id) when the id becomes
 * `newId`: a `#` prefix is kept, and an omitted namespace stays omitted only when `newId` is
 * in `minecraft`.
 */
function rewrittenReference(written: string, newId: string): string {
  const tag = written.startsWith('#') ? '#' : '';
  const bare = tag === '' ? written : written.slice(1);
  const omitted = !bare.includes(':');
  const MINECRAFT = 'minecraft:';
  const id = omitted && newId.startsWith(MINECRAFT) ? newId.slice(MINECRAFT.length) : newId;
  return `${tag}${id}`;
}

/** Renames the key `oldKey` of `object` to `newKey`, keeping the key order. */
function renameKey(object: JsonObject, oldKey: string, newKey: string, where: string): void {
  if (Object.hasOwn(object, newKey)) {
    throw new Error(`${where} already has a key ${JSON.stringify(newKey)}.`);
  }
  const entries = Object.entries(object);
  for (const [key] of entries) delete object[key];
  for (const [key, value] of entries) object[key === oldKey ? newKey : key] = value;
}

/**
 * Rewrites the references of one element in place. Value references go first (their paths
 * may pass through a renamed key), then key references deepest first, and text references
 * from the end of each line backwards so earlier ranges stay valid. A dotted reference (ADR
 * 0163 D10) takes the new id's dotted form at its range, in a value or a key. A reference whose
 * current text no longer names `oldId` is skipped.
 */
function rewriteReferences(
  element: Draft<Element>,
  references: readonly Reference[],
  oldId: string,
  newId: string,
): number {
  const order = (reference: Reference): number =>
    reference.key === true ? 2 : reference.range !== undefined ? 0 : 1;
  const sorted = [...references].sort(
    (a, b) =>
      order(a) - order(b) ||
      (order(a) === 2 ? b.path.length - a.path.length : 0) ||
      (b.range?.start ?? 0) - (a.range?.start ?? 0),
  );
  let rewritten = 0;
  for (const reference of sorted) {
    const segments = parseJsonPointer(reference.path);
    if (reference.dotted === true && reference.range !== undefined) {
      // A dotted key or string (ADR 0163 D10): the new id's dotted form at the range.
      const parent = getAt(element.data as Json, segments.slice(0, -1));
      const name = segments[segments.length - 1] as string;
      const keyed = reference.key === true;
      const text = keyed ? name : getAt(element.data as Json, segments);
      if (typeof text !== 'string' || segments.length === 0) continue;
      if (
        keyed &&
        (!isContainer(parent) || Array.isArray(parent) || !Object.hasOwn(parent, name))
      ) {
        continue;
      }
      const next = rewriteDotted(text, reference.range, oldId, newId);
      if (next === undefined) continue;
      if (keyed)
        renameKey(
          parent as JsonObject,
          name,
          next,
          `${element.id} ${describe(segments, segments.length - 1)}`,
        );
      else element.data = setAt(element.data as Json, segments, next) as Draft<Json>;
    } else if (reference.range !== undefined) {
      const line = getAt(element.data as Json, segments);
      if (typeof line !== 'string') continue;
      const { start, end } = reference.range;
      const token = line.slice(start, end);
      if (!token.includes(':') || normaliseReferenceId(token) !== oldId) continue;
      const next = `${line.slice(0, start)}${newId}${line.slice(end)}`;
      element.data = setAt(element.data as Json, segments, next) as Draft<Json>;
    } else if (reference.key === true) {
      if (segments.length === 0) continue;
      const parent = getAt(element.data as Json, segments.slice(0, -1));
      const key = segments[segments.length - 1] as string;
      if (!isContainer(parent) || Array.isArray(parent) || !Object.hasOwn(parent, key)) continue;
      if (normaliseReferenceId(key) !== oldId) continue;
      renameKey(
        parent,
        key,
        rewrittenReference(key, newId),
        `${element.id} ${describe(segments, segments.length - 1)}`,
      );
    } else {
      const value = getAt(element.data as Json, segments);
      if (typeof value !== 'string' || normaliseReferenceId(value) !== oldId) continue;
      element.data = setAt(
        element.data as Json,
        segments,
        rewrittenReference(value, newId),
      ) as Draft<Json>;
    }
    rewritten++;
  }
  return rewritten;
}

/** Factories for the built-in commands. Each returns a fresh {@link ProjectCommand}. */
export const commands = {
  /**
   * Adds an empty namespace, keeping namespaces sorted by name.
   *
   * @throws Error If the name is invalid (immediately) or already exists (on execute).
   */
  addNamespace(name: string): ProjectCommand {
    if (!isValidNamespace(name)) {
      throw new Error(`Invalid namespace name ${JSON.stringify(name)}.`);
    }
    return {
      id: 'core.add-namespace',
      label: `Add namespace "${name}"`,
      apply(draft) {
        if (findNamespace(draft, name) !== undefined) {
          throw new Error(`Namespace "${name}" already exists.`);
        }
        const index = sortedIndex(draft.namespaces, (namespace) => namespace.name, name);
        draft.namespaces.splice(index, 0, { name, elements: [], assets: [] });
      },
    };
  },

  /**
   * Removes a namespace with all its elements and asset records.
   *
   * @throws Error On execute, if the namespace does not exist.
   */
  removeNamespace(name: string): ProjectCommand {
    return {
      id: 'core.remove-namespace',
      label: `Remove namespace "${name}"`,
      apply(draft) {
        const index = draft.namespaces.findIndex((namespace) => namespace.name === name);
        if (index < 0) throw new Error(`Namespace "${name}" does not exist.`);
        draft.namespaces.splice(index, 1);
      },
    };
  },

  /**
   * Adds an element to the namespace of its id, keeping elements sorted by id, then by kind.
   *
   * @param element - The element to add.
   * @param options - `spaces`: the id spaces of a kind (ADR 0156 D4); without it, an id any
   *   element holds is refused.
   * @throws `InvalidResourceLocationError` If the id is malformed (immediately).
   * @throws {@link DuplicateElementError} On execute, if the id is already used (by an element
   *   that clashes, when `spaces` is given).
   * @throws Error On execute, if the namespace does not exist.
   */
  addElement(element: Element, options: SpacesOptions = {}): ProjectCommand {
    const { namespace: name } = parseResourceLocation(element.id);
    const copy = structuredClone(element);
    const { spaces } = options;
    return {
      id: 'core.add-element',
      label: `Add ${element.id}`,
      apply(draft) {
        const namespace = findNamespace(draft, name);
        if (namespace === undefined) throw new Error(`Namespace "${name}" does not exist.`);
        if (taken(draft, copy, spaces)) throw new DuplicateElementError(element.id);
        const index = elementIndex(namespace.elements, copy);
        // A fresh copy per run: Immer freezes what a run inserts, and a command may run again.
        namespace.elements.splice(index, 0, structuredClone(copy) as Draft<Element>);
      },
    };
  },

  /**
   * Removes an element.
   *
   * @param id - The element's id.
   * @param options - `kind`: the element's kind, required when another element shares the id.
   * @throws {@link ElementNotFoundError} On execute, if the element does not exist.
   * @throws `AmbiguousElementError` On execute, if the id is shared and no kind is given.
   */
  removeElement(id: ResourceLocation, options: { kind?: string } = {}): ProjectCommand {
    const { kind } = options;
    return {
      id: 'core.remove-element',
      label: `Remove ${id}`,
      apply(draft) {
        const { namespace, index } = locate(draft, id, kind);
        namespace.elements.splice(index, 1);
      },
    };
  },

  /**
   * Replaces an element's data.
   *
   * @throws {@link ElementNotFoundError} On execute, if the element does not exist.
   * @throws `AmbiguousElementError` On execute, if the id is shared and no kind is given.
   */
  setElementData(id: ResourceLocation, data: Json, options: EditOptions = {}): ProjectCommand {
    const copy = structuredClone(data);
    const { kind } = options;
    return {
      id: 'core.set-element-data',
      label: `Edit ${id}`,
      ...coalesceKey(id, options),
      apply(draft) {
        const { namespace, index } = locate(draft, id, kind);
        (namespace.elements[index] as Draft<Element>).data = structuredClone(copy);
      },
    };
  },

  /**
   * Sets one value inside an element's data, addressed by an RFC 6901 pointer.
   *
   * Missing intermediate containers are created: an array when the next segment is an array
   * index or `-`, otherwise an object. `undefined` deletes the value (array items are
   * spliced out); deleting something that does not exist changes nothing. In an array, an
   * existing index is replaced and the index equal to the length, or `-`, appends. The
   * pointer `""` replaces the whole data.
   *
   * @param id - The element.
   * @param pointer - RFC 6901 pointer into the element's data, for example `/textures/all`.
   * @param value - The new value, or `undefined` to delete.
   * @param options - Coalescing key, and the element's kind (required for a shared id).
   * @throws Error If the pointer is malformed (immediately).
   * @throws {@link ElementNotFoundError} On execute, if the element does not exist.
   * @throws `AmbiguousElementError` On execute, if the id is shared and no kind is given.
   * @throws Error On execute, if the pointer passes through a non-container value, names a
   *   non-index member of an array or an index beyond its end, or deletes the whole data.
   */
  setElementValue(
    id: ResourceLocation,
    pointer: string,
    value: Json | undefined,
    options: EditOptions = {},
  ): ProjectCommand {
    const segments = parseJsonPointer(pointer);
    const copy = value === undefined ? undefined : structuredClone(value);
    const { kind } = options;
    return {
      id: 'core.set-element-value',
      label: `Edit ${id}`,
      ...coalesceKey(id, options),
      apply(draft) {
        const { namespace, index } = locate(draft, id, kind);
        const element = namespace.elements[index] as Draft<Element>;
        const next = setAt(
          element.data as Json,
          segments,
          copy === undefined ? undefined : structuredClone(copy),
        );
        if (next !== element.data) element.data = next;
      },
    };
  },

  /**
   * Sets (or with `undefined`, deletes) one value in a plugin's own bag on an element,
   * `meta.plugins.<pluginId>` (ADR 0137 D2 `studioSections` with `where: 'meta'`): an ordinary
   * edit, coalesced like {@link commands.setElementValue}. A bag left empty is removed, and
   * `meta.plugins` with it when no bag is left. The empty pointer replaces the whole bag, which
   * must then be an object.
   *
   * @throws Error If the plugin id is empty, or the empty pointer is given a value that is not an
   *   object (immediately).
   * @throws {@link ElementNotFoundError} On execute, if the element does not exist.
   * @throws `AmbiguousElementError` On execute, if the id is shared and no kind is given.
   */
  setElementPluginValue(
    id: ResourceLocation,
    pluginId: string,
    pointer: string,
    value: Json | undefined,
    options: EditOptions = {},
  ): ProjectCommand {
    if (pluginId === '') throw new Error('A plugin bag needs the plugin id.');
    const segments = parseJsonPointer(pointer);
    if (
      segments.length === 0 &&
      value !== undefined &&
      (typeof value !== 'object' || value === null || Array.isArray(value))
    ) {
      throw new Error(`The bag of ${pluginId} must be an object.`);
    }
    const copy = value === undefined ? undefined : structuredClone(value);
    const { kind } = options;
    return {
      id: 'core.set-element-plugin-value',
      label: `Edit ${id}`,
      ...coalesceKey(id, options),
      apply(draft) {
        const { namespace, index } = locate(draft, id, kind);
        const meta = (namespace.elements[index] as Draft<Element>).meta;
        const bags = (meta.plugins ?? {}) as Record<string, JsonObject>;
        if (segments.length === 0) {
          if (copy === undefined) delete bags[pluginId];
          else bags[pluginId] = structuredClone(copy) as JsonObject;
        } else {
          const bag = (bags[pluginId] ?? {}) as JsonObject;
          setAt(bag, segments, copy === undefined ? undefined : structuredClone(copy));
          bags[pluginId] = bag;
        }
        const left = bags[pluginId];
        if (left !== undefined && Object.keys(left).length === 0) delete bags[pluginId];
        if (Object.keys(bags).length === 0) delete meta.plugins;
        else meta.plugins = bags;
      },
    };
  },

  /**
   * Adds an asset record to a namespace, keeping assets sorted by path. The bytes are
   * written by the host before this command runs; this command only records them.
   *
   * @throws Error If the asset path is not a relative POSIX path (immediately).
   * @throws Error On execute, if the namespace does not exist or already has an asset at
   *   that path.
   */
  addAsset(namespace: string, asset: Asset): ProjectCommand {
    assertProjectRelativePath(asset.path);
    const copy: Asset = { path: asset.path, mediaType: asset.mediaType };
    return {
      id: 'core.add-asset',
      label: `Add asset ${namespace}:${asset.path}`,
      apply(draft) {
        const target = findNamespace(draft, namespace);
        if (target === undefined) throw new Error(`Namespace "${namespace}" does not exist.`);
        if (target.assets.some((existing) => existing.path === copy.path)) {
          throw new Error(`Namespace "${namespace}" already has an asset at "${copy.path}".`);
        }
        const index = sortedIndex(target.assets, (existing) => existing.path, copy.path);
        target.assets.splice(index, 0, copy);
      },
    };
  },

  /**
   * Removes an asset record from a namespace. The host deletes the bytes.
   *
   * @throws Error On execute, if the namespace or the asset does not exist.
   */
  removeAsset(namespace: string, path: string): ProjectCommand {
    return {
      id: 'core.remove-asset',
      label: `Remove asset ${namespace}:${path}`,
      apply(draft) {
        const target = findNamespace(draft, namespace);
        if (target === undefined) throw new Error(`Namespace "${namespace}" does not exist.`);
        const index = target.assets.findIndex((existing) => existing.path === path);
        if (index < 0) throw new Error(`Namespace "${namespace}" has no asset at "${path}".`);
        target.assets.splice(index, 1);
      },
    };
  },

  /**
   * Renames an element and rewrites the references to it, as one undoable step (ADR 0016).
   *
   * The element keeps its kind, data and `meta`; it moves to the namespace of `newId` when
   * that differs (save then moves its file through the manifest). Each reference whose
   * `to` is `oldId` is rewritten in the element named by its `from` (the renamed element
   * itself included): string values and map keys keep a `#` prefix and keep an omitted
   * namespace only when `newId` is in `minecraft`; text references replace the token at
   * their `range` with `newId`. References whose current text no longer names `oldId`, or
   * whose element or path no longer exists, are skipped. Build `references` from a
   * `ReferenceIndex` of the state the command runs on, for example
   * `index.referencesTo(oldId)`. Each reference is rewritten in the element of its `from` and
   * `fromKind`; a reference without `fromKind` whose `from` two elements share throws
   * `AmbiguousElementError` (ADR 0156 D5).
   *
   * @param oldId - The element to rename.
   * @param newId - Its new id.
   * @param references - The references to rewrite.
   * @param options - `kind`: the renamed element's kind, required when another element shares
   *   `oldId`; `spaces`: the id spaces of a kind, so `newId` is refused only by an element that
   *   clashes (without it, by any element with that id).
   * @throws `InvalidResourceLocationError` If `newId` is malformed (immediately).
   * @throws {@link ElementNotFoundError} On execute, if `oldId` does not exist.
   * @throws `AmbiguousElementError` On execute, if `oldId` is shared and no kind is given.
   * @throws {@link DuplicateElementError} On execute, if `newId` is already used; the
   *   session reports this as `refs.rename-conflict`.
   * @throws Error On execute, if the namespace of `newId` does not exist, or a renamed map
   *   key would collide with an existing key.
   */
  renameElement(
    oldId: ResourceLocation,
    newId: ResourceLocation,
    references: readonly Reference[],
    options: { kind?: string; spaces?: IdSpacesLookup } = {},
  ): ProjectCommand {
    const { namespace: newName } = parseResourceLocation(newId);
    const relevant = references
      .filter((reference) => reference.to === oldId)
      .map((reference) => structuredClone(reference));
    const { kind, spaces } = options;
    return {
      id: 'core.rename-element',
      label: `Rename ${oldId} to ${newId}`,
      apply(draft) {
        const { namespace, index } = locate(draft, oldId, kind);
        const renamed = namespace.elements[index] as Draft<Element>;
        const self: ElementRef = { id: renamed.id, kind: renamed.kind };
        if (taken(draft, { id: newId, kind: renamed.kind }, spaces, self)) {
          throw new DuplicateElementError(newId);
        }
        // A rename onto the element's own id is refused, as before ADR 0156.
        if (newId === oldId) throw new DuplicateElementError(newId);
        const target = findNamespace(draft, newName);
        if (target === undefined) throw new Error(`Namespace "${newName}" does not exist.`);

        const bySource = new Map<string, Reference[]>();
        for (const reference of relevant) {
          const key =
            reference.fromKind === undefined
              ? reference.from
              : elementKey({ id: reference.from, kind: reference.fromKind });
          const list = bySource.get(key);
          if (list === undefined) bySource.set(key, [reference]);
          else list.push(reference);
        }
        for (const list of bySource.values()) {
          const { from, fromKind } = list[0] as Reference;
          const candidates = withId(draft, from).filter(
            (existing) => fromKind === undefined || existing.kind === fromKind,
          );
          if (candidates.length > 1) {
            throw new AmbiguousElementError(
              from,
              candidates.map((candidate) => candidate.kind),
            );
          }
          const source = candidates[0];
          if (source !== undefined) rewriteReferences(source, list, oldId, newId);
        }

        const [element] = namespace.elements.splice(index, 1) as [Draft<Element>];
        element.id = newId;
        const position = elementIndex(target.elements, element);
        target.elements.splice(position, 0, element);
      },
    };
  },

  /**
   * Replaces a world design (ADR 0139 D9 **Make them my own files**) with the ordinary elements
   * its lowering's files map to, as one undo step that is never coalesced: the design is
   * removed, then each element is added to the namespace of its id (created, in sorted order,
   * when the project lacks it) at its sorted place. An element whose id the project already has
   * with the same kind (a tag both share, a language file) keeps its place and `meta` and takes
   * the given data, which the caller has already merged; the same id with another kind is a
   * conflict. Undo puts the design back exactly as it was.
   *
   * Core knows no kinds (the package's rule): the caller maps the design's files to elements and
   * checks that they lower to the same files. The elements may reuse the design's own id (its
   * World Type does), since the design is removed first.
   *
   * @param designId - The design to replace.
   * @param elements - The elements that take its place, each id once (with `spaces`, each id and
   *   kind once, and two of one id only when their kinds' spaces do not meet).
   * @param options - `spaces`: the id spaces of a kind (ADR 0156 D4); without it, an id held by
   *   an element of another kind is a conflict.
   * @throws Error If `elements` is empty or names an id twice; `InvalidResourceLocationError`
   *   if an id is malformed (immediately).
   * @throws {@link ElementNotFoundError} On execute, if the design does not exist.
   * @throws {@link DuplicateElementError} On execute, if an id is already used by another kind
   *   (one that clashes, with `spaces`).
   */
  expandWorldDesign(
    designId: ResourceLocation,
    elements: readonly Element[],
    options: SpacesOptions = {},
  ): ProjectCommand {
    parseResourceLocation(designId);
    if (elements.length === 0) {
      throw new Error(`World design ${designId} would be replaced by nothing.`);
    }
    const { spaces } = options;
    elements.forEach((element, index) => {
      parseResourceLocation(element.id);
      const twice = elements
        .slice(0, index)
        .some((earlier) =>
          spaces === undefined ? earlier.id === element.id : refsClash(earlier, element, spaces),
        );
      if (twice) throw new Error(`The elements replacing ${designId} name ${element.id} twice.`);
    });
    const copies = elements.map((element) => structuredClone(element));
    return {
      id: 'core.expand-world-design',
      label: `Make ${designId} my own files`,
      apply(draft) {
        const { namespace: home, index: at } = locate(draft, designId);
        home.elements.splice(at, 1);
        for (const copy of copies) {
          const same = withId(draft, copy.id).find((element) => element.kind === copy.kind);
          if (same !== undefined) {
            same.data = structuredClone(copy.data) as Draft<Json>;
            continue;
          }
          if (taken(draft, copy, spaces)) throw new DuplicateElementError(copy.id);
          const { namespace: name } = parseResourceLocation(copy.id);
          let namespace = findNamespace(draft, name);
          if (namespace === undefined) {
            const index = sortedIndex(draft.namespaces, (entry) => entry.name, name);
            draft.namespaces.splice(index, 0, { name, elements: [], assets: [] });
            namespace = draft.namespaces[index] as DraftNamespace;
          }
          const index = elementIndex(namespace.elements, copy);
          namespace.elements.splice(index, 0, structuredClone(copy) as Draft<Element>);
        }
      },
    };
  },

  /**
   * The reverse of {@link commands.expandWorldDesign} (ADR 0139 D8 and D9; B925 part 2: **Open
   * in the World designer** on a world an old Make a world flow wrote): removes the elements the
   * design replaces, gives the shared elements their new data (the World Type list without the
   * World Type, the language file without its name; a shared element that would end up empty is
   * in `removes` instead), then adds `design` to the namespace of its id (created, in sorted order, when the
   * project lacks it) at its sorted place. One undo step that is never coalesced; undo puts every
   * element back exactly as it was.
   *
   * Core knows no kinds (the package's rule): the caller recognises the world and checks that
   * the project lowers to the same files afterwards. The design may take the id of an element it
   * replaces (its World Type does), since those are removed first.
   *
   * B1038 (ADR 0139 D22): **Open in the World designer (nearest)** puts a design in the place of
   * a World Type the flows did not write, at the nearest preset, with the user's consent on a card
   * that shows what changes in place of the app's equal-bytes check; `options.nearest` says so in
   * the undo step's label. What the command does is the same.
   *
   * @param design - The design element to add.
   * @param removes - The elements to remove, by id and kind, each once.
   * @param updates - Shared elements that take new data, by id and kind (none also removed).
   * @param options - `nearest`: the design is the nearest preset, not the same files (the label);
   *   `spaces`: the id spaces of a kind (ADR 0156 D4), so the design's id is refused only by an
   *   element that clashes (without it, by any element with that id).
   * @throws Error If an id and kind are named twice or `removes` is empty; `InvalidResourceLocationError`
   *   if an id is malformed (immediately).
   * @throws {@link ElementNotFoundError} On execute, if an element to remove or update does not
   *   exist.
   * @throws Error On execute, if an element has another kind than the one named.
   * @throws {@link DuplicateElementError} On execute, if the design's id is still used.
   */
  collapseIntoWorldDesign(
    design: Element,
    removes: readonly { readonly id: ResourceLocation; readonly kind: string }[],
    updates: readonly {
      readonly id: ResourceLocation;
      readonly kind: string;
      readonly data: Json;
    }[],
    options: { readonly nearest?: boolean; readonly spaces?: IdSpacesLookup } = {},
  ): ProjectCommand {
    parseResourceLocation(design.id);
    if (removes.length === 0) {
      throw new Error(`World design ${design.id} would replace nothing.`);
    }
    const { spaces } = options;
    const seen = new Set<string>();
    for (const entry of [...removes, ...updates]) {
      parseResourceLocation(entry.id);
      const key = elementKey(entry);
      if (seen.has(key)) {
        throw new Error(`World design ${design.id} names ${entry.id} twice.`);
      }
      seen.add(key);
    }
    const copy = structuredClone(design);
    const removed = removes.map((entry) => ({ id: entry.id, kind: entry.kind }));
    const changed = updates.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      data: structuredClone(entry.data),
    }));
    return {
      id: 'core.collapse-into-world-design',
      label:
        options.nearest === true
          ? `Open ${design.id} in the World designer at the nearest preset`
          : `Open ${design.id} in the World designer`,
      apply(draft) {
        // By id and kind; an element of the id but another kind is named in the error.
        const find = (entry: { id: ResourceLocation; kind: string }) => {
          const others = withId(draft, entry.id);
          if (others.length > 0 && !others.some((element) => element.kind === entry.kind)) {
            const other = others[0] as Draft<Element>;
            throw new Error(`${other.id} is a ${other.kind}, not a ${entry.kind}.`);
          }
          return locate(draft, entry.id, entry.kind);
        };
        for (const entry of changed) {
          const { namespace, index } = find(entry);
          const element = namespace.elements[index] as Draft<Element>;
          element.data = structuredClone(entry.data) as Draft<Json>;
        }
        for (const entry of removed) {
          const { namespace, index } = find(entry);
          namespace.elements.splice(index, 1);
        }
        if (taken(draft, copy, spaces)) throw new DuplicateElementError(copy.id);
        const { namespace: name } = parseResourceLocation(copy.id);
        let namespace = findNamespace(draft, name);
        if (namespace === undefined) {
          const index = sortedIndex(draft.namespaces, (entry) => entry.name, name);
          draft.namespaces.splice(index, 0, { name, elements: [], assets: [] });
          namespace = draft.namespaces[index] as DraftNamespace;
        }
        const index = elementIndex(namespace.elements, copy);
        namespace.elements.splice(index, 0, structuredClone(copy) as Draft<Element>);
      },
    };
  },

  /**
   * Sets or clears an element's notes.
   *
   * @param id - The element's id.
   * @param notes - The notes, or `undefined` to clear them.
   * @param options - `kind`: the element's kind, required when another element shares the id.
   * @throws {@link ElementNotFoundError} On execute, if the element does not exist.
   * @throws `AmbiguousElementError` On execute, if the id is shared and no kind is given.
   */
  setElementNotes(
    id: ResourceLocation,
    notes: string | undefined,
    options: { kind?: string } = {},
  ): ProjectCommand {
    const { kind } = options;
    return {
      id: 'core.set-element-notes',
      label: `Edit notes of ${id}`,
      apply(draft) {
        const { namespace, index } = locate(draft, id, kind);
        const meta = (namespace.elements[index] as Draft<Element>).meta;
        if (notes === undefined) delete meta.notes;
        else meta.notes = notes;
      },
    };
  },

  /** Renames the project. */
  renameProject(name: string): ProjectCommand {
    return {
      id: 'core.rename-project',
      label: 'Rename project',
      apply(draft) {
        draft.name = name;
      },
    };
  },

  /** Sets one project setting. */
  setSetting(key: string, value: Json): ProjectCommand {
    const copy = structuredClone(value);
    return {
      id: 'core.set-setting',
      label: `Change setting "${key}"`,
      apply(draft) {
        draft.settings[key] = structuredClone(copy);
      },
    };
  },

  /**
   * Replaces the project's target ids (`/targets` in `msm.project.json`), for example when the
   * user upgrades the project to another target. One undo step; never coalesced, so two
   * consecutive target changes stay two steps.
   *
   * @param targets - The new target ids, first the primary one, for example `['mc-<version>']`.
   * @throws Error If the list is empty, holds an empty or non-string id, or names an id twice
   *   (immediately).
   */
  setTargets(targets: readonly string[]): ProjectCommand {
    if (targets.length === 0) throw new Error('A project needs at least one target.');
    for (const id of targets) {
      if (typeof id !== 'string' || id.trim() === '') {
        throw new Error(`Invalid target id ${JSON.stringify(id)}.`);
      }
    }
    if (new Set(targets).size !== targets.length) {
      throw new Error(`Target ids must be unique: ${JSON.stringify(targets)}.`);
    }
    const copy = [...targets];
    return {
      id: 'core.set-targets',
      label: `Change target to ${copy.join(', ')}`,
      apply(draft) {
        draft.targets = [...copy];
      },
    };
  },
};
