/**
 * The plugin's side of protocol 2, in process: what the app's worker bootstrap
 * (`app/src/renderer/src/plugins/sandbox/worker-bootstrap.ts`) does inside a plugin's worker,
 * done here for a plugin object in the test's own thread. It answers the host's requests with
 * the same messages, builds each request's `PluginContext` from host calls tied to that request,
 * sends view trees whole the first time and as path patches after, takes canvases and answers
 * the heartbeat. The messages it sends are the app's ({@link AppWorkerMessage} and the `ready`,
 * `response` and `callback` messages of protocol 1); `test/contract.test.ts` replays an exchange
 * recorded from the app's bootstrap against it.
 *
 * @packageDocumentation
 */

import { dataOnly, isBytes, isCloneable } from './values.ts';

type Obj = Record<string, unknown>;
type Fn = (...args: unknown[]) => unknown;

/** One contribution as the worker describes it: its data fields and the names of its functions. */
export interface ContributionDescription {
  /** The entry's data fields (functions left out). */
  data: Record<string, unknown>;
  /** The names of its functions. */
  functions: string[];
}

/** What a plugin's worker reports when it is ready (the app's `PluginDescription`). */
export interface PluginDescription {
  /** The plugin's id. */
  id: string;
  /** The API range it declares. */
  apiVersion: string;
  /** Its contributions by point. */
  contributes: Record<string, ContributionDescription[]>;
  /** Always 2. */
  protocol: 2;
  /** Whether `contributes.searchData` is a function. */
  searchData: boolean;
  /** Whether `contributes.devState` has `save` and `restore` (plugin API 1.32.0). */
  devState: boolean;
}

/** What the plugin's side is given at start (the app's `BootstrapInit`). */
export interface WorkerInit {
  /** The plugin's id. */
  pluginId: string;
  /** Its own words by language. */
  locales: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** View trees kept for patches (the app keeps 32). */
  viewTreesKept: number;
}

/** View trees kept for patches, as the app's bootstrap keeps them. */
export const VIEW_TREES_KEPT = 32;

/** Registry snapshots kept for `validate`, as the app's bootstrap keeps them. */
export const REGISTRY_SNAPSHOTS_KEPT = 4;

/** The plugin's side: hand it every message from the host. */
export interface WorkerSide {
  /** Takes one message from the host. */
  receive(message: unknown): void;
}

/**
 * Starts the plugin's side for `plugin` (the object a bundle hands to `defineMsmPlugin`, or a
 * `Plugin` from `definePlugin`). `post` carries its messages to the host. The `ready` message
 * (or `fatal`, when `plugin` is not an object) is sent on a microtask, as the bootstrap sends it
 * after the whole script has run.
 */
