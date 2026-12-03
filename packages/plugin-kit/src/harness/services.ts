/**
 * The test host's services: what answers a plugin's calls once the host's checks let them
 * through, over a fake project, stores in memory, and network, file and clipboard stand-ins
 * the test gives. The argument checks and the refusals are the app's (`app/src/renderer/src/
 * plugins/host-services/`), so a plugin sees in a test what it would see in the app. Nothing
 * here reaches the disk, the network or the real clipboard.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_LIMITS,
  type AssetSummary,
  type Element,
  type ElementSummary,
  type HostCallName,
  type ImportedFile,
  isProjectRelativePath,
  type Json,
  type Page,
  type PickFileOptions,
  type PluginCallErrorCode,
  type PluginFetchRequest,
  type PluginFetchResponse,
  type Problem,
  type Project,
  type ProjectInfo,
  type SaveFileOptions,
  type StorageScope,
} from '@msm/plugin-api';
import { SERVICE_LIMITS } from '../rules.ts';
import { estimateBytes, isBytes, isPlainObject } from './values.ts';

/** A refusal a service throws; the host answers the plugin with it as it is. */
export class HostCallError extends Error {
  /** The code the plugin is answered with. */
  readonly code: PluginCallErrorCode;

  /**
   * @param code - The code.
   * @param message - Why, in a sentence.
   */
  constructor(code: PluginCallErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'HostCallError';
  }
}

const badRequest = (message: string): HostCallError =>
  new HostCallError('plugin.bad-request', message);

/** Values by key, one plugin's store in one scope. */
export type StoredValues = Record<string, Json>;

/** What the services answer from, given by the test. */
export interface ServiceSources {
  /** The plugin's id (its own store) and name (the dialogs' titles). */
  plugin: { id: string; name: string };
  /** The open project, or `null` when no mod is open. */
  project: () => Project | null;
  /** The project's problems. */
  problems: () => readonly Problem[];
  /** An asset's bytes by `<namespace>/<path>`. */
  assetBytes: (namespace: string, path: string) => Uint8Array | undefined;
  /** The plugin's app-wide store. */
  appStore: StoredValues;
  /** The plugin's store in the open project. */
  projectStore: StoredValues;
  /** Answers `fetch` (the broker's checks already passed); absent: the internet is not reachable. */
  network?: (request: PluginFetchRequest) => PluginFetchResponse | Promise<PluginFetchResponse>;
  /** Answers the file dialog; absent: the user cancels. */
  pickFile?: (options: PickFileOptions) => ImportedFile | null | Promise<ImportedFile | null>;
  /** Answers the save dialog; absent: the file is saved. */
  saveFile?: (options: SaveFileOptions) => boolean | Promise<boolean>;
  /** Takes copied text; absent: the clipboard cannot be reached. */
  copyText?: (text: string) => void;
}

const pageLimit = (query: Record<string, unknown>): number => {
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
};

const queryOf = (args: unknown[]): Record<string, unknown> => {
  const query = args[0] ?? {};
  if (!isPlainObject(query)) throw badRequest('The query must be an object.');
  return query;
};

const stringList = (value: unknown, what: string, max: number): string[] | undefined => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > max || !value.every((v) => typeof v === 'string')) {
    throw badRequest(`${what} must be a list of at most ${max} strings.`);
  }
  return value as string[];
};

/** One page of sorted, keyed items after the `after` key (the app's `pageOf`). */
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
    start = items.findIndex((item) => keyOf(item) > after);
    if (start === -1) start = items.length;
  }
  const page = items.slice(start, start + limit);
  const last = page[page.length - 1];
  const next = start + limit < items.length && last !== undefined ? keyOf(last) : null;
  return { items: [...page], next, total: items.length };
}

const byKey = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements).sort((a, b) => byKey(a.id, b.id));

const assetsOf = (project: Project) =>
  project.namespaces
    .flatMap((namespace) =>
      namespace.assets.map((asset) => ({
        key: `${namespace.name}/${asset.path}`,
        namespace: namespace.name,
        path: asset.path,
        mediaType: asset.mediaType,
      })),
    )
    .sort((a, b) => byKey(a.key, b.key));

const FETCH_METHODS: ReadonlySet<string> = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);

const FORBIDDEN_HEADERS: ReadonlySet<string> = new Set([
  'cookie',
  'cookie2',
  'authorization',
  'proxy-authorization',
  'host',
  'origin',
  'referer',
  'connection',
  'content-length',
  'transfer-encoding',
]);

const isJsonValue = (value: unknown, depth = 0): value is Json => {
  if (depth > 64) return false;
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object':
      if (Array.isArray(value)) return value.every((item) => isJsonValue(item, depth + 1));
      if (!isPlainObject(value)) return false;
      return Object.values(value).every((item) => isJsonValue(item, depth + 1));
    default:
      return false;
  }
};

const storedBytes = (values: StoredValues): number =>
  new TextEncoder().encode(JSON.stringify(values)).byteLength;

