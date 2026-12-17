/**
 * Changes addressed by id, not by index (ADR 0162 D4 and D-c as found, B1471 TQ11).
 *
 * The project's namespaces, elements and assets are arrays, so a JSON patch names indices that
 * differ between two copies as soon as two people add or remove things. A change therefore
 * travels as addressed operations, made by {@link address} from the state before and the state
 * after it: a diff by identity that visits only what Immer did not share, never the stack's
 * patches (an insert in Immer's patches replaces every later index). On any copy,
 * {@link applyAddressed} applies them to a draft and {@link patchesFor} turns them into that
 * copy's JSON patches for `CommandStack.applyRemote`. {@link clashKeys} cuts each path at the
 * first array index inside an element, the clash rule's unit (D5 as planned).
 *
 * @packageDocumentation
 */

import type { Asset, Element, Json, Project } from '@msm/plugin-api';
import { type Draft, enablePatches, isDraft, original, produce, produceWithPatches } from 'immer';
import { immerPatchesToJsonPatch, type JsonPatchOperation } from '../commands/json-pointer';
import { compareElements } from '../model/element-ref';

enablePatches();

/** An element as a change names it: its namespace, id and kind (ADR 0156: never by id alone). */
export interface ElementKey {
  /** The namespace the element is in, the namespace of its id. */
  ns: string;
  /** The element's id, `<ns>:<path>`. */
  id: string;
  /** The element's kind. */
  kind: string;
}

/**
 * One addressed operation (ADR 0162 D4 as found). A `path` is a list of keys and array indices
 * (indices as decimal text); a value at a path is replaced whole, and `remove` takes it away.
 */
export type AddressedOperation =
  /** A field of the project itself: `name`, `targets`, `plugins` or `settings/<key>`. */
  | { op: 'project'; path: string[]; value?: Json; remove?: true }
  /** A new, empty namespace. */
  | { op: 'ns-add'; ns: string }
  /** A namespace removed with everything in it. */
  | { op: 'ns-remove'; ns: string }
  /** A new element, whole. */
  | { op: 'el-add'; key: ElementKey; value: Element }
  /** An element removed. */
  | { op: 'el-remove'; key: ElementKey }
  /** A value inside an element (`data/…` or `meta/…`); a list whose length changed is sent whole. */
  | { op: 'el-set'; key: ElementKey; path: string[]; value?: Json; remove?: true }
  /** A new asset record. */
  | { op: 'asset-add'; ns: string; path: string; value: Asset }
  /** An asset record removed. */
  | { op: 'asset-remove'; ns: string; path: string };

/** Thrown when an addressed operation does not fit the copy it is applied to. */
export class AddressedFitError extends Error {
  /**
   * @param reason - What did not fit, in words.
   */
  constructor(reason: string) {
    super(`The change does not fit this copy: ${reason}.`);
    this.name = 'AddressedFitError';
  }
}

type Out = (path: string[], value: Json | undefined) => void;

const isObject = (value: unknown): value is Record<string, Json> =>
  value !== null && typeof value === 'object';

/** Emits the smallest set of whole values that turns `previous` into `next`, by identity. */
function diffValue(previous: unknown, next: unknown, path: string[], out: Out): void {
  if (previous === next) return;
  if (!isObject(previous) || !isObject(next) || Array.isArray(previous) !== Array.isArray(next)) {
    out(path, next as Json | undefined);
    return;
  }
  if (Array.isArray(previous)) {
    const list = next as unknown as Json[];
    if (previous.length !== list.length) {
      // One clash key anyway (the path is cut at the index), so the list travels whole.
      out(path, list);
      return;
    }
    for (let index = 0; index < previous.length; index++) {
      diffValue(previous[index], list[index], [...path, String(index)], out);
    }
    return;
  }
  for (const key of Object.keys(previous)) {
    if (!Object.hasOwn(next, key)) out([...path, key], undefined);
    else diffValue(previous[key], next[key], [...path, key], out);
  }
  for (const key of Object.keys(next)) {
    if (!Object.hasOwn(previous, key)) out([...path, key], next[key]);
  }
}

const keyText = (ns: string, element: Pick<Element, 'id' | 'kind'>) =>
  `${element.kind}\u0000${element.id}\u0000${ns}`;

const keyOf = (ns: string, element: Pick<Element, 'id' | 'kind'>): ElementKey => ({
  ns,
  id: element.id,
  kind: element.kind,
});

