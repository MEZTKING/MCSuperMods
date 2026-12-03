/**
 * The running third-party plugins (ADR 0137 D7, B842; spike B840 S9): started after the
 * window's first paint, each one loaded, stopped and started again without a restart, and
 * held as state the app re-renders from. It replaces the one-shot `loadExternalPlugins` at
 * start-up (which stays for the tests and the checks that want one pass).
 *
 * - **Load** reads a plugin's folder, starts its worker with its words, permissions and host
 *   services, checks its description and admits it in folder order against the built-ins and
 *   the plugins before it (a clash refuses the later one).
 * - **Unload** stops the worker. The plugin stays in the list with `state: 'failed'` and
 *   `stopped: { reason: 'off' }`; its kinds stay registered and unavailable, as a crashed
 *   plugin's do (the kind registry has no way back), so its elements still round-trip.
 * - **Reload** is unload then load. The facade's functions reach the plugin through a
 *   {@link WorkerSlot}, so the kinds the session registered the first time reach the new
 *   worker.
 * - A plugin that crashes, misses a deadline or the heartbeat is off for the session with a
 *   reason Settings > Plugins can show (`stopped`).
 *
 * Every change bumps {@link PluginRegistry.version} and tells the listeners; `main.tsx` hands
 * the registry to `ProjectSession.setExternalPlugins` and renders again.
 *
 * @packageDocumentation
 */

import type { ProjectFileSystem } from '@msm/core';
import type {
  AppPointName,
  AppSandboxArgs,
  AppSandboxMethod,
  ElementKind,
  HostCallName,
  Json,
  Plugin,
  PluginPermissionCode,
  Problem,
  TargetFacts,
} from '@msm/plugin-api';
import type { VanillaMcdocSymbols } from '@msm/schemas';
import { PluginProblemCodes } from '../../../shared/ipc-channels';
import type {
  ExternalPluginEntry,
  PlatformAdapter,
  PluginManifest,
} from '../../../shared/platform';
import {
  buildFacade,
  type ExternalPluginSet,
  type ExternalPluginState,
  type LoadExternalPluginsOptions,
  loadPluginSearchData,
  type Started,
  searchLineCount,
  startExternalPlugin,
  supportedTargetsOf,
  toTargetFacts,
} from './external-plugins';
import { hostCallsFor } from './host-services';
import { createClipboardService, pageClipboard } from './host-services/clipboard';
import { createFetchService, type PluginBroker, platformBroker } from './host-services/fetch';
import { createFilesService } from './host-services/files';
import {
  type GrantedPermissions,
  grantedPermissions,
  PermissionLog,
} from './host-services/permissions';
import {
  createProjectService,
  type SessionLike,
  sessionProjectSource,
} from './host-services/project';
import {
  appStorageBackend,
  createStorageService,
  projectStorageBackend,
  type StorageBackend,
} from './host-services/storage';
import { parseLocales } from './manifest';
import {
  BUSY_MESSAGE,
  type CallHooks,
  type HeartbeatOptions,
  type HostCallHandler,
  type PluginWorker,
  SANDBOX_DEADLINES,
  SandboxError,
} from './sandbox/host';
import type { ContributionDescription, SandboxMethod } from './sandbox/protocol';
import { joinWords, NO_WORDS, type PluginWords } from './text';

/** What the registry needs from the session: the project for `project:read`. */
export interface RegistrySession extends SessionLike {}

/** Options of {@link PluginRegistry}. */
export interface PluginRegistryOptions extends Omit<LoadExternalPluginsOptions, 'workerOptions'> {
  /** The open project, for the `project.*` and `assets.*` calls (absent: no mod is open). */
  session?: RegistrySession;
  /** The open project's files, for the per-project store (absent: no per-project store). */
  projectFs?: Pick<ProjectFileSystem, 'readFile' | 'writeFile' | 'exists' | 'mkdirp' | 'remove'>;
  /** The app-wide store (default: the page's IndexedDB). */
  appStorage?: StorageBackend;
  /** Main's broker for `network.fetch` (default: main's `plugins.fetch`, B843). */
  broker?: PluginBroker;
  /** The app's dialogs, for `files.pick` and `files.save`. */
  dialogs?: Pick<PlatformAdapter['dialogs'], 'pickFiles' | 'saveFile'>;
  /** Writes the clipboard (default: the page's). */
  clipboard?: (text: string) => Promise<void>;
  /** The idle heartbeat (tests turn it off or shorten it). */
  heartbeat?: HeartbeatOptions | false;
}

