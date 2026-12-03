/**
 * Reading the open project for a plugin (ADR 0137 D4 `project:read` and `assets:read`, B842):
 * the project in short, its elements as ids and pages of at most 100 (spike B840 S5: the whole
 * project in one message blocks the window, pages of 100 cost 0.7 ms and drop no frame), whole
 * elements by id at most 100 at once and at most 256 KB, problems and asset names in pages,
 * and one asset's bytes.
 *
 * The permission was checked before a call reaches this file (`sandbox/host.ts`); here only the
 * arguments and the sizes are.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  type AssetSummary,
  type Element,
  type ElementSummary,
  isProjectRelativePath,
  type Page,
  type Problem,
  type Project,
  type ProjectInfo,
} from '@msm/plugin-api';
import { estimateBytes, HostCallError } from '../sandbox/host';

/** Where the project comes from: the session (`sessionProjectSource`) or a test. */
export interface ProjectSource {
  /** The open project, or `null`. */
  project(): Project | null;
  /** Its problems now. */
  problems(): readonly Problem[];
  /** One asset's bytes; rejects when it cannot be read. */
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
}

/** The largest asset a plugin may read in one call (bytes answers carry their own limit). */
export const ASSET_READ_MAX_BYTES = 16 * 1024 * 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function badRequest(message: string): HostCallError {
  return new HostCallError('plugin.bad-request', message);
}

/** The page size asked for: 1 to 100, 100 when absent. */
export function pageLimit(query: Record<string, unknown>): number {
  const limit = query.limit;
  if (limit === undefined) return APP_PLUGIN_LIMITS.projectPageSize;
  if (
    typeof limit !== 'number' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > APP_PLUGIN_LIMITS.projectPageSize
  ) {
    throw badRequest(`A page holds 1 to ${APP_PLUGIN_LIMITS.projectPageSize} items.`);
  }
  return limit;
}

function queryOf(args: unknown[]): Record<string, unknown> {
  const query = args[0] ?? {};
  if (!isRecord(query)) throw badRequest('The query must be an object.');
  return query;
}

function stringList(value: unknown, what: string, max: number): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > max || !value.every((v) => typeof v === 'string')) {
    throw badRequest(`${what} must be a list of at most ${max} strings.`);
  }
  return value as string[];
}

/**
 * One page of `items` (already in a stable order, each with a unique `key`): those after the
 * `after` key, `limit` of them; `next` is the last key of a page that is not the last.
 */
export function pageOf<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  after: unknown,
  limit: number,
): Page<T> {
  if (after !== undefined && after !== null && typeof after !== 'string') {
    throw badRequest('after must be the next of the page before.');
  }
  let start = 0;
  if (typeof after === 'string') {
    // Keys are sorted: the first key past `after`, so a page holds even when items come and go.
    start = items.findIndex((item) => keyOf(item) > after);
    if (start === -1) start = items.length;
  }
  const page = items.slice(start, start + limit);
  const last = page[page.length - 1];
  const next = start + limit < items.length && last !== undefined ? keyOf(last) : null;
  return { items: [...page], next, total: items.length };
}

