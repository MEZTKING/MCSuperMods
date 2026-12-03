/**
 * The renderer side of a plugin worker (ADR 0035 D1, D3, D4): starts a dedicated worker from
 * a `blob:` of the bootstrap plus the plugin bundle, sends requests with deadlines and
 * relays exporter callbacks.
 *
 * Failure semantics: a request past its deadline, an uncaught error in the worker (the
 * `error` event: a bundle that throws at top level, for example) or a `fatal` message
 * terminates the worker and marks it `failed` (`plugin.timeout` or `plugin.crashed`); every
 * later call rejects with `plugin.unavailable`. A plugin function that throws or rejects only
 * fails that call (`plugin.crashed`), and one that returns something other than JSON or
 * `Uint8Array` fails it with `plugin.bad-result`: the worker keeps running, because the
 * plugin's other functions are unaffected.
 *
 * Protocol 2 (ADR 0137 D3, D4, D7; B842): the app points' requests (`command`, `render` and
 * the rest), the plugin's calls to the host (`call` messages, each with an id, checked here
 * against the permissions granted, the request in flight, the sizes and the user action before
 * any service sees them; a refused call is answered with its code and counted in the
 * {@link PermissionLog}), canvas handovers, and an idle heartbeat: a plugin that does not
 * answer it while nothing was asked of it is busy on its own and is stopped ("This plugin is
 * busy"). A changeset in an answer is gated here too, before the app sees it
 * ({@link returnedChangesetRefusal}, B847): `project:write`, the user's action for a command or a
 * fix, at most {@link CHANGESET_MAX_CHANGES} changes, no file outside the mod. Protocol 1 plugins
 * are unchanged: they never make calls, and the heartbeat is
 * answered by the bootstrap, not by the plugin.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_DEADLINES_MS,
  APP_PLUGIN_LIMITS,
  type HostCallName,
  isProjectRelativePath,
  type PluginCallErrorCode,
  type PluginPermissionCode,
} from '@msm/plugin-api';
import {
  type CallRefusal,
  checkHostCall,
  type GrantedPermissions,
  NO_PERMISSIONS,
  type PermissionLog,
} from '../host-services/permissions';
import {
  isAppMethod,
  type PluginDescription,
  type SandboxCallback,
  type SandboxMethod,
  type SandboxRequest,
  type SandboxWorkerMessage,
} from './protocol';
import { type BootstrapInit, bootstrapSource } from './worker-bootstrap';

/** Request deadlines in milliseconds (ADR 0035 D4; ADR 0137 D7 for the app points). */
export const SANDBOX_DEADLINES: Readonly<Record<SandboxMethod, number>> = Object.freeze({
  lower: 2000,
  data: 2000,
  validate: 5000,
  build: 5000,
  import: 30_000,
  run: 120_000,
  supports: 1000,
  searchData: 2000,
  command: APP_PLUGIN_DEADLINES_MS.command,
  // A view answers in 100 ms to feel instant (the soft line, counted as slow); 2 s is the hard one.
  render: 2000,
  viewEvent: 2000,
  fix: APP_PLUGIN_DEADLINES_MS.command,
  aiTool: 30_000,
  tryItTool: 2000,
  exportStep: APP_PLUGIN_DEADLINES_MS.exportStep,
  hook: APP_PLUGIN_DEADLINES_MS.hook,
  liveViewDraw: 1000,
  // Dev mode's state handover (plugin API 1.32.0): a failure only means a fresh start.
  devState: 1000,
});

/** How long the host may take to answer one of the plugin's calls. */
export const HOST_CALL_DEADLINES_MS: Readonly<Record<HostCallName, number>> = Object.freeze({
  'project.info': 5000,
  'project.list': 5000,
  'project.get': 5000,
  'project.problems': 5000,
  'assets.list': 10_000,
  'assets.read': 10_000,
  'storage.get': 5000,
  'storage.set': 5000,
  'storage.remove': 5000,
  'storage.keys': 5000,
  'network.fetch': APP_PLUGIN_DEADLINES_MS.fetch + 5000,
  // The user chooses in a dialog: as long as they like, within reason.
  'files.pick': 10 * 60_000,
  'files.save': 10 * 60_000,
  'clipboard.copyText': 5000,
});

/** Calls that work only while the plugin answers something the user just did (ADR 0137 D4). */
export const USER_ACTION_CALLS: ReadonlySet<HostCallName> = new Set<HostCallName>([
  'files.pick',
  'files.save',
  'clipboard.copyText',
]);

