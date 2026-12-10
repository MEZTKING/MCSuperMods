/**
 * The plans of going back to a point and of bringing back one thing (ADR 0153 D6), as pure
 * code: the project commands that make the project in memory equal the point's, and the asset
 * writes and removals the host turns into ADR 0045's asset effects.
 *
 * Elements are addressed by id and kind (ADR 0156), never by id alone, so a block state and an
 * item definition with one id are two elements. The commands here locate elements that way
 * themselves rather than through core's id-only element commands.
 *
 * @packageDocumentation
 */

import type { Element, Json, JsonObject, Project } from '@msm/plugin-api';
import type { Draft } from 'immer';
import type { CommandEffect, ProjectCommand } from '../commands/command-stack';
import { commands, ElementNotFoundError } from '../commands/commands';
import { createMemoryFileSystem } from '../fs/memory-file-system';
import { mediaTypeForPath } from '../io/layout';
import { type LoadResult, loadProject } from '../io/load';
import { elementDocument } from '../io/save';
import { parseResourceLocation } from '../model/resource-location';
import type { ElementKindRegistry } from '../registry/element-kind-registry';
import { stableStringify } from '../serialise/stable-json';
import type { ChangedValue } from './diff';
import type { PointFile } from './manifest';
import { assetOfPath, inPoint } from './paths';

/**
 * One side of a restore: a project in memory and the hashes of its files. For the present,
 * the point made of it just before (ADR 0153 D6: the present is a point first); for the point,
 * its project loaded from its files ({@link projectOfPointFiles}) and its manifest's `files`.
 */
export interface RestoreSide {
  /** The project. Its asset records are read for the present side only. */
  project: Project;
  /** Every file's hash, by project-relative path (a point's `files`). */
  files: Readonly<Record<string, PointFile>>;
}

/** An element a plan names, by id and kind. */
export interface PlannedElement {
  /** The element's id. */
  id: string;
  /** The element's kind. */
  kind: string;
}

/** An asset file the host writes from the point's blob. */
export interface AssetWrite {
  /** The project-relative path, `assets/<ns>/<path>`. */
  path: string;
  /** The namespace. */
  namespace: string;
  /** The path inside the namespace's asset root. */
  assetPath: string;
  /** The media type the record gets. */
  mediaType: string;
  /** The point's hash of the bytes to write; the host checks the blob against it first. */
  sha256: string;
  /** The size of the bytes to write. */
  size: number;
  /** The present file it replaces, or `undefined` when the file is new. */
  replaces: PointFile | undefined;
}

/** An asset file the host removes (into `.msm/trash/`, ADR 0045). */
export interface AssetRemoval {
  /** The project-relative path, `assets/<ns>/<path>`. */
  path: string;
  /** The namespace. */
  namespace: string;
  /** The path inside the namespace's asset root. */
  assetPath: string;
  /** The present file's hash, when known. */
  sha256: string | undefined;
}

/** What going back or bringing back does. */
export interface RestorePlan {
  /**
   * The project commands, in order. Run them as one undo step with {@link planCommand}, which
   * also carries the asset effects.
   */
  commands: ProjectCommand[];
  /** Asset files to write from the point's blobs. */
  assetWrites: AssetWrite[];
  /** Asset files to remove. */
  assetRemovals: AssetRemoval[];
  /** Elements added, removed and changed by the plan. */
  elements: { added: PlannedElement[]; removed: PlannedElement[]; changed: PlannedElement[] };
  /** The targets, when the plan changes them (ADR 0153 D6: said first in words). */
  targets?: ChangedValue<string[]>;
  /** Whether the plan changes nothing. */
  empty: boolean;
}

/** Thrown by {@link bringBackPlan} when the point does not hold the thing asked for. */
export class NotInPointError extends Error {
  /**
   * @param what - The thing, in words.
   */
  constructor(what: string) {
    super(`The point does not hold ${what}.`);
    this.name = 'NotInPointError';
  }
}

/**
 * Thrown by {@link bringBackPlan} when the element brought back would clash with an element of
 * another kind the project holds now.
 */
export class BringBackClashError extends Error {
  /** The element in the project now that it clashes with. */
  readonly clashesWith: PlannedElement;

