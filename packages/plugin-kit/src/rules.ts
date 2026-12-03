/**
 * The app's rules for a plugin, as the kit applies them: the limits main puts on a plugin's
 * files and packages (B843, `app/src/shared/ipc-channels.ts` and `plugin-packages.ts`), the
 * rules the renderer checks a plugin's description with (`app/src/renderer/src/plugins/
 * manifest.ts`) and the host's rules for protocol 2 (B842, `sandbox/host.ts`).
 *
 * The kit may import only `@msm/plugin-api`, so what the app keeps outside it is mirrored here;
 * `test/contract.test.ts` compares every table with the app's own, so the two cannot drift
 * without a failing test.
 *
 * @packageDocumentation
 */

import {
  APP_PLUGIN_DEADLINES_MS,
  APP_PLUGIN_LIMITS,
  type AppPointName,
  type AppSandboxMethod,
  type ContentCapability,
  type HostCallName,
  isProjectRelativePath,
  type PluginCallErrorCode,
  type PluginPermissionCode,
} from '@msm/plugin-api';

/** The limits main puts on a plugin's files and on a `.msmplugin` package. */
export const PLUGIN_FILE_LIMITS = Object.freeze({
  /** The bundle (`main`), in bytes. */
  mainBytes: 4 * 1024 * 1024,
  /** One schema file, in bytes. */
  schemaBytes: 8 * 1024 * 1024,
  /** Schema files in one manifest. */
  schemas: 16,
  /** The manifest's `data` file, in bytes. */
  dataBytes: 1024 * 1024,
  /** One `locales/<language>.json` file, in bytes. */
  localeBytes: 256 * 1024,
  /** Locale files in one manifest. */
  locales: 32,
  /** The manifest, in bytes. */
  manifestBytes: 64 * 1024,
  /** A package, packed, in bytes. */
  packageBytes: 20 * 1024 * 1024,
  /** A package, unpacked (every file together), in bytes. */
  unpackedBytes: 60 * 1024 * 1024,
  /** Files and folders in one package. */
  packageFiles: 2000,
  /** Characters of one path inside a package. */
  pathLength: 512,
} as const);

/** The file extension of a plugin package (ADR 0137 D8, D9). */
export const PACKAGE_EXTENSION = 'msmplugin';

/** The manifest's file name, at the plugin folder's and the package's root. */
export const MANIFEST_FILE = 'msm-plugin.json';

const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses.
const BAD_CHARACTERS = /[\u0000-\u001f\u007f<>:"|?*\\]/;

/**
 * Whether `name` is a path main accepts inside a package (as main's `isSafePackagePath`):
 * relative, `/` separated, no `.`, `..` or empty segment, nothing Windows refuses, no segment
 * ending in a dot or a space. A trailing `/` marks a folder.
 */
export function isSafePackagePath(name: string): boolean {
  if (name.length === 0 || name.length > PLUGIN_FILE_LIMITS.pathLength) return false;
  const path = name.endsWith('/') ? name.slice(0, -1) : name;
  if (path.length === 0 || path.startsWith('/') || BAD_CHARACTERS.test(path)) return false;
  return path
    .split('/')
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.endsWith('.') &&
        !segment.endsWith(' ') &&
        !WINDOWS_RESERVED.test(segment),
    );
}

/** For each app point: the field that names an entry and the function it must have (the app's `APP_POINT_RULES`). */
export const APP_POINT_RULES: Readonly<
  Record<AppPointName, { key: string | null; fn: string | null; namespaced: boolean }>
> = Object.freeze({
  commands: { key: 'id', fn: 'run', namespaced: true },
  shortcuts: { key: 'command', fn: null, namespaced: true },
  homeRows: { key: null, fn: null, namespaced: false },
  settingsPages: { key: 'id', fn: null, namespaced: true },
  studioLayouts: { key: 'kind', fn: null, namespaced: true },
  studioSections: { key: 'id', fn: null, namespaced: true },
  views: { key: 'id', fn: 'render', namespaced: true },
  liveViews: { key: 'kind', fn: null, namespaced: true },
  fixes: { key: 'code', fn: 'fix', namespaced: true },
  aiTools: { key: 'name', fn: 'run', namespaced: false },
  themes: { key: 'id', fn: null, namespaced: true },
  tryItTools: { key: 'id', fn: 'use', namespaced: true },
  exportSteps: { key: 'id', fn: 'step', namespaced: true },
  hooks: { key: 'id', fn: 'run', namespaced: true },
  text: { key: 'language', fn: null, namespaced: false },
});

