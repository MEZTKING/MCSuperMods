/**
 * The difference of two points (ADR 0153 D3, D5, D7): elements added, removed, changed and
 * renamed, assets added, removed and changed, and the project's name, targets, namespaces,
 * plugins and settings, read from the manifests alone; and the label of a difference in words.
 *
 * Elements are keyed by their file, `content/<ns>/<kind-folder>/<path>.json`, so two elements
 * of different kinds with one id are two things (ADR 0156).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import type { ElementKindRegistry } from '../registry/element-kind-registry';
import { stableStringify } from '../serialise/stable-json';
import type { HistoryPoint, PointFile } from './manifest';
import { assetOfPath, elementOfPath, type PointAssetRef, type PointElementRef } from './paths';

/** What {@link diffPoints} reads of a point: its files and its project. */
export type PointSide = Pick<HistoryPoint, 'files' | 'project'>;

/** An element renamed: the same body under a new path. */
export interface RenamedElement {
  /** The element in the older point. */
  from: PointElementRef;
  /** The element in the newer point. */
  to: PointElementRef;
}

/** A value that changed from one point to the other. */
export interface ChangedValue<T> {
  /** The value in the first point. */
  from: T;
  /** The value in the second point. */
  to: T;
}

/** The difference of two points; every list is sorted by path or name. */
export interface HistoryDiff {
  /** Elements, keyed by file (id and kind). */
  elements: {
    added: PointElementRef[];
    removed: PointElementRef[];
    changed: PointElementRef[];
    renamed: RenamedElement[];
  };
  /** Pictures, sounds and other files under `assets/`. */
  assets: {
    added: PointAssetRef[];
    removed: PointAssetRef[];
    changed: PointAssetRef[];
  };
  /** The project's name, when it changed. */
  name?: ChangedValue<string>;
  /** The project's targets, when they changed. */
  targets?: ChangedValue<string[]>;
  /** The plugins the project requires, when they changed. */
  plugins?: ChangedValue<string[]>;
  /** Namespaces added and removed. */
  namespaces: { added: string[]; removed: string[] };
  /** Setting keys added, removed and changed. */
  settings: { added: string[]; removed: string[]; changed: string[] };
  /** Whether nothing differs. */
  empty: boolean;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function bodyOf(file: PointFile): string {
  return file.bodySha256 ?? file.sha256;
}

/**
 * The difference from point `a` to point `b`.
 *
 * An element is renamed when one removed and one added element have the same kind-folder and
 * the same body ({@link PointFile.bodySha256}, else the whole file's hash); each pairs once, in
 * path order. Files that are neither elements nor assets (only `msm.project.json`) are read
 * through the points' `project` instead.
 *
 * @param a - The older point (or either side of a comparison).
 * @param b - The newer point.
 * @param registry - The kind registry, for kinds and kind-folders.
 */
export function diffPoints(a: PointSide, b: PointSide, registry: ElementKindRegistry): HistoryDiff {
  const elementsA = new Map<string, PointElementRef>();
  const elementsB = new Map<string, PointElementRef>();
  const assetsA = new Map<string, PointAssetRef>();
  const assetsB = new Map<string, PointAssetRef>();
  for (const [files, elements, assets] of [
    [a.files, elementsA, assetsA],
    [b.files, elementsB, assetsB],
  ] as const) {
    for (const path of Object.keys(files)) {
      const element = elementOfPath(path, registry);
      if (element !== undefined) {
        elements.set(path, element);
        continue;
      }
      const asset = assetOfPath(path);
      if (asset !== undefined) assets.set(path, asset);
    }
  }

  const removedElements: PointElementRef[] = [];
  const addedElements: PointElementRef[] = [];
  const changedElements: PointElementRef[] = [];
  for (const [path, element] of elementsA) {
    const other = b.files[path];
    if (other === undefined) removedElements.push(element);
    else if (other.sha256 !== (a.files[path] as PointFile).sha256) changedElements.push(element);
  }
  for (const [path, element] of elementsB) {
    if (a.files[path] === undefined) addedElements.push(element);
  }
  const byPath = (x: { path: string }, y: { path: string }): number => compare(x.path, y.path);
  removedElements.sort(byPath);
  addedElements.sort(byPath);
  changedElements.sort(byPath);

  const renamed: RenamedElement[] = [];
  const paired = new Set<string>();
  const stillRemoved: PointElementRef[] = [];
  for (const from of removedElements) {
    const body = bodyOf(a.files[from.path] as PointFile);
    const to = addedElements.find(
      (candidate) =>
        !paired.has(candidate.path) &&
        candidate.folder === from.folder &&
        bodyOf(b.files[candidate.path] as PointFile) === body,
    );
    if (to === undefined) {
      stillRemoved.push(from);
    } else {
      paired.add(to.path);
      renamed.push({ from, to });
    }
  }

  const assets = {
    added: [] as PointAssetRef[],
    removed: [] as PointAssetRef[],
    changed: [] as PointAssetRef[],
  };
  for (const [path, asset] of assetsA) {
    const other = b.files[path];
    if (other === undefined) assets.removed.push(asset);
    else if (other.sha256 !== (a.files[path] as PointFile).sha256) assets.changed.push(asset);
  }
  for (const [path, asset] of assetsB) {
    if (a.files[path] === undefined) assets.added.push(asset);
  }
  assets.added.sort(byPath);
  assets.removed.sort(byPath);
  assets.changed.sort(byPath);

  const namespacesA = new Set(a.project.namespaces);
  const namespacesB = new Set(b.project.namespaces);
  const namespaces = {
    added: [...namespacesB].filter((name) => !namespacesA.has(name)).sort(compare),
    removed: [...namespacesA].filter((name) => !namespacesB.has(name)).sort(compare),
  };

  const settings = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
  const settingsA = a.project.settings;
  const settingsB = b.project.settings;
  for (const key of Object.keys(settingsA)) {
    if (!Object.hasOwn(settingsB, key)) settings.removed.push(key);
    else if (stableStringify(settingsA[key] as Json) !== stableStringify(settingsB[key] as Json)) {
      settings.changed.push(key);
    }
  }
  for (const key of Object.keys(settingsB)) {
    if (!Object.hasOwn(settingsA, key)) settings.added.push(key);
  }
  settings.added.sort(compare);
  settings.removed.sort(compare);
  settings.changed.sort(compare);

  const diff: HistoryDiff = {
    elements: {
      added: addedElements.filter((element) => !paired.has(element.path)),
      removed: stillRemoved,
      changed: changedElements,
      renamed,
    },
    assets,
    namespaces,
    settings,
    empty: false,
  };
  if (a.project.name !== b.project.name) {
    diff.name = { from: a.project.name, to: b.project.name };
  }
  if (!sameList(a.project.targets, b.project.targets)) {
    diff.targets = { from: [...a.project.targets], to: [...b.project.targets] };
  }
  if (!sameList(a.project.plugins, b.project.plugins)) {
    diff.plugins = { from: [...a.project.plugins], to: [...b.project.plugins] };
  }
  diff.empty =
    diff.elements.added.length === 0 &&
    diff.elements.removed.length === 0 &&
    diff.elements.changed.length === 0 &&
    diff.elements.renamed.length === 0 &&
    assets.added.length === 0 &&
    assets.removed.length === 0 &&
    assets.changed.length === 0 &&
    namespaces.added.length === 0 &&
    namespaces.removed.length === 0 &&
    settings.added.length === 0 &&
    settings.removed.length === 0 &&
    settings.changed.length === 0 &&
    diff.name === undefined &&
    diff.targets === undefined &&
    diff.plugins === undefined;
  return diff;
}

/**
 * A plain name from the last part of an id or a file name: `ruby_block` becomes "Ruby block".
 *
 * @param last - The last path segment, without an extension.
 */
function words(last: string): string {
  const spaced = last.replace(/[_-]+/g, ' ').trim();
  if (spaced === '') return last;
  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
}

/**
 * The default name of an element in a label: the last part of its id in words.
 *
 * @param element - The element.
 */
export function defaultElementName(element: Pick<PointElementRef, 'id'>): string {
  const path = element.id.slice(element.id.indexOf(':') + 1);
  return words(path.slice(path.lastIndexOf('/') + 1));
}

/**
 * The default name of an asset in a label: its file name in words and what it is
 * ("Ruby picture", "Hit sound", "Model file").
 *
 * @param asset - The asset.
 */
export function defaultAssetName(asset: Pick<PointAssetRef, 'assetPath'>): string {
  const file = asset.assetPath.slice(asset.assetPath.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  const stem = dot > 0 ? file.slice(0, dot) : file;
  const extension = dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
  const what = extension === 'png' ? 'picture' : extension === 'ogg' ? 'sound' : 'file';
  return `${words(stem)} ${what}`;
}

/** Options for {@link labelOf}. */
export interface LabelOptions {
  /** The name of an element in words; by default the last part of its id. */
  elementName?: (element: PointElementRef) => string;
  /** The name of an asset in words; by default its file name and what it is. */
  assetName?: (asset: PointAssetRef) => string;
  /** How many changes are named before "and N more" (default 3). */
  max?: number;
}

/**
 * The label of a difference in words (ADR 0153 D3): names, not ids, at most three, then
 * "and 5 more". For example "Ruby block changed, Ruby sword added". An empty difference is
 * "No changes".
 *
 * @param diff - The difference.
 * @param options - How things are named and how many are named.
 */
export function labelOf(diff: HistoryDiff, options: LabelOptions = {}): string {
  const elementName = options.elementName ?? defaultElementName;
  const assetName = options.assetName ?? defaultAssetName;
  const max = Math.max(1, options.max ?? 3);
  const parts: string[] = [];
  for (const element of diff.elements.changed) parts.push(`${elementName(element)} changed`);
  for (const element of diff.elements.added) parts.push(`${elementName(element)} added`);
  for (const element of diff.elements.removed) parts.push(`${elementName(element)} removed`);
  for (const { from, to } of diff.elements.renamed) {
    parts.push(`${elementName(from)} renamed to ${elementName(to)}`);
  }
  for (const asset of diff.assets.changed) parts.push(`${assetName(asset)} changed`);
  for (const asset of diff.assets.added) parts.push(`${assetName(asset)} added`);
  for (const asset of diff.assets.removed) parts.push(`${assetName(asset)} removed`);
  if (diff.name !== undefined) parts.push(`Mod renamed to ${diff.name.to}`);
  if (diff.targets !== undefined) parts.push('Minecraft version changed');
  if (
    diff.settings.added.length + diff.settings.removed.length + diff.settings.changed.length >
    0
  ) {
    parts.push('Settings changed');
  }
  if (diff.plugins !== undefined) parts.push('Plugins changed');
  if (parts.length === 0) {
    if (diff.namespaces.added.length + diff.namespaces.removed.length > 0) {
      return 'Namespaces changed';
    }
    return 'No changes';
  }
  if (parts.length <= max) return parts.join(', ');
  return `${parts.slice(0, max).join(', ')} and ${parts.length - max} more`;
}
