/**
 * Protocol 2 between the host and a plugin's worker: the messages ADR 0137 adds to those of
 * ADR 0035 D3, as types the app (B842) and `@msm/plugin-kit`'s test host (B844) share so they
 * cannot drift. Everything that crosses is structured-clone data: JSON, `Uint8Array` and, for
 * canvases only, a transferred `OffscreenCanvas`. Since 1.31.0.
 *
 * - Host to worker: requests for the app points ({@link AppSandboxMethod}), answers to the
 *   worker's calls, canvases and heartbeat pings.
 * - Worker to host: responses, calls to the host ({@link HostCallName}, checked against the
 *   plugin's permissions in the host, with paging, a deadline and 256 KB a message) and pongs.
 * - View trees after the first travel as path patches ({@link ViewUpdate}); field values are
 *   held by the host.
 *
 * The content methods of protocol 1 (`lower`, `data`, `build`, `validate`, `run`, `import`,
 * `supports`, `searchData`) and their messages are unchanged.
 *
 * @packageDocumentation
 */

import type { ImportedFile } from '../contributions';
import type { Json, ResourceLocation } from '../json';
import type { Element } from '../model';
import type { Problem } from '../problems';
import type { TargetFacts } from '../target';
import type { AiToolResult } from './ai-tools';
import type { Changeset } from './changeset';
import type { CommandResult } from './commands';
import type {
  AssetSummary,
  ElementQuery,
  ElementSummary,
  Page,
  PageRequest,
  PickFileOptions,
  PluginFetchRequest,
  PluginFetchResponse,
  PluginSelection,
  ProjectInfo,
  SaveFileOptions,
  StorageScope,
} from './context';
import type { ExportStepInput, ExportStepResult } from './export-steps';
import type { HookEvent, HookResult } from './hooks';
import type { LiveViewDrawInput } from './live-views';
import type { PluginCallErrorCode, PluginPermissionCode } from './permissions';
import type { TryItAction, TryItHit } from './try-it';
import type { ViewEventInput, ViewEventResult, ViewRenderInput, ViewUpdate } from './views';

/**
 * The protocol version of ADR 0137; protocol 1 is ADR 0035's.
 *
 * @experimental
 */
export const SANDBOX_PROTOCOL_VERSION = 2 as const;

/**
 * The data part of {@link PluginContext}, sent with every app request; the worker's bootstrap
 * builds the context's functions from host calls.
 *
 * @experimental
 */
export interface CallContextData {
  /** The facts of the open project's target. */
  target: TargetFacts;
  /** The plugin's settings values. */
  settings: Readonly<Record<string, Json>>;
  /** The language of the plugin's words. */
  language: string;
  /** The open and selected elements, for a user action. */
  selection?: PluginSelection;
  /** For a command from an element's menu: that element. */
  elementId?: ResourceLocation;
  /**
   * Set when the request answers a user action: an opaque token the host checks when a
   * changeset comes back (absent: a changeset is refused with `plugin.change-not-asked`).
   */
  action?: string;
}

/**
 * {@link ViewRenderInput} as data: the bootstrap adds `canvas`.
 *
 * @experimental
 */
export type ViewRenderData = Omit<ViewRenderInput, 'canvas'>;

/**
 * The requests protocol 2 adds, host to worker.
 *
 * @experimental
 */
export type AppSandboxMethod =
  | 'command'
  | 'render'
  | 'viewEvent'
  | 'fix'
  | 'aiTool'
  | 'tryItTool'
  | 'exportStep'
  | 'hook'
  | 'liveViewDraw'
  | 'devState';

/**
 * The arguments of each {@link AppSandboxMethod}. A view is named by its id and an instance id
 * the host gives each open copy of it.
 *
 * @experimental
 */
export interface AppSandboxArgs {
  /** Run a command. */
  command: [commandId: string, context: CallContextData];
  /** Render a view. */
  render: [viewId: string, instance: string, input: ViewRenderData, context: CallContextData];
  /** Send a view an event from one of its nodes. */
  viewEvent: [viewId: string, instance: string, input: ViewEventInput, context: CallContextData];
  /** Work out a fix. */
  fix: [code: string, problem: Problem, context: CallContextData];
  /** Run an AI tool with its checked input. */
  aiTool: [name: string, input: Json, context: CallContextData];
  /** Use a Try it tool. */
  tryItTool: [toolId: string, hit: TryItHit, context: CallContextData];
  /** Run an export step. */
  exportStep: [stepId: string, input: ExportStepInput, context: CallContextData];
  /** Run a hook. */
  hook: [hookId: string, event: HookEvent, context: CallContextData];
  /** Draw one frame of a canvas live view (the canvas was handed over before). */
  liveViewDraw: [
    kind: string,
    instance: string,
    input: LiveViewDrawInput,
    context: CallContextData,
  ];
  /**
   * Dev mode only (since 1.32.0): `save` asks the worker about to stop for
   * `AppContributions.devState.save`'s value (`value` is `null`); `restore` hands it to the
   * worker that replaces it. No context: neither function may call the host.
   */
  devState: [op: 'save' | 'restore', value: Json];
}