/** The function each content point's entry must have (the app's `REQUIRED_FUNCTIONS`). */
export const REQUIRED_FUNCTIONS: Readonly<Record<ContentCapability, string>> = Object.freeze({
  elementKinds: 'lower',
  elementTemplates: 'data',
  projectStarters: 'build',
  examples: 'build',
  validators: 'validate',
  exporters: 'run',
  importers: 'import',
});

/** String fields each content point's entry must have. */
export const REQUIRED_STRINGS: Readonly<Record<ContentCapability, readonly string[]>> =
  Object.freeze({
    elementKinds: ['id', 'schema', 'folder'],
    elementTemplates: ['id', 'kind', 'title', 'description', 'category'],
    projectStarters: ['id', 'title', 'description', 'category'],
    examples: ['id', 'title', 'description', 'kind', 'category'],
    validators: ['id'],
    exporters: ['id', 'displayName'],
    importers: ['id', 'displayName'],
  });

/** String-list fields each content point's entry must have. */
export const REQUIRED_STRING_ARRAYS: Readonly<Record<ContentCapability, readonly string[]>> =
  Object.freeze({
    elementKinds: [],
    elementTemplates: [],
    projectStarters: ['layers', 'requiresKinds'],
    examples: ['requiresKinds'],
    validators: ['kinds'],
    exporters: ['layers'],
    importers: ['extensions'],
  });

/** Points a third-party plugin cannot use: ignored with a warning (version 1 also `commands`). */
export const UNSUPPORTED_POINTS_V1: readonly string[] = Object.freeze([
  'editors',
  'commands',
  'targets',
]);

/** The same for a version 2 manifest. */
export const UNSUPPORTED_POINTS_V2: readonly string[] = Object.freeze(['editors', 'targets']);

/**
 * The namespace a contribution id starts with: the text before the first `:`, `.`, `-`, `_` or
 * `/` (`sample:greeting`, `sample.empty-message` and `sample-greeting` are all `sample`).
 */
export function contributionNamespace(id: string): string {
  return id.split(/[:./_-]/)[0] ?? id;
}

/** The namespace of a plugin id: its first `.`-separated segment. */
export function pluginIdNamespace(id: string): string {
  return id.split('.')[0] ?? id;
}

/** A request a host sends a plugin: the content methods of protocol 1 and the app methods of protocol 2. */
export type SandboxMethod =
  | 'lower'
  | 'data'
  | 'build'
  | 'validate'
  | 'import'
  | 'run'
  | 'supports'
  | 'searchData'
  | AppSandboxMethod;

/** Request deadlines in milliseconds (the app's `SANDBOX_DEADLINES`, ADR 0035 D4 and ADR 0137 D7). */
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
  render: 2000,
  viewEvent: 2000,
  fix: APP_PLUGIN_DEADLINES_MS.command,
  aiTool: 30_000,
  tryItTool: 2000,
  exportStep: APP_PLUGIN_DEADLINES_MS.exportStep,
  hook: APP_PLUGIN_DEADLINES_MS.hook,
  liveViewDraw: 1000,
  devState: 1000,
});

/** The app methods of protocol 2. */
export const APP_METHODS: ReadonlySet<string> = new Set<AppSandboxMethod>([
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
]);

/** How long the host may take to answer one of the plugin's calls (the app's `HOST_CALL_DEADLINES_MS`). */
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
  'files.pick': 10 * 60_000,
  'files.save': 10 * 60_000,
  'clipboard.copyText': 5000,
});

/** Calls that work only while the plugin answers something the user just did (the app's `USER_ACTION_CALLS`). */
export const USER_ACTION_CALLS: ReadonlySet<HostCallName> = new Set<HostCallName>([
  'files.pick',
  'files.save',
  'clipboard.copyText',
]);

