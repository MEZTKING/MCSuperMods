/**
 * `createTestHost`: a plugin's host in a Vitest test (ADR 0137 D11). It speaks protocol 2 with
 * the plugin in process, as the app's sandbox speaks it with the plugin's worker: requests with
 * the app's deadlines, the plugin's calls checked in the host against the permissions granted,
 * the request in flight, the sizes and the user action (the app's order, codes and sentences),
 * then answered by services over a fake project. Every call is recorded, refused or not, and
 * the whole exchange can be kept.
 *
 * Messages cross as the app's do: copied with `structuredClone` when sent (a value that cannot
 * be copied fails at once) and delivered on a microtask. What differs from the app: the plugin
 * runs in the test's own thread, so a plugin that never returns blocks the test (the app stops
 * it with the heartbeat); there is no idle heartbeat; and a bundle runs in a `node:vm` context,
 * not a locked-down worker.
 *
 * @packageDocumentation
 */

import {
  type AiToolResult,
  APP_PLUGIN_LIMITS,
  type AppSandboxMethod,
  type CallContextData,
  type Changeset,
  type CommandResult,
  type Element,
  type ExportStepInput,
  type ExportStepResult,
  HOST_CALL_PERMISSIONS,
  type HookEvent,
  type HookName,
  type HookResult,
  type HostCallName,
  type ImportedFile,
  isPermittedHost,
  isProjectRelativePath,
  type Json,
  type PickFileOptions,
  type Plugin,
  type PluginCallErrorCode,
  type PluginFetchRequest,
  type PluginFetchResponse,
  type PluginManifest,
  type PluginPermission,
  type PluginPermissionCode,
  type PluginSelection,
  type Problem,
  type Project,
  type ResourceLocation,
  type SaveFileOptions,
  type TargetFacts,
  type TryItAction,
  type TryItHit,
  type ViewEventResult,
  type ViewNode,
  type ViewPlace,
  type ViewUpdate,
} from '@msm/plugin-api';
import { loadBundle } from '../bundle.ts';
import {
  APP_METHODS,
  appRequestRefusal,
  HOST_CALL_DEADLINES_MS,
  HOST_CALL_MESSAGE_BYTES,
  HOST_CALLS_IN_FLIGHT,
  returnedChangesetRefusal,
  SANDBOX_DEADLINES,
  type SandboxMethod,
  USER_ACTION_CALLS,
} from '../rules.ts';
import { createServices, HostCallError, type StoredValues } from './services.ts';
import { estimateBytes, isBytes, isCloneable } from './values.ts';
import { applyViewUpdate, type HeldTree, ViewTreeError } from './view-tree.ts';
import {
  createWorkerSide,
  type PluginDescription,
  VIEW_TREES_KEPT,
  type WorkerSide,
} from './worker.ts';

/** A failed request: `code` is one of the app's `plugin.*` codes. */
export class PluginTestError extends Error {
  /** The code. */
  readonly code: string;

  /**
   * @param code - `plugin.timeout`, `plugin.crashed`, `plugin.bad-result`, `plugin.too-large` or `plugin.unavailable`.
   * @param message - What happened.
   */
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'PluginTestError';
  }
}

/** A built bundle to load instead of a plugin object. */
export interface TestBundle {
  /** The bundle's text (`dist/main.js`). */
  code: string;
  /** Its name in stack traces. */
  filename?: string;
}

/** What a test gives the host. */
export interface TestHostOptions {
  /** The plugin's manifest: its permissions are granted unless {@link permissions} says otherwise. */
  manifest?: PluginManifest;
  /** What the user granted (default: what the manifest declares; nothing without one). */
  permissions?: readonly PluginPermission[];
  /** The open project (default {@link testProject}`()`); `null`: no mod is open. */
  project?: Project | null;
  /** The project's problems. */
  problems?: readonly Problem[];
  /** Asset bytes by `<namespace>/<path>` (the asset must also be in the project). */
  assets?: Readonly<Record<string, Uint8Array>>;
  /** The target facts the context carries (default a stub with the id `mc-test`). */
  target?: TargetFacts;
  /** The plugin's settings values. */
  settings?: Readonly<Record<string, Json>>;
  /** The language of the plugin's words (default `en`). */
  language?: string;
  /** The plugin's words by language, as its `locales` files hold them. */
  locales?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** What the plugin's stores hold at start. */
  storage?: { app?: StoredValues; project?: StoredValues };
  /** Answers `fetch` to a granted host (default: the internet cannot be reached). Never the real network. */
  network?: (request: PluginFetchRequest) => PluginFetchResponse | Promise<PluginFetchResponse>;
  /** Answers the file dialog (default: the user cancels). */
  pickFile?: (options: PickFileOptions) => ImportedFile | null | Promise<ImportedFile | null>;
  /** Answers the save dialog (default: saved). */
  saveFile?: (options: SaveFileOptions) => boolean | Promise<boolean>;
  /** Request deadlines in milliseconds, by method (default the app's). */
  deadlines?: Partial<Record<SandboxMethod, number>>;
  /** Keep every message both ways in {@link TestHost.exchange} (default false). */
  record?: boolean;
}