/** Calls that carry bytes or values past the usual 256 KB message (their own limits). */
export const HOST_CALL_MESSAGE_BYTES: Readonly<Partial<Record<HostCallName, number>>> =
  Object.freeze({
    'files.save': 32 * 1024 * 1024 + 64 * 1024,
    'network.fetch': APP_PLUGIN_LIMITS.fetchResponseBytes + 64 * 1024,
    'storage.set': APP_PLUGIN_LIMITS.storageBytes + 64 * 1024,
  });

/** How many of a plugin's calls may be out at once. */
export const HOST_CALLS_IN_FLIGHT = 16;

/** Changes one returned changeset may hold (ADR 0137 D5; B847); more is `plugin.too-large`. */
export const CHANGESET_MAX_CHANGES = 1000;

/** The operations of a changeset change (`ChangeSetChange`). */
const CHANGE_OPS: ReadonlySet<string> = new Set([
  'add',
  'set',
  'unset',
  'rename',
  'remove',
  'write-asset',
  'remove-asset',
]);

/** A namespace of a project (`@msm/core`'s `NAMESPACE_PATTERN`). */
const NAMESPACE = /^[a-z0-9_.-]+$/;

/** One changeset in an app point's answer, and whether it may only answer a user action. */
interface ReturnedChangeset {
  readonly changeset: unknown;
  /** A command's or a fix's: applied only as the answer to a user action (D5). */
  readonly asked: boolean;
}

const objectOf = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

/**
 * The changesets an app point's answer carries (ADR 0137 D5): a command's `changeset`, a fix's
 * answer, an AI tool's `changeset` (a card in the helper's tray), a hook's suggestions and a
 * view event's `result.changeset` (B851: an event answers a user action).
 */
function returnedChangesets(method: SandboxMethod, value: unknown): ReturnedChangeset[] {
  const answer = objectOf(value);
  switch (method) {
    case 'command':
      return answer?.changeset === undefined ? [] : [{ changeset: answer.changeset, asked: true }];
    case 'fix':
      return value === null || value === undefined ? [] : [{ changeset: value, asked: true }];
    case 'aiTool':
      return answer?.changeset === undefined ? [] : [{ changeset: answer.changeset, asked: false }];
    case 'viewEvent': {
      const result = objectOf(answer?.result);
      return result?.changeset === undefined ? [] : [{ changeset: result.changeset, asked: true }];
    }
    case 'hook': {
      const suggestions = answer?.suggestions;
      if (!Array.isArray(suggestions)) return [];
      return suggestions.map((suggestion) => ({
        changeset: objectOf(suggestion)?.changeset,
        asked: false,
      }));
    }
    default:
      return [];
  }
}

/** Why one change cannot be applied whatever the project holds, or `undefined`. */
function changeShapeRefusal(change: unknown): string | undefined {
  const entry = objectOf(change);
  if (entry === undefined || typeof entry.op !== 'string' || !CHANGE_OPS.has(entry.op)) {
    return 'A change is not one MCSuperMods knows.';
  }
  if (entry.op === 'write-asset' || entry.op === 'remove-asset') {
    const namespace = entry.namespace;
    const path = entry.path;
    if (
      typeof namespace !== 'string' ||
      !NAMESPACE.test(namespace) ||
      typeof path !== 'string' ||
      !isProjectRelativePath(path)
    ) {
      return `A change names a file outside the mod (${JSON.stringify(`${String(namespace)}/${String(path)}`)}).`;
    }
    const bytes = entry.bytes;
    if (
      entry.op === 'write-asset' &&
      !(
        ArrayBuffer.isView(bytes) && Object.prototype.toString.call(bytes) === '[object Uint8Array]'
      )
    ) {
      return 'A picture or sound has no bytes.';
    }
  }
  return undefined;
}

/**
 * Whether every change of a view event's changeset edits a value of the element the view is
 * open on: an ordinary edit, which needs no `project:write` (ADR 0137 D5; B851).
 */
function editsOpenElementOnly(
  changes: readonly unknown[],
  openElementId: string | undefined,
): boolean {
  return (
    openElementId !== undefined &&
    changes.every((change) => {
      const entry = objectOf(change);
      return (entry?.op === 'set' || entry?.op === 'unset') && entry.elementId === openElementId;
    })
  );
}

/**
 * The host's gate on the changesets an answer carries (ADR 0137 D4, D5; B847), the same in the
 * plugin kit's test host: not a changeset (`plugin.bad-request`), no `project:write`
 * (`plugin.permission-denied`), a command's or a fix's answer that answers no user action
 * (`plugin.change-not-asked`), more than {@link CHANGESET_MAX_CHANGES} changes
 * (`plugin.too-large`), a change MCSuperMods does not know or a file outside the mod
 * (`plugin.bad-request`); and a command's `openView` that answers no user action
 * (`plugin.change-not-asked`) or names no view (`plugin.bad-request`, B852). `null` when the
 * answer may go on (it is still checked against the project before anything is changed).
 *
 * @param action - The request's user action token, when it answers one.
 * @param openElementId - For a view event: the element the view is open on (its edits are
 *   ordinary edits, allowed without `project:write`).
 */
