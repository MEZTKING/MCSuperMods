/**
 * The worker bootstrap (ADR 0035 D1, D3).
 *
 * {@link workerBootstrap} is serialised with `Function.prototype.toString` (B150: survives the
 * minified build and needs no request) and concatenated in front of the plugin bundle in one
 * `Blob`, so it must be self-contained: it may reference nothing outside its own body (type
 * imports are erased). The plugin bundle then calls `defineMsmPlugin(plugin)` once at its top
 * level.
 *
 * The network boundary is the document's CSP, which a `blob:` worker inherits (B150); the
 * bootstrap also removes, through {@link lockDownWorkerScope}, the network globals (defence in
 * depth) and what the CSP does not govern: storage (`indexedDB`, `caches`, `navigator.storage`,
 * `navigator.storageBuckets`), Web Locks, `Notification`, devices and the GPU (B870, after
 * B840's S7). The list is `worker-lockdown.ts`'s, shared with Try it's script worker.
 *
 * Protocol 2 (ADR 0137, B842) adds, in the same self-contained function: the app methods of
 * `AppSandboxMethod` (commands, views, fixes, AI tools, Try it tools, export steps, hooks and
 * canvas live views), each given a `PluginContext` whose functions are calls to the host
 * (`HostCall`, tied to the request they are made for, so a call made after its request has
 * answered is refused by the host), view trees sent whole the first time and as path patches
 * after, canvases handed over by the host (the plugin has no `postMessage`), the answer to the
 * host's idle heartbeat, and the plugin's own words (`text()`, synchronous: every locale file
 * comes with the script, B842's decision).
 *
 * @packageDocumentation
 */

import type { SandboxRequest } from './protocol';
import {
  lockDownWorkerScope,
  WORKER_STRIPPED_GLOBALS,
  WORKER_STRIPPED_NAVIGATOR,
} from './worker-lockdown';

/** The globals the bootstrap removes from the worker scope before the plugin runs. */
export const STRIPPED_GLOBALS = WORKER_STRIPPED_GLOBALS;

/** The `navigator` members the bootstrap removes before the plugin runs. */
export const STRIPPED_NAVIGATOR = WORKER_STRIPPED_NAVIGATOR;

/** How many registry snapshots a worker keeps (the host resends an evicted one). */
export const REGISTRY_SNAPSHOTS_KEPT = 4;

/** How many view instances' last trees a worker keeps for patches (an evicted one is sent whole). */
export const VIEW_TREES_KEPT = 32;

/**
 * What the host gives the bootstrap at start (protocol 2): the plugin's id and its own words
 * by language (`de`, `en-GB`), read from its `locales` files before any of its code runs.
 */
export interface BootstrapInit {
  pluginId: string;
  locales: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Trees kept for patches ({@link VIEW_TREES_KEPT}). */
  viewTreesKept: number;
}

/**
 * Runs first inside the worker. Captures `postMessage` and the message listener, removes
 * network and storage globals, installs `defineMsmPlugin`, and answers requests.
 *
 * A function that throws answers its request with `plugin.crashed` and leaves the worker
 * running; a result that is not JSON or `Uint8Array` answers with `plugin.bad-result`.
 *
 * @param lockDown - {@link lockDownWorkerScope} (passed in: the function cannot see the module).
 * @param stripped - The global names to remove.
 * @param strippedNavigator - The `navigator` members to remove.
 * @param keep - How many registry snapshots to keep.
 * @param init - Protocol 2's start data ({@link BootstrapInit}).
 */
