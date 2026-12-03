/**
 * The hooks and export steps of third-party plugins (ADR 0137 D2 `hooks` and `exportSteps`,
 * D7; B855), between the running plugins ({@link PluginRegistry}) and the open project
 * (`ProjectSession.setPluginHooks`).
 *
 * - **Notifications** (`opened`, `saved`, `exported`, `playStarted`, and `elementChanged` 500 ms
 *   after the last edit, for the kinds a hook names) are sent and never waited for: opening and
 *   saving take no longer with a hook that never answers.
 * - **`beforeExport` and `beforePlay`** are waited for, 2 s a hook at most; their problems carry
 *   the plugin's name, and an error blocks as a validator's does.
 * - **Export steps** run inside the export (`runExport`'s `steps`), 30 s a step; the exporters
 *   check what a step gives back (only its own kinds' files replaced, nothing else changed).
 * - `beforeExport`, `beforePlay`, `exported`, `playStarted` and the steps need `game:hooks`,
 *   checked here before anything is sent.
 * - A hook that misses its deadline is skipped, never waited for again, and leaves a line in
 *   {@link HookLog} (the inspector's, B859); the plugin keeps running (the heartbeat still
 *   finds one that is really busy).
 * - Suggestions go to Things to fix ({@link SuggestionSink}, the app's `PluginSuggestions`):
 *   a stopped plugin's go, and all go when another mod is opened or the mod is closed.
 *
 * Loaded after first paint, from `main.tsx`, through `connectPluginHooks`.
 *
 * @packageDocumentation
 */

import type { ExportStep, ExportStepOutcome } from '@msm/exporters';
import {
  APP_PLUGIN_DEADLINES_MS,
  type HookEvent,
  type HookName,
  type OutputFile,
  type PluginPermissionCode,
  type Problem,
  type ResourceLocation,
  type Target,
  type TargetFacts,
} from '@msm/plugin-api';
import type { SessionPluginHooks } from '../session/project-session';
import { toTargetFacts } from './external-plugins';
import type { AppPointEntry } from './registry';

/** `elementChanged` waits this long after the last edit. */
export const HOOK_DEBOUNCE_MS = 500;

/** At most this many element ids go in one `elementChanged`. */
export const HOOK_CHANGED_IDS_MAX = 1000;

/** At most this many lines are kept in the {@link HookLog}. */
export const HOOK_LOG_KEPT = 200;

/** The hooks that need `game:hooks` (the steps need it too). */
export const GAME_HOOKS: ReadonlySet<HookName> = new Set<HookName>([
  'beforeExport',
  'beforePlay',
  'exported',
  'playStarted',
]);

const GAME_HOOKS_PERMISSION: PluginPermissionCode = 'game:hooks';

const HOOK_NAMES: ReadonlySet<string> = new Set<HookName>([
  'opened',
  'saved',
  'elementChanged',
  ...GAME_HOOKS,
]);

/** What the hooks need from the plugin registry. */
export interface HookRegistry {
  appPoints(point: 'hooks' | 'exportSteps'): AppPointEntry[];
  callApp(
    pluginId: string,
    method: 'hook' | 'exportStep',
    args: unknown[],
    options: { deadlineMs?: number; hooks?: { keepOnDeadline?: boolean } },
  ): Promise<unknown>;
  /** Whether the plugin was granted the permission. */
  mayUse(pluginId: string, code: PluginPermissionCode): boolean;
  /** Whether the kind is one the plugin registered. */
  ownsKind(pluginId: string, kind: string): boolean;
  readonly states: readonly { id: string; name: string; state: string }[];
  subscribe(listener: () => void): () => void;
}

/** Where suggestions wait (the app's `PluginSuggestions`, B847). */
export interface SuggestionSink {
  add(
    pluginId: string,
    pluginName: string,
    suggestions: readonly { sentence?: unknown; changeset?: unknown }[],
  ): unknown;
  removePlugin(pluginId: string): void;
  clear(): void;
}