/**
 * The addressed operations that turn `previous` into `next` (ADR 0162 D4 as found). Untouched
 * subtrees shared by the two states (as Immer shares them) are not visited.
 *
 * @param previous - The state before the change.
 * @param next - The state after it.
 * @returns The operations, in an order {@link applyAddressed} can apply them in.
 */
export function address(previous: Project, next: Project): AddressedOperation[] {
  const operations: AddressedOperation[] = [];
  if (previous === next) return operations;
  const before = previous as unknown as Record<string, unknown>;
  const after = next as unknown as Record<string, unknown>;
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  for (const field of fields) {
    if (field === 'namespaces') continue;
    diffValue(before[field], after[field], [field], (path, value) =>
      operations.push(
        value === undefined
          ? { op: 'project', path, remove: true }
          : { op: 'project', path, value },
      ),
    );
  }
  if (previous.namespaces === next.namespaces) return operations;
  const oldSpaces = new Map(previous.namespaces.map((namespace) => [namespace.name, namespace]));
  const newSpaces = new Map(next.namespaces.map((namespace) => [namespace.name, namespace]));
  for (const name of newSpaces.keys()) {
    if (!oldSpaces.has(name)) operations.push({ op: 'ns-add', ns: name });
  }
  for (const [name, space] of newSpaces) {
    const old = oldSpaces.get(name);
    if (old === space) continue;
    if (old === undefined || old.elements !== space.elements) {
      const oldElements = new Map(
        (old?.elements ?? []).map((element) => [keyText(name, element), element]),
      );
      const newElements = new Map(
        space.elements.map((element) => [keyText(name, element), element]),
      );
      for (const [text, element] of oldElements) {
        if (!newElements.has(text)) operations.push({ op: 'el-remove', key: keyOf(name, element) });
      }
      for (const [text, element] of newElements) {
        const was = oldElements.get(text);
        if (was === element) continue;
        const key = keyOf(name, element);
        if (was === undefined) {
          operations.push({ op: 'el-add', key, value: element });
          continue;
        }
        diffValue(was, element, [], (path, value) =>
          operations.push(
            value === undefined
              ? { op: 'el-set', key, path, remove: true }
              : { op: 'el-set', key, path, value },
          ),
        );
      }
    }
    if (old === undefined || old.assets !== space.assets) {
      const oldAssets = new Map((old?.assets ?? []).map((asset) => [asset.path, asset]));
      const newAssets = new Map(space.assets.map((asset) => [asset.path, asset]));
      for (const path of oldAssets.keys()) {
        if (!newAssets.has(path)) operations.push({ op: 'asset-remove', ns: name, path });
      }
      for (const [path, asset] of newAssets) {
        const was = oldAssets.get(path);
        if (was === asset) continue;
        if (was !== undefined) operations.push({ op: 'asset-remove', ns: name, path });
        operations.push({ op: 'asset-add', ns: name, path, value: asset });
      }
    }
  }
  for (const name of oldSpaces.keys()) {
    if (!newSpaces.has(name)) operations.push({ op: 'ns-remove', ns: name });
  }
  return operations;
}

/**
 * The addressed operations that undo the change from `previous` to `next`: the same diff the
 * other way, kept by the session for each undo step and run at the moment of undo (D-d as found).
 *
 * @param previous - The state before the change.
 * @param next - The state after it.
 */
export function addressInverse(previous: Project, next: Project): AddressedOperation[] {
  return address(next, previous);
}

const INDEX = /^(0|[1-9][0-9]*)$/;

function indexOf(list: unknown[], segment: string, room: number): number {
  if (!INDEX.test(segment)) throw new AddressedFitError(`"${segment}" is not a list position`);
  const index = Number(segment);
  if (index >= list.length + room)
    throw new AddressedFitError(`position ${segment} is past the list`);
  return index;
}

function childOf(container: unknown, segment: string): unknown {
  if (Array.isArray(container)) return container[indexOf(container, segment, 0)];
  if (isObject(container) && Object.hasOwn(container, segment)) return container[segment];
  return undefined;
}