  /**
   * @param element - The element brought back.
   * @param clashesWith - The present element it clashes with.
   */
  constructor(element: PlannedElement, clashesWith: PlannedElement) {
    super(
      `${element.id} (${element.kind}) cannot come back: ${clashesWith.id} (${clashesWith.kind}) has its name now.`,
    );
    this.name = 'BringBackClashError';
    this.clashesWith = clashesWith;
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Elements are kept sorted by id, then by kind (ADR 0156 D4; by id alone when ids are unique). */
function compareElements(a: PlannedElement, b: PlannedElement): number {
  return compare(a.id, b.id) || compare(a.kind, b.kind);
}

function keyOf(element: PlannedElement): string {
  return `${element.kind} ${element.id}`;
}

function documentOf(element: Element): string {
  return stableStringify(elementDocument(element));
}

function sameJson(a: Json, b: Json): boolean {
  return stableStringify(a) === stableStringify(b);
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * The commands of history: each locates an element by id and kind. Undo and Redo are the
 * command stack's, as for any command.
 */
export const historyCommands = {
  /**
   * Puts an element in the project as it is given, `meta` included: replaces the element of
   * the same id and kind, or inserts it at its sorted place.
   *
   * @throws Error On execute, if the namespace of its id does not exist.
   */
  putElement(element: Element): ProjectCommand {
    const { namespace: name } = parseResourceLocation(element.id);
    const copy = structuredClone(element);
    return {
      id: 'history.put-element',
      label: `Bring back ${element.id}`,
      apply(draft) {
        const namespace = draft.namespaces.find((candidate) => candidate.name === name);
        if (namespace === undefined) throw new Error(`Namespace "${name}" does not exist.`);
        const index = namespace.elements.findIndex(
          (existing) => existing.id === copy.id && existing.kind === copy.kind,
        );
        const fresh = structuredClone(copy) as Draft<Element>;
        if (index >= 0) {
          namespace.elements[index] = fresh;
          return;
        }
        let position = 0;
        while (
          position < namespace.elements.length &&
          compareElements(namespace.elements[position] as PlannedElement, copy) < 0
        ) {
          position++;
        }
        namespace.elements.splice(position, 0, fresh);
      },
    };
  },

  /**
   * Removes the element of this id and kind.
   *
   * @throws {@link ElementNotFoundError} On execute, if there is none.
   */
  removeElement(element: PlannedElement): ProjectCommand {
    const { id, kind } = element;
    const { namespace: name } = parseResourceLocation(id);
    return {
      id: 'history.remove-element',
      label: `Remove ${id}`,
      apply(draft) {
        const namespace = draft.namespaces.find((candidate) => candidate.name === name);
        const index =
          namespace?.elements.findIndex(
            (existing) => existing.id === id && existing.kind === kind,
          ) ?? -1;
        if (namespace === undefined || index < 0) throw new ElementNotFoundError(id);
        namespace.elements.splice(index, 1);
      },
    };
  },

  /** Replaces every project setting (a setting the point lacks is removed). */
  setSettings(settings: JsonObject): ProjectCommand {
    const copy = structuredClone(settings);
    return {
      id: 'history.set-settings',
      label: 'Change settings',
      apply(draft) {
        draft.settings = structuredClone(copy);
      },
    };
  },

  /** Replaces the plugins the project requires. */
  setPlugins(plugins: readonly string[]): ProjectCommand {
    const copy = [...plugins];
    return {
      id: 'history.set-plugins',
      label: 'Change plugins',
      apply(draft) {
        draft.plugins = [...copy];
      },
    };
  },

  /** Replaces the targets, also with a list core's `setTargets` would refuse (a point's own). */
  setTargets(targets: readonly string[]): ProjectCommand {
    const copy = [...targets];
    return {
      id: 'history.set-targets',
      label: `Change target to ${copy.join(', ')}`,
      apply(draft) {
        draft.targets = [...copy];
      },
    };
  },
};

function elementsOf(project: Project): Map<string, Element> {
  const elements = new Map<string, Element>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) elements.set(keyOf(element), element);
  }
  return elements;
}

function assetRecordsOf(project: Project): Map<string, { namespace: string; assetPath: string }> {
  const records = new Map<string, { namespace: string; assetPath: string }>();
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      records.set(`assets/${namespace.name}/${asset.path}`, {
        namespace: namespace.name,
        assetPath: asset.path,
      });
    }
  }
  return records;
}

function emptyPlan(): RestorePlan {
  return {
    commands: [],
    assetWrites: [],
    assetRemovals: [],
    elements: { added: [], removed: [], changed: [] },
    empty: true,
  };
}

function finish(plan: RestorePlan): RestorePlan {
  plan.empty =
    plan.commands.length === 0 && plan.assetWrites.length === 0 && plan.assetRemovals.length === 0;
  return plan;
}

/**
 * The plan that makes `present` equal `point` (ADR 0153 D6): namespaces added, elements removed,
 * put back and changed (whole, `meta` included), asset records added and removed, namespaces
 * removed, then settings, plugins, targets and the name. Asset files differing from the point's
 * are written from its blobs; files the point lacks are removed.
 *
 * @param present - The project now and the hashes of its files.
 * @param point - The point's project and its manifest's files.
 * @returns The plan; `empty` when the present already equals the point.
 * @throws Error If a path in either side's files is not one a point holds.
 */