/** Calls that carry more than the usual 256 KB message (the app's `HOST_CALL_MESSAGE_BYTES`). */
export const HOST_CALL_MESSAGE_BYTES: Readonly<Partial<Record<HostCallName, number>>> =
  Object.freeze({
    'files.save': 32 * 1024 * 1024 + 64 * 1024,
    'network.fetch': APP_PLUGIN_LIMITS.fetchResponseBytes + 64 * 1024,
    'storage.set': APP_PLUGIN_LIMITS.storageBytes + 64 * 1024,
  });

/** How many of a plugin's calls may be out at once (the app's `HOST_CALLS_IN_FLIGHT`). */
export const HOST_CALLS_IN_FLIGHT = 16;

/** The host services' own limits (the app's `host-services/`). */
export const SERVICE_LIMITS = Object.freeze({
  /** The longest storage key. */
  storageKey: 256,
  /** The largest asset read in one call. */
  assetReadBytes: 16 * 1024 * 1024,
  /** The largest file saved in one call. */
  saveFileBytes: 32 * 1024 * 1024,
  /** The longest text copied in one call. */
  copyTextLength: 1024 * 1024,
  /** The largest request body sent through the broker. */
  fetchBodyBytes: 10 * 1024 * 1024,
} as const);

/** The Tier 1 points a manifest's `data` file may hold (the app's `DATA_FILE_POINTS`). */
export const DATA_FILE_POINTS: readonly AppPointName[] = Object.freeze([
  'shortcuts',
  'homeRows',
  'settingsPages',
  'studioLayouts',
  'studioSections',
  'themes',
  'liveViews',
]);

/**
 * The app requests the host sends only to a plugin granted a permission (the app's
 * `APP_REQUEST_PERMISSIONS` in `sandbox/host.ts`, B854): an AI tool runs only with `ai:tools`.
 */
export const APP_REQUEST_PERMISSIONS: Readonly<
  Partial<Record<SandboxMethod, PluginPermissionCode>>
> = Object.freeze({ aiTool: 'ai:tools' });

/**
 * Why the host does not send an app request (the app's `appRequestRefusal`): it needs a
 * permission that was not granted (`plugin.permission-denied`); `null` when it may go.
 */
export function appRequestRefusal(
  method: SandboxMethod,
  granted: { readonly codes: ReadonlySet<PluginPermissionCode> },
): { code: PluginCallErrorCode; message: string } | null {
  const permission = APP_REQUEST_PERMISSIONS[method];
  if (permission === undefined || granted.codes.has(permission)) return null;
  return {
    code: 'plugin.permission-denied',
    message: `It was not allowed to do this when it was added (${permission}).`,
  };
}

/** Changes one returned changeset may hold (the app's `CHANGESET_MAX_CHANGES`, ADR 0137 D5). */
export const CHANGESET_MAX_CHANGES = 1000;

const CHANGE_OPS: ReadonlySet<string> = new Set([
  'add',
  'set',
  'unset',
  'rename',
  'remove',
  'write-asset',
  'remove-asset',
]);

const NAMESPACE = /^[a-z0-9_.-]+$/;

const objectOf = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

/** The changesets an app point's answer carries, and whether each may only answer a user action. */
function returnedChangesets(
  method: SandboxMethod,
  value: unknown,
): { changeset: unknown; asked: boolean }[] {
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
 * The host's gate on the changesets an answer carries (the app's `returnedChangesetRefusal` in
 * `sandbox/host.ts`, ADR 0137 D4, D5; B847): not a changeset (`plugin.bad-request`), no
 * `project:write` (`plugin.permission-denied`; a view event's edits of the element it is open on
 * are ordinary edits and need none, B851), a command's or a fix's answer to no user action
 * (`plugin.change-not-asked`), more than {@link CHANGESET_MAX_CHANGES} changes
 * (`plugin.too-large`), a change the app does not know or a file outside the mod
 * (`plugin.bad-request`), a command's `openView` that answers no user action
 * (`plugin.change-not-asked`) or names no view (`plugin.bad-request`, B852); `null` when the
 * answer may go on.
 */
export function returnedChangesetRefusal(
  method: SandboxMethod,
  value: unknown,
  granted: { readonly codes: ReadonlySet<PluginPermissionCode> },
  action: string | undefined,
  openElementId?: string,
): { code: PluginCallErrorCode; message: string } | null {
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
