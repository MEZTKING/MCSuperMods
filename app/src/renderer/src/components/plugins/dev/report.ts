/**
 * The plugin inspector's sections worked out for one plugin (ADR 0137 D11, B859), and **Copy as
 * a report**: the same sections as plain text, for a bug report or the plugin maker's notes.
 * No React: the panel draws {@link InspectorReport}, the tests read it.
 *
 * @packageDocumentation
 */

import {
  APP_POINT_NAMES,
  type AppPointName,
  EXPERIMENTAL_POINTS,
  HOST_CALL_PERMISSIONS,
  type Json,
  type Plugin,
  type PluginPermissionCode,
  type Problem,
  type ViewNode,
} from '@msm/plugin-api';
import type { DevPlugin } from '../../../../../shared/platform';
import { collectPluginCommands, type PluginPointEntry } from '../../../commands/plugin-commands';
import type { ExternalPluginState } from '../../../plugins/external-plugins';
import type { DeniedCall } from '../../../plugins/host-services/permissions';

import { API_STABILITY } from './api-stability';
import type { HostCallCount, TracedView, TraceLine, TraceRestart } from './trace';

/** What the report reads of the running plugins (`PluginRegistry`). */
export interface ReportRegistry {
  readonly states: readonly ExternalPluginState[];
  readonly plugins: readonly Plugin[];
  appPoints(point: AppPointName): readonly PluginPointEntry[];
  permissionLog(pluginId: string): { readonly recent: readonly DeniedCall[] } | undefined;
  granted(
    pluginId: string,
  ):
    | { readonly codes: ReadonlySet<PluginPermissionCode>; readonly hosts: ReadonlySet<string> }
    | undefined;
}

/** What the report reads of the trace (`InspectorTrace`). */
export interface ReportTrace {
  requests(pluginId: string): readonly TraceLine[];
  hostCalls(pluginId: string): readonly HostCallCount[];
  views(pluginId: string): readonly TracedView[];
  restarts(pluginId: string): readonly TraceRestart[];
}

/** One line of the hook log (B855). */
export interface ReportHookLine {
  at: number;
  id: string;
  on: string;
  outcome: string;
  line: string;
}

/** What a plugin keeps: its app-wide store and the open mod's (`null`: no mod open). */
export interface StoredValues {
  app: Record<string, Json>;
  project: Record<string, Json> | null;
}

/** Everything one report is made from. */
export interface ReportInput {
  pluginId: string;
  registry: ReportRegistry;
  trace: ReportTrace;
  /** The folder in dev mode, when the plugin is being built. */
  dev?: DevPlugin;
  /** What it keeps, once read. */
  storage?: StoredValues | null;
  /** The hooks skipped or failed (B855's `HookLog.linesOf`). */
  hookLines?: readonly ReportHookLine[];
  /** `Ctrl` or `Cmd`, for the commands' notes. */
  modKey?: string;
}

/** One app point or content point the plugin gave, with the ids of its entries. */
export interface FoundPoint {
  point: string;
  ids: string[];
  experimental: boolean;
}

/** One permission: granted, how often used, and how often a call without it was refused. */
export interface PermissionRow {
  permission: string;
  granted: boolean;
  used: number;
  denied: number;
}

/** The inspector's sections for one plugin. */
export interface InspectorReport {
  pluginId: string;
  name: string;
  version: string;
  state: string;
  beingBuilt: boolean;
  path?: string;
  found: FoundPoint[];
  refused: Problem[];
  messages: readonly TraceLine[];
  slow: number;
  late: number;
  restarts: readonly TraceRestart[];
  permissions: PermissionRow[];
  denied: readonly DeniedCall[];
  calls: readonly HostCallCount[];
  views: readonly TracedView[];
  storage: StoredValues | null;
  problems: Problem[];
  hookLines: readonly ReportHookLine[];
  experimental: string[];
  deprecated: { name: string; note: string }[];
  /** Whether the sources were read (only for a plugin being built). */
  sourcesRead: boolean;
}

const KINDLESS_CONTENT = [
  'elementKinds',
  'elementTemplates',
  'projectStarters',
  'examples',
  'validators',
  'importers',
  'exporters',
] as const;

const idOf = (data: Readonly<Record<string, unknown>>): string => {
  for (const key of ['id', 'name', 'kind', 'title']) {
    const value = data[key];
    if (typeof value === 'string' && value !== '') return value;
  }
  return '(no id)';
};