/** Sets or removes the value at `path` under `root`; every parent must already be there. */
function setIn(root: unknown, path: readonly string[], value: Json | undefined): void {
  let container = root;
  for (let index = 0; index < path.length - 1; index++) {
    container = childOf(container, path[index] as string);
    if (!isObject(container)) {
      throw new AddressedFitError(`nothing at ${path.slice(0, index + 1).join('/')}`);
    }
  }
  const last = path[path.length - 1] as string;
  if (Array.isArray(container)) {
    if (value === undefined) container.splice(indexOf(container, last, 0), 1);
    else container[indexOf(container, last, 1)] = value;
  } else if (isObject(container)) {
    if (value === undefined) delete container[last];
    else container[last] = value;
  } else {
    throw new AddressedFitError(`nothing at ${path.join('/')}`);
  }
}

function sortedIndex<T>(list: readonly T[], before: (item: T) => boolean): number {
  let index = 0;
  while (index < list.length && before(list[index] as T)) index++;
  return index;
}

/**
 * Applies addressed operations to a draft of any copy: an Immer recipe. Namespaces, elements
 * and assets are found by name, id and kind, and path; new ones are put in their sorted places.
 * Values are taken as they are, not copied, and are frozen with the state: operations are
 * never changed after they are made or parsed.
 *
 * @param draft - A draft of the project.
 * @param operations - The operations, in their order.
 * @throws {@link AddressedFitError} When one does not fit (a thing missing or already there);
 *   the draft is then to be discarded.
 */
export function applyAddressed(
  draft: Draft<Project> | Project,
  operations: readonly AddressedOperation[],
): void {
  const project = draft as Project;
  // Lists whose members this recipe added or removed; any other draft list is read through its
  // original, so a search does not make a draft of every member it passes.
  const spliced = new Set<unknown>();
  const look = <T>(list: T[]): readonly T[] =>
    isDraft(list) && !spliced.has(list) ? (original(list as never) as T[]) : list;
  const splice = <T>(list: T[], at: number, remove: number, ...items: T[]) => {
    spliced.add(list);
    list.splice(at, remove, ...items);
  };
  for (const operation of operations) {
    if (operation.op === 'project') {
      if (operation.path.length === 0) throw new AddressedFitError('an empty project path');
      setIn(project, operation.path, operation.remove ? undefined : operation.value);
      continue;
    }
    const spaces = look(project.namespaces);
    const name = 'key' in operation ? operation.key.ns : operation.ns;
    const spaceAt = spaces.findIndex((space) => space.name === name);
    if (operation.op === 'ns-add') {
      if (spaceAt >= 0) throw new AddressedFitError(`namespace ${name} is already there`);
      const index = sortedIndex(spaces, (space) => space.name < name);
      splice(project.namespaces, index, 0, { name, elements: [], assets: [] });
      continue;
    }
    if (spaceAt < 0) throw new AddressedFitError(`no namespace ${name}`);
    if (operation.op === 'ns-remove') {
      splice(project.namespaces, spaceAt, 1);
      continue;
    }
    const space = project.namespaces[spaceAt] as Project['namespaces'][number];
    if (operation.op === 'asset-add' || operation.op === 'asset-remove') {
      const assets = look(space.assets);
      const at = assets.findIndex((asset) => asset.path === operation.path);
      if (operation.op === 'asset-remove') {
        if (at < 0) throw new AddressedFitError(`no asset ${name}:${operation.path}`);
        splice(space.assets, at, 1);
      } else {
        if (at >= 0)
          throw new AddressedFitError(`asset ${name}:${operation.path} is already there`);
        const index = sortedIndex(assets, (asset) => asset.path < operation.path);
        splice(space.assets, index, 0, operation.value);
      }
      continue;
    }
    const { key } = operation;
    const elements = look(space.elements);
    const at = elements.findIndex((element) => element.id === key.id && element.kind === key.kind);
    if (operation.op === 'el-add') {
      if (at >= 0) throw new AddressedFitError(`element ${key.id} (${key.kind}) is already there`);
      const index = sortedIndex(elements, (element) => compareElements(element, key) < 0);
      splice(space.elements, index, 0, operation.value);
      continue;
    }
    if (at < 0) throw new AddressedFitError(`no element ${key.id} (${key.kind})`);
    if (operation.op === 'el-remove') {
      splice(space.elements, at, 1);
    } else if (operation.path.length === 0) {
      if (operation.remove || !isObject(operation.value)) {
        throw new AddressedFitError(`element ${key.id} cannot be emptied`);
      }
      space.elements[at] = operation.value as unknown as Element;
    } else {
      setIn(space.elements[at], operation.path, operation.remove ? undefined : operation.value);
    }
  }
}