export function createWorkerSide(
  plugin: unknown,
  init: WorkerInit,
  post: (message: unknown) => void,
): WorkerSide {
  const own = typeof plugin === 'object' && plugin !== null ? (plugin as Obj) : null;
  const registries = new Map<string, Map<string, Set<string>>>();

  const contribution = (point: string, id: unknown): Obj => {
    const list = (own?.contributes as Obj | undefined)?.[point];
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

  // ---- Calls to the host ----
  const calls = new Map<number, { resolve(value: unknown): void; reject(error: unknown): void }>();
  let nextCall = 1;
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

  /** The `PluginContext` of one request; its functions are host calls tied to the request. */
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

  // ---- Canvases ----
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

  // ---- View trees: whole, then patches ----
  const trees = new Map<string, { revision: number; tree: unknown }>();
  let nextRevision = 1;
  const plain = (value: unknown): value is Obj =>
    typeof value === 'object' && value !== null && !Array.isArray(value) && !isBytes(value);
  const sameBytes = (a: unknown, b: unknown): boolean => {
    const left = a as Uint8Array;
    const right = b as Uint8Array;
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index++)
      if (left[index] !== right[index]) return false;
    return true;
  };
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
    if (isBytes(a) && isBytes(b) && sameBytes(a, b)) return;
    out.push({ op: 'set', path, value: b });
  };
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

  const appEntry = (point: string, field: string, value: unknown): Obj => {
    const list = (own?.contributes as Obj | undefined)?.[point];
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

  const handleApp = async (request: Obj, method: string, args: unknown[]): Promise<unknown> => {
    if (method === 'devState') {
      // Dev mode's state handover (plugin API 1.32.0): no context, so no host calls.
      const devState = (own?.contributes as Obj | undefined)?.devState as Obj | undefined;
      if (typeof devState !== 'object' || devState === null) return null;
      if (args[0] === 'save') return (await invoke(devState, 'save', [])) ?? null;
      await invoke(devState, 'restore', [args[1]]);
      return null;
    }
    const data = (args[args.length - 1] ?? {}) as Obj;
    const context = contextFor(request.id as number, data);
    switch (method) {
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
        throw new Error(`Unknown method ${String(method)}.`);
    }
  };

  const handle = async (request: Obj): Promise<unknown> => {
    const args = request.args as unknown[];
    const method = String(request.method);
    switch (method) {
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
          while (registries.size > REGISTRY_SNAPSHOTS_KEPT) {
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
              args: [isCloneable(problem, 0) ? problem : null],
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
        const entry = contribution(String(args[0]), args[1]);
        return typeof entry.supports === 'function'
          ? invoke(entry, 'supports', [args[2]]) === true
          : true;
      }
      case 'searchData': {
        const contributes = own?.contributes as Obj | undefined;
        if (contributes === undefined || contributes === null) return null;
        return typeof contributes.searchData === 'function'
          ? invoke(contributes, 'searchData', [])
          : null;
      }
      default:
        return handleApp(request, method, args);
    }
  };

  const receive = (raw: unknown): void => {
    const message = raw as Obj | null;
    if (message === null || typeof message !== 'object') return;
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
    if (message.type !== 'request') return;
    void (async () => {
      try {
        const value = await handle(message);
        if (!isCloneable(value === undefined ? null : value, 0)) {
          post({
            type: 'response',
            id: message.id,
            ok: false,
            code: 'plugin.bad-result',
            message: `${String(message.method)} returned something other than JSON or Uint8Array.`,
          });
          return;
        }
        post({ type: 'response', id: message.id, ok: true, value: value ?? null });
      } catch (error) {
        let text: string;
        try {
          text =
            typeof error === 'object' && error !== null && 'message' in error
              ? `${String((error as { name?: unknown }).name ?? 'Error')}: ${String(error.message)}`
              : String(error);
        } catch {
          text = 'The plugin threw a value that cannot be shown.';
        }
        post({
          type: 'response',
          id: message.id,
          ok: false,
          code: 'plugin.crashed',
          message: text.slice(0, 2000),
        });
      }
    })();
  };

  void Promise.resolve().then(() => {
    if (own === null) {
      post({
        type: 'fatal',
        code: 'plugin.crashed',
        message: 'The bundle never called defineMsmPlugin with a plugin object.',
      });
      return;
    }
    post({ type: 'ready', description: describePlugin(own) });
  });

  return { receive };
}

/** The description the worker reports for a plugin object (data fields and function names by point). */
export function describePlugin(plugin: Record<string, unknown>): PluginDescription {
  const contributes: Record<string, ContributionDescription[]> = {};
  const raw = plugin.contributes;
  for (const [point, list] of Object.entries(
    typeof raw === 'object' && raw !== null ? (raw as Obj) : {},
  )) {
    if (!Array.isArray(list)) continue;
    contributes[point] = (list as unknown[])
      .filter((entry): entry is Obj => typeof entry === 'object' && entry !== null)
      .map((entry) => ({
        data: dataOnly(entry, 0) as Record<string, unknown>,
        functions: Object.keys(entry).filter((key) => typeof entry[key] === 'function'),
      }));
  }
  return {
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
  };
}