/** One line of the {@link HookLog}. */
export interface HookLogLine {
  /** When, in milliseconds since the epoch. */
  at: number;
  pluginId: string;
  pluginName: string;
  /** The hook's or the step's id. */
  id: string;
  /** The hook's name, or `exportStep`. */
  on: HookName | 'exportStep';
  /** `skipped` (missed its deadline) or `failed` (an error, a refusal). */
  outcome: 'skipped' | 'failed';
  /** What happened, in a plain sentence. */
  line: string;
}

/**
 * The hooks and steps that were skipped or failed this session, newest last: what the
 * inspector (B859) shows. Kept in memory only.
 */
export class HookLog {
  #lines: readonly HookLogLine[] = Object.freeze([]);
  readonly #listeners = new Set<() => void>();

  /** The lines, oldest first. */
  get lines(): readonly HookLogLine[] {
    return this.#lines;
  }

  /** The lines of one plugin. */
  linesOf(pluginId: string): HookLogLine[] {
    return this.#lines.filter((line) => line.pluginId === pluginId);
  }

  add(line: HookLogLine): void {
    this.#lines = Object.freeze([...this.#lines, line].slice(-HOOK_LOG_KEPT));
    for (const listener of [...this.#listeners]) listener();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}

/** Options of {@link PluginHooks}. */
export interface PluginHooksOptions {
  /** The open project's target, for every request's context; `undefined`: nothing is sent. */
  target(): Target | TargetFacts | undefined;
  /** Where suggestions wait. */
  suggestions?: SuggestionSink;
  /** The log of skipped and failed hooks (default: a new one). */
  log?: HookLog;
  /** Defaults: {@link HOOK_DEBOUNCE_MS}, `APP_PLUGIN_DEADLINES_MS.hook` and `.exportStep`. */
  debounceMs?: number;
  hookDeadlineMs?: number;
  stepDeadlineMs?: number;
  now?(): number;
}

/** A timer that misses its deadline. */
class Late extends Error {}

/** `promise`, or a {@link Late} rejection after `ms`. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Late(`It did not answer within ${ms} ms.`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

const objectOf = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const SEVERITIES: ReadonlySet<string> = new Set(['error', 'warning', 'info']);

/** A worker's problems as problems the app shows, each naming the plugin. */
export function pluginProblems(value: unknown, pluginName: string): Problem[] {
  if (!Array.isArray(value)) return [];
  const out: Problem[] = [];
  for (const item of value.slice(0, 1000)) {
    const entry = objectOf(item);
    if (entry === undefined) continue;
    const { severity, code, message } = entry;
    if (typeof severity !== 'string' || !SEVERITIES.has(severity)) continue;
    if (typeof message !== 'string' || message.trim() === '') continue;
    const text = message.trim().slice(0, 1000);
    const problem: Problem = {
      severity: severity as Problem['severity'],
      code: typeof code === 'string' && code !== '' ? code.slice(0, 200) : 'plugin.problem',
      message: text.startsWith(`${pluginName}: `) ? text : `${pluginName}: ${text}`,
    };
    if (typeof entry.elementId === 'string' && entry.elementId.includes(':')) {
      problem.elementId = entry.elementId as ResourceLocation;
    }
    if (typeof entry.file === 'string') problem.file = entry.file;
    if (typeof entry.path === 'string') problem.path = entry.path;
    out.push(problem);
  }
  return out;
}

const isTimeout = (error: unknown): boolean =>
  error instanceof Late || (objectOf(error)?.code as string | undefined) === 'plugin.timeout';

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/**
 * The plugins' hooks and export steps for one app window. The session calls it at the points a
 * hook fires (`ProjectSession.setPluginHooks`).
 */
export class PluginHooks implements SessionPluginHooks {
  readonly log: HookLog;
  readonly #registry: HookRegistry;
  readonly #options: PluginHooksOptions;
  readonly #pending = new Map<ResourceLocation, string>();
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(registry: HookRegistry, options: PluginHooksOptions) {
    this.#registry = registry;
    this.#options = options;
    this.log = options.log ?? new HookLog();
  }

  notify(event: HookEvent): void {
    if (event.hook === 'opened') {
      // A mod was opened (perhaps the same one again): what waited was for the one before.
      this.reset();
      this.#options.suggestions?.clear();
    }
    for (const entry of this.#hooksFor(event.hook)) {
      void this.#run(entry, event).then((result) => this.#suggest(entry.pluginId, result));
    }
  }

  elementsChanged(changes: readonly { id: ResourceLocation; kind: string }[]): void {
    if (this.#hooksFor('elementChanged').length === 0) return;
    for (const change of changes) this.#pending.set(change.id, change.kind);
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.#flushChanged();
    }, this.#options.debounceMs ?? HOOK_DEBOUNCE_MS);
  }

  async before(
    event: Extract<HookEvent, { hook: 'beforeExport' } | { hook: 'beforePlay' }>,
  ): Promise<Problem[]> {
    const results = await Promise.all(
      this.#hooksFor(event.hook).map(async (entry) => {
        const result = await this.#run(entry, event);
        this.#suggest(entry.pluginId, result);
        return pluginProblems(objectOf(result)?.problems, this.#nameOf(entry.pluginId));
      }),
    );
    return results.flat();
  }

  exportSteps(exporterId: string, target: TargetFacts): readonly ExportStep[] {
    const steps: ExportStep[] = [];
    for (const { pluginId, entry } of this.#registry.appPoints('exportSteps')) {
      if (!this.#registry.mayUse(pluginId, GAME_HOOKS_PERMISSION)) continue;
      const stepId = entry.data.id;
      if (typeof stepId !== 'string') continue;
      const name = this.#nameOf(pluginId);
      const kinds = stringsOf(entry.data.kinds).filter((kind) =>
        this.#registry.ownsKind(pluginId, kind),
      );
      steps.push({
        name,
        kinds,
        run: async ({ files, ownFiles }): Promise<ExportStepOutcome> => {
          const deadline = this.#options.stepDeadlineMs ?? APP_PLUGIN_DEADLINES_MS.exportStep;
          let answer: unknown;
          try {
            answer = await within(
              this.#registry.callApp(
                pluginId,
                'exportStep',
                [
                  stepId,
                  { files, ownFiles, target: toTargetFacts(target), exporterId },
                  this.#context(target),
                ],
                { deadlineMs: deadline, hooks: { keepOnDeadline: true } },
              ),
              deadline,
            );
          } catch (error) {
            const late = isTimeout(error);
            const line = late
              ? `Its export step ${stepId} was skipped: it did not answer within ${deadline / 1000} s.`
              : `Its export step ${stepId} failed: ${messageOf(error)}`;
            this.#note(pluginId, stepId, 'exportStep', late ? 'skipped' : 'failed', line);
            throw new Error(line);
          }
          const result = objectOf(answer) ?? {};
          return {
            ...(Array.isArray(result.add) ? { add: result.add as OutputFile[] } : {}),
            ...(Array.isArray(result.replace) ? { replace: result.replace as OutputFile[] } : {}),
            problems: pluginProblems(result.problems, name),
          };
        },
      });
    }
    return steps;
  }

  /** Forgets the edits waiting for `elementChanged` (another mod opened, or none). */
  reset(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
    this.#pending.clear();
  }

  /** Sends what waited since the last edit, to the hooks naming the changed kinds. */
  #flushChanged(): void {
    const changed = [...this.#pending];
    this.#pending.clear();
    for (const entry of this.#hooksFor('elementChanged')) {
      const kinds = new Set(stringsOf(entry.entry.data.kinds));
      const elementIds = changed
        .filter(([, kind]) => kinds.has(kind))
        .map(([id]) => id)
        .sort()
        .slice(0, HOOK_CHANGED_IDS_MAX);
      if (elementIds.length === 0) continue;
      void this.#run(entry, { hook: 'elementChanged', elementIds }).then((result) =>
        this.#suggest(entry.pluginId, result),
      );
    }
  }

  /** The running plugins' hooks on `hook` they may run. */
  #hooksFor(hook: HookName): AppPointEntry[] {
    return this.#registry.appPoints('hooks').filter(({ pluginId, entry }) => {
      const on = entry.data.on;
      if (typeof on !== 'string' || !HOOK_NAMES.has(on) || on !== hook) return false;
      if (typeof entry.data.id !== 'string') return false;
      return !GAME_HOOKS.has(hook) || this.#registry.mayUse(pluginId, GAME_HOOKS_PERMISSION);
    });
  }

  /** Runs one hook within its deadline; `null` when it was skipped or failed. */
  async #run({ pluginId, entry }: AppPointEntry, event: HookEvent): Promise<unknown> {
    const target = this.#options.target();
    if (target === undefined) return null;
    const hookId = entry.data.id as string;
    const deadline = this.#options.hookDeadlineMs ?? APP_PLUGIN_DEADLINES_MS.hook;
    try {
      return await within(
        this.#registry.callApp(pluginId, 'hook', [hookId, event, this.#context(target)], {
          deadlineMs: deadline,
          hooks: { keepOnDeadline: true },
        }),
        deadline,
      );
    } catch (error) {
      if (isTimeout(error)) {
        this.#note(
          pluginId,
          hookId,
          event.hook,
          'skipped',
          `Its ${event.hook} hook ${hookId} was skipped: it did not answer within ${deadline / 1000} s.`,
        );
      } else {
        this.#note(
          pluginId,
          hookId,
          event.hook,
          'failed',
          `Its ${event.hook} hook ${hookId} failed: ${messageOf(error)}`,
        );
      }
      return null;
    }
  }

  #context(target: Target | TargetFacts): Record<string, unknown> {
    // The registry fills in the plugin's settings and language (B849).
    return { target, settings: {}, language: 'en-GB' };
  }

  #suggest(pluginId: string, result: unknown): void {
    const suggestions = objectOf(result)?.suggestions;
    if (!Array.isArray(suggestions) || suggestions.length === 0) return;
    this.#options.suggestions?.add(
      pluginId,
      this.#nameOf(pluginId),
      suggestions.filter((item) => objectOf(item) !== undefined) as {
        sentence?: unknown;
        changeset?: unknown;
      }[],
    );
  }

  #nameOf(pluginId: string): string {
    return this.#registry.states.find((state) => state.id === pluginId)?.name ?? pluginId;
  }

  #note(
    pluginId: string,
    id: string,
    on: HookLogLine['on'],
    outcome: HookLogLine['outcome'],
    line: string,
  ): void {
    this.log.add({
      at: (this.#options.now ?? Date.now)(),
      pluginId,
      pluginName: this.#nameOf(pluginId),
      id,
      on,
      outcome,
      line,
    });
  }
}