/** One of the plugin's calls, as the host saw it. */
export interface RecordedCall {
  /** The call. */
  name: string;
  /** Its arguments as received. */
  args: unknown;
  /** The method of the request it was made for, or `null` outside a request. */
  method: string | null;
  /** `allowed` when it was answered, else the code it was refused with. */
  outcome: 'allowed' | PluginCallErrorCode;
  /** The refusal's sentence. */
  message?: string;
}

/** One message of the exchange. */
export interface ExchangeEntry {
  /** Who sent it. */
  from: 'host' | 'worker';
  /** The message, as copied. */
  message: unknown;
}

/** How a request is made. */
export interface CallOptions {
  /**
   * Whether it answers something the user just did (default true): file and clipboard calls
   * work only then. A string is used as the action's token.
   */
  action?: boolean | string;
  /** The open and selected elements. */
  selection?: PluginSelection;
  /** For a command from an element's menu: that element. */
  elementId?: ResourceLocation;
  /** Settings values for this request only. */
  settings?: Readonly<Record<string, Json>>;
  /** The language for this request only. */
  language?: string;
}

/** How a view is rendered. */
export interface RenderOptions extends CallOptions {
  /** The open copy of the view (default `test`); each holds its own tree, state and values. */
  instance?: string;
  /** Where it is shown (default the view's own place). */
  place?: ViewPlace;
  /** The element, for a section or a Studio. */
  element?: Element;
  /** The state (default the view's `initialState`, then the state held). */
  state?: Json;
}

/** An event from one of a view's nodes. */
export type TestViewEvent =
  | { nodeId: string; type: 'click' }
  | { nodeId: string; type: 'change'; value: Json };

/** Which view an event goes to. */
export interface SendOptions extends CallOptions {
  /** The open copy (default the one rendered last). */
  instance?: string;
}

/** One open copy of a view, as the host holds it. */
export interface HeldView {
  /** The view's id. */
  viewId: string;
  /** Where it is shown. */
  place: ViewPlace;
  /** The tree now. */
  tree: ViewNode | null;
  /** Its state. */
  state: Json;
  /** The field values the host holds, by node id. */
  values: Record<string, Json>;
  /** The element shown with it. */
  element?: Element;
}