/** Works out the inspector's sections for one plugin. */
export function inspectorReport(input: ReportInput): InspectorReport {
  const { pluginId, registry, trace } = input;
  const state = registry.states.find((item) => item.id === pluginId);
  const manifest = input.dev?.manifest ?? null;

  // Contributions found: the app points of the running plugin, then its content points.
  const found: FoundPoint[] = [];
  for (const point of APP_POINT_NAMES) {
    const ids = registry
      .appPoints(point)
      .filter((item) => item.pluginId === pluginId)
      .map((item) => idOf(item.entry.data));
    if (ids.length > 0) {
      found.push({ point, ids, experimental: EXPERIMENTAL_POINTS.includes(point) });
    }
  }
  const facade = registry.plugins.find((plugin) => plugin.id === pluginId);
  for (const point of KINDLESS_CONTENT) {
    const items = facade?.contributes[point] ?? [];
    if (items.length > 0) {
      found.push({
        point,
        ids: items.map((item) => (item as { id?: string }).id ?? '(no id)'),
        experimental: false,
      });
    }
  }

  // Refused: what the host did not take, with the reason.
  const names = new Map(registry.states.map((item) => [item.id, item.name]));
  const commandNotes = collectPluginCommands({
    commands: registry.appPoints('commands'),
    shortcuts: registry.appPoints('shortcuts'),
    names,
    ...(input.modKey === undefined ? {} : { modKey: input.modKey }),
  }).notes.filter((note) => note.pluginId === pluginId);
  const stateProblems = state?.problems ?? [];
  const refused: Problem[] = [
    ...stateProblems.filter((problem) => problem.severity !== 'info'),
    ...commandNotes.map(
      (note): Problem => ({ severity: 'warning', code: note.code, message: note.message }),
    ),
  ];

  // Permissions: granted, used (calls that reached a service) and denied.
  const calls = trace.hostCalls(pluginId);
  const denied = registry.permissionLog(pluginId)?.recent ?? [];
  const granted = registry.granted(pluginId);
  const rows = new Map<string, PermissionRow>();
  const row = (permission: string): PermissionRow => {
    let found = rows.get(permission);
    if (found === undefined) {
      found = { permission, granted: false, used: 0, denied: 0 };
      rows.set(permission, found);
    }
    return found;
  };
  for (const code of granted?.codes ?? []) row(code).granted = true;
  for (const call of calls) row(HOST_CALL_PERMISSIONS[call.name]).used += call.count;
  for (const call of denied) {
    const permission = HOST_CALL_PERMISSIONS[call.name as keyof typeof HOST_CALL_PERMISSIONS];
    row(permission ?? call.name).denied += 1;
  }
  const permissions = [...rows.values()].sort((a, b) =>
    a.permission < b.permission ? -1 : a.permission > b.permission ? 1 : 0,
  );

  // Experimental and deprecated members: the sources' imports, the points used, the manifest.
  const experimental = new Set<string>();
  const deprecated: { name: string; note: string }[] = [];
  for (const name of input.dev?.apiNames ?? []) {
    const entry = API_STABILITY[name];
    if (entry === undefined) continue;
    if (entry.experimental) experimental.add(name);
    if (entry.deprecated !== undefined) deprecated.push({ name, note: entry.deprecated });
  }
  for (const point of found) if (point.experimental) experimental.add(`point ${point.point}`);
  const declared = manifest?.manifestVersion === 2 ? (manifest.experimental ?? []) : [];
  for (const point of declared) experimental.add(`point ${point}`);
  for (const problem of stateProblems) {
    if (problem.code === 'plugin.deprecated-api') {
      deprecated.push({ name: problem.path ?? '(member)', note: problem.message });
    }
  }

  const messages = trace.requests(pluginId);
  return {
    pluginId,
    name: state?.name ?? manifest?.name ?? pluginId,
    version: state?.version ?? manifest?.version ?? '',
    state:
      state === undefined
        ? 'not started'
        : state.stopped !== undefined
          ? `stopped (${state.stopped.reason})`
          : state.state,
    beingBuilt: input.dev !== undefined,
    ...(input.dev === undefined ? {} : { path: input.dev.path }),
    found,
    refused,
    messages,
    slow: messages.filter((line) => line.slow).length,
    late: messages.filter((line) => line.late).length,
    restarts: trace.restarts(pluginId),
    permissions,
    denied,
    calls,
    views: trace.views(pluginId),
    storage: input.storage ?? null,
    problems: [...stateProblems, ...(input.dev?.problems ?? [])].filter(
      (problem, index, all) =>
        all.findIndex(
          (other) => other.code === problem.code && other.message === problem.message,
        ) === index,
    ),
    hookLines: input.hookLines ?? [],
    experimental: [...experimental].sort(),
    deprecated,
    sourcesRead: input.dev !== undefined,
  };
}

/** How many nodes a tree has. */
export function nodeCount(node: unknown): number {
  if (node === null || typeof node !== 'object') return 0;
  let count = typeof (node as { type?: unknown }).type === 'string' ? 1 : 0;
  for (const value of Object.values(node as Record<string, unknown>)) {
    if (Array.isArray(value)) for (const item of value) count += nodeCount(item);
    else if (value !== null && typeof value === 'object') count += nodeCount(value);
  }
  return count;
}

