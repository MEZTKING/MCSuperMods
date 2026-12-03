/**
 * A plugin's own store (ADR 0137 D4 `storage`, B842): JSON values by key, for every mod
 * (`app`) or with the open mod (`project`), at most 5 MB a plugin with both together. It is
 * the only thing a plugin keeps between runs (D8).
 *
 * Where it lives (B842's decision):
 *
 * - `app`: the app page's IndexedDB (database `msm-plugin-storage`, one record a plugin). The
 *   page is not reachable from a plugin's worker (the worker has no `indexedDB`, `caches` or
 *   storage buckets, `worker-lockdown.ts`), so one plugin's record is reached only through
 *   these calls, by its own id. No main-process change is needed.
 * - `project`: `.msm/plugin-storage/<pluginId>.json` in the open mod's folder, written with
 *   sorted keys like every project file; it goes with the mod's folder but not into exports.
 *
 * @packageDocumentation
 */

import { stableStringify } from '@msm/core';
import { APP_PLUGIN_LIMITS, type Json, type StorageScope } from '@msm/plugin-api';
import { HostCallError } from '../sandbox/host';

/** The longest key. */
export const STORAGE_KEY_MAX = 256;

/** The folder of the per-project stores, inside the mod's `.msm/`. */
export const PROJECT_STORAGE_FOLDER = '.msm/plugin-storage';

/** Values by key. */
export type StoredValues = Record<string, Json>;

/** Where a plugin's values are kept, by scope. */
export interface StorageBackend {
  /** The plugin's values in this scope (`{}` when there are none). */
  load(pluginId: string): Promise<StoredValues>;
  /** Replaces the plugin's values in this scope; `{}` removes the record. */
  save(pluginId: string, values: StoredValues): Promise<void>;
}

/** Values kept in memory only (tests, and a page without IndexedDB). */
export function memoryStorageBackend(): StorageBackend & { records: Map<string, StoredValues> } {
  const records = new Map<string, StoredValues>();
  return {
    records,
    async load(pluginId) {
      return structuredClone(records.get(pluginId) ?? {});
    },
    async save(pluginId, values) {
      if (Object.keys(values).length === 0) records.delete(pluginId);
      else records.set(pluginId, structuredClone(values));
    },
  };
}

interface IdbLike {
  open(
    name: string,
    version: number,
  ): IdbRequest<IdbDatabase> & {
    onupgradeneeded: (() => void) | null;
  };
}
interface IdbRequest<T> {
  result: T;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}
interface IdbDatabase {
  objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string): unknown;
  transaction(
    store: string,
    mode: 'readonly' | 'readwrite',
  ): {
    objectStore(name: string): {
      get(key: string): IdbRequest<unknown>;
      put(value: unknown, key: string): IdbRequest<unknown>;
      delete(key: string): IdbRequest<unknown>;
    };
  };
}

const DB_NAME = 'msm-plugin-storage';
const STORE = 'values';