export function returnedChangesetRefusal(
  method: SandboxMethod,
  value: unknown,
  granted: GrantedPermissions,
  action: string | undefined,
  openElementId?: string,
): CallRefusal | null {
  for (const { changeset, asked } of returnedChangesets(method, value)) {
    const shape = objectOf(changeset);
    if (shape === undefined || typeof shape.title !== 'string' || !Array.isArray(shape.changes)) {
      return { code: 'plugin.bad-request', message: 'A change it gave back is not a changeset.' };
    }
    const ordinaryEdit =
      method === 'viewEvent' && editsOpenElementOnly(shape.changes, openElementId);
    if (!ordinaryEdit && !granted.codes.has('project:write')) {
      return {
        code: 'plugin.permission-denied',
        message: 'It may not change your mod: it was not allowed to when it was added.',
      };
    }
    if (asked && action === undefined) {
      return {
        code: 'plugin.change-not-asked',
        message: 'It tried to change your mod when nobody asked it to.',
      };
    }
    if (shape.changes.length > CHANGESET_MAX_CHANGES) {
      return {
        code: 'plugin.too-large',
        message: `It tried to make ${shape.changes.length} changes at once; at most ${CHANGESET_MAX_CHANGES} are allowed.`,
      };
    }
    for (const change of shape.changes) {
      const reason = changeShapeRefusal(change);
      if (reason !== undefined) return { code: 'plugin.bad-request', message: reason };
    }
  }
  return openViewRefusal(method, value, action);
}

/** The longest view id a command's `openView` may name. */
const OPEN_VIEW_ID_MAX = 256;

/**
 * A command's `openView` (B852): a window opens only as the answer to the user's action, never
 * from a command the host ran on its own (`plugin.change-not-asked`), and it names a view by its
 * id (`plugin.bad-request`). Which view, and whether another window is open, the app decides.
 */
function openViewRefusal(
  method: SandboxMethod,
  value: unknown,
  action: string | undefined,
): { code: PluginCallErrorCode; message: string } | null {
  if (method !== 'command') return null;
  const openView = objectOf(value)?.openView;
  if (openView === undefined) return null;
  if (typeof openView !== 'string' || openView === '' || openView.length > OPEN_VIEW_ID_MAX) {
    return { code: 'plugin.bad-request', message: 'It asked to open a window without naming one.' };
  }
  if (action === undefined) {
    return {
      code: 'plugin.change-not-asked',
      message: 'It tried to open a window when nobody asked it to.',
    };
  }
  return null;
}

/**
 * The app requests the host sends only to a plugin granted a permission (ADR 0137 D4; B854): an
 * AI tool runs only with `ai:tools`. Mirrored in the plugin kit's `rules.ts`.
 */
export const APP_REQUEST_PERMISSIONS: Readonly<
  Partial<Record<SandboxMethod, PluginPermissionCode>>
> = Object.freeze({ aiTool: 'ai:tools' });

/**
 * Why the host does not send an app request to a plugin, or `null`: the request needs a
 * permission the plugin was not granted ({@link APP_REQUEST_PERMISSIONS}).
 */
export function appRequestRefusal(
  method: SandboxMethod,
  granted: GrantedPermissions,
): CallRefusal | null {
  const permission = APP_REQUEST_PERMISSIONS[method];
  if (permission === undefined || granted.codes.has(permission)) return null;
  return {
    code: 'plugin.permission-denied',
    message: `It was not allowed to do this when it was added (${permission}).`,
  };
}

/** The idle heartbeat: a ping after `intervalMs` of nothing asked, answered within `answerMs`. */
export interface HeartbeatOptions {
  intervalMs: number;
  answerMs: number;
}

/** Every 5 s of idle, 3 s to answer. */
export const DEFAULT_HEARTBEAT: HeartbeatOptions = Object.freeze({
  intervalMs: 5000,
  answerMs: 3000,
});

/** View answers over the soft line this many times in a row make a plugin slow. */
export const SLOW_VIEWS_IN_A_ROW = 3;

/** Why a plugin that missed the heartbeat was stopped (shown in Settings > Plugins). */
export const BUSY_MESSAGE =
  'This plugin is busy: it kept working when nothing had asked it to, and was stopped.';

/** How long a plugin may take to report `ready` (plan B154: 10 s, then `plugin.timeout`). */
export const SANDBOX_START_DEADLINE_MS = 10_000;

