/**
 * Permissions: what a third-party plugin may reach beyond the elements it is asked about
 * (ADR 0137 D4). A plugin lists them in its manifest (`permissions`, manifest version 2); the
 * host shows them in plain words before any of the plugin's code runs and checks every call
 * against them in the host, never in the worker alone. Since 1.31.0.
 *
 * @packageDocumentation
 */

/**
 * The code of one permission (ADR 0137 D4). What each gives:
 *
 * - `project:read`: read the open project's elements, asset names and problems, as ids and
 *   pages of at most 100 elements ({@link PluginContext.project}).
 * - `assets:read`: read asset bytes of the open project ({@link PluginContext.assets}).
 * - `project:write`: return changesets ({@link Changeset}), asset writes included.
 * - `network`: `fetch` through the host's broker to the hosts listed with it
 *   ({@link NetworkPermission}, {@link PluginContext.fetch}).
 * - `files:pick`: the host's file dialog; the plugin gets only the chosen file's bytes, or hands
 *   bytes to be saved ({@link PluginContext.pickFile}, {@link PluginContext.saveFile}).
 * - `clipboard:write`: write text to the clipboard on a user action; there is no clipboard read
 *   ({@link PluginContext.copyText}).
 * - `storage`: a key-value store of its own, per plugin, app-wide or per project
 *   ({@link PluginContext.storage}).
 * - `ai:tools`: its `aiTools` are offered to the AI helper.
 * - `game:hooks`: the `beforeExport`, `beforePlay`, `exported` and `playStarted` hooks and
 *   `exportSteps`.
 *
 * A plugin with no permissions can do what plugins could do before 1.31.0.
 *
 * @experimental
 */
export type PluginPermissionCode =
  | 'project:read'
  | 'assets:read'
  | 'project:write'
  | 'network'
  | 'files:pick'
  | 'clipboard:write'
  | 'storage'
  | 'ai:tools'
  | 'game:hooks';

/**
 * Every {@link PluginPermissionCode}, in the order the host lists them.
 *
 * @experimental
 */
export const PLUGIN_PERMISSION_CODES: readonly PluginPermissionCode[] = Object.freeze([
  'project:read',
  'assets:read',
  'project:write',
  'network',
  'files:pick',
  'clipboard:write',
  'storage',
  'ai:tools',
  'game:hooks',
] as const);

/**
 * The `network` permission with the hosts it may reach (ADR 0137 D6): exact lower-case DNS
 * names such as `api.example.com`; no scheme, port, path, wildcard or address literal. Only
 * `https:` to these hosts is allowed, through the host's broker.
 *
 * @example
 * ```json
 * { "code": "network", "hosts": ["api.example.com"] }
 * ```
 *
 * @experimental
 */
export interface NetworkPermission {
  /** Always `network`. */
  code: 'network';
  /** The hosts, at most {@link MANIFEST_LIMITS}`.networkHosts`; no duplicates. */
  hosts: readonly string[];
}

/**
 * One entry of a manifest's `permissions` list: a code, or the `network` permission with its
 * hosts. A bare `"network"` without hosts is refused.
 *
 * @example
 * ```json
 * "permissions": ["project:read", "project:write", { "code": "network", "hosts": ["api.example.com"] }]
 * ```
 *
 * @experimental
 */
export type PluginPermission = Exclude<PluginPermissionCode, 'network'> | NetworkPermission;

/**
 * The permission each extension point needs to be offered at all; points not listed need none
 * of their own (their calls still need the permission of what they reach). `validateManifest`
 * refuses a manifest that declares one of these points without its permission.
 *
 * @experimental
 */
export const POINT_PERMISSIONS: Readonly<Record<'aiTools' | 'exportSteps', PluginPermissionCode>> =
  Object.freeze({ aiTools: 'ai:tools', exportSteps: 'game:hooks' });