/** What {@link connectPluginHooks} needs from the session. */
export interface HookSession {
  readonly target: Target;
  readonly snapshot: { readonly root: string | null; readonly project: unknown };
  subscribe(listener: (snapshot: { root: string | null }) => void): () => void;
  setPluginHooks(hooks: SessionPluginHooks | null): void;
}

/**
 * Connects the plugins' hooks to the session: the session calls them from now on, a stopped
 * plugin's suggestions go, and every suggestion and waiting edit goes when the open mod
 * changes or closes. Returns the hooks (their {@link PluginHooks.log} is the inspector's).
 */
export function connectPluginHooks(
  registry: HookRegistry,
  session: HookSession,
  suggestions?: SuggestionSink,
  options: Omit<PluginHooksOptions, 'target' | 'suggestions'> = {},
): PluginHooks {
  const hooks = new PluginHooks(registry, {
    ...options,
    target: () => (session.snapshot.project === null ? undefined : session.target),
    ...(suggestions === undefined ? {} : { suggestions }),
  });
  session.setPluginHooks(hooks);
  let root = session.snapshot.root;
  session.subscribe((snapshot) => {
    if (snapshot.root === root) return;
    root = snapshot.root;
    hooks.reset();
    suggestions?.clear();
  });
  const stopped = (): void => {
    for (const state of registry.states) {
      if (state.state !== 'loaded') suggestions?.removePlugin(state.id);
    }
  };
  registry.subscribe(stopped);
  stopped();
  return hooks;
}