function request<T>(req: IdbRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * The app-wide store in the page's IndexedDB; a page without it (tests) keeps values in memory
 * for the run.
 */
export function appStorageBackend(
  idb: IdbLike | undefined = (globalThis as { indexedDB?: IdbLike }).indexedDB,
): StorageBackend {
  if (idb === undefined) return memoryStorageBackend();
  let db: Promise<IdbDatabase> | null = null;
  const database = (): Promise<IdbDatabase> => {
    db ??= new Promise<IdbDatabase>((resolve, reject) => {
      const open = idb.open(DB_NAME, 1);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    return db;
  };
  return {
    async load(pluginId) {
      const store = (await database()).transaction(STORE, 'readonly').objectStore(STORE);
      const value = await request(store.get(pluginId));
      return typeof value === 'object' && value !== null ? (value as StoredValues) : {};
    },
    async save(pluginId, values) {
      const store = (await database()).transaction(STORE, 'readwrite').objectStore(STORE);
      if (Object.keys(values).length === 0) await request(store.delete(pluginId));
      else await request(store.put(values, pluginId));
    },
  };
}

/** The part of the project file system the per-project store uses. */
export interface StorageFileSystem {
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  exists(path: string): Promise<boolean>;
  mkdirp(path: string): Promise<void>;
  remove(path: string): Promise<void>;
}

/** The per-project store: `.msm/plugin-storage/<pluginId>.json` of the open mod. */
export function projectStorageBackend(fs: StorageFileSystem): StorageBackend {
  const file = (pluginId: string) => `${PROJECT_STORAGE_FOLDER}/${pluginId}.json`;
  return {
    async load(pluginId) {
      if (!(await fs.exists(file(pluginId)))) return {};
      try {
        const parsed = JSON.parse(new TextDecoder().decode(await fs.readFile(file(pluginId))));
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
          ? (parsed as StoredValues)
          : {};
      } catch {
        return {};
      }
    },
    async save(pluginId, values) {
      if (Object.keys(values).length === 0) {
        if (await fs.exists(file(pluginId))) await fs.remove(file(pluginId));
        return;
      }
      await fs.mkdirp(PROJECT_STORAGE_FOLDER);
      await fs.writeFile(file(pluginId), new TextEncoder().encode(stableStringify(values)));
    },
  };
}

/** Whether `value` is JSON (no `Uint8Array`, no `undefined` in arrays, finite numbers). */
export function isJsonValue(value: unknown, depth = 0): value is Json {
  if (depth > 64) return false;
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object': {
      if (Array.isArray(value)) return value.every((item) => isJsonValue(item, depth + 1));
      const proto = Object.getPrototypeOf(value) as unknown;
      if (proto !== Object.prototype && proto !== null) return false;
      return Object.values(value as Record<string, unknown>).every((item) =>
        isJsonValue(item, depth + 1),
      );
    }
    default:
      return false;
  }
}

/** The bytes a store's values take, as they are kept. */
export function storedBytes(values: StoredValues): number {
  return new TextEncoder().encode(JSON.stringify(values)).byteLength;
}

/** What the storage service needs. */
export interface StorageServiceOptions {
  /** The app-wide store. */
  app: StorageBackend;
  /** The open mod's store, or `null` when no mod is open; its key changes with the mod. */
  project(): { key: string; backend: StorageBackend } | null;
  /** Bytes a plugin may keep (default 5 MB). */
  limitBytes?: number;
}

/** The answers of the `storage.*` calls, for every plugin; each plugin reaches only its own. */
export function createStorageService(options: StorageServiceOptions) {
  const limit = options.limitBytes ?? APP_PLUGIN_LIMITS.storageBytes;
  /** Loaded values by `<scope> <project key> <plugin>`. */
  const cache = new Map<string, Promise<StoredValues>>();
  /** Writes in order, per record. */
  const queues = new Map<string, Promise<void>>();

  const where = (pluginId: string, scope: unknown) => {
    if (scope !== 'app' && scope !== 'project') {
      throw new HostCallError('plugin.bad-request', 'The scope is "app" or "project".');
    }
    if (scope === 'app') return { key: `app\u0000\u0000${pluginId}`, backend: options.app };
    const project = options.project();
    if (project === null) throw new HostCallError('plugin.unavailable', 'No mod is open.');
    return { key: `project\u0000${project.key}\u0000${pluginId}`, backend: project.backend };
  };
  const load = (pluginId: string, scope: StorageScope) => {
    const place = where(pluginId, scope);
    let values = cache.get(place.key);
    if (values === undefined) {
      values = place.backend.load(pluginId);
      cache.set(place.key, values);
      values.catch(() => cache.delete(place.key));
    }
    return { place, values };
  };
  const checkKey = (key: unknown): string => {
    if (typeof key !== 'string' || key.length === 0 || key.length > STORAGE_KEY_MAX) {
      throw new HostCallError('plugin.bad-request', `A key is 1 to ${STORAGE_KEY_MAX} characters.`);
    }
    if (key === '__proto__') {
      throw new HostCallError('plugin.bad-request', 'A key may not be __proto__.');
    }
    return key;
  };
  const write = async (
    pluginId: string,
    scope: StorageScope,
    change: (values: StoredValues) => void,
  ): Promise<void> => {
    const { place, values } = load(pluginId, scope);
    const next = { ...(await values) };
    change(next);
    // The limit counts the other scope too (what is loaded of it).
    const other = scope === 'app' ? 'project' : 'app';
    let otherBytes = 0;
    try {
      otherBytes = storedBytes(await load(pluginId, other).values);
    } catch {
      otherBytes = 0;
    }
    if (storedBytes(next) + otherBytes > limit) {
      throw new HostCallError(
        'plugin.too-large',
        `A plugin may keep at most ${limit / 1024 / 1024} MB; this would be more.`,
      );
    }
    cache.set(place.key, Promise.resolve(next));
    const queued = (queues.get(place.key) ?? Promise.resolve()).then(() =>
      place.backend.save(pluginId, next),
    );
    queues.set(
      place.key,
      queued.catch(() => undefined),
    );
    await queued;
  };

  return {
    async get(pluginId: string, args: unknown[]): Promise<Json | null> {
      const key = checkKey(args[0]);
      const values = await load(pluginId, args[1] as StorageScope).values;
      return Object.hasOwn(values, key) ? structuredClone(values[key] as Json) : null;
    },
    async set(pluginId: string, args: unknown[]): Promise<null> {
      const key = checkKey(args[0]);
      const value = args[1];
      if (!isJsonValue(value)) {
        throw new HostCallError('plugin.bad-request', 'A stored value must be JSON.');
      }
      await write(pluginId, args[2] as StorageScope, (values) => {
        values[key] = value;
      });
      return null;
    },
    async remove(pluginId: string, args: unknown[]): Promise<null> {
      const key = checkKey(args[0]);
      await write(pluginId, args[1] as StorageScope, (values) => {
        delete values[key];
      });
      return null;
    },
    async keys(pluginId: string, args: unknown[]): Promise<string[]> {
      return Object.keys(await load(pluginId, args[0] as StorageScope).values).sort();
    },
    /** Forgets everything a plugin kept, in both scopes (uninstall's second question, B845). */
    async clear(pluginId: string): Promise<void> {
      await write(pluginId, 'app', (values) => {
        for (const key of Object.keys(values)) delete values[key];
      });
      if (options.project() !== null) {
        await write(pluginId, 'project', (values) => {
          for (const key of Object.keys(values)) delete values[key];
        });
      }
    },
  };
}