/**
 * The error codes a host answers a plugin's call with, and the codes the host reports about a
 * plugin's app points (ADR 0137 D4, D5, D7 and D13).
 *
 * - `plugin.permission-denied`: the call needs a permission the plugin was not granted; it is
 *   logged in the inspector.
 * - `plugin.change-not-asked`: a changeset came without a user action on the plugin's own
 *   command, button, fix or tool.
 * - `plugin.timeout`: a call ran past its deadline.
 * - `plugin.too-large`: a message, view tree, page or picture is over its limit.
 * - `plugin.bad-request`: a call's arguments are not what the call takes.
 * - `plugin.unavailable`: the host has no such call, or the plugin is off.
 * - `plugin.deprecated-api`: the plugin uses a deprecated member (a warning).
 * - `plugin.experimental-not-declared`: the plugin uses an experimental point its manifest does
 *   not list in `experimental`.
 *
 * @experimental
 */
export type PluginCallErrorCode =
  | 'plugin.permission-denied'
  | 'plugin.change-not-asked'
  | 'plugin.timeout'
  | 'plugin.too-large'
  | 'plugin.bad-request'
  | 'plugin.unavailable'
  | 'plugin.deprecated-api'
  | 'plugin.experimental-not-declared';

/**
 * The limits a host applies to everything of ADR 0137 (D3, D4, D7, D9 and the briefs). A
 * plugin over a limit is refused with `plugin.too-large`. The AI helper caps are
 * (verify at implementation).
 *
 * @experimental
 */
export const APP_PLUGIN_LIMITS = Object.freeze({
  /** Nodes in one view tree. */
  viewNodes: 2000,
  /** Depth of one view tree. */
  viewDepth: 32,
  /** Characters in one string of a view tree. */
  viewStringLength: 4096,
  /** Bytes in one message between the worker and the host. */
  messageBytes: 256 * 1024,
  /** Elements, problems or assets in one page of a project read. */
  projectPageSize: 100,
  /** Width of a `Canvas`, in pixels. */
  canvasWidth: 1024,
  /** Height of a `Canvas`, in pixels. */
  canvasHeight: 1024,
  /** Frames a second a `Canvas` is shown at, at most. */
  canvasFramesPerSecond: 30,
  /** Commands one plugin may add. */
  commandsPerPlugin: 50,
  /** Home rows one plugin may add. */
  homeRows: 1,
  /** Cards in one Home row. */
  homeRowCards: 12,
  /** Bytes of one picture (Home card, `Picture` node, Try it tool). */
  pictureBytes: 64 * 1024,
  /** Bytes one plugin may keep in its storage, app-wide and per project together. */
  storageBytes: 5 * 1024 * 1024,
  /** Bytes of one network answer. */
  fetchResponseBytes: 10 * 1024 * 1024,
  /** Network requests one plugin may make a minute. */
  fetchPerMinute: 60,
  /** Actions one use of a Try it tool may return. */
  tryItActionsPerUse: 64,
  /** Characters of one plugin's AI tool descriptions and schemas. */
  aiToolCharactersPerPlugin: 1500,
  /** Characters of every plugin's AI tool descriptions and schemas together. */
  aiToolCharactersInAll: 6000,
} as const);

/**
 * The deadlines a host gives a plugin's calls, in milliseconds (ADR 0137 D7). The calls of
 * ADR 0035 D4 keep their own.
 *
 * @experimental
 */
export const APP_PLUGIN_DEADLINES_MS = Object.freeze({
  /** A command's `run`; the host shows "Stop" after {@link APP_PLUGIN_DEADLINES_MS}`.commandStopShown`. */
  command: 10_000,
  /** When a running command shows "Working… Stop". */
  commandStopShown: 1000,
  /** A view's `render` or event; past it three times in a row the host says "This is slow". */
  viewSoft: 100,
  /** A hook. Opening and saving never wait for one. */
  hook: 2000,
  /** An export step. */
  exportStep: 30_000,
  /** A network request through the broker. */
  fetch: 30_000,
  /** How long the host waits after the last edit before `elementChanged`. */
  elementChangedDebounce: 500,
} as const);