/** One request the host sent a plugin, as the inspector sees it (ADR 0137 D11, B859). */
export interface TracedRequest {
  pluginId: string;
  method: SandboxMethod;
  /** The request's arguments (not copied: read them, never change them). */
  args: readonly unknown[];
  /** Its deadline in milliseconds. */
  deadlineMs: number;
  /** When it was sent, in milliseconds since the epoch. */
  at: number;
  /** How long the answer took, in milliseconds. */
  ms: number;
  ok: boolean;
  /** The answer (not copied), when `ok`. */
  value?: unknown;
  /** The `plugin.*` code and message, when not `ok`. */
  code?: string;
  message?: string;
}

/** One of a plugin's calls that passed the host's checks (a permission used). */
export interface TracedHostCall {
  pluginId: string;
  name: HostCallName;
  /** When, in milliseconds since the epoch. */
  at: number;
  /** How long the host took to answer, in milliseconds. */
  ms: number;
  ok: boolean;
  /** The `plugin.*` code when the service refused it (a call refused by a permission is in the {@link PermissionLog}). */
  code?: string;
}

/**
 * The trace seam (B859): what the plugin inspector is told of every request and every call
 * that reached a service. Set only in dev mode; nothing is recorded without it.
 */
export interface RegistryTrace {
  request?(request: TracedRequest): void;
  hostCall?(call: TracedHostCall): void;
}

/** What the inspector reads beside the registry, set by `main.tsx` (B855's hook log). */
export interface InspectorSources {
  hookLog?: {
    linesOf(pluginId: string): readonly {
      at: number;
      id: string;
      on: string;
      outcome: string;
      line: string;
    }[];
    subscribe(listener: () => void): () => void;
  };
}

const codeOfError = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
};

/**
 * A stand-in for a plugin's worker that always reaches the one running now: the facade's
 * functions call through it, so a reload keeps the kinds registered once working.
 */
/**
 * Dev mode's state handover (plugin API 1.32.0, B860): what the old worker's
 * `contributes.devState.save` returns goes to the new worker's `restore`, when both described
 * one. A failure in either only means the plugin starts afresh.
 */
async function handOverDevState(from: PluginWorker, to: PluginWorker): Promise<void> {
  try {
    const [before, after] = await Promise.all([from.ready, to.ready]);
    if (before.devState !== true || after.devState !== true) return;
    const value = await from.call('devState', ['save', null]);
    await to.call('devState', ['restore', value]);
  } catch {
    // A fresh start.
  }
}

export class WorkerSlot implements Pick<PluginWorker, 'call'> {
  #worker: PluginWorker | null = null;
  readonly #pluginId: string;
  readonly #trace: () => RegistryTrace | null;

  /** @param trace - The inspector's trace now, if any (B859). */
  constructor(pluginId: string, trace: () => RegistryTrace | null = () => null) {
    this.#pluginId = pluginId;
    this.#trace = trace;
  }

  /** The worker running now, or `null`. */
  get worker(): PluginWorker | null {
    return this.#worker;
  }

  set worker(worker: PluginWorker | null) {
    this.#worker = worker;
  }

  call(
    method: SandboxMethod,
    args: unknown[],
    deadlineMs?: number,
    hooks?: CallHooks,
  ): Promise<unknown> {
    const worker = this.#worker;
    if (worker === null) {
      return Promise.reject(
        new SandboxError('plugin.unavailable', `${this.#pluginId} is off for this session.`),
      );
    }
    const trace = this.#trace();
    if (trace?.request === undefined) return worker.call(method, args, deadlineMs, hooks);
    const pluginId = this.#pluginId;
    const at = Date.now();
    const start = performance.now();
    const base = {
      pluginId,
      method,
      args,
      deadlineMs: deadlineMs ?? SANDBOX_DEADLINES[method],
      at,
    };
    return worker.call(method, args, deadlineMs, hooks).then(
      (value) => {
        trace.request?.({ ...base, ms: performance.now() - start, ok: true, value });
        return value;
      },
      (error: unknown) => {
        const code = codeOfError(error);
        trace.request?.({
          ...base,
          ms: performance.now() - start,
          ok: false,
          ...(code === undefined ? {} : { code }),
          message: error instanceof Error ? error.message : String(error),
        });
        throw error;
      },
    );
  }
}

/** One plugin folder in the registry. */
interface Entry {
  entry: ExternalPluginEntry;
  state: ExternalPluginState;
  slot: WorkerSlot;
  manifest?: PluginManifest;
  facade?: Plugin;
  symbols: VanillaMcdocSymbols[];
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>;
  log: PermissionLog;
  /** Stops listening to the running worker's failure. */
  unwatch?: () => void;
  /** Off because the user turned it off for the open mod (B843's `offForProjects`). */
  offForProject?: boolean;
}

/**
 * What every app request's context gets from the host (B849): the plugin's Settings values and
 * the language of its words. Set by `main.tsx` once the settings store is connected; until then
 * a request carries what its caller gave.
 */