export function workerBootstrap(
  lockDown: typeof lockDownWorkerScope,
  stripped: readonly string[],
  strippedNavigator: readonly string[],
  keep: number,
  init: BootstrapInit,
): void {
  type Fn = (...args: unknown[]) => unknown;
  type Obj = Record<string, unknown>;
  interface Scope {
    postMessage(message: unknown): void;
    addEventListener(type: string, listener: (event: { data: unknown }) => void): void;
    defineMsmPlugin?: (plugin: unknown) => void;
  }
  const scope = globalThis as unknown as Scope & Obj;
  const post = scope.postMessage.bind(scope);
  const listen = scope.addEventListener.bind(scope);

  // Only the bootstrap answers the host: the plugin cannot post messages of its own.
  lockDown([...stripped, 'postMessage'], strippedNavigator);

  const isUint8Array = (value: unknown): boolean =>
    ArrayBuffer.isView(value) && Object.prototype.toString.call(value) === '[object Uint8Array]';
  /** Whether `value` is JSON or `Uint8Array` all the way down (ADR 0035 D3). */
  const cloneable = (value: unknown, depth: number): boolean => {
    if (depth > 200) return false;
    if (value === null) return true;
    switch (typeof value) {
      case 'string':
      case 'boolean':
        return true;
      case 'number':
        return Number.isFinite(value);
      case 'object': {
        if (isUint8Array(value)) return true;
        if (Array.isArray(value)) return value.every((item) => cloneable(item, depth + 1));
        const proto = Object.getPrototypeOf(value) as unknown;
        if (proto !== Object.prototype && proto !== null) return false;
        return Object.values(value as Obj).every(
          (item) => item === undefined || cloneable(item, depth + 1),
        );
      }
      default:
        return false;
    }
  };
  /** A deep copy without functions (the data fields of a contribution). */
  const dataOnly = (value: unknown, depth: number): unknown => {
    if (depth > 50 || typeof value === 'function') return undefined;
    if (value === null || typeof value !== 'object') return value;
    if (isUint8Array(value)) return value;
    if (Array.isArray(value)) return value.map((item) => dataOnly(item, depth + 1));
    const out: Obj = {};
    for (const [key, item] of Object.entries(value as Obj)) {
      if (typeof item !== 'function' && item !== undefined) out[key] = dataOnly(item, depth + 1);
    }
    return out;
  };

  let plugin: Obj | null = null;
  const registries = new Map<string, Map<string, Set<string>>>();

  const contribution = (point: string, id: unknown): Obj => {
    const list = (plugin?.contributes as Obj | undefined)?.[point];
    const found = Array.isArray(list)
      ? (list as Obj[]).find((entry) => entry !== null && entry.id === id)
      : undefined;
    if (found === undefined) throw new Error(`No ${point} entry with id ${String(id)}.`);
    return found;
  };
  const invoke = (target: Obj, name: string, args: unknown[]): unknown => {
    const fn = target[name];
    if (typeof fn !== 'function') throw new Error(`Contribution has no function ${name}.`);
    return (fn as Fn).apply(target, args);
  };

  /** `x` reads as `minecraft:x`; a registry name may carry `minecraft:`. */
  const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);
  const registryName = (name: string): string =>
    name.startsWith('minecraft:') ? name.slice('minecraft:'.length) : name;
  const registryView = (snapshot: Map<string, Set<string>>) => ({
    has(name: string, id: string): boolean {
      const registry = registryName(String(name));
      const value = String(id);
      if (value.startsWith('#')) {
        const tags = snapshot.get(`tag/${registry}`);
        return tags === undefined ? true : tags.has(namespaced(value.slice(1)));
      }
      return snapshot.get(registry)?.has(namespaced(value)) ?? false;
    },
    ids(name: string): readonly string[] {
      return [...(snapshot.get(registryName(String(name))) ?? [])];
    },
  });

  // ---- Protocol 2 (ADR 0137, B842) ----

  /** The host's answers to the plugin's calls, by call id. */
  const calls = new Map<number, { resolve(value: unknown): void; reject(error: unknown): void }>();
  let nextCall = 1;
  /** A host call made for request `request`; rejects with an `Error` carrying the host's `code`. */
  const hostCall = (request: number, name: string, args: unknown[]): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = nextCall++;
      calls.set(id, { resolve, reject });
      try {
        post({ type: 'call', id, request, name, args });
      } catch (error) {
        calls.delete(id);
        const failure = new Error(
          `The call ${name} could not be sent: ${error instanceof Error ? error.message : String(error)}`,
        ) as Error & { code?: string };
        failure.code = 'plugin.bad-request';
        reject(failure);
      }
    });
  const onAnswer = (message: Obj): void => {
    const entry = calls.get(message.id as number);
    if (entry === undefined) return;
    calls.delete(message.id as number);
    if (message.ok === true) {
      entry.resolve(message.value);
    } else {
      const error = new Error(String(message.message)) as Error & { code?: string };
      error.name = 'PluginCallError';
      error.code = String(message.code);
      entry.reject(error);
    }
  };

  /** The plugin's own words: the exact language, then its base language, then the key. */
  const lookUp = (language: string, key: string): string => {
    const exact = init.locales[language]?.[key];
    if (exact !== undefined) return exact;
    const base = init.locales[language.split('-')[0] ?? language]?.[key];
    return base ?? key;
  };
  const fill = (text: string, values: Obj | undefined): string =>
    values === undefined
      ? text
      : text.replace(/\{([A-Za-z0-9_.-]+)\}/g, (whole, name: string) =>
          values[name] === undefined ? whole : String(values[name]),
        );

  /** The `PluginContext` of one app request: its functions are host calls tied to the request. */
  const contextFor = (request: number, data: Obj): Obj => {
    const call = (name: string, ...args: unknown[]) => hostCall(request, name, args);
    const language = typeof data.language === 'string' ? data.language : 'en';
    const context: Obj = {
      pluginId: init.pluginId,
      target: data.target,
      settings: (data.settings as Obj | undefined) ?? {},
      language,
      project: {
        info: () => call('project.info'),
        list: (query?: unknown) => call('project.list', query ?? {}),
        get: (ids: unknown) => call('project.get', ids),
        problems: (query?: unknown) => call('project.problems', query ?? {}),
      },
      assets: {
        list: (query?: unknown) => call('assets.list', query ?? {}),
        read: (namespace: unknown, path: unknown) => call('assets.read', namespace, path),
      },
      storage: {
        get: (key: unknown, scope?: unknown) => call('storage.get', key, scope ?? 'app'),
        set: async (key: unknown, value: unknown, scope?: unknown) => {
          await call('storage.set', key, value, scope ?? 'app');
        },
        remove: async (key: unknown, scope?: unknown) => {
          await call('storage.remove', key, scope ?? 'app');
        },
        keys: (scope?: unknown) => call('storage.keys', scope ?? 'app'),
      },
      fetch: (fetchRequest: unknown) => call('network.fetch', fetchRequest),
      pickFile: (options?: unknown) => call('files.pick', options ?? {}),
      saveFile: (options: unknown) => call('files.save', options),
      copyText: async (text: unknown) => {
        await call('clipboard.copyText', text);
      },
      text: (key: unknown, values?: Obj) => fill(lookUp(language, String(key)), values),
    };
    if (data.selection !== undefined) context.selection = data.selection;
    // A command chosen from an element's menu (B846): that element.
    if (typeof data.elementId === 'string') context.elementId = data.elementId;
    return context;
  };

  /** Canvases the host handed over, by `<instance> <nodeId>`, and callers waiting for one. */
  const canvases = new Map<string, unknown>();
  const canvasWaiters = new Map<string, ((canvas: unknown) => void)[]>();
  const canvasKey = (instance: unknown, nodeId: unknown): string =>
    `${String(instance)}\u0000${String(nodeId)}`;
  const canvasFor = (instance: unknown, nodeId: unknown): Promise<unknown> => {
    const key = canvasKey(instance, nodeId);
    const ready = canvases.get(key);
    if (ready !== undefined) return Promise.resolve(ready);
    return new Promise((resolve) => {
      const list = canvasWaiters.get(key) ?? [];
      list.push(resolve);
      canvasWaiters.set(key, list);
    });
  };
  const onCanvas = (message: Obj): void => {
    const key = canvasKey(message.instance, message.nodeId);
    canvases.set(key, message.canvas);
    for (const waiter of canvasWaiters.get(key) ?? []) waiter(message.canvas);
    canvasWaiters.delete(key);
  };

  /** The last tree sent for each view instance, for patches. */
  const trees = new Map<string, { revision: number; tree: unknown }>();
  let nextRevision = 1;
  const plain = (value: unknown): value is Obj =>
    typeof value === 'object' && value !== null && !Array.isArray(value) && !isUint8Array(value);
  const sameBytes = (a: unknown, b: unknown): boolean => {
    const left = a as Uint8Array;
    const right = b as Uint8Array;
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index++)
      if (left[index] !== right[index]) return false;
    return true;
  };
  /** Path patches from `a` to `b` (ADR 0137 D3): `set` and `remove`; arrays of a new length are set whole. */
  const diff = (a: unknown, b: unknown, path: (string | number)[], out: Obj[]): void => {
    if (a === b) return;
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
      for (let index = 0; index < b.length; index++)
        diff(a[index], b[index], [...path, index], out);
      return;
    }
    if (plain(a) && plain(b)) {
      for (const key of Object.keys(a)) {
        if (a[key] !== undefined && b[key] === undefined)
          out.push({ op: 'remove', path: [...path, key] });
      }
      for (const key of Object.keys(b)) {
        if (b[key] === undefined) continue;
        if (a[key] === undefined) out.push({ op: 'set', path: [...path, key], value: b[key] });
        else diff(a[key], b[key], [...path, key], out);
      }
      return;
    }
    if (isUint8Array(a) && isUint8Array(b) && sameBytes(a, b)) return;
    out.push({ op: 'set', path, value: b });
  };
  /** The update to send for a new tree of `key`: whole the first time, else patches when smaller. */
  const treeUpdate = (key: string, tree: unknown): Obj => {
    const before = trees.get(key);
    const revision = nextRevision++;
    trees.delete(key);
    trees.set(key, { revision, tree });
    while (trees.size > init.viewTreesKept) {
      const oldest = trees.keys().next().value;
      if (oldest === undefined) break;
      trees.delete(oldest);
    }
    if (before !== undefined) {
      const patches: Obj[] = [];
      diff(before.tree, tree, [], patches);
      const whole = patches.some((patch) => (patch.path as unknown[]).length === 0);
      if (!whole && patches.length <= 256) return { revision, base: before.revision, patches };
    }
    return { revision, tree };
  };

  /** One entry of an app point by its key field. */
  const appEntry = (point: string, field: string, value: unknown): Obj => {
    const list = (plugin?.contributes as Obj | undefined)?.[point];
    const found = Array.isArray(list)
      ? (list as Obj[]).find((entry) => entry !== null && entry[field] === value)
      : undefined;
    if (found === undefined) throw new Error(`No ${point} entry with ${field} ${String(value)}.`);
    return found;
  };
  const renderInput = (instance: unknown, data: Obj): Obj => ({
    ...data,
    canvas: (nodeId: unknown) => canvasFor(instance, nodeId),
  });

  const handleApp = async (request: SandboxRequest): Promise<unknown> => {
    const args = request.args;
    if (request.method === 'devState') {
      // Dev mode's state handover (plugin API 1.32.0): no context, so no host calls.
      const devState = (plugin?.contributes as Obj | undefined)?.devState as Obj | undefined;
      if (typeof devState !== 'object' || devState === null) return null;
      if (args[0] === 'save') return (await invoke(devState, 'save', [])) ?? null;
      await invoke(devState, 'restore', [args[1]]);
      return null;
    }
    const data = (args[args.length - 1] ?? {}) as Obj;
    const context = contextFor(request.id, data);
    switch (request.method) {
      case 'command':
        return (await invoke(appEntry('commands', 'id', args[0]), 'run', [context])) ?? null;
      case 'render': {
        const view = appEntry('views', 'id', args[0]);
        const tree = await invoke(view, 'render', [renderInput(args[1], args[2] as Obj), context]);
        return treeUpdate(`${String(args[0])}\u0000${String(args[1])}`, tree);
      }
      case 'viewEvent': {
        const view = appEntry('views', 'id', args[0]);
        const input = args[2] as Obj;
        const result =
          typeof view.onEvent === 'function'
            ? ((await invoke(view, 'onEvent', [input, context])) as Obj | undefined)
            : undefined;
        const renderData: Obj = {
          place: view.place,
          state: result?.state !== undefined ? result.state : input.state,
          values: input.values,
        };
        if (input.element !== undefined) renderData.element = input.element;
        const tree = await invoke(view, 'render', [renderInput(args[1], renderData), context]);
        return {
          result: result ?? null,
          update: treeUpdate(`${String(args[0])}\u0000${String(args[1])}`, tree),
        };
      }
      case 'fix':
        return (
          (await invoke(appEntry('fixes', 'code', args[0]), 'fix', [args[1], context])) ?? null
        );
      case 'aiTool':
        return invoke(appEntry('aiTools', 'name', args[0]), 'run', [args[1], context]);
      case 'tryItTool':
        return invoke(appEntry('tryItTools', 'id', args[0]), 'use', [args[1], context]);
      case 'exportStep':
        return invoke(appEntry('exportSteps', 'id', args[0]), 'step', [args[1], context]);
      case 'hook':
        return (await invoke(appEntry('hooks', 'id', args[0]), 'run', [args[1], context])) ?? null;
      case 'liveViewDraw': {
        const view = appEntry('liveViews', 'kind', args[0]);
        const canvas = await canvasFor(args[1], args[0]);
        await invoke(view, 'draw', [args[2], canvas, context]);
        return null;
      }
      default:
        throw new Error(`Unknown method ${String(request.method)}.`);
    }
  };

  const handle = async (request: SandboxRequest): Promise<unknown> => {
    const args = request.args;
    switch (request.method) {
      case 'lower':
        return invoke(contribution('elementKinds', args[0]), 'lower', [args[1], args[2]]);
      case 'data':
        return invoke(contribution('elementTemplates', args[0]), 'data', [args[1]]);
      case 'build': {
        const point = args[0] === 'examples' ? 'examples' : 'projectStarters';
        return invoke(contribution(point, args[1]), 'build', [args[2]]);
      }
      case 'validate': {
        const key = String(args[2]);
        const sent = args[3];
        if (sent !== undefined && sent !== null) {
          const map = new Map<string, Set<string>>();
          for (const [name, ids] of Object.entries(sent as Record<string, string[]>)) {
            map.set(name, new Set(ids));
          }
          registries.delete(key);
          registries.set(key, map);
          while (registries.size > keep) {
            const oldest = registries.keys().next().value;
            if (oldest === undefined) break;
            registries.delete(oldest);
          }
        }
        const snapshot = registries.get(key);
        if (snapshot === undefined) throw new Error(`Unknown registry snapshot ${key}.`);
        const input = { ...(args[1] as Obj), registry: registryView(snapshot) };
        return invoke(contribution('validators', args[0]), 'validate', [input]);
      }
      case 'run': {
        const sink = {
          writeFile: async (path: unknown, contents: unknown): Promise<void> => {
            post({ type: 'callback', id: request.id, op: 'writeFile', args: [path, contents] });
          },
        };
        const problems = {
          report: (problem: unknown): void => {
            post({
              type: 'callback',
              id: request.id,
              op: 'report',
              args: [cloneable(problem, 0) ? problem : null],
            });
          },
        };
        const input = { ...(args[1] as Obj), sink, problems };
        await invoke(contribution('exporters', args[0]), 'run', [input]);
        return null;
      }
      case 'import':
        return invoke(contribution('importers', args[0]), 'import', [args[1], args[2]]);
      case 'supports': {
        // Templates, starters and examples: whether the entry works on one target.
        const entry = contribution(String(args[0]), args[1]);
        return typeof entry.supports === 'function'
          ? invoke(entry, 'supports', [args[2]]) === true
          : true;
      }
      case 'searchData': {
        // The lazy search data (plugin API 1.23.0): plain data the host checks itself.
        const contributes = plugin?.contributes as Obj | undefined;
        if (contributes === undefined || contributes === null) return null;
        return typeof contributes.searchData === 'function'
          ? invoke(contributes, 'searchData', [])
          : null;
      }
      default:
        return handleApp(request);
    }
  };

  listen('message', (event) => {
    const message = event.data as Obj | null;
    if (message === null || typeof message !== 'object') return;
    // Protocol 2: answers to the plugin's calls, canvases and the idle heartbeat.
    if (message.type === 'answer') {
      onAnswer(message);
      return;
    }
    if (message.type === 'canvas') {
      onCanvas(message);
      return;
    }
    if (message.type === 'ping') {
      post({ type: 'pong', id: message.id });
      return;
    }
    const request = message as unknown as SandboxRequest;
    if (request.type !== 'request') return;
    void (async () => {
      try {
        const value = await handle(request);
        if (!cloneable(value === undefined ? null : value, 0)) {
          post({
            type: 'response',
            id: request.id,
            ok: false,
            code: 'plugin.bad-result',
            message: `${request.method} returned something other than JSON or Uint8Array.`,
          });
          return;
        }
        post({ type: 'response', id: request.id, ok: true, value: value ?? null });
      } catch (error) {
        let message: string;
        try {
          message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        } catch {
          message = 'The plugin threw a value that cannot be shown.';
        }
        post({
          type: 'response',
          id: request.id,
          ok: false,
          code: 'plugin.crashed',
          message: message.slice(0, 2000),
        });
      }
    })();
  });

  let registered = false;
  scope.defineMsmPlugin = (candidate: unknown): void => {
    if (registered) throw new Error('defineMsmPlugin may be called once.');
    registered = true;
    plugin = typeof candidate === 'object' && candidate !== null ? (candidate as Obj) : null;
  };

  // Microtasks run once the whole classic script (bootstrap plus plugin) has been evaluated.
  void Promise.resolve().then(() => {
    delete scope.defineMsmPlugin;
    if (plugin === null) {
      post({
        type: 'fatal',
        code: 'plugin.crashed',
        message: 'The bundle never called defineMsmPlugin with a plugin object.',
      });
      return;
    }
    const contributes: Record<string, { data: unknown; functions: string[] }[]> = {};
    const raw = plugin.contributes;
    for (const [point, list] of Object.entries(
      typeof raw === 'object' && raw !== null ? (raw as Obj) : {},
    )) {
      if (!Array.isArray(list)) continue;
      contributes[point] = (list as unknown[])
        .filter((entry): entry is Obj => typeof entry === 'object' && entry !== null)
        .map((entry) => ({
          data: dataOnly(entry, 0),
          functions: Object.keys(entry).filter((key) => typeof entry[key] === 'function'),
        }));
    }
    post({
      type: 'ready',
      description: {
        id: String(plugin.id),
        apiVersion: String(plugin.apiVersion),
        contributes,
        protocol: 2,
        searchData:
          typeof raw === 'object' && raw !== null && typeof (raw as Obj).searchData === 'function',
        devState:
          typeof raw === 'object' &&
          raw !== null &&
          typeof (raw as Obj).devState === 'object' &&
          (raw as Obj).devState !== null &&
          typeof ((raw as Obj).devState as Obj).save === 'function' &&
          typeof ((raw as Obj).devState as Obj).restore === 'function',
      },
    });
  });
}

/**
 * The bootstrap's source text, ready to be followed by a plugin bundle.
 *
 * @param init - The plugin's id and its own words (protocol 2); none when absent.
 */
export function bootstrapSource(init: Partial<BootstrapInit> = {}): string {
  const data: BootstrapInit = {
    pluginId: init.pluginId ?? '',
    locales: init.locales ?? {},
    viewTreesKept: init.viewTreesKept ?? VIEW_TREES_KEPT,
  };
  // JSON text is a JavaScript expression: the words are data, never code.
  const json = JSON.stringify(data);
  return `(${workerBootstrap.toString()})(${lockDownWorkerScope.toString()}, ${JSON.stringify(STRIPPED_GLOBALS)}, ${JSON.stringify(STRIPPED_NAVIGATOR)}, ${REGISTRY_SNAPSHOTS_KEPT}, ${json});\n`;
}