/**
 * This copy's JSON patches for addressed operations, for `CommandStack.applyRemote`.
 *
 * @param state - This copy's current state.
 * @param operations - The operations.
 * @throws {@link AddressedFitError} When one does not fit this copy.
 */
export function patchesFor(
  state: Project,
  operations: readonly AddressedOperation[],
): JsonPatchOperation[] {
  if (operations.length === 0) return [];
  const [, forward] = produceWithPatches(state, (draft) => {
    applyAddressed(draft, operations);
  });
  return immerPatchesToJsonPatch(forward);
}

/**
 * The state addressed operations make from `state`, sharing everything they did not touch.
 *
 * @throws {@link AddressedFitError} When one does not fit.
 */
export function applyTo(state: Project, operations: readonly AddressedOperation[]): Project {
  if (operations.length === 0) return state;
  return produce(state, (draft) => {
    applyAddressed(draft, operations);
  });
}

const escapeSegment = (segment: string) => segment.replace(/~/g, '~0').replace(/\//g, '~1');

/** The clash key of an element: `n/<ns>/e/<kind>/<id>`, each part escaped as a JSON pointer's. */
export function elementClashKey(key: ElementKey): string {
  return `n/${escapeSegment(key.ns)}/e/${escapeSegment(key.kind)}/${escapeSegment(key.id)}`;
}

/** The clash key of an asset: `n/<ns>/a/<path>`, the path as one escaped part. */
export function assetClashKey(ns: string, path: string): string {
  return `n/${escapeSegment(ns)}/a/${escapeSegment(path)}`;
}

/**
 * The clash keys of addressed operations (ADR 0162 D5 as planned): `p/<field>` (and
 * `p/settings/<key>`) for the project, `n/<ns>` for a namespace, the element's key for an
 * element added or removed, the element's key and its path cut at the first array index for a
 * value inside it, the asset's key for an asset. Two changes clash when a key of one equals a
 * key of the other or is a parent of it ({@link clash}).
 *
 * @param operations - The operations.
 * @returns The keys, each once, in first-seen order.
 */
export function clashKeys(operations: readonly AddressedOperation[]): string[] {
  const keys = new Set<string>();
  for (const operation of operations) {
    switch (operation.op) {
      case 'project': {
        const [field, setting] = operation.path;
        keys.add(
          field === 'settings' && setting !== undefined
            ? `p/settings/${escapeSegment(setting)}`
            : `p/${escapeSegment(field ?? '')}`,
        );
        break;
      }
      case 'ns-add':
      case 'ns-remove':
        keys.add(`n/${escapeSegment(operation.ns)}`);
        break;
      case 'asset-add':
      case 'asset-remove':
        keys.add(assetClashKey(operation.ns, operation.path));
        break;
      case 'el-add':
      case 'el-remove':
        keys.add(elementClashKey(operation.key));
        break;
      default: {
        const cut: string[] = [];
        for (const segment of operation.path) {
          if (INDEX.test(segment)) break;
          cut.push(escapeSegment(segment));
        }
        const base = elementClashKey(operation.key);
        keys.add(cut.length === 0 ? base : `${base}/${cut.join('/')}`);
      }
    }
  }
  return [...keys];
}

/** Every proper parent of a key (`a/b/c` gives `a` and `a/b`). */
function parents(key: string): string[] {
  const found: string[] = [];
  let at = key.indexOf('/');
  while (at >= 0) {
    found.push(key.slice(0, at));
    at = key.indexOf('/', at + 1);
  }
  return found;
}

/**
 * A test of other key lists against one list of clash keys, made once for many tests (the
 * host's log, a copy's undo steps).
 */
export function clashesWith(keys: readonly string[]): (other: readonly string[]) => boolean {
  const own = new Set(keys);
  const ownParents = new Set<string>();
  for (const key of keys) for (const parent of parents(key)) ownParents.add(parent);
  return (other) => {
    if (own.size === 0) return false;
    for (const key of other) {
      if (own.has(key) || ownParents.has(key)) return true;
      for (const parent of parents(key)) if (own.has(parent)) return true;
    }
    return false;
  };
}

/**
 * Whether two lists of clash keys clash: a key in both, or a key of one that is a parent of a
 * key of the other.
 */
export function clash(a: readonly string[], b: readonly string[]): boolean {
  return clashesWith(b)(a);
}