/**
 * The answer value of each {@link AppSandboxMethod}; `null` stands for nothing returned.
 *
 * @experimental
 */
export interface AppSandboxResults {
  /** What `run` returned. */
  command: CommandResult | null;
  /** The tree, whole or as patches. */
  render: ViewUpdate;
  /** What `onEvent` returned, and the tree rendered after it. */
  viewEvent: { result: ViewEventResult | null; update: ViewUpdate };
  /** The fix's changeset. */
  fix: Changeset | null;
  /** The tool's result. */
  aiTool: AiToolResult;
  /** The tool's actions. */
  tryItTool: TryItAction[];
  /** The step's result. */
  exportStep: ExportStepResult;
  /** The hook's result. */
  hook: HookResult | null;
  /** Drawn. */
  liveViewDraw: null;
  /** What `save` returned; `null` after `restore`, or when the plugin has no `devState`. */
  devState: Json;
}

/**
 * Host to worker: one app request.
 *
 * @typeParam M - The method.
 * @experimental
 */
export interface AppSandboxRequest<M extends AppSandboxMethod = AppSandboxMethod> {
  /** Always `request`. */
  type: 'request';
  /** Unique among the host's requests to this worker. */
  id: number;
  /** The method. */
  method: M;
  /** Its arguments. */
  args: AppSandboxArgs[M];
}

/**
 * Worker to host: the answer to one app request.
 *
 * @typeParam M - The method.
 * @experimental
 */
export type AppSandboxResponse<M extends AppSandboxMethod = AppSandboxMethod> =
  | { type: 'response'; id: number; ok: true; value: AppSandboxResults[M] }
  | { type: 'response'; id: number; ok: false; code: string; message: string };

/**
 * The calls a worker may make to the host, each behind the permission in
 * {@link HOST_CALL_PERMISSIONS}.
 *
 * @experimental
 */
export type HostCallName =
  | 'project.info'
  | 'project.list'
  | 'project.get'
  | 'project.problems'
  | 'assets.list'
  | 'assets.read'
  | 'storage.get'
  | 'storage.set'
  | 'storage.remove'
  | 'storage.keys'
  | 'network.fetch'
  | 'files.pick'
  | 'files.save'
  | 'clipboard.copyText';

/**
 * The arguments of each {@link HostCallName}, as the functions of {@link PluginContext} take
 * them.
 *
 * @experimental
 */
export interface HostCallArgs {
  /** {@link ProjectReader.info}. */
  'project.info': [];
  /** {@link ProjectReader.list}. */
  'project.list': [query: ElementQuery];
  /** {@link ProjectReader.get}, at most 100 ids. */
  'project.get': [ids: readonly ResourceLocation[]];
  /** {@link ProjectReader.problems}. */
  'project.problems': [query: PageRequest & { elementIds?: readonly ResourceLocation[] }];
  /** {@link AssetReader.list}. */
  'assets.list': [query: PageRequest & { namespace?: string }];
  /** {@link AssetReader.read}. */
  'assets.read': [namespace: string, path: string];
  /** {@link PluginStorage.get}. */
  'storage.get': [key: string, scope: StorageScope];
  /** {@link PluginStorage.set}. */
  'storage.set': [key: string, value: Json, scope: StorageScope];
  /** {@link PluginStorage.remove}. */
  'storage.remove': [key: string, scope: StorageScope];
  /** {@link PluginStorage.keys}. */
  'storage.keys': [scope: StorageScope];
  /** {@link PluginContext.fetch}. */
  'network.fetch': [request: PluginFetchRequest];
  /** {@link PluginContext.pickFile}. */
  'files.pick': [options: PickFileOptions];
  /** {@link PluginContext.saveFile}. */
  'files.save': [options: SaveFileOptions];
  /** {@link PluginContext.copyText}. */
  'clipboard.copyText': [text: string];
}