/** The part of a `Worker` the host uses (a test double in Node). */
export interface WorkerLike {
  postMessage(message: unknown, transfer?: unknown[]): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  addEventListener(type: 'error', listener: (event: { message?: string }) => void): void;
  terminate(): void;
}

/** A failed call or start: `code` is one of the plan's `plugin.*` codes. */
export class SandboxError extends Error {
  /** The `plugin.*` code. */
  readonly code: string;

  /**
   * @param code - `plugin.timeout`, `plugin.crashed`, `plugin.bad-result` or `plugin.unavailable`.
   * @param message - What happened.
   */
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'SandboxError';
  }
}

/** Handlers for the callbacks a request may make (exporter sink and problem reporter). */
export interface CallHooks {
  writeFile?(path: string, contents: Uint8Array): void | Promise<void>;
  report?(problem: unknown): void;
  /**
   * Drops the request when aborted (a command's **Stop**, B846): it rejects with
   * `plugin.timeout` and the worker keeps running; an answer that comes later is ignored.
   */
  signal?: AbortSignal;
  /**
   * At the deadline, drop the request instead of stopping the plugin (a command that never
   * answers, ADR 0137 D7, B846). The idle heartbeat then finds a plugin that is really busy.
   */
  keepOnDeadline?: boolean;
}

/** A running plugin worker. */
export interface PluginWorker {
  /** Resolves with the plugin's description, or rejects if it fails before registering. */
  readonly ready: Promise<PluginDescription>;
  /** `starting`, `ready`, `failed` (timeout or crash; the worker is gone) or `terminated`. */
  readonly state: 'starting' | 'ready' | 'failed' | 'terminated';
  /** The error that failed the worker, once `state` is `failed`. */
  readonly failure: SandboxError | null;
  /**
   * Sends one request; rejects with a {@link SandboxError} on a deadline, crash or bad
   * result. Resolves only after every `writeFile` hook the request triggered has settled.
   */
  call(
    method: SandboxMethod,
    args: unknown[],
    deadlineMs?: number,
    hooks?: CallHooks,
  ): Promise<unknown>;
  /** Stops the worker; pending calls reject with `plugin.unavailable`. */
  terminate(): void;
  /** Subscribes to the worker failing (not to {@link terminate}); returns an unsubscribe function. */
  onFail(listener: (error: SandboxError) => void): () => void;
  /**
   * Protocol 2: hands a `Canvas` node's or a canvas live view's `OffscreenCanvas` to the worker
   * (transferred; the plugin gets it through `input.canvas(nodeId)`).
   */
  handCanvas(instance: string, nodeId: string, canvas: unknown): void;
  /** Whether the last {@link SLOW_VIEWS_IN_A_ROW} view answers each took more than 100 ms. */
  readonly slow: boolean;
  /** Subscribes to {@link slow} changing; returns an unsubscribe function. */
  onSlow(listener: (slow: boolean) => void): () => void;
}

/** One of a plugin's calls that passed the checks, for the host's services. */
export interface HostCallInput {
  name: HostCallName;
  args: unknown[];
  /** The host's token when the request answers a user action, else `undefined`. */
  action: string | undefined;
}

/** Answers the plugin's calls that passed the checks; a rejection with a `code` is passed on. */
export type HostCallHandler = (call: HostCallInput) => Promise<unknown>;

/** A refusal a service may throw, passed to the worker as it is. */
export class HostCallError extends Error {
  readonly code: PluginCallErrorCode;

  constructor(code: PluginCallErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'HostCallError';
  }
}

/**
 * A rough size of a message in bytes (string characters, `Uint8Array` bytes, 8 a number),
 * stopping once past `limit`.
 */
export function estimateBytes(value: unknown, limit = Number.POSITIVE_INFINITY): number {
  let total = 0;
  const stack: unknown[] = [value];
  const seen = new Set<object>();
  while (stack.length > 0 && total <= limit) {
    const item = stack.pop();
    if (typeof item === 'string') total += item.length + 2;
    else if (typeof item === 'number' || typeof item === 'boolean') total += 8;
    else if (item instanceof Uint8Array) total += item.byteLength;
    else if (ArrayBuffer.isView(item)) total += item.byteLength;
    else if (item !== null && typeof item === 'object') {
      if (seen.has(item)) continue;
      seen.add(item);
      if (Array.isArray(item)) {
        total += 2;
        for (const entry of item) stack.push(entry);
      } else {
        for (const [key, entry] of Object.entries(item)) {
          total += key.length + 4;
          stack.push(entry);
        }
      }
    } else total += 4;
  }
  return total;
}