/** Every element of the project, sorted by id. */
function elementsOf(project: Project): Element[] {
  return project.namespaces
    .flatMap((namespace) => namespace.elements)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Every asset of the project with its key `<namespace>/<path>`, sorted by key. */
function assetsOf(
  project: Project,
): { key: string; namespace: string; path: string; mediaType: string }[] {
  return project.namespaces
    .flatMap((namespace) =>
      namespace.assets.map((asset) => ({
        key: `${namespace.name}/${asset.path}`,
        namespace: namespace.name,
        path: asset.path,
        mediaType: asset.mediaType,
      })),
    )
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The answers of the `project.*` and `assets.*` calls over one {@link ProjectSource}. */
export function createProjectService(source: ProjectSource) {
  const open = (): Project => {
    const project = source.project();
    if (project === null) {
      throw new HostCallError('plugin.unavailable', 'No mod is open.');
    }
    return project;
  };

  return {
    info(): ProjectInfo {
      const project = open();
      return {
        name: project.name,
        namespaces: project.namespaces.map((namespace) => namespace.name).sort(),
        targets: [...project.targets],
        elementCount: project.namespaces.reduce((sum, ns) => sum + ns.elements.length, 0),
        assetCount: project.namespaces.reduce((sum, ns) => sum + ns.assets.length, 0),
      };
    },

    list(args: unknown[]): Page<ElementSummary> {
      const query = queryOf(args);
      const limit = pageLimit(query);
      const kinds = stringList(query.kinds, 'kinds', 256);
      const namespace = query.namespace;
      if (namespace !== undefined && typeof namespace !== 'string') {
        throw badRequest('namespace must be a string.');
      }
      const wanted = kinds === undefined ? undefined : new Set(kinds);
      const items = elementsOf(open())
        .filter((element) => wanted === undefined || wanted.has(element.kind))
        .filter((element) => namespace === undefined || element.id.startsWith(`${namespace}:`))
        .map((element) => ({ id: element.id, kind: element.kind }));
      return pageOf(items, (item) => item.id, query.after, limit);
    },

    get(args: unknown[]): Element[] {
      const ids = stringList(args[0], 'ids', APP_PLUGIN_LIMITS.projectPageSize);
      if (ids === undefined) throw badRequest('ids must be a list.');
      const wanted = new Set(ids);
      const found = elementsOf(open()).filter((element) => wanted.has(element.id));
      if (estimateBytes(found, APP_PLUGIN_LIMITS.messageBytes) > APP_PLUGIN_LIMITS.messageBytes) {
        throw new HostCallError(
          'plugin.too-large',
          `These elements are over ${APP_PLUGIN_LIMITS.messageBytes / 1024} KB together: ask for fewer at once.`,
        );
      }
      return structuredClone(found);
    },

    problems(args: unknown[]): Page<Problem> {
      open();
      const query = queryOf(args);
      const limit = pageLimit(query);
      const ids = stringList(query.elementIds, 'elementIds', APP_PLUGIN_LIMITS.projectPageSize);
      const wanted = ids === undefined ? undefined : new Set(ids);
      const list = source
        .problems()
        .filter(
          (problem) =>
            wanted === undefined ||
            (problem.elementId !== undefined && wanted.has(problem.elementId)),
        );
      // Problems have no id: their place in the list is the key, padded so keys sort.
      const keyed = list.map((problem, index) => ({
        key: String(index).padStart(8, '0'),
        problem,
      }));
      const page = pageOf(keyed, (item) => item.key, query.after, limit);
      return { ...page, items: page.items.map((item) => structuredClone(item.problem)) };
    },

    async assetsList(args: unknown[]): Promise<Page<AssetSummary>> {
      const query = queryOf(args);
      const limit = pageLimit(query);
      const namespace = query.namespace;
      if (namespace !== undefined && typeof namespace !== 'string') {
        throw badRequest('namespace must be a string.');
      }
      const all = assetsOf(open()).filter(
        (asset) => namespace === undefined || asset.namespace === namespace,
      );
      const page = pageOf(all, (asset) => asset.key, query.after, limit);
      // The size is the bytes' length: read once per page (at most 100 assets).
      const items = await Promise.all(
        page.items.map(async (asset) => {
          let size = 0;
          try {
            size = (await source.readAsset(asset.namespace, asset.path)).byteLength;
          } catch {
            size = 0;
          }
          return { namespace: asset.namespace, path: asset.path, mediaType: asset.mediaType, size };
        }),
      );
      return { ...page, items };
    },

    async assetsRead(args: unknown[]): Promise<Uint8Array | null> {
      const [namespace, path] = args;
      if (
        typeof namespace !== 'string' ||
        typeof path !== 'string' ||
        !isProjectRelativePath(path)
      ) {
        throw badRequest('An asset is read by its namespace and a relative path.');
      }
      const known = assetsOf(open()).some(
        (asset) => asset.namespace === namespace && asset.path === path,
      );
      if (!known) return null;
      const bytes = await source.readAsset(namespace, path);
      if (bytes.byteLength > ASSET_READ_MAX_BYTES) {
        throw new HostCallError(
          'plugin.too-large',
          `${namespace}/${path} is over ${ASSET_READ_MAX_BYTES / 1024 / 1024} MB.`,
        );
      }
      return bytes;
    },
  };
}

/** The part of the project session a {@link ProjectSource} reads. */
export interface SessionLike {
  readonly snapshot: { project: Project | null; problems: readonly Problem[] };
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
}

/** A {@link ProjectSource} over the project session. */
export function sessionProjectSource(session: SessionLike): ProjectSource {
  return {
    project: () => session.snapshot.project,
    problems: () => session.snapshot.problems,
    readAsset: (namespace, path) => session.readAsset(namespace, path),
  };
}