/** A plugin in a test host. */
export interface TestHost {
  /** Resolves with the plugin's description once its side is ready. */
  readonly ready: Promise<PluginDescription>;
  /** `starting`, `ready`, `failed` (a deadline or a crash; nothing more is answered) or `terminated`. */
  readonly state: 'starting' | 'ready' | 'failed' | 'terminated';
  /** Every call the plugin made, in order. */
  readonly calls: readonly RecordedCall[];
  /** Every message both ways, when {@link TestHostOptions.record} is set. */
  readonly exchange: readonly ExchangeEntry[];
  /** The plugin's stores (live: what it set is here). */
  readonly storage: { readonly app: StoredValues; readonly project: StoredValues };
  /** Texts the plugin copied to the clipboard. */
  readonly copied: readonly string[];
  /** How many calls were refused, with `code` or with any code. */
  refused(code?: PluginCallErrorCode): number;
  /** Sends one raw request; rejects with a {@link PluginTestError}. */
  request(method: SandboxMethod, args: unknown[], deadlineMs?: number): Promise<unknown>;
  /** Runs a command as the palette, a menu or a key would. */
  runCommand<T = CommandResult | null>(commandId: string, options?: CallOptions): Promise<T>;
  /** Renders a view and returns the tree the host holds (patches applied). */
  render(viewId: string, options?: RenderOptions): Promise<ViewNode>;
  /** Sends an event to a rendered view: a `change` is held first, as the app holds field values. */
  send(
    event: TestViewEvent,
    options?: SendOptions,
  ): Promise<{ result: ViewEventResult | null; tree: ViewNode }>;
  /** An open copy of a view (default the one rendered last). */
  view(instance?: string): HeldView | undefined;
  /** Works out a fix for a problem. */
  runFix(code: string, problem: Problem, options?: CallOptions): Promise<Changeset | null>;
  /** Runs an AI tool with its input. */
  runTool(name: string, input: Json, options?: CallOptions): Promise<AiToolResult>;
  /** Uses a Try it tool. */
  useTryItTool(toolId: string, hit: TryItHit, options?: CallOptions): Promise<TryItAction[]>;
  /** Runs an export step. */
  runExportStep(
    stepId: string,
    input: ExportStepInput,
    options?: CallOptions,
  ): Promise<ExportStepResult>;
  /**
   * Fires a hook: every hook entry listening to it runs, in order. Returns each one's result.
   * Hooks are not user actions.
   */
  fire(
    hook: HookEvent | HookName,
    options?: Omit<CallOptions, 'action'>,
  ): Promise<{ hookId: string; result: HookResult | null }[]>;
  /**
   * Dev mode's state handover (plugin API 1.32.0): what `contributes.devState.save` returns, as
   * the app asks the worker about to stop; `null` when the plugin has none.
   */
  saveDevState(): Promise<Json>;
  /** Hands a value to `contributes.devState.restore`, as the app does in the new worker. */
  restoreDevState(value: Json): Promise<void>;
  /** Stops the plugin; later requests reject with `plugin.unavailable`. */
  terminate(): void;
}

const TEST_TARGET = Object.freeze({ id: 'mc-test' }) as unknown as TargetFacts;

/** An element for {@link testProject}: id, kind and data are enough. */
export type TestElement = Pick<Element, 'id' | 'kind' | 'data'> & Partial<Element>;

/**
 * A small project for a test: elements grouped into namespaces by their ids, and assets named
 * `<namespace>/<path>`.
 */
export function testProject(
  options: {
    name?: string;
    elements?: readonly TestElement[];
    assets?: Readonly<Record<string, Uint8Array>>;
    targets?: readonly string[];
  } = {},
): Project {
  const namespaces = new Map<string, Project['namespaces'][number]>();
  const namespace = (name: string) => {
    let found = namespaces.get(name);
    if (found === undefined) {
      found = { name, elements: [], assets: [] };
      namespaces.set(name, found);
    }
    return found;
  };
  for (const element of options.elements ?? []) {
    namespace(element.id.split(':')[0] ?? element.id).elements.push({
      formatVersion: 1,
      meta: { createdAt: '2026-01-01T00:00:00.000Z' },
      ...element,
    });
  }
  for (const key of Object.keys(options.assets ?? {})) {
    const slash = key.indexOf('/');
    const path = key.slice(slash + 1);
    namespace(key.slice(0, slash)).assets.push({
      path,
      mediaType: path.endsWith('.png')
        ? 'image/png'
        : path.endsWith('.json')
          ? 'application/json'
          : 'application/octet-stream',
    });
  }
  return {
    formatVersion: 1,
    name: options.name ?? 'Test mod',
    namespaces: [...namespaces.values()],
    targets: [...(options.targets ?? ['mc-test'])],
    plugins: [],
    settings: {},
  };
}

/** What a plugin was granted: codes, and the hosts of `network`. */
interface Granted {
  codes: Set<PluginPermissionCode>;
  hosts: Set<string>;
}

function grantedOf(list: readonly PluginPermission[] | undefined): Granted {
  const codes = new Set<PluginPermissionCode>();
  const hosts = new Set<string>();
  for (const entry of list ?? []) {
    if (typeof entry === 'string') codes.add(entry);
    else if (entry !== null && typeof entry === 'object' && entry.code === 'network') {
      codes.add('network');
      for (const host of entry.hosts) if (isPermittedHost(host)) hosts.add(host);
    }
  }
  return { codes, hosts };
}

function httpsHost(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  return parsed.hostname;
}

interface Refusal {
  code: PluginCallErrorCode;
  message: string;
}