/** Options of {@link createPluginWorker}. */
export interface CreatePluginWorkerOptions {
  /** Deadline for the `ready` message (default {@link SANDBOX_START_DEADLINE_MS}). */
  startDeadlineMs?: number;
  /** Starts a worker from the full script text; the default uses a `blob:` URL. */
  spawn?(source: string, name: string): WorkerLike;
  /** The worker's name in developer tools (default `msm-plugin`). */
  name?: string;
  /** Protocol 2: the plugin's id and its own words, given to the bootstrap at start. */
  init?: Partial<BootstrapInit>;
  /** Protocol 2: what the plugin may reach; every call is checked against it (default nothing). */
  granted?: GrantedPermissions;
  /** Protocol 2: answers the calls that passed the checks (default: every call unavailable). */
  hostCalls?: HostCallHandler;
  /** Protocol 2: refused calls are recorded here. */
  log?: PermissionLog;
  /** The idle heartbeat (default {@link DEFAULT_HEARTBEAT}); `false` turns it off. */
  heartbeat?: HeartbeatOptions | false;
}

interface BlobWorkerGlobals {
  Blob: new (parts: string[], options: { type: string }) => unknown;
  URL: { createObjectURL(blob: unknown): string; revokeObjectURL(url: string): void };
  Worker: new (url: string, options?: { name?: string }) => WorkerLike;
}

/** Starts a dedicated classic worker from a `blob:` URL of `source` (ADR 0035 D1). */
export function spawnBlobWorker(source: string, name = 'msm-plugin'): WorkerLike {
  const globals = globalThis as unknown as BlobWorkerGlobals;
  const url = globals.URL.createObjectURL(new globals.Blob([source], { type: 'text/javascript' }));
  try {
    return new globals.Worker(url, { name });
  } finally {
    // The worker has already resolved its script URL; revoking it keeps nothing alive.
    globals.URL.revokeObjectURL(url);
  }
}

const isUint8Array = (value: unknown): value is Uint8Array => value instanceof Uint8Array;

/** Whether `value` is JSON or `Uint8Array` all the way down (the host's own check, ADR 0035 D3). */
export function isCloneableResult(value: unknown, depth = 0): boolean {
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
      if (Array.isArray(value)) return value.every((item) => isCloneableResult(item, depth + 1));
      const proto = Object.getPrototypeOf(value) as unknown;
      if (proto !== Object.prototype && proto !== null) return false;
      return Object.values(value as Record<string, unknown>).every(
        (item) => item === undefined || isCloneableResult(item, depth + 1),
      );
    }
    default:
      return false;
  }
}

interface Pending {
  resolve(value: unknown): void;
  reject(error: SandboxError): void;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** The method, its deadline and the plugin's time left on it. */
  method: SandboxMethod;
  deadlineMs: number;
  remainingMs: number;
  startedAt: number;
  /** Protocol 2: the host calls of this request still out (its deadline stands still). */
  outstanding: number;
  /** Protocol 2: the host's user action token, when the request answers one. */
  action: string | undefined;
  /** A view event's: the element the view is open on (its edits are ordinary edits). */
  openElementId: string | undefined;
  /** When the request was sent, for the slow views. */
  sentAt: number;
  hooks: CallHooks | undefined;
  /** `writeFile` hooks still running; the call settles after them. */
  writes: Promise<void>[];
  /** The first hook failure, which fails the call. */
  hookError: SandboxError | null;
}

/**
 * Starts a worker running the bootstrap followed by `code` (a plugin bundle that calls
 * `defineMsmPlugin` once).
 */