/** A tree as indented lines: each node's type, id and short text. */
export function treeOutline(node: ViewNode | null, limit = 200): string[] {
  const lines: string[] = [];
  const walk = (value: unknown, depth: number): void => {
    if (lines.length >= limit || value === null || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (typeof record.type === 'string') {
      const id = typeof record.id === 'string' ? ` #${record.id}` : '';
      const text = ['label', 'text', 'title']
        .map((key) => record[key])
        .find((item): item is string => typeof item === 'string');
      const words = text === undefined ? '' : ` “${text.slice(0, 40)}”`;
      lines.push(`${'  '.repeat(depth)}${record.type}${id}${words}`);
      depth += 1;
    }
    for (const item of Object.values(record)) {
      if (Array.isArray(item)) for (const child of item) walk(child, depth);
      else if (item !== null && typeof item === 'object') walk(item, depth);
    }
  };
  walk(node, 0);
  if (lines.length >= limit) lines.push('…');
  return lines;
}

const time = (at: number): string => new Date(at).toISOString().slice(11, 23);
const ms = (value: number): string => `${Math.round(value)} ms`;

/** The message line as the inspector shows it. */
export function messageLine(line: TraceLine): string {
  const what = line.name === null ? line.method : `${line.method} ${line.name}`;
  const marks = [line.slow ? 'slow' : '', line.late ? 'late' : ''].filter(Boolean).join(', ');
  const outcome = line.ok ? '' : ` failed: ${line.code ?? ''} ${line.message ?? ''}`.trimEnd();
  return `${time(line.at)} ${what}: ${ms(line.ms)} of ${ms(line.deadlineMs)}${
    marks === '' ? '' : ` (${marks})`
  }${outcome}`;
}

const json = (value: unknown, max = 2000): string => {
  const text = JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

/** The report as plain text (**Copy as a report**). */
export function reportText(report: InspectorReport, now = new Date()): string {
  const out: string[] = [];
  out.push(`Plugin inspector report: ${report.name} (${report.pluginId}) ${report.version}`.trim());
  out.push(`Made ${now.toISOString()}. State: ${report.state}.`);
  if (report.beingBuilt) out.push(`Being built, loaded from ${report.path ?? 'its folder'}.`);
  const section = (title: string, lines: readonly string[]): void => {
    out.push('', `## ${title}`);
    out.push(...(lines.length === 0 ? ['None.'] : lines));
  };
  section(
    'Contributions found',
    report.found.map(
      (point) =>
        `${point.point}${point.experimental ? ' (experimental)' : ''}: ${point.ids.join(', ')}`,
    ),
  );
  section(
    'Contributions refused',
    report.refused.map((problem) => `${problem.code}: ${problem.message}`),
  );
  section('Starts after a change', [
    ...report.restarts.map(
      (restart) =>
        `${time(restart.changedAt)} ${restart.ok ? 'started' : 'did not start'} ${ms(restart.ms)} after the save (${restart.events} file ${restart.events === 1 ? 'event' : 'events'})${restart.message === undefined ? '' : `: ${restart.message}`}`,
    ),
  ]);
  section('Messages', [
    `${report.messages.length} kept, ${report.slow} slow, ${report.late} late.`,
    ...report.messages.map(messageLine),
  ]);
  section(
    'Permissions',
    report.permissions.map(
      (row) =>
        `${row.permission}: ${row.granted ? 'granted' : 'not granted'}, used ${row.used}, denied ${row.denied}`,
    ),
  );
  section(
    'Denied calls',
    report.denied.map((call) => `${time(call.at)} ${call.name}: ${call.code}`),
  );
  section(
    'Views',
    report.views.flatMap((view) => [
      `${view.viewId} (${view.instance}), ${view.held === null ? 0 : nodeCount(view.held.tree)} nodes${view.lost === undefined ? '' : `, not followed: ${view.lost}`}`,
      ...treeOutline(view.held?.tree ?? null, 60).map((line) => `  ${line}`),
    ]),
  );
  section(
    'Storage',
    report.storage === null
      ? ['Not read.']
      : [
          `App: ${json(report.storage.app)}`,
          `This mod: ${report.storage.project === null ? 'no mod open' : json(report.storage.project)}`,
        ],
  );
  section('Problems', [
    ...report.problems.map((problem) => `${problem.severity} ${problem.code}: ${problem.message}`),
    ...report.hookLines.map(
      (line) => `${time(line.at)} hook ${line.on} ${line.id} ${line.outcome}: ${line.line}`,
    ),
  ]);
  section('Experimental and deprecated members used', [
    ...report.experimental.map((name) => `experimental: ${name}`),
    ...report.deprecated.map((entry) => `deprecated: ${entry.name} (${entry.note})`),
    ...(report.sourcesRead ? [] : ['Its sources were not read (only a plugin being built).']),
  ]);
  return `${out.join('\n')}\n`;
}