const extensionsOf = (value: unknown): string[] | undefined => {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > 20 ||
    !value.every((entry) => typeof entry === 'string' && /^[a-z0-9]{1,16}$/.test(entry))
  ) {
    throw badRequest('extensions are at most 20 lower-case extensions without the dot.');
  }
  return value as string[];
};

/** Answers one call that passed the host's checks. */
export type ServiceHandler = (name: HostCallName, args: unknown[]) => Promise<unknown>;

/** The services over `sources`; each plugin reaches only its own stores. */
export function createServices(sources: ServiceSources): ServiceHandler {
  /** When the plugin's requests of the last minute were sent. */
  const sent: number[] = [];
  const open = (): Project => {
    const project = sources.project();
    if (project === null) throw new HostCallError('plugin.unavailable', 'No mod is open.');
    return project;
  };
  const checkKey = (key: unknown): string => {
    if (typeof key !== 'string' || key.length === 0 || key.length > SERVICE_LIMITS.storageKey) {
      throw badRequest(`A key is 1 to ${SERVICE_LIMITS.storageKey} characters.`);
    }
    if (key === '__proto__') throw badRequest('A key may not be __proto__.');
    return key;
  };
  const store = (scope: unknown): StoredValues => {
    if (scope !== 'app' && scope !== 'project') {
      throw badRequest('The scope is "app" or "project".');
    }
    if (scope === 'app') return sources.appStore;
    if (sources.project() === null)
      throw new HostCallError('plugin.unavailable', 'No mod is open.');
    return sources.projectStore;
  };
  const write = (scope: StorageScope, change: (values: StoredValues) => void): void => {
    const values = store(scope);
    const next = { ...values };
    change(next);
    const other =
      scope === 'app' ? (sources.project() === null ? {} : sources.projectStore) : sources.appStore;
    if (storedBytes(next) + storedBytes(other) > APP_PLUGIN_LIMITS.storageBytes) {
      throw new HostCallError(
        'plugin.too-large',
        `A plugin may keep at most ${APP_PLUGIN_LIMITS.storageBytes / 1024 / 1024} MB; this would be more.`,
      );
    }
    for (const key of Object.keys(values)) delete values[key];
    Object.assign(values, structuredClone(next));
  };

  return async (name, args) => {
    switch (name) {
      case 'project.info': {
        const project = open();
        const info: ProjectInfo = {
          name: project.name,
          namespaces: project.namespaces.map((namespace) => namespace.name).sort(),
          targets: [...project.targets],
          elementCount: project.namespaces.reduce((sum, ns) => sum + ns.elements.length, 0),
          assetCount: project.namespaces.reduce((sum, ns) => sum + ns.assets.length, 0),
        };
        return info;
      }
      case 'project.list': {
        const query = queryOf(args);
        const limit = pageLimit(query);
        const kinds = stringList(query.kinds, 'kinds', 256);
        const namespace = query.namespace;
        if (namespace !== undefined && typeof namespace !== 'string') {
          throw badRequest('namespace must be a string.');
        }
        const wanted = kinds === undefined ? undefined : new Set(kinds);
        const items: ElementSummary[] = elementsOf(open())
          .filter((element) => wanted === undefined || wanted.has(element.kind))
          .filter((element) => namespace === undefined || element.id.startsWith(`${namespace}:`))
          .map((element) => ({ id: element.id, kind: element.kind }));
        return pageOf(items, (item) => item.id, query.after, limit);
      }
      case 'project.get': {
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
      }
      case 'project.problems': {
        open();
        const query = queryOf(args);
        const limit = pageLimit(query);
        const ids = stringList(query.elementIds, 'elementIds', APP_PLUGIN_LIMITS.projectPageSize);
        const wanted = ids === undefined ? undefined : new Set(ids);
        const keyed = sources
          .problems()
          .filter(
            (problem) =>
              wanted === undefined ||
              (problem.elementId !== undefined && wanted.has(problem.elementId)),
          )
          .map((problem, index) => ({ key: String(index).padStart(8, '0'), problem }));
        const page = pageOf(keyed, (item) => item.key, query.after, limit);
        return { ...page, items: page.items.map((item) => structuredClone(item.problem)) };
      }
      case 'assets.list': {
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
        const items: AssetSummary[] = page.items.map((asset) => ({
          namespace: asset.namespace,
          path: asset.path,
          mediaType: asset.mediaType,
          size: sources.assetBytes(asset.namespace, asset.path)?.byteLength ?? 0,
        }));
        return { ...page, items };
      }
      case 'assets.read': {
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
        const bytes = sources.assetBytes(namespace, path);
        if (bytes === undefined) {
          throw new HostCallError('plugin.unavailable', `${namespace}/${path} cannot be read.`);
        }
        if (bytes.byteLength > SERVICE_LIMITS.assetReadBytes) {
          throw new HostCallError(
            'plugin.too-large',
            `${namespace}/${path} is over ${SERVICE_LIMITS.assetReadBytes / 1024 / 1024} MB.`,
          );
        }
        return bytes.slice();
      }
      case 'storage.get': {
        const key = checkKey(args[0]);
        const values = store(args[1]);
        return Object.hasOwn(values, key) ? structuredClone(values[key] as Json) : null;
      }
      case 'storage.set': {
        const key = checkKey(args[0]);
        const value = args[1];
        if (!isJsonValue(value)) throw badRequest('A stored value must be JSON.');
        write(args[2] as StorageScope, (values) => {
          values[key] = value;
        });
        return null;
      }
      case 'storage.remove': {
        const key = checkKey(args[0]);
        write(args[1] as StorageScope, (values) => {
          delete values[key];
        });
        return null;
      }
      case 'storage.keys':
        return Object.keys(store(args[0])).sort();
      case 'network.fetch': {
        const request = checkFetchRequest(args[0]);
        const minuteAgo = Date.now() - 60_000;
        const times = sent.filter((time) => time > minuteAgo);
        if (times.length >= APP_PLUGIN_LIMITS.fetchPerMinute) {
          throw new HostCallError(
            'plugin.too-large',
            `A plugin may send at most ${APP_PLUGIN_LIMITS.fetchPerMinute} requests a minute.`,
          );
        }
        times.push(Date.now());
        sent.splice(0, sent.length, ...times);
        if (sources.network === undefined) {
          throw new HostCallError(
            'plugin.unavailable',
            'Plugins cannot reach the internet in this version of MCSuperMods yet.',
          );
        }
        return sources.network(request);
      }
      case 'files.pick': {
        const options = (args[0] ?? {}) as PickFileOptions;
        if (!isPlainObject(options)) throw badRequest('The options must be an object.');
        extensionsOf((options as { extensions?: unknown }).extensions);
        const picked = await sources.pickFile?.(options);
        return picked === undefined || picked === null
          ? null
          : { name: picked.name, bytes: picked.bytes };
      }
      case 'files.save': {
        const options = args[0] as SaveFileOptions | undefined;
        if (!isPlainObject(options)) throw badRequest('saveFile needs its options.');
        const fileName = options.suggestedName;
        if (
          typeof fileName !== 'string' ||
          fileName.length === 0 ||
          fileName.length > 128 ||
          /[\\/:*?"<>|]/.test(fileName) ||
          [...fileName].some((char) => char.charCodeAt(0) < 0x20) ||
          fileName === '.' ||
          fileName === '..'
        ) {
          throw badRequest('suggestedName must be a plain file name.');
        }
        if (!isBytes(options.bytes)) throw badRequest('bytes must be a Uint8Array.');
        if (options.bytes.byteLength > SERVICE_LIMITS.saveFileBytes) {
          throw new HostCallError('plugin.too-large', 'A plugin may save at most 32 MB at once.');
        }
        extensionsOf(options.extensions);
        return sources.saveFile === undefined ? true : sources.saveFile(options);
      }
      case 'clipboard.copyText': {
        const text = args[0];
        if (typeof text !== 'string') throw badRequest('copyText needs text.');
        if (text.length > SERVICE_LIMITS.copyTextLength) {
          throw new HostCallError('plugin.too-large', 'A plugin may copy at most 1 MB of text.');
        }
        if (sources.copyText === undefined) {
          throw new HostCallError('plugin.unavailable', 'The clipboard cannot be reached here.');
        }
        sources.copyText(text);
        return null;
      }
    }
  };
}

/** Checks a request's shape as the app's broker side does; throws `plugin.bad-request` with the reason. */
export function checkFetchRequest(value: unknown): PluginFetchRequest {
  if (!isPlainObject(value) || typeof value.url !== 'string') {
    throw badRequest('A request needs a url.');
  }
  const method = value.method ?? 'GET';
  if (typeof method !== 'string' || !FETCH_METHODS.has(method)) {
    throw badRequest(`The method must be one of ${[...FETCH_METHODS].join(', ')}.`);
  }
  const headers: Record<string, string> = {};
  if (value.headers !== undefined) {
    if (!isPlainObject(value.headers)) throw badRequest('headers must be an object of strings.');
    for (const [name, text] of Object.entries(value.headers)) {
      if (typeof text !== 'string' || !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name)) {
        throw badRequest(
          `The header ${JSON.stringify(name)} is not a header name with a text value.`,
        );
      }
      if (FORBIDDEN_HEADERS.has(name.toLowerCase())) {
        throw badRequest(`A plugin may not set the header ${name}.`);
      }
      headers[name] = text;
    }
  }
  const body = value.body;
  if (body !== undefined && typeof body !== 'string' && !isBytes(body)) {
    throw badRequest('The body must be text or bytes.');
  }
  const size = typeof body === 'string' ? body.length : isBytes(body) ? body.byteLength : 0;
  if (size > SERVICE_LIMITS.fetchBodyBytes) {
    throw new HostCallError('plugin.too-large', 'The request body is over 10 MB.');
  }
  return {
    url: value.url,
    method: method as NonNullable<PluginFetchRequest['method']>,
    headers,
    ...(body === undefined ? {} : { body: body as string | Uint8Array }),
  };
}