export function restorePlan(present: RestoreSide, point: RestoreSide): RestorePlan {
  for (const side of [present, point]) {
    for (const path of Object.keys(side.files)) {
      if (!inPoint(path)) throw new Error(`Not a path a point holds: ${JSON.stringify(path)}.`);
    }
  }
  const plan = emptyPlan();
  const now = present.project;
  const then = point.project;

  const namesNow = new Set(now.namespaces.map((namespace) => namespace.name));
  const namesThen = new Set(then.namespaces.map((namespace) => namespace.name));
  // Asset files name namespaces too; one the point's project lacks is added.
  for (const path of Object.keys(point.files)) {
    const asset = assetOfPath(path);
    if (asset !== undefined) namesThen.add(asset.namespace);
  }
  for (const name of [...namesThen].sort(compare)) {
    if (!namesNow.has(name)) plan.commands.push(commands.addNamespace(name));
  }

  const elementsNow = elementsOf(now);
  const elementsThen = elementsOf(then);
  const removed: PlannedElement[] = [];
  for (const [key, element] of elementsNow) {
    if (!elementsThen.has(key)) removed.push({ id: element.id, kind: element.kind });
  }
  removed.sort(compareElements);
  for (const element of removed) plan.commands.push(historyCommands.removeElement(element));
  plan.elements.removed = removed;

  const put: Element[] = [];
  for (const [key, element] of elementsThen) {
    const existing = elementsNow.get(key);
    if (existing === undefined) {
      plan.elements.added.push({ id: element.id, kind: element.kind });
      put.push(element);
    } else if (documentOf(existing) !== documentOf(element)) {
      plan.elements.changed.push({ id: element.id, kind: element.kind });
      put.push(element);
    }
  }
  plan.elements.added.sort(compareElements);
  plan.elements.changed.sort(compareElements);
  put.sort(compareElements);
  for (const element of put) plan.commands.push(historyCommands.putElement(element));

  const recordsNow = assetRecordsOf(now);
  const assetsThen = new Map<string, { namespace: string; assetPath: string }>();
  for (const path of Object.keys(point.files)) {
    const asset = assetOfPath(path);
    if (asset !== undefined) assetsThen.set(path, asset);
  }
  const assetPathsNow = new Set<string>(recordsNow.keys());
  for (const path of Object.keys(present.files)) {
    if (assetOfPath(path) !== undefined) assetPathsNow.add(path);
  }
  for (const path of [...assetPathsNow].sort(compare)) {
    if (assetsThen.has(path)) continue;
    const asset = recordsNow.get(path) ?? assetOfPath(path);
    if (asset === undefined) continue;
    plan.assetRemovals.push({
      path,
      namespace: asset.namespace,
      assetPath: asset.assetPath,
      sha256: present.files[path]?.sha256,
    });
    if (recordsNow.has(path))
      plan.commands.push(commands.removeAsset(asset.namespace, asset.assetPath));
  }
  for (const path of [...assetsThen.keys()].sort(compare)) {
    const asset = assetsThen.get(path) as { namespace: string; assetPath: string };
    const file = point.files[path] as PointFile;
    const current = present.files[path];
    if (current === undefined || current.sha256 !== file.sha256) {
      plan.assetWrites.push({
        path,
        namespace: asset.namespace,
        assetPath: asset.assetPath,
        mediaType: mediaTypeForPath(asset.assetPath),
        sha256: file.sha256,
        size: file.size,
        replaces: current === undefined ? undefined : { ...current },
      });
    }
    if (!recordsNow.has(path)) {
      plan.commands.push(
        commands.addAsset(asset.namespace, {
          path: asset.assetPath,
          mediaType: mediaTypeForPath(asset.assetPath),
        }),
      );
    }
  }

  for (const name of [...namesNow].sort(compare)) {
    if (!namesThen.has(name)) plan.commands.push(commands.removeNamespace(name));
  }

  if (!sameJson(now.settings as JsonObject, then.settings as JsonObject)) {
    plan.commands.push(historyCommands.setSettings(then.settings as JsonObject));
  }
  if (!sameList(now.plugins, then.plugins)) {
    plan.commands.push(historyCommands.setPlugins(then.plugins));
  }
  if (!sameList(now.targets, then.targets)) {
    plan.commands.push(historyCommands.setTargets(then.targets));
    plan.targets = { from: [...now.targets], to: [...then.targets] };
  }
  if (now.name !== then.name) plan.commands.push(commands.renameProject(then.name));
  return finish(plan);
}

/** One thing to bring back from a point. */
export type BringBackThing =
  | { type: 'element'; id: string; kind: string }
  | { type: 'asset'; path: string };