export interface CallContextSource {
  /** The plugin's settings values now. */
  settings(pluginId: string): Promise<Readonly<Record<string, unknown>>>;
  /** The language the plugin's words are shown in. */
  language(): string;
}

/** One app point entry of a running plugin. */
export interface AppPointEntry {
  pluginId: string;
  entry: ContributionDescription;
}

/** The reason of a stop, from the worker's error. */
function stopReason(error: SandboxError): NonNullable<ExternalPluginState['stopped']>['reason'] {
  if (error.message === BUSY_MESSAGE) return 'busy';
  return error.code === 'plugin.timeout' ? 'timeout' : 'crashed';
}

const KINDLESS_POINTS = [
  'exporters',
  'importers',
  'elementTemplates',
  'projectStarters',
  'examples',
  'validators',
] as const;

/**
 * The third-party plugins, loaded, stopped and started again while the app runs. Implements
 * {@link ExternalPluginSet}, so the session takes it as it took `loadExternalPlugins`' answer.
 */
export class PluginRegistry implements ExternalPluginSet {
  readonly #service: NonNullable<PlatformAdapter['plugins']> | undefined;
  readonly #options: PluginRegistryOptions;
  /** By plugin id, in folder order once {@link loadAll} ran. */
  #entries = new Map<string, Entry>();
  readonly #listeners = new Set<() => void>();
  /** Kinds and folders a plugin registered once: never another plugin's afterwards. */
  readonly #kindOwners = new Map<string, string>();
  readonly #folderOwners = new Map<string, string>();
  readonly #hostServices;
  #plugins: Plugin[] = [];
  #symbols: VanillaMcdocSymbols[] = [];
  #states: readonly ExternalPluginState[] = Object.freeze([]);
  #version = 0;
  #actions = 0;
  /** Loads in turn, so admission is in a stable order. */
  #queue: Promise<unknown> = Promise.resolve();
  /** The open mod's folder, for the plugins turned off for one mod. */
  #projectRoot: string | null = null;
  /** Each plugin's words from its locale files, read with its bundle (B849). */
  readonly #localeWords = new Map<string, PluginWords>();
  /** What each plugin was granted at its last start (B854: the AI helper offers by it; B855: hooks check `game:hooks`). */
  readonly #granted = new Map<string, GrantedPermissions>();
  /** Each plugin's Home pictures (base64 PNGs by path), read with its bundle (B849). */
  readonly #pictures = new Map<string, Readonly<Record<string, string>>>();
  /** The settings and language every app request carries (B849). */
  #callContext: CallContextSource | null = null;
  /** The inspector's trace (B859), `null` outside dev mode. */
  #trace: RegistryTrace | null = null;
  /** What the inspector reads beside the registry (B859). */
  readonly inspectorSources: InspectorSources = {};