export function createPluginWorker(
  code: string,
  options: CreatePluginWorkerOptions = {},
): PluginWorker {
  const name = options.name ?? 'msm-plugin';
  const worker = (options.spawn ?? spawnBlobWorker)(
    `${bootstrapSource(options.init)}${code}\n`,
    name,
  );
  const granted = options.granted ?? NO_PERMISSIONS;
  const heartbeat = options.heartbeat === undefined ? DEFAULT_HEARTBEAT : options.heartbeat;
  const pending = new Map<number, Pending>();
  const failListeners = new Set<(error: SandboxError) => void>();
  const slowListeners = new Set<(slow: boolean) => void>();
  let nextId = 1;
  let state: PluginWorker['state'] = 'starting';
  let failure: SandboxError | null = null;
  let callsOut = 0;
  let slowInARow = 0;
  let slow = false;
  let resolveReady!: (description: PluginDescription) => void;
  let rejectReady!: (error: SandboxError) => void;
  const ready = new Promise<PluginDescription>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // Callers that never await `ready` must not see an unhandled rejection.
  ready.catch(() => undefined);

  // ---- The idle heartbeat (ADR 0137 D7) ----
  let pingTimer: ReturnType<typeof setTimeout> | undefined;
  let answerTimer: ReturnType<typeof setTimeout> | undefined;
  let pingId = 0;
  let awaitedPong = 0;
  const stopHeartbeat = (): void => {
    clearTimeout(pingTimer);
    clearTimeout(answerTimer);
    pingTimer = undefined;
    answerTimer = undefined;
    awaitedPong = 0;
  };
  const scheduleHeartbeat = (): void => {
    if (heartbeat === false || state !== 'ready' || pending.size > 0) return;
    if (pingTimer !== undefined || answerTimer !== undefined) return;
    pingTimer = setTimeout(() => {
      pingTimer = undefined;
      if (state !== 'ready' || pending.size > 0) return;
      pingId += 1;
      awaitedPong = pingId;
      try {
        worker.postMessage({ type: 'ping', id: pingId });
      } catch {
        return;
      }
      answerTimer = setTimeout(() => {
        answerTimer = undefined;
        if (awaitedPong === 0 || pending.size > 0) return;
        stop(new SandboxError('plugin.timeout', BUSY_MESSAGE), 'failed');
      }, heartbeat.answerMs);
    }, heartbeat.intervalMs);
  };

  const stop = (error: SandboxError, nextState: 'failed' | 'terminated'): void => {
    if (state === 'failed' || state === 'terminated') return;
    state = nextState;
    worker.terminate();
    clearTimeout(startTimer);
    stopHeartbeat();
    rejectReady(error);
    const unavailable =
      nextState === 'failed'
        ? new SandboxError('plugin.unavailable', `The plugin stopped: ${error.message}`)
        : error;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(unavailable);
    }
    pending.clear();
    if (nextState === 'failed') {
      failure = error;
      for (const listener of failListeners) listener(error);
    }
  };

  const startTimer = setTimeout(() => {
    stop(
      new SandboxError(
        'plugin.timeout',
        `The plugin did not start within ${options.startDeadlineMs ?? SANDBOX_START_DEADLINE_MS} ms.`,
      ),
      'failed',
    );
  }, options.startDeadlineMs ?? SANDBOX_START_DEADLINE_MS);

  /** Starts (or restarts) a request's deadline with the plugin's time left on it. */
  const armDeadline = (id: number, entry: Pending): void => {
    clearTimeout(entry.timer);
    entry.startedAt = Date.now();
    entry.timer = setTimeout(() => {
      if (pending.get(id) !== entry) return;
      const error = new SandboxError(
        'plugin.timeout',
        `${entry.method} did not answer within ${entry.deadlineMs} ms.`,
      );
      if (entry.hooks?.keepOnDeadline === true) {
        drop(id, entry, error);
        return;
      }
      pending.delete(id);
      entry.reject(error);
      stop(error, 'failed');
    }, entry.remainingMs);
  };

  /** Gives up on one request and leaves the worker running (B846). */
  const drop = (id: number, entry: Pending, error: SandboxError): void => {
    if (pending.get(id) !== entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    entry.reject(error);
    scheduleHeartbeat();
  };

  const noteViewTime = (entry: Pending): void => {
    if (entry.method !== 'render' && entry.method !== 'viewEvent') return;
    const late = Date.now() - entry.sentAt > APP_PLUGIN_DEADLINES_MS.viewSoft;
    slowInARow = late ? slowInARow + 1 : 0;
    const next = slowInARow >= SLOW_VIEWS_IN_A_ROW;
    if (next !== slow) {
      slow = next;
      for (const listener of slowListeners) listener(slow);
    }
  };

  const settle = (id: number, outcome: SandboxError | { value: unknown }): void => {
    const entry = pending.get(id);
    if (entry === undefined) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    noteViewTime(entry);
    void Promise.allSettled(entry.writes).then(() => {
      if (outcome instanceof SandboxError) entry.reject(outcome);
      else if (entry.hookError !== null) entry.reject(entry.hookError);
      else entry.resolve(outcome.value);
    });
    scheduleHeartbeat();
  };

  const onCallback = (message: SandboxCallback): void => {
    const entry = pending.get(message.id);
    if (entry === undefined || !Array.isArray(message.args)) return;
    if (message.op === 'writeFile') {
      const [path, contents] = message.args;
      if (typeof path !== 'string' || !isUint8Array(contents)) {
        entry.hookError ??= new SandboxError(
          'plugin.bad-result',
          'writeFile needs a path and Uint8Array contents.',
        );
        return;
      }
      if (!isProjectRelativePath(path)) {
        entry.hookError ??= new SandboxError(
          'plugin.bad-result',
          `writeFile path ${JSON.stringify(path)} is not a safe relative path.`,
        );
        return;
      }
      const write = entry.hooks?.writeFile;
      if (write === undefined) return;
      entry.writes.push(
        Promise.resolve()
          .then(() => write(path, contents))
          .catch((error: unknown) => {
            entry.hookError ??= new SandboxError(
              'plugin.crashed',
              `writeFile ${path} failed: ${error instanceof Error ? error.message : String(error)}`,
            );
          }),
      );
    } else if (message.op === 'report') {
      entry.hooks?.report?.(message.args[0]);
    }
  };

  // ---- Protocol 2: the plugin's calls to the host ----
  const answer = (id: number, outcome: CallRefusal | { value: unknown }): void => {
    if (state !== 'ready') return;
    const message =
      'code' in outcome
        ? { type: 'answer', id, ok: false, code: outcome.code, message: outcome.message }
        : { type: 'answer', id, ok: true, value: outcome.value };
    try {
      worker.postMessage(message);
    } catch (error) {
      try {
        worker.postMessage({
          type: 'answer',
          id,
          ok: false,
          code: 'plugin.too-large',
          message: `The answer could not be sent: ${error instanceof Error ? error.message : String(error)}`,
        });
      } catch {
        // The worker is gone.
      }
    }
  };
  const refuse = (id: number, name: string, refusal: CallRefusal): void => {
    options.log?.record(name, refusal.code);
    answer(id, refusal);
  };

  const onCall = (message: Record<string, unknown>): void => {
    const id = message.id;
    if (typeof id !== 'number' || !Number.isInteger(id)) return;
    const name = String(message.name);
    const args = message.args;
    const requestId = message.request;
    const entry = typeof requestId === 'number' ? pending.get(requestId) : undefined;
    if (entry === undefined || !isAppMethod(entry.method)) {
      refuse(id, name, {
        code: 'plugin.bad-request',
        message:
          'A call must be made while the host waits for one of the plugin’s answers; this one came after it, or between them.',
      });
      return;
    }
    if (!Array.isArray(args)) {
      refuse(id, name, {
        code: 'plugin.bad-request',
        message: `${name} needs a list of arguments.`,
      });
      return;
    }
    const sizeLimit =
      HOST_CALL_MESSAGE_BYTES[name as HostCallName] ?? APP_PLUGIN_LIMITS.messageBytes;
    if (estimateBytes(args, sizeLimit) > sizeLimit) {
      refuse(id, name, {
        code: 'plugin.too-large',
        message: `The call ${name} is over ${Math.round(sizeLimit / 1024)} KB.`,
      });
      return;
    }
    const refusal = checkHostCall(name, args, granted);
    if (refusal !== null) {
      refuse(id, name, refusal);
      return;
    }
    const callName = name as HostCallName;
    if (USER_ACTION_CALLS.has(callName) && entry.action === undefined) {
      refuse(id, name, {
        code: 'plugin.permission-denied',
        message: `${name} works only when the user has just asked the plugin for something.`,
      });
      return;
    }
    if (callsOut >= HOST_CALLS_IN_FLIGHT) {
      refuse(id, name, {
        code: 'plugin.bad-request',
        message: `At most ${HOST_CALLS_IN_FLIGHT} calls may be out at once.`,
      });
      return;
    }
    const handler = options.hostCalls;
    if (handler === undefined) {
      refuse(id, name, {
        code: 'plugin.unavailable',
        message: `The host cannot answer ${name} here.`,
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
    const finish = (outcome: CallRefusal | { value: unknown }): void => {
      if (done) return;
      done = true;
      clearTimeout(callTimer);
      callsOut -= 1;
      entry.outstanding -= 1;
      if ('code' in outcome) options.log?.record(name, outcome.code);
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
      .then(() => handler({ name: callName, args, action: entry.action }))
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

  worker.addEventListener('message', (event) => {
    const message = event.data as SandboxWorkerMessage;
    if (message === null || typeof message !== 'object') return;
    switch (message.type) {
      case 'ready':
        if (state !== 'starting') return;
        state = 'ready';
        clearTimeout(startTimer);
        resolveReady(message.description);
        scheduleHeartbeat();
        return;
      case 'fatal':
        stop(new SandboxError('plugin.crashed', String(message.message)), 'failed');
        return;
      case 'callback':
        onCallback(message);
        return;
      case 'call':
        onCall(message as unknown as Record<string, unknown>);
        return;
      case 'pong':
        if (message.id === awaitedPong) {
          awaitedPong = 0;
          clearTimeout(answerTimer);
          answerTimer = undefined;
          scheduleHeartbeat();
        }
        return;
      case 'response': {
        if (typeof message.id !== 'number') return;
        const entry = pending.get(message.id);
        if (!message.ok) {
          const code =
            message.code === 'plugin.bad-result' ? 'plugin.bad-result' : 'plugin.crashed';
          settle(message.id, new SandboxError(code, String(message.message)));
        } else if (!isCloneableResult(message.value)) {
          settle(
            message.id,
            new SandboxError('plugin.bad-result', 'The result is not JSON or Uint8Array.'),
          );
        } else if (
          entry !== undefined &&
          isAppMethod(entry.method) &&
          estimateBytes(message.value, APP_PLUGIN_LIMITS.messageBytes) >
            APP_PLUGIN_LIMITS.messageBytes
        ) {
          settle(
            message.id,
            new SandboxError(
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
            options.log?.record(entry.method, refusal.code);
            settle(message.id, new SandboxError(refusal.code, refusal.message));
          } else {
            settle(message.id, { value: message.value });
          }
        }
        return;
      }
    }
  });
  worker.addEventListener('error', (event) => {
    stop(
      new SandboxError('plugin.crashed', event.message ?? 'The plugin worker crashed.'),
      'failed',
    );
  });

  /** A view event's open element: the id of its input's `element`, sent by the host. */
  const openElementOf = (method: SandboxMethod, args: unknown[]): string | undefined => {
    if (method !== 'viewEvent') return undefined;
    const id = (args[2] as { element?: { id?: unknown } } | undefined)?.element?.id;
    return typeof id === 'string' ? id : undefined;
  };

  /** The user action token of an app request: its context's `action`. */
  const actionOf = (method: SandboxMethod, args: unknown[]): string | undefined => {
    if (!isAppMethod(method)) return undefined;
    const context = args[args.length - 1] as { action?: unknown } | undefined;
    return typeof context?.action === 'string' && context.action !== ''
      ? context.action
      : undefined;
  };

  return {
    ready,
    get state() {
      return state;
    },
    get failure() {
      return failure;
    },
    get slow() {
      return slow;
    },
    call(method, args, deadlineMs = SANDBOX_DEADLINES[method], hooks) {
      if (state === 'failed' || state === 'terminated') {
        return Promise.reject(
          new SandboxError(
            'plugin.unavailable',
            failure === null
              ? 'The plugin is not running.'
              : `The plugin is not running: ${failure.message}`,
          ),
        );
      }
      // An app request that needs a permission it was not granted never reaches the worker.
      const refused = appRequestRefusal(method, granted);
      if (refused !== null) {
        options.log?.record(method, refused.code);
        return Promise.reject(new SandboxError(refused.code, refused.message));
      }
      const id = nextId++;
      // A request in flight is not idle: no heartbeat until it is answered.
      stopHeartbeat();
      return new Promise<unknown>((resolve, reject) => {
        const entry: Pending = {
          resolve,
          reject,
          timer: undefined,
          method,
          deadlineMs,
          remainingMs: deadlineMs,
          startedAt: Date.now(),
          outstanding: 0,
          action: actionOf(method, args),
          openElementId: openElementOf(method, args),
          sentAt: Date.now(),
          hooks,
          writes: [],
          hookError: null,
        };
        const signal = hooks?.signal;
        if (signal?.aborted === true) {
          reject(new SandboxError('plugin.timeout', 'The request was stopped.'));
          scheduleHeartbeat();
          return;
        }
        pending.set(id, entry);
        armDeadline(id, entry);
        signal?.addEventListener(
          'abort',
          () => drop(id, entry, new SandboxError('plugin.timeout', 'The request was stopped.')),
          { once: true },
        );
        const request: SandboxRequest = { type: 'request', id, method, args };
        try {
          worker.postMessage(request);
        } catch (error) {
          pending.delete(id);
          clearTimeout(entry.timer);
          reject(
            new SandboxError(
              'plugin.bad-result',
              `The request could not be sent: ${error instanceof Error ? error.message : String(error)}`,
            ),
          );
          scheduleHeartbeat();
        }
      });
    },
    terminate() {
      stop(
        new SandboxError('plugin.unavailable', 'The plugin worker was terminated.'),
        'terminated',
      );
    },
    onFail(listener) {
      failListeners.add(listener);
      return () => {
        failListeners.delete(listener);
      };
    },
    onSlow(listener) {
      slowListeners.add(listener);
      return () => {
        slowListeners.delete(listener);
      };
    },
    handCanvas(instance, nodeId, canvas) {
      if (state !== 'ready') return;
      worker.postMessage({ type: 'canvas', instance, nodeId, canvas }, [canvas]);
    },
  };
}