/** Options for {@link bringBackPlan}. */
export interface BringBackOptions {
  /**
   * Whether two elements of one id clash. By default every pair does (today's rule: an id is
   * unique across the project); a host on ADR 0156 passes its id-space check here.
   */
  clashes?: (present: PlannedElement, broughtBack: PlannedElement) => boolean;
}

/**
 * The plan that brings one element or one asset back from a point (ADR 0153 D6): added if it
 * is gone, set to the point's content if it is there. Its namespace is added when the project
 * lacks it.
 *
 * @param present - The project now and the hashes of its files.
 * @param point - The point's project and its manifest's files.
 * @param thing - The element (by id and kind) or the asset (by project-relative path).
 * @param options - The clash rule.
 * @returns The plan; `empty` when the thing is already as it was.
 * @throws {@link NotInPointError} If the point does not hold the thing.
 * @throws {@link BringBackClashError} If an element of another kind holds its id now and clashes.
 */
export function bringBackPlan(
  present: RestoreSide,
  point: RestoreSide,
  thing: BringBackThing,
  options: BringBackOptions = {},
): RestorePlan {
  const plan = emptyPlan();
  const namesNow = new Set(present.project.namespaces.map((namespace) => namespace.name));

  if (thing.type === 'element') {
    const wanted: PlannedElement = { id: thing.id, kind: thing.kind };
    const element = elementsOf(point.project).get(keyOf(wanted));
    if (element === undefined) throw new NotInPointError(`${thing.id} (${thing.kind})`);
    const clashes = options.clashes ?? (() => true);
    for (const existing of elementsOf(present.project).values()) {
      if (existing.id !== thing.id || existing.kind === thing.kind) continue;
      const other = { id: existing.id, kind: existing.kind };
      if (clashes(other, wanted)) throw new BringBackClashError(wanted, other);
    }
    const current = elementsOf(present.project).get(keyOf(wanted));
    if (current !== undefined && documentOf(current) === documentOf(element)) return plan;
    const { namespace } = parseResourceLocation(thing.id);
    if (!namesNow.has(namespace)) plan.commands.push(commands.addNamespace(namespace));
    plan.commands.push(historyCommands.putElement(element));
    (current === undefined ? plan.elements.added : plan.elements.changed).push(wanted);
    return finish(plan);
  }

  const asset = assetOfPath(thing.path);
  const file = point.files[thing.path];
  if (asset === undefined || file === undefined) throw new NotInPointError(thing.path);
  const current = present.files[thing.path];
  if (!namesNow.has(asset.namespace)) plan.commands.push(commands.addNamespace(asset.namespace));
  if (current === undefined || current.sha256 !== file.sha256) {
    plan.assetWrites.push({
      path: thing.path,
      namespace: asset.namespace,
      assetPath: asset.assetPath,
      mediaType: mediaTypeForPath(asset.assetPath),
      sha256: file.sha256,
      size: file.size,
      replaces: current === undefined ? undefined : { ...current },
    });
  }
  if (!assetRecordsOf(present.project).has(thing.path)) {
    plan.commands.push(
      commands.addAsset(asset.namespace, {
        path: asset.assetPath,
        mediaType: mediaTypeForPath(asset.assetPath),
      }),
    );
  }
  return finish(plan);
}

/**
 * A plan as one undoable command (ADR 0153 D6: one undo step), carrying the asset effects the
 * host made of its writes and removals (ADR 0045).
 *
 * @param plan - The plan.
 * @param label - The undo label, for example "Go back to Before the new mob".
 * @param effects - The asset effects, in the order the host performs them.
 */
export function planCommand(
  plan: RestorePlan,
  label: string,
  effects: readonly CommandEffect[] = [],
): ProjectCommand {
  const parts = [...plan.commands];
  return {
    id: 'history.restore',
    label,
    apply(draft) {
      for (const part of parts) part.apply(draft);
    },
    ...(effects.length === 0 ? {} : { effects: [...effects] }),
  };
}

/**
 * A point's project loaded in memory from its files (core's own loader over a memory file
 * system, ADR 0153 D7): never written to disk. Asset bytes are optional; without them the
 * project has no asset records, which {@link restorePlan} reads from the point's `files`.
 *
 * @param files - The point's files by project-relative path (at least `msm.project.json`).
 * @param registry - The kind registry.
 */
export async function projectOfPointFiles(
  files: ReadonlyMap<string, Uint8Array> | Readonly<Record<string, Uint8Array>>,
  registry: ElementKindRegistry,
): Promise<LoadResult> {
  const entries = files instanceof Map ? [...files.entries()] : Object.entries(files);
  const initial: Record<string, Uint8Array> = {};
  for (const [path, bytes] of entries) {
    if (!inPoint(path)) throw new Error(`Not a path a point holds: ${JSON.stringify(path)}.`);
    initial[path] = bytes;
  }
  return loadProject(createMemoryFileSystem(initial), registry);
}