/**
 * The answer value of each {@link HostCallName}; `null` stands for nothing returned.
 *
 * @experimental
 */
export interface HostCallResults {
  /** The project in short. */
  'project.info': ProjectInfo;
  /** A page of ids. */
  'project.list': Page<ElementSummary>;
  /** The elements found. */
  'project.get': Element[];
  /** A page of problems. */
  'project.problems': Page<Problem>;
  /** A page of assets. */
  'assets.list': Page<AssetSummary>;
  /** The bytes, or `null`. */
  'assets.read': Uint8Array | null;
  /** The value, or `null`. */
  'storage.get': Json | null;
  /** Nothing. */
  'storage.set': null;
  /** Nothing. */
  'storage.remove': null;
  /** The keys. */
  'storage.keys': string[];
  /** The answer. */
  'network.fetch': PluginFetchResponse;
  /** The file, or `null` when cancelled. */
  'files.pick': ImportedFile | null;
  /** Whether it was saved. */
  'files.save': boolean;
  /** Nothing. */
  'clipboard.copyText': null;
}

/**
 * The permission each host call needs; the host checks it on every call and answers
 * `plugin.permission-denied` without it. Listing assets needs `project:read`; reading their
 * bytes `assets:read`.
 *
 * @experimental
 */
export const HOST_CALL_PERMISSIONS: Readonly<Record<HostCallName, PluginPermissionCode>> =
  Object.freeze({
    'project.info': 'project:read',
    'project.list': 'project:read',
    'project.get': 'project:read',
    'project.problems': 'project:read',
    'assets.list': 'project:read',
    'assets.read': 'assets:read',
    'storage.get': 'storage',
    'storage.set': 'storage',
    'storage.remove': 'storage',
    'storage.keys': 'storage',
    'network.fetch': 'network',
    'files.pick': 'files:pick',
    'files.save': 'files:pick',
    'clipboard.copyText': 'clipboard:write',
  });

/**
 * Worker to host: one call.
 *
 * @typeParam N - The call.
 * @experimental
 */
export interface HostCall<N extends HostCallName = HostCallName> {
  /** Always `call`. */
  type: 'call';
  /** Unique among the worker's calls. */
  id: number;
  /** The id of the host request this call is made for; absent between requests. */
  request?: number;
  /** The call. */
  name: N;
  /** Its arguments. */
  args: HostCallArgs[N];
}

/**
 * Host to worker: the answer to one {@link HostCall}.
 *
 * @typeParam N - The call.
 * @experimental
 */
export type HostCallAnswer<N extends HostCallName = HostCallName> =
  | { type: 'answer'; id: number; ok: true; value: HostCallResults[N] }
  | { type: 'answer'; id: number; ok: false; code: PluginCallErrorCode; message: string };

/**
 * Host to worker: the `OffscreenCanvas` of a `Canvas` node or a canvas live view, transferred.
 * The bootstrap handles it (the plugin has no `postMessage`) and resolves
 * {@link ViewRenderInput.canvas}.
 *
 * @experimental
 */
export interface CanvasHandover {
  /** Always `canvas`. */
  type: 'canvas';
  /** The view or live view instance. */
  instance: string;
  /** The `Canvas` node's id; the kind for a canvas live view. */
  nodeId: string;
  /** The transferred `OffscreenCanvas` (typed `unknown`: the API carries no DOM types). */
  canvas: unknown;
}

/**
 * Host to worker: is the plugin still answering while idle (ADR 0137 D7)? A worker that does
 * not answer with {@link HeartbeatPong} in time is shown as "This plugin is busy" and stopped
 * after a miss.
 *
 * @experimental
 */
export interface HeartbeatPing {
  /** Always `ping`. */
  type: 'ping';
  /** Echoed in the pong. */
  id: number;
}

/**
 * Worker to host: the answer to a {@link HeartbeatPing}, sent by the bootstrap.
 *
 * @experimental
 */
export interface HeartbeatPong {
  /** Always `pong`. */
  type: 'pong';
  /** The ping's id. */
  id: number;
}

/**
 * Any protocol 2 message from the host.
 *
 * @experimental
 */
export type AppHostMessage = AppSandboxRequest | HostCallAnswer | CanvasHandover | HeartbeatPing;

/**
 * Any protocol 2 message from the worker.
 *
 * @experimental
 */
export type AppWorkerMessage = AppSandboxResponse | HostCall | HeartbeatPong;