/** The app's `checkHostCall`: the call exists, its permission was granted, `fetch` goes to a granted `https:` host. */
function checkHostCall(name: unknown, args: unknown, granted: Granted): Refusal | null {
  if (typeof name !== 'string' || !Object.hasOwn(HOST_CALL_PERMISSIONS, name)) {
    return { code: 'plugin.unavailable', message: `The host has no call ${String(name)}.` };
  }
  const permission = HOST_CALL_PERMISSIONS[name as HostCallName];
  if (!granted.codes.has(permission)) {
    return {
      code: 'plugin.permission-denied',
      message: `${name} needs the permission ${permission}, which this plugin does not have.`,
    };
  }
  if (name === 'network.fetch') {
    const request = Array.isArray(args) ? (args[0] as { url?: unknown } | undefined) : undefined;
    const host = httpsHost(request?.url);
    if (host === null) {
      return {
        code: 'plugin.permission-denied',
        message: 'A plugin may only send https: requests, without a user name or password.',
      };
    }
    if (!granted.hosts.has(host)) {
      return {
        code: 'plugin.permission-denied',
        message: `${host} is not one of the sites this plugin may reach.`,
      };
    }
  }
  return null;
}

interface Pending {
  resolve(value: unknown): void;
  reject(error: PluginTestError): void;
  timer: ReturnType<typeof setTimeout> | undefined;
  method: SandboxMethod;
  remainingMs: number;
  startedAt: number;
  outstanding: number;
  action: string | undefined;
  /** A view event's: the element the view is open on (its edits are ordinary edits). */
  openElementId: string | undefined;
}

/**
 * Starts a plugin in a test host.
 *
 * @example
 * ```ts
 * import { createTestHost, testProject } from '@msm/plugin-kit';
 * import manifest from '../msm-plugin.json' with { type: 'json' };
 * import plugin from '../src/index.ts';
 *
 * it('adds a greeting', async () => {
 *   const host = createTestHost(plugin, { manifest, project: testProject() });
 *   const result = await host.runCommand('sample.greetings.add');
 *   expect(result?.changeset?.changes).toHaveLength(1);
 * });
 * ```
 *
 * @param plugin - A plugin object (`definePlugin`), or a built bundle's text.
 * @param options - The manifest, permissions, project and stand-ins.
 */