  constructor(platform: Pick<PlatformAdapter, 'plugins'>, options: PluginRegistryOptions = {}) {
    this.#service = platform.plugins;
    this.#options = options;
    const session = options.session;
    const projectFs = options.projectFs;
    const projectBackend = projectFs === undefined ? undefined : projectStorageBackend(projectFs);
    this.#hostServices = {
      project: createProjectService(
        session === undefined
          ? {
              project: () => null,
              problems: () => [],
              readAsset: () => Promise.reject(new Error('No mod is open.')),
            }
          : sessionProjectSource(session),
      ),
      storage: createStorageService({
        app: options.appStorage ?? appStorageBackend(),
        project: () => {
          const root = (session?.snapshot as { root?: string | null } | undefined)?.root;
          if (projectBackend === undefined || typeof root !== 'string') return null;
          return { key: root, backend: projectBackend };
        },
      }),
      fetch: createFetchService(options.broker ?? platformBroker(platform.plugins)),
      files: createFilesService(
        options.dialogs ?? {
          pickFiles: () => Promise.resolve([]),
          saveFile: () => Promise.resolve(null),
        },
      ),
      clipboard: createClipboardService(options.clipboard ?? pageClipboard()),
    };
  }

  /** The facades of the loaded and stopped plugins, in folder order. */
  get plugins(): Plugin[] {
    return this.#plugins;
  }

  /** The schema exports of those plugins. */
  get symbols(): VanillaMcdocSymbols[] {
    return this.#symbols;
  }

  /** Every plugin folder's state, in folder order. */
  get states(): readonly ExternalPluginState[] {
    return this.#states;
  }

  /** Counts the changes to {@link plugins}: a new number means the session takes them again. */
  get version(): number {
    return this.#version;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /**
   * Sets the trace seam (ADR 0137 D11's inspector, B859): every request sent from now on and
   * every call that reached a service is told to it. `null` stops it.
   */
  setTrace(trace: RegistryTrace | null): void {
    this.#trace = trace;
  }

  #newSlot(pluginId: string): WorkerSlot {
    return new WorkerSlot(pluginId, () => this.#trace);
  }

  /**
   * What a plugin keeps, for the inspector (B859): its app-wide store, and the open mod's
   * (`null` with no mod open). Read through the same service its calls use.
   */
  async storedValues(pluginId: string): Promise<{
    app: Record<string, Json>;
    project: Record<string, Json> | null;
  }> {
    const storage = this.#hostServices.storage;
    const read = async (scope: 'app' | 'project'): Promise<Record<string, Json>> => {
      const out: Record<string, Json> = {};
      for (const key of await storage.keys(pluginId, [scope])) {
        out[key] = (await storage.get(pluginId, [key, scope])) as Json;
      }
      return out;
    };
    const app = await read('app');
    let project: Record<string, Json> | null = null;
    try {
      project = await read('project');
    } catch {
      project = null;
    }
    return { app, project };
  }

  /**
   * Dev mode (B859): starts a plugin again from its files after they changed. The new worker
   * starts while the old one still runs; then the old one stops and the listeners hear "stopped"
   * and "running" in one task, so an open view draws itself afresh with its held values and
   * state (`views/events.ts`) without a frame of "This plugin stopped". A plugin whose new files
   * do not start stays stopped with its problems until the next change. Between the two, a
   * plugin with `devState` (plugin API 1.32.0, B860) hands its own memory from the old worker to
   * the new one; only dev mode restarts, so only dev mode calls it.
   */
  restart(pluginId: string): Promise<ExternalPluginState | undefined> {
    return this.#enqueue(async () => {
      const service = this.#service;
      if (service === undefined) return undefined;
      const record = this.#entries.get(pluginId);
      if (record?.offForProject === true) return record.state;
      let list: ExternalPluginEntry[];
      try {
        list = await service.list();
      } catch {
        return record?.state;
      }
      const old = record?.slot.worker ?? null;
      const entry = list.find((item) => item.id === pluginId);
      if (entry === undefined) {
        if (record !== undefined && old !== null) {
          this.#stop(record, 'off', `${pluginId} is gone.`, PluginProblemCodes.unavailable);
          this.#publish(true);
        }
        return record?.state;
      }
      const started = await this.#start(service, entry);
      record?.unwatch?.();
      await this.#admit(started);
      const fresh = this.#entries.get(pluginId)?.slot.worker ?? null;
      if (old !== null && fresh !== null && fresh !== old) await handOverDevState(old, fresh);
      if (old !== null && this.#entries.get(pluginId)?.slot.worker !== old) old.terminate();
      this.#order(list);
      const now = this.#entries.get(pluginId);
      if (now !== undefined && now.slot.worker !== null && old !== null) {
        const running = now.state;
        now.state = {
          ...running,
          stopped: { reason: 'off', message: `${running.name} is starting again.` },
        };
        this.#publish(false);
        now.state = running;
      }
      this.#publish(true);
      return now?.state;
    });
  }

  /** The refused calls of a plugin (ADR 0137 D11's inspector, the tests). */
  permissionLog(pluginId: string): PermissionLog | undefined {
    return this.#entries.get(pluginId)?.log;
  }

  /** Reads every plugin folder and starts each plugin; never rejects. */
  loadAll(): Promise<void> {
    return this.#enqueue(async () => {
      const service = this.#service;
      if (service === undefined) return;
      let list: ExternalPluginEntry[];
      try {
        list = await service.list();
      } catch {
        return;
      }
      this.#projectRoot = this.#rootOfSession();
      const off = await this.#offForProject(service, this.#projectRoot);
      for (const entry of list) if (off.has(entry.id)) this.#markOffForProject(entry);
      // Start in parallel (the slow part is each worker's start), admit in folder order.
      const started = await Promise.all(
        list
          .filter((entry) => !this.#isRunning(entry.id) && !off.has(entry.id))
          .map((entry) => this.#start(service, entry)),
      );
      for (const item of started) await this.#admit(item);
      this.#order(list);
      this.#publish(true);
    });
  }

  /**
   * Starts one plugin (a folder found since, or one that was stopped); a running plugin is left
   * as it is. Resolves with its state.
   */
  load(pluginId: string): Promise<ExternalPluginState | undefined> {
    return this.#enqueue(async () => {
      const service = this.#service;
      if (service === undefined) return undefined;
      if (this.#isRunning(pluginId)) return this.#entries.get(pluginId)?.state;
      let list: ExternalPluginEntry[];
      try {
        list = await service.list();
      } catch {
        return this.#entries.get(pluginId)?.state;
      }
      const entry = list.find((item) => item.id === pluginId);
      if (entry === undefined) return this.#entries.get(pluginId)?.state;
      await this.#admit(await this.#start(service, entry));
      this.#order(list);
      this.#publish(true);
      return this.#entries.get(pluginId)?.state;
    });
  }

  /** Stops one plugin for this session (`stopped: { reason: 'off' }`). */
  unload(pluginId: string): Promise<void> {
    return this.#enqueue(async () => {
      const entry = this.#entries.get(pluginId);
      if (entry === undefined || entry.slot.worker === null) return;
      this.#stop(entry, 'off', `${pluginId} was turned off.`, PluginProblemCodes.unavailable);
      this.#publish(true);
    });
  }

  /**
   * The open mod changed (B843: a plugin can be off for one mod, `offForProjects` in main's
   * state): the plugins off for the new mod stop, and those off only for the mod before start
   * again. `main.tsx` calls this when the session's folder changes; Settings > Plugins calls it
   * with `force` after turning a plugin off for the open mod, or back on (B845).
   */
  setProject(root: string | null, force = false): Promise<void> {
    return this.#enqueue(async () => {
      const service = this.#service;
      if (service === undefined || (!force && root === this.#projectRoot)) return;
      this.#projectRoot = root;
      const off = await this.#offForProject(service, root);
      let changed = false;
      for (const [id, entry] of this.#entries) {
        if (off.has(id) && !entry.offForProject) {
          if (entry.slot.worker !== null)
            this.#stop(entry, 'off', this.#offMessage(entry), PluginProblemCodes.off);
          entry.offForProject = true;
          changed = true;
        }
      }
      const back = [...this.#entries.values()].filter(
        (entry) => entry.offForProject === true && !off.has(entry.entry.id),
      );
      if (back.length > 0) {
        let list: ExternalPluginEntry[] = [];
        try {
          list = await service.list();
        } catch {
          list = [];
        }
        for (const entry of back) {
          const found = list.find((item) => item.id === entry.entry.id);
          if (found === undefined) continue;
          await this.#admit(await this.#start(service, found));
          changed = true;
        }
        this.#order(list);
      }
      if (changed) this.#publish(true);
    });
  }

  /** The ids of the plugins off for the mod in `root`, from main's state. */
  async #offForProject(
    service: NonNullable<PlatformAdapter['plugins']>,
    root: string | null,
  ): Promise<Set<string>> {
    if (root === null || service.state === undefined) return new Set();
    try {
      const overview = await service.state();
      return new Set(
        overview.plugins
          .filter((plugin) => plugin.offForProjects.includes(root))
          .map((plugin) => plugin.id),
      );
    } catch {
      return new Set();
    }
  }

  #rootOfSession(): string | null {
    const root = (this.#options.session?.snapshot as { root?: string | null } | undefined)?.root;
    return typeof root === 'string' ? root : null;
  }

  #offMessage(entry: Entry): string {
    return `${entry.state.name} is off for this mod.`;
  }

  /** A plugin off for the open mod, not started: a stopped state of its own. */
  #markOffForProject(item: ExternalPluginEntry): void {
    const previous = this.#entries.get(item.id);
    const base: ExternalPluginState = previous?.state ?? {
      id: item.id,
      name: item.manifest?.name ?? item.folder,
      version: item.manifest?.version ?? '',
      state: 'failed',
      problems: [],
    };
    const record: Entry = previous ?? {
      entry: item,
      state: base,
      slot: this.#newSlot(item.id),
      symbols: [],
      appPoints: {},
      log: new PermissionLog(),
    };
    record.offForProject = true;
    const message = `${base.name} is off for this mod.`;
    record.state = {
      ...base,
      state: 'failed',
      problems: [{ severity: 'info', code: PluginProblemCodes.off, message }],
      stopped: { reason: 'off', message },
    };
    this.#entries.set(item.id, record);
  }

  /** Stops one plugin and starts it again from its folder. */
  async reload(pluginId: string): Promise<ExternalPluginState | undefined> {
    await this.unload(pluginId);
    return this.load(pluginId);
  }

  /** Stops every worker. */
  terminate(): void {
    for (const entry of this.#entries.values()) {
      entry.unwatch?.();
      entry.slot.worker?.terminate();
      entry.slot.worker = null;
    }
  }

  /**
   * A fresh user action token: put it in a request's context (`action`) when the request
   * answers something the user just did, so `files.*` and `clipboard.copyText` may run.
   */
  userAction(): string {
    this.#actions += 1;
    return `action-${this.#actions}-${Math.random().toString(36).slice(2)}`;
  }

  /**
   * A plugin's own words (B849): its locale files joined with its `text` entries from code; the
   * files win. Empty for a plugin that has none.
   */
  words(pluginId: string): PluginWords {
    const entry = this.#entries.get(pluginId);
    const files = this.#localeWords.get(pluginId);
    const fromCode = entry?.appPoints.text ?? [];
    if (files === undefined && fromCode.length === 0) return NO_WORDS;
    return joinWords(files, fromCode);
  }

  /**
   * What a plugin was granted at its last start (the manifest's permissions cut down to the
   * user's grant), or `undefined` before it started (B854).
   */
  granted(pluginId: string): GrantedPermissions | undefined {
    return this.#granted.get(pluginId);
  }

  /** A plugin's Home pictures as main read them (base64 PNGs by path in its package). */
  pictures(pluginId: string): Readonly<Record<string, string>> {
    return this.#pictures.get(pluginId) ?? {};
  }

  /**
   * Sets what every app request's context carries from the host: the plugin's Settings values
   * and the language (B849). `null` leaves each request as its caller made it.
   */
  setCallContext(source: CallContextSource | null): void {
    this.#callContext = source;
  }

  /** The entries of one app point across the running plugins, in folder order. */
  appPoints(point: AppPointName): AppPointEntry[] {
    const out: AppPointEntry[] = [];
    for (const [pluginId, entry] of this.#entries) {
      if (entry.slot.worker === null) continue;
      for (const item of entry.appPoints[point] ?? []) out.push({ pluginId, entry: item });
    }
    return out;
  }

  /**
   * Sends one app point request to a running plugin. `options` (B846): the request's hooks (a
   * command's **Stop** signal, `keepOnDeadline`) and a deadline other than the method's.
   */
  callApp<M extends AppSandboxMethod>(
    pluginId: string,
    method: M,
    args: AppSandboxArgs[M],
    options: { hooks?: CallHooks; deadlineMs?: number } = {},
  ): Promise<unknown> {
    const entry = this.#entries.get(pluginId);
    if (entry === undefined) {
      return Promise.reject(new SandboxError('plugin.unavailable', `No plugin ${pluginId}.`));
    }
    // The context's target crosses as data: its hook functions cannot be cloned (ADR 0036 D3).
    const list = [...(args as unknown[])];
    const last = list[list.length - 1] as { target?: TargetFacts } | undefined;
    if (last !== undefined && typeof last === 'object' && last?.target !== undefined) {
      list[list.length - 1] = { ...last, target: toTargetFacts(last.target) };
    }
    // The context's settings and language come from the host (B849), not from the caller.
    const source = this.#callContext;
    const context = list[list.length - 1] as Record<string, unknown> | undefined;
    if (
      source !== null &&
      context !== undefined &&
      typeof context === 'object' &&
      context !== null &&
      'settings' in context &&
      'language' in context
    ) {
      return source.settings(pluginId).then(
        (settings) => {
          list[list.length - 1] = { ...context, settings, language: source.language() };
          return entry.slot.call(method, list, options.deadlineMs, options.hooks);
        },
        () => entry.slot.call(method, list, options.deadlineMs, options.hooks),
      );
    }
    return entry.slot.call(method, list, options.deadlineMs, options.hooks);
  }

  /** Hands a canvas to a running plugin (a `Canvas` node or a canvas live view). */
  handCanvas(pluginId: string, instance: string, nodeId: string, canvas: unknown): void {
    this.#entries.get(pluginId)?.slot.worker?.handCanvas(instance, nodeId, canvas);
  }

  #enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(work, work);
    this.#queue = next.catch(() => undefined);
    return next;
  }

  #isRunning(pluginId: string): boolean {
    const entry = this.#entries.get(pluginId);
    return entry !== undefined && entry.slot.worker !== null && entry.state.state === 'loaded';
  }

  #start(
    service: NonNullable<PlatformAdapter['plugins']>,
    entry: ExternalPluginEntry,
  ): Promise<Started> {
    // One log per plugin for the session, across its starts.
    const log = this.#entries.get(entry.id)?.log ?? this.#logs.get(entry.id) ?? new PermissionLog();
    this.#logs.set(entry.id, log);
    const options = this.#options;
    return startExternalPlugin(service, entry, {
      ...options,
      workerOptions: (manifest, bundle) => {
        // The plugin's words and Home pictures, for the app's screens (B849).
        this.#localeWords.set(manifest.id, parseLocales(manifest, bundle.locales).locales);
        this.#pictures.set(manifest.id, bundle.pictures ?? {});
        // What the user granted at install, from main's lock file (B843).
        const granted = grantedPermissions(manifest, bundle.granted);
        this.#granted.set(manifest.id, granted);
        return {
          granted,
          hostCalls: this.#traced(
            manifest.id,
            hostCallsFor(this.#hostServices, { id: manifest.id, name: manifest.name }),
          ),
          log,
          ...(options.heartbeat === undefined ? {} : { heartbeat: options.heartbeat }),
        };
      },
    });
  }

  /** `calls` telling the trace of each call that reached a service (B859). */
  #traced(pluginId: string, calls: HostCallHandler): HostCallHandler {
    return (input) => {
      const trace = this.#trace;
      if (trace?.hostCall === undefined) return calls(input);
      const at = Date.now();
      const start = performance.now();
      const told = (ok: boolean, code?: string): void =>
        trace.hostCall?.({
          pluginId,
          name: input.name,
          at,
          ms: performance.now() - start,
          ok,
          ...(code === undefined ? {} : { code }),
        });
      return calls(input).then(
        (value) => {
          told(true);
          return value;
        },
        (error: unknown) => {
          told(false, codeOfError(error));
          throw error;
        },
      );
    };
  }

  /** The permission logs by plugin id, from the first start. */
  readonly #logs = new Map<string, PermissionLog>();
  /** Whether a plugin was granted `code` when it last started (B855). */
  mayUse(pluginId: string, code: PluginPermissionCode): boolean {
    return this.#granted.get(pluginId)?.codes.has(code) ?? false;
  }

  /** Whether `kind` is one of the kinds `pluginId` registered (B855: an export step's own files). */
  ownsKind(pluginId: string, kind: string): boolean {
    return this.#kindOwners.get(kind) === pluginId;
  }

  /** The first id of `facade` another plugin or a built-in has, or `null`. */
  #clashOf(pluginId: string, facade: Plugin): string | null {
    const builtIns = this.#options.builtIns ?? [];
    const builtInKinds = new Map<string, ElementKind>();
    const builtInFolders = new Set<string>();
    for (const plugin of builtIns) {
      for (const kind of plugin.contributes.elementKinds ?? []) {
        builtInKinds.set(kind.id, kind);
        builtInFolders.add(kind.folder);
      }
    }
    const own = new Set<string>();
    for (const kind of facade.contributes.elementKinds ?? []) {
      if (builtInKinds.has(kind.id) || own.has(kind.id)) return `element kind ${kind.id}`;
      const owner = this.#kindOwners.get(kind.id);
      if (owner !== undefined && owner !== pluginId) return `element kind ${kind.id}`;
      const folderOwner = this.#folderOwners.get(kind.folder);
      if (
        builtInFolders.has(kind.folder) ||
        (folderOwner !== undefined && folderOwner !== pluginId)
      ) {
        return `kind-folder ${kind.folder}`;
      }
      own.add(kind.id);
    }
    const others = [
      ...builtIns,
      ...[...this.#entries.values()]
        .filter((entry) => entry.entry.id !== pluginId && entry.facade !== undefined)
        .map((entry) => entry.facade as Plugin),
    ];
    for (const point of KINDLESS_POINTS) {
      const taken = new Set<string>();
      for (const plugin of others) {
        for (const item of plugin.contributes[point] ?? []) taken.add(item.id);
      }
      const mine = new Set<string>();
      for (const item of facade.contributes[point] ?? []) {
        if (taken.has(item.id) || mine.has(item.id)) return `${point} id ${item.id}`;
        mine.add(item.id);
      }
    }
    return null;
  }

  /**
   * Admits one started plugin in folder order: its facade over its slot, checked against the
   * built-ins and the other plugins, then its search data.
   */
  async #admit(item: Started): Promise<void> {
    const id = item.entry.id;
    const previous = this.#entries.get(id);
    const slot = previous?.slot ?? this.#newSlot(id);
    const record: Entry = {
      entry: item.entry,
      state: item.state,
      slot,
      symbols: previous?.symbols ?? [],
      appPoints: {},
      log: this.#logs.get(id) ?? previous?.log ?? new PermissionLog(),
      ...(previous?.facade === undefined ? {} : { facade: previous.facade }),
      ...(previous?.manifest === undefined ? {} : { manifest: previous.manifest }),
    };
    this.#entries.set(id, record);
    const { manifest, worker, points } = item;
    if (manifest === undefined || worker === undefined || points === undefined) {
      slot.worker = null;
      return;
    }
    slot.worker = worker;
    const supported = await supportedTargetsOf(points, slot, this.#options.targets ?? []);
    const facade = buildFacade(manifest, points, slot, supported);
    const clash = this.#clashOf(manifest.id, facade);
    if (clash !== null) {
      worker.terminate();
      slot.worker = null;
      record.state = {
        ...item.state,
        state: 'refused',
        problems: [
          ...item.state.problems,
          {
            severity: 'error',
            code: PluginProblemCodes.refused,
            message: `${manifest.id}: ${clash} is already registered.`,
          },
        ],
      };
      return;
    }
    let state: ExternalPluginState = item.state;
    if (item.searchData === true) {
      const search = await loadPluginSearchData(manifest, facade.contributes, worker);
      if (worker.state === 'failed') {
        slot.worker = null;
        record.state = this.#stoppedState(item.state, manifest.id, worker.failure);
        return;
      }
      const data = search.data;
      if (data !== null) facade.contributes.searchData = () => data;
      state = {
        ...item.state,
        problems: [...item.state.problems, ...search.problems],
        search:
          data === null
            ? { state: 'left-out', lines: 0 }
            : { state: 'included', lines: searchLineCount(data) },
      };
    }
    for (const kind of facade.contributes.elementKinds ?? []) {
      this.#kindOwners.set(kind.id, manifest.id);
      this.#folderOwners.set(kind.folder, manifest.id);
    }
    record.manifest = manifest;
    record.facade = facade;
    record.symbols = item.symbols ?? [];
    record.appPoints = item.appPoints ?? {};
    record.state = state;
    record.unwatch = worker.onFail((error) => {
      if (slot.worker !== worker) return;
      slot.worker = null;
      record.state = this.#stoppedState(record.state, manifest.id, error);
      this.#publish(false);
    });
  }

  #stoppedState(
    state: ExternalPluginState,
    pluginId: string,
    error: SandboxError | null,
  ): ExternalPluginState {
    const failure = error ?? new SandboxError('plugin.crashed', 'The worker failed.');
    const reason = stopReason(failure);
    const message =
      reason === 'busy'
        ? BUSY_MESSAGE
        : `${pluginId} stopped: ${failure.message} It is off until it is started again.`;
    return {
      ...state,
      state: 'failed',
      problems: [...state.problems, { severity: 'error', code: failure.code, message }],
      stopped: { reason, message },
    };
  }

  #stop(entry: Entry, reason: 'off', message: string, code: string): void {
    entry.unwatch?.();
    delete entry.unwatch;
    entry.slot.worker?.terminate();
    entry.slot.worker = null;
    const problem: Problem = { severity: 'info', code, message };
    entry.state = {
      ...entry.state,
      state: 'failed',
      problems: [...entry.state.problems.filter((item) => item.code !== code), problem],
      stopped: { reason, message },
    };
  }

  /** Keeps folder order (plugins not in `list` any more stay, after the others). */
  #order(list: readonly ExternalPluginEntry[]): void {
    const ordered = new Map<string, Entry>();
    for (const item of list) {
      const entry = this.#entries.get(item.id);
      if (entry !== undefined) ordered.set(item.id, entry);
    }
    for (const [id, entry] of this.#entries) if (!ordered.has(id)) ordered.set(id, entry);
    this.#entries = ordered;
  }

  /** Rebuilds the lists when the plugins changed and tells the listeners. */
  #publish(pluginsChanged: boolean): void {
    if (pluginsChanged) {
      const plugins: Plugin[] = [];
      const symbols: VanillaMcdocSymbols[] = [];
      for (const entry of this.#entries.values()) {
        if (entry.facade === undefined) continue;
        // A stopped plugin's facade stays with its kinds alone (they are unavailable, not
        // unknown); its templates, examples, starters, checks, importers and exporters go until
        // it starts again (B845: Off takes them out of the Add dialog at once).
        plugins.push(
          entry.slot.worker === null
            ? {
                ...entry.facade,
                contributes: { elementKinds: entry.facade.contributes.elementKinds ?? [] },
              }
            : entry.facade,
        );
        symbols.push(...entry.symbols);
      }
      this.#plugins = plugins;
      this.#symbols = symbols;
      this.#version += 1;
    }
    this.#states = Object.freeze([...this.#entries.values()].map((entry) => entry.state));
    for (const listener of this.#listeners) listener();
  }

  /** Resolves once the loads asked for so far are done. */
  async settled(): Promise<void> {
    await this.#queue;
  }
}

/** Options of {@link startPluginRegistry}. */
export interface StartPluginRegistryOptions extends PluginRegistryOptions {
  /** Takes the plugins whenever they change (the session's `setExternalPlugins`). */
  apply?(registry: PluginRegistry): void;
}

/**
 * Creates the registry, loads every plugin and hands the set on after each change. Called by
 * `main.tsx` after the first paint, through a dynamic `import()`, so none of this is in the
 * first paint's bundle.
 */
export async function startPluginRegistry(
  platform: Pick<PlatformAdapter, 'plugins'>,
  options: StartPluginRegistryOptions = {},
): Promise<PluginRegistry> {
  const registry = new PluginRegistry(platform, options);
  let applied = -1;
  registry.subscribe(() => {
    if (registry.version === applied) return;
    applied = registry.version;
    options.apply?.(registry);
  });
  await registry.loadAll();
  // Safe mode's watch (B843): the page has started its plugins and is usable.
  platform.plugins?.started?.();
  return registry;
}
