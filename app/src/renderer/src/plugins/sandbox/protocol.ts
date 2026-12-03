/**
 * Message protocol between the renderer host and a plugin worker (ADR 0035 D3). Everything
 * that crosses is JSON or `Uint8Array` (structured clone), and for canvases a transferred
 * `OffscreenCanvas`.
 *
 * Protocol 2 (ADR 0137, B842) adds the app methods, the worker's calls to the host, canvases
 * and the idle heartbeat; their types are `@msm/plugin-api`'s (`src/app/protocol.ts`), shared
 * with `@msm/plugin-kit`'s test host, and re-exported here. Protocol 1's messages are unchanged.
 *
 * @packageDocumentation
 */

import type {
  AppSandboxArgs,
  AppSandboxMethod,
  CanvasHandover,
  HeartbeatPing,
  HeartbeatPong,
  HostCall,
  HostCallAnswer,
  HostCallName,
} from '@msm/plugin-api';

export type {
  AppSandboxArgs,
  AppSandboxMethod,
  CanvasHandover,
  HeartbeatPing,
  HeartbeatPong,
  HostCall,
  HostCallAnswer,
  HostCallName,
};

/** The methods of protocol 1: each names one content contribution function. */
export type ContentSandboxMethod =
  | 'lower'
  | 'data'
  | 'build'
  | 'validate'
  | 'run'
  | 'import'
  | 'supports'
  | 'searchData';

/** Methods the host may call on a plugin worker: protocol 1's and protocol 2's app methods. */
export type SandboxMethod = ContentSandboxMethod | AppSandboxMethod;

/** The app methods of protocol 2 (ADR 0137), in the order of `AppSandboxMethod`. */
export const APP_SANDBOX_METHODS: readonly AppSandboxMethod[] = Object.freeze([
  'command',
  'render',
  'viewEvent',
  'fix',
  'aiTool',
  'tryItTool',
  'exportStep',
  'hook',
  'liveViewDraw',
  'devState',
] as const);

/** Whether `method` is one of protocol 2's app methods. */
export function isAppMethod(method: SandboxMethod): method is AppSandboxMethod {
  return (APP_SANDBOX_METHODS as readonly string[]).includes(method);
}

/**
 * The arguments of each method. `point` and `id` name the contribution; the rest are the
 * function's arguments as data (a target as `TargetFacts`, a registry as a snapshot key plus
 * the snapshot the first time the worker sees that key).
 */
export interface SandboxArgs {
  lower: [kindId: string, element: unknown, target: unknown];
  data: [templateId: string, context: unknown];
  build: [point: 'projectStarters' | 'examples', id: string, context: unknown];
  validate: [
    validatorId: string,
    input: { elements: unknown; target: unknown },
    registryKey: string,
    snapshot: Record<string, string[]> | null,
  ];
  run: [exporterId: string, input: unknown];
  import: [importerId: string, file: unknown, namespace: string];
  /**
   * The plugin's `contributes.searchData()` (plugin API 1.23.0, ADR 0124 D13): plain data,
   * checked by the host with `validateSearchContributions` and the third-party limits.
   */
  searchData: [];
}

/** The arguments of every method of both protocols. */
export type AllSandboxArgs = SandboxArgs & AppSandboxArgs;

/** Host to worker: one request. */
export interface SandboxRequest {
  type: 'request';
  id: number;
  method: SandboxMethod;
  args: unknown[];
}

/** Worker to host: the plugin registered and describes itself. */
export interface SandboxReady {
  type: 'ready';
  description: PluginDescription;
}

/** Worker to host: the answer to one request. */
export type SandboxResponse =
  | { type: 'response'; id: number; ok: true; value: unknown }
  | { type: 'response'; id: number; ok: false; code: string; message: string };

/** Worker to host: an `OutputSink.writeFile` or `ProblemReporter.report` call during a request. */
export interface SandboxCallback {
  type: 'callback';
  id: number;
  op: 'writeFile' | 'report';
  args: unknown[];
}

/** Worker to host: the plugin failed before registering (or never called the register hook). */
export interface SandboxFatal {
  type: 'fatal';
  code: string;
  message: string;
}

/** Any message a worker sends: protocol 1's, and protocol 2's calls to the host and pongs. */
export type SandboxWorkerMessage =
  | SandboxReady
  | SandboxResponse
  | SandboxCallback
  | SandboxFatal
  | HostCall
  | HeartbeatPong;

/** Any message the host sends: requests, and protocol 2's answers, canvases and pings. */
export type SandboxHostMessage = SandboxRequest | HostCallAnswer | CanvasHandover | HeartbeatPing;

/** One contribution as the worker describes it: its data fields plus the names of its functions. */
export interface ContributionDescription {
  data: Record<string, unknown>;
  functions: string[];
}

/** What a plugin worker reports when it is ready. */
export interface PluginDescription {
  id: string;
  apiVersion: string;
  /** Every contribution point the plugin object has, including unsupported ones. */
  contributes: Record<string, ContributionDescription[]>;
  /**
   * Whether `contributes.searchData` is a function (plugin API 1.23.0): the host then asks for
   * the data once with the `searchData` method. Absent from older workers' descriptions.
   */
  searchData?: boolean;
  /**
   * Whether `contributes.devState` has `save` and `restore` (plugin API 1.32.0): dev mode then
   * hands the plugin's own memory across a restart. Absent from older workers' descriptions.
   */
  devState?: boolean;
  /** `2` from a bootstrap that speaks protocol 2 (B842); absent from older ones. */
  protocol?: number;
}