export function createTestHost(
  plugin: Plugin | Readonly<Record<string, unknown>> | TestBundle,
  options: TestHostOptions = {},
): TestHost {
  const object =
    typeof (plugin as TestBundle).code === 'string' && !('contributes' in plugin)
      ? loadBundle((plugin as TestBundle).code, (plugin as TestBundle).filename)
      : (plugin as Record<string, unknown>);
  const manifest = options.manifest;
  const pluginId = String(object.id ?? manifest?.id ?? 'test.plugin');
  const declared = manifest?.manifestVersion === 2 ? manifest.permissions : [];
  const granted = grantedOf(options.permissions ?? declared);
  const project = options.project === undefined ? testProject() : options.project;
  const appStore: StoredValues = structuredClone(options.storage?.app ?? {});
  const projectStore: StoredValues = structuredClone(options.storage?.project ?? {});
  const copied: string[] = [];
  const recorded: RecordedCall[] = [];
  const exchange: ExchangeEntry[] = [];
  const refusals = new Map<PluginCallErrorCode, number>();
  const services = createServices({
    plugin: { id: pluginId, name: manifest?.name ?? pluginId },
    project: () => project,
    problems: () => options.problems ?? [],
    assetBytes: (namespace, path) => options.assets?.[`${namespace}/${path}`],
    appStore,
    projectStore,
    ...(options.network === undefined ? {} : { network: options.network }),
    ...(options.pickFile === undefined ? {} : { pickFile: options.pickFile }),
    ...(options.saveFile === undefined ? {} : { saveFile: options.saveFile }),
    copyText: (text) => {
      copied.push(text);
    },
  });
  const deadlines = { ...SANDBOX_DEADLINES, ...options.deadlines };

  let state: TestHost['state'] = 'starting';
  let failure: PluginTestError | null = null;
  const pending = new Map<number, Pending>();
  let nextId = 1;
  let callsOut = 0;
  let nextAction = 1;
  let resolveReady!: (description: PluginDescription) => void;
  let rejectReady!: (error: PluginTestError) => void;
  const ready = new Promise<PluginDescription>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  ready.catch(() => undefined);

  // ---- The two directions: copied when sent, delivered on a microtask ----
  let worker: WorkerSide | null = null;
  const toWorker = (message: Record<string, unknown>, transfer?: unknown): void => {
    let copy: Record<string, unknown>;
    if (message.type === 'canvas') {
      // A canvas is transferred, not copied.
      copy = { ...structuredClone({ ...message, canvas: null }), canvas: transfer };
    } else {
      copy = structuredClone(message);
    }
    if (options.record === true) exchange.push({ from: 'host', message: copy });
    queueMicrotask(() => {
      if (state === 'failed' || state === 'terminated') return;
      worker?.receive(copy);
    });
  };
  const fromWorker = (message: unknown): void => {
    const copy = structuredClone(message);
    if (options.record === true) exchange.push({ from: 'worker', message: copy });
    queueMicrotask(() => {
      if (state === 'failed' || state === 'terminated') return;
      onMessage(copy as Record<string, unknown>);
    });
  };

  const stop = (error: PluginTestError, next: 'failed' | 'terminated'): void => {
    if (state === 'failed' || state === 'terminated') return;
    state = next;
    rejectReady(error);
    const unavailable =
      next === 'failed'
        ? new PluginTestError('plugin.unavailable', `The plugin stopped: ${error.message}`)
        : error;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(unavailable);
    }
    pending.clear();
    if (next === 'failed') failure = error;
  };

  const armDeadline = (id: number, entry: Pending): void => {
    clearTimeout(entry.timer);
    entry.startedAt = Date.now();
    entry.timer = setTimeout(() => {
      if (pending.get(id) !== entry) return;
      const error = new PluginTestError(
        'plugin.timeout',
        `${entry.method} did not answer within ${deadlines[entry.method]} ms.`,
      );
      pending.delete(id);
      entry.reject(error);
      stop(error, 'failed');
    }, entry.remainingMs);
  };

  /** A bad `writeFile` of an exporter's request fails the request when it answers. */
  const callbackErrors = new Map<number, PluginTestError>();
  const settle = (id: number, outcome: PluginTestError | { value: unknown }): void => {
    const entry = pending.get(id);
    if (entry === undefined) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    const callbackError = callbackErrors.get(id);
    callbackErrors.delete(id);
    if (outcome instanceof PluginTestError) entry.reject(outcome);
    else if (callbackError !== undefined) entry.reject(callbackError);
    else entry.resolve(outcome.value);
  };

  const answer = (id: number, outcome: Refusal | { value: unknown }): void => {
    if (state !== 'ready') return;
    const message =
      'code' in outcome
        ? { type: 'answer', id, ok: false, code: outcome.code, message: outcome.message }
        : { type: 'answer', id, ok: true, value: outcome.value };
    try {
      toWorker(message);
    } catch (error) {
      toWorker({
        type: 'answer',
        id,
        ok: false,
        code: 'plugin.too-large',
        message: `The answer could not be sent: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };
  const note = (name: string, method: string | null, args: unknown, outcome: Refusal | null) => {
    recorded.push({
      name,
      args,
      method,
      outcome: outcome === null ? 'allowed' : outcome.code,
      ...(outcome === null ? {} : { message: outcome.message }),
    });
    if (outcome !== null) refusals.set(outcome.code, (refusals.get(outcome.code) ?? 0) + 1);
  };
  const refuse = (
    id: number,
    name: string,
    method: string | null,
    args: unknown,
    refusal: Refusal,
  ) => {
    note(name, method, args, refusal);
    answer(id, refusal);
  };

  // ---- The plugin's calls: the app's checks, in the app's order ----
  const onCall = (message: Record<string, unknown>): void => {
    const id = message.id;
    if (typeof id !== 'number' || !Number.isInteger(id)) return;
    const name = String(message.name);
    const args = message.args;
    const requestId = message.request;
    const entry = typeof requestId === 'number' ? pending.get(requestId) : undefined;
    if (entry === undefined || !APP_METHODS.has(entry.method)) {
      refuse(id, name, entry?.method ?? null, args, {
        code: 'plugin.bad-request',
        message:
          'A call must be made while the host waits for one of the plugin’s answers; this one came after it, or between them.',
      });
      return;
    }
    if (!Array.isArray(args)) {
      refuse(id, name, entry.method, args, {
        code: 'plugin.bad-request',
        message: `${name} needs a list of arguments.`,
      });
      return;
    }
    const sizeLimit =
      HOST_CALL_MESSAGE_BYTES[name as HostCallName] ?? APP_PLUGIN_LIMITS.messageBytes;
    if (estimateBytes(args, sizeLimit) > sizeLimit) {
      refuse(id, name, entry.method, args, {
        code: 'plugin.too-large',
        message: `The call ${name} is over ${Math.round(sizeLimit / 1024)} KB.`,
      });
      return;
    }
    const refusal = checkHostCall(name, args, granted);
    if (refusal !== null) {
      refuse(id, name, entry.method, args, refusal);
      return;
    }
    const callName = name as HostCallName;
    if (USER_ACTION_CALLS.has(callName) && entry.action === undefined) {
      refuse(id, name, entry.method, args, {
        code: 'plugin.permission-denied',
        message: `${name} works only when the user has just asked the plugin for something.`,
      });
      return;
    }
    if (callsOut >= HOST_CALLS_IN_FLIGHT) {
      refuse(id, name, entry.method, args, {
        code: 'plugin.bad-request',
        message: `At most ${HOST_CALLS_IN_FLIGHT} calls may be out at once.`,
      });
      return;
    }
    // The request's deadline counts the plugin's time: it stands still while a call is out.
    callsOut += 1;
    entry.outstanding += 1;
    if (entry.outstanding === 1 && entry.timer !== undefined) {
      clearTimeout(entry.timer);
      entry.timer = undefined;
      entry.remainingMs = Math.max(0, entry.remainingMs - (Date.now() - entry.startedAt));
    }
    let done = false;
    const finish = (outcome: Refusal | { value: unknown }): void => {
      if (done) return;
      done = true;
      clearTimeout(callTimer);
      callsOut -= 1;
      entry.outstanding -= 1;
      note(name, entry.method, args, 'code' in outcome ? outcome : null);
      answer(id, outcome);
      if (entry.outstanding === 0 && pending.has(requestId as number)) {
        armDeadline(requestId as number, entry);
      }
    };
    const callTimer = setTimeout(() => {
      finish({
        code: 'plugin.timeout',
        message: `The host did not answer ${name} within ${HOST_CALL_DEADLINES_MS[callName]} ms.`,
      });
    }, HOST_CALL_DEADLINES_MS[callName]);
    void Promise.resolve()
      .then(() => services(callName, args))
      .then(
        (value) => finish({ value: value === undefined ? null : value }),
        (error: unknown) =>
          finish(
            error instanceof HostCallError
              ? { code: error.code, message: error.message }
              : {
                  code: 'plugin.unavailable',
                  message: `${name} failed: ${error instanceof Error ? error.message : String(error)}`,
                },
          ),
      );
  };

  const onMessage = (message: Record<string, unknown>): void => {
    if (message === null || typeof message !== 'object') return;
    switch (message.type) {
      case 'ready':
        if (state !== 'starting') return;
        state = 'ready';
        resolveReady(message.description as PluginDescription);
        return;
      case 'fatal':
        stop(new PluginTestError('plugin.crashed', String(message.message)), 'failed');
        return;
      case 'call':
        onCall(message);
        return;
      case 'callback': {
        // An exporter's files: the path must be safe; the test host keeps nothing of them.
        const args = message.args as unknown[];
        const id = message.id as number;
        if (message.op !== 'writeFile' || !pending.has(id) || callbackErrors.has(id)) return;
        const [path, contents] = Array.isArray(args) ? args : [];
        if (typeof path !== 'string' || !isBytes(contents)) {
          callbackErrors.set(
            id,
            new PluginTestError(
              'plugin.bad-result',
              'writeFile needs a path and Uint8Array contents.',
            ),
          );
        } else if (!isProjectRelativePath(path)) {
          callbackErrors.set(
            id,
            new PluginTestError(
              'plugin.bad-result',
              `writeFile path ${JSON.stringify(path)} is not a safe relative path.`,
            ),
          );
        }
        return;
      }
      case 'response': {
        if (typeof message.id !== 'number') return;
        const entry = pending.get(message.id);
        if (message.ok !== true) {
          const code =
            message.code === 'plugin.bad-result' ? 'plugin.bad-result' : 'plugin.crashed';
          settle(message.id, new PluginTestError(code, String(message.message)));
        } else if (!isCloneable(message.value)) {
          settle(
            message.id,
            new PluginTestError('plugin.bad-result', 'The result is not JSON or Uint8Array.'),
          );
        } else if (
          entry !== undefined &&
          APP_METHODS.has(entry.method) &&
          estimateBytes(message.value, APP_PLUGIN_LIMITS.messageBytes) >
            APP_PLUGIN_LIMITS.messageBytes
        ) {
          settle(
            message.id,
            new PluginTestError(
              'plugin.too-large',
              `The answer to ${entry.method} is over ${APP_PLUGIN_LIMITS.messageBytes / 1024} KB.`,
            ),
          );
        } else {
          const refusal =
            entry === undefined
              ? null
              : returnedChangesetRefusal(
                  entry.method,
                  message.value,
                  granted,
                  entry.action,
                  entry.openElementId,
                );
          if (refusal !== null && entry !== undefined) {
            refusals.set(refusal.code, (refusals.get(refusal.code) ?? 0) + 1);
            settle(message.id, new PluginTestError(refusal.code, refusal.message));
          } else {
            settle(message.id, { value: message.value });
          }
        }
        return;
      }
    }
  };

  worker = createWorkerSide(
    object,
    { pluginId, locales: options.locales ?? {}, viewTreesKept: VIEW_TREES_KEPT },
    fromWorker,
  );

  const request = async (
    method: SandboxMethod,
    args: unknown[],
    deadlineMs: number = deadlines[method],
  ): Promise<unknown> => {
    if (state === 'starting') await ready.catch(() => undefined);
    if (state === 'failed' || state === 'terminated') {
      throw new PluginTestError(
        'plugin.unavailable',
        failure === null
          ? 'The plugin is not running.'
          : `The plugin is not running: ${failure.message}`,
      );
    }
    // An app request that needs a permission that was not granted never reaches the worker.
    const refused = appRequestRefusal(method, granted);
    if (refused !== null) {
      refusals.set(refused.code, (refusals.get(refused.code) ?? 0) + 1);
      throw new PluginTestError(refused.code, refused.message);
    }
    const id = nextId++;
    const context = args[args.length - 1] as { action?: unknown } | undefined;
    const action =
      APP_METHODS.has(method) && typeof context?.action === 'string' && context.action !== ''
        ? context.action
        : undefined;
    const openId =
      method === 'viewEvent'
        ? (args[2] as { element?: { id?: unknown } } | undefined)?.element?.id
        : undefined;
    return new Promise<unknown>((resolve, reject) => {
      const entry: Pending = {
        resolve,
        reject,
        timer: undefined,
        method,
        remainingMs: deadlineMs,
        startedAt: Date.now(),
        outstanding: 0,
        action,
        openElementId: typeof openId === 'string' ? openId : undefined,
      };
      pending.set(id, entry);
      armDeadline(id, entry);
      try {
        toWorker({ type: 'request', id, method, args });
      } catch (error) {
        pending.delete(id);
        clearTimeout(entry.timer);
        reject(
          new PluginTestError(
            'plugin.bad-result',
            `The request could not be sent: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
    });
  };

  const contextOf = (call: CallOptions = {}, userAction = true): CallContextData => {
    const data: CallContextData = {
      target: options.target ?? TEST_TARGET,
      settings: call.settings ?? options.settings ?? {},
      language: call.language ?? options.language ?? 'en',
    };
    if (call.selection !== undefined) data.selection = call.selection;
    if (call.elementId !== undefined) data.elementId = call.elementId;
    const wanted = call.action ?? userAction;
    if (wanted !== false) {
      data.action = typeof wanted === 'string' ? wanted : `test-action-${nextAction++}`;
    }
    return data;
  };

  const appRequest = (
    method: AppSandboxMethod,
    args: unknown[],
    call?: CallOptions,
    userAction = true,
  ): Promise<unknown> => request(method, [...args, contextOf(call, userAction)]);

  // ---- Views, held as the app holds them ----
  const views = new Map<string, HeldView & { held: HeldTree | null }>();
  let lastInstance: string | undefined;
  const viewData = async (viewId: string) => {
    const description = await ready;
    const entry = description.contributes.views?.find((item) => item.data.id === viewId);
    if (entry === undefined) {
      throw new PluginTestError('plugin.unavailable', `The plugin has no view ${viewId}.`);
    }
    return entry.data;
  };
  const takeUpdate = (view: HeldView & { held: HeldTree | null }, update: ViewUpdate): ViewNode => {
    try {
      view.held = applyViewUpdate(view.held, update);
    } catch (error) {
      if (error instanceof ViewTreeError) throw new PluginTestError(error.code, error.message);
      throw error;
    }
    view.tree = view.held.tree;
    return view.held.tree;
  };

  return {
    ready,
    get state() {
      return state;
    },
    get calls() {
      return recorded;
    },
    get exchange() {
      return exchange;
    },
    storage: { app: appStore, project: projectStore },
    get copied() {
      return copied;
    },
    refused(code) {
      if (code !== undefined) return refusals.get(code) ?? 0;
      let total = 0;
      for (const count of refusals.values()) total += count;
      return total;
    },
    request,
    async runCommand<T>(commandId: string, call?: CallOptions) {
      return (await appRequest('command', [commandId], call)) as T;
    },
    async render(viewId, renderOptions = {}) {
      const instance = renderOptions.instance ?? 'test';
      const data = await viewData(viewId);
      let view = views.get(instance);
      if (view === undefined || view.viewId !== viewId) {
        view = {
          viewId,
          place: (renderOptions.place ?? data.place) as ViewPlace,
          tree: null,
          state: (data.initialState as Json | undefined) ?? null,
          values: {},
          held: null,
        };
        views.set(instance, view);
      }
      if (renderOptions.place !== undefined) view.place = renderOptions.place;
      if (renderOptions.state !== undefined) view.state = renderOptions.state;
      if (renderOptions.element !== undefined) view.element = renderOptions.element;
      lastInstance = instance;
      const input: Record<string, unknown> = {
        place: view.place,
        state: view.state,
        values: { ...view.values },
      };
      if (view.element !== undefined) input.element = view.element;
      const update = (await appRequest(
        'render',
        [viewId, instance, input],
        renderOptions,
      )) as ViewUpdate;
      return takeUpdate(view, update);
    },
    async send(event, sendOptions = {}) {
      const instance = sendOptions.instance ?? lastInstance;
      const view = instance === undefined ? undefined : views.get(instance);
      if (view === undefined || instance === undefined) {
        throw new PluginTestError(
          'plugin.unavailable',
          'Render the view before sending it events.',
        );
      }
      if (event.type === 'change') view.values[event.nodeId] = event.value;
      const input: Record<string, unknown> = {
        nodeId: event.nodeId,
        event: event.type === 'change' ? { type: 'change', value: event.value } : { type: 'click' },
        state: view.state,
        values: { ...view.values },
      };
      if (view.element !== undefined) input.element = view.element;
      const answer = (await appRequest(
        'viewEvent',
        [view.viewId, instance, input],
        sendOptions,
      )) as { result: ViewEventResult | null; update: ViewUpdate };
      if (answer.result?.state !== undefined) view.state = answer.result.state;
      return { result: answer.result, tree: takeUpdate(view, answer.update) };
    },
    view(instance) {
      const key = instance ?? lastInstance;
      const view = key === undefined ? undefined : views.get(key);
      if (view === undefined) return undefined;
      const { held: _held, ...shown } = view;
      return shown;
    },
    async runFix(code, problem, call) {
      return (await appRequest('fix', [code, problem], call)) as Changeset | null;
    },
    async runTool(name, input, call) {
      return (await appRequest('aiTool', [name, input], call)) as AiToolResult;
    },
    async useTryItTool(toolId, hit, call) {
      return (await appRequest('tryItTool', [toolId, hit], call)) as TryItAction[];
    },
    async runExportStep(stepId, input, call) {
      return (await appRequest('exportStep', [stepId, input], call, false)) as ExportStepResult;
    },
    async fire(hook, call) {
      const event: HookEvent = typeof hook === 'string' ? ({ hook } as HookEvent) : hook;
      const description = await ready;
      const results: { hookId: string; result: HookResult | null }[] = [];
      for (const entry of description.contributes.hooks ?? []) {
        if (entry.data.on !== event.hook) continue;
        const hookId = String(entry.data.id);
        const result = (await appRequest('hook', [hookId, event], {
          ...call,
          action: false,
        })) as HookResult | null;
        results.push({ hookId, result });
      }
      return results;
    },
    async saveDevState() {
      return (await request('devState', ['save', null])) as Json;
    },
    async restoreDevState(value) {
      await request('devState', ['restore', value]);
    },
    terminate() {
      stop(new PluginTestError('plugin.unavailable', 'The plugin was terminated.'), 'terminated');
    },
  };
}
