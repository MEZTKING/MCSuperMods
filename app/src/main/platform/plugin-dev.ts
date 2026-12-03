/**
 * Dev mode in main (ADR 0137 D11, B859): **Load a plugin I am building…** loads a plugin from a
 * folder outside `<msmHome>/plugins/`, watches its files and tells the page when they change,
 * so the page starts that plugin's worker again (spike B840 S10: save to repaint 13 to 91 ms,
 * median 33 ms; no module replacement).
 *
 * - **Folders** are kept in `<msmHome>/plugin-dev.json` with what the user answered about their
 *   permissions; they are not in the lock file (nothing is pinned, the files change on purpose)
 *   and are never offered updates. A folder is never deleted: Remove only stops loading it.
 * - **Permissions**: what the manifest asks for and was not asked before is `newPermissions`;
 *   the page asks once for each and answers with {@link PluginsWithDev.devAnswer}. A plugin runs
 *   with what was allowed, cut down to what its manifest asks for now.
 * - **The watch** is on the folders that hold the manifest, the bundle, the schemas, the data and
 *   the locale files, not on the whole tree (a `node_modules` would cost thousands of watches).
 *   Events are folded for {@link PLUGIN_DEV_DEBOUNCE_MS} after the last one (one save can come
 *   as several events, Windows' `fs.watch` reports a save more than once: verify at
 *   implementation), and at most {@link DEV_MAX_WAIT_MS} after the first.
 * - **The sources** under `src/` are read for the names they import from `@msm/plugin-api`, so
 *   the inspector can name the experimental and deprecated members used.
 *
 * {@link withPluginDev} wraps the plugin service: the dev folders join `list`, `read`, `state`,
 * the switches and the broker; everything else is the service's own.
 *
 * @packageDocumentation
 */

import { type Dirent, watch } from 'node:fs';
import { mkdir, readdir, readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import type { PluginFetchRequest, PluginPermission, Problem } from '@msm/plugin-api';
import {
  PLUGIN_DATA_MAX_BYTES,
  PLUGIN_DEV_DEBOUNCE_MS,
  PLUGIN_DEV_FOLDERS_MAX,
  PLUGIN_LOCALE_MAX_BYTES,
  PLUGIN_MAIN_MAX_BYTES,
  PLUGIN_SCHEMA_MAX_BYTES,
  PluginProblemCodes,
  type PluginStatus,
} from '../../shared/ipc-channels';
import { PLUGIN_PICTURE_MAX_BYTES } from '../../shared/ipc-contract';
import type {
  DevPlugin,
  DevPluginAddResult,
  DevPluginChange,
  ExternalPluginBundle,
  ExternalPluginEntry,
  InstalledPlugin,
  PluginChangeResult,
  PluginFetchOutcome,
  PluginManifest,
  PluginsOverview,
} from '../../shared/platform';
import { createPluginBroker, type PluginBrokerDeps } from './plugin-broker';
import {
  homePicturePaths,
  isPng,
  PLUGIN_MANIFEST_FILE,
  type PluginsService,
  permissionsAdded,
  readContained,
  readEntry,
} from './plugins';

/** The dev folders and the answers about their permissions, under the MSM home. */
export const PLUGIN_DEV_FILE = 'plugin-dev.json';

/** At most this long after the first event of a burst, the page is told anyway. */
export const DEV_MAX_WAIT_MS = 250;

/** Source files read for the API names they import, and their bytes in all. */
export const DEV_SOURCES_MAX_FILES = 400;
export const DEV_SOURCES_MAX_BYTES = 4 * 1024 * 1024;

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const API_IMPORT = /(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]@msm\/plugin-api['"]/g;

/** One dev folder as kept in {@link PLUGIN_DEV_FILE}. */
interface DevRecord {
  /** The folder's real path. */
  path: string;
  /** What the user allowed. */
  granted: PluginPermission[];
  /** What the user was asked about, allowed or not. */
  answered: PluginPermission[];
  /** Turned off with the card's **On**. */
  off: boolean;
  /** The mods it is off for. */
  offForProjects: string[];
}

/** Watches one folder (not its subfolders); `filename` is `null` when the system does not say. */
export type WatchDirectory = (
  dir: string,
  listener: (filename: string | null) => void,
) => { close(): void };

/** {@link WatchDirectory} over `fs.watch`; throws when the folder does not exist. */
export const watchDirectory: WatchDirectory = (dir, listener) => {
  const watcher = watch(dir, { persistent: false }, (_event, filename) =>
    listener(filename === null ? null : String(filename)),
  );
  watcher.on('error', () => undefined);
  return { close: () => watcher.close() };
};

/** Dependencies of {@link withPluginDev}. */
export interface PluginDevDeps {
  /** The MSM home. */
  msmHome: string;
  /** Asks for a folder with the system dialog; `null` when cancelled. */
  pickFolder(): Promise<string | null>;
  /** The folder watch (tests give their own). */
  watch?: WatchDirectory;
  /** Default {@link PLUGIN_DEV_DEBOUNCE_MS}. */
  debounceMs?: number;
  /** Default {@link DEV_MAX_WAIT_MS}. */
  maxWaitMs?: number;
  /** The clock, in milliseconds since the epoch. */
  now?: () => number;
  /** Test seams of the dev plugins' broker. */
  broker?: Omit<PluginBrokerDeps, 'hostsFor'>;
}

/** The plugin service with dev mode (what main serves over IPC). */
export type PluginsWithDev<S extends PluginsService = PluginsService> = S & {
  devList(): Promise<DevPlugin[]>;
  devAdd(): Promise<DevPluginAddResult | null>;
  /** Loads a folder by its path (what {@link devAdd} does after the dialog; tests). */
  devAddPath(path: string): Promise<DevPluginAddResult>;
  devAnswer(id: string, permissions: PluginPermission[], agreed: boolean): Promise<DevPlugin[]>;
  devRemove(id: string): Promise<DevPlugin[]>;
  /** Tells `listener` of each folder's change; returns the undo. */
  onDevChange(listener: (change: DevPluginChange) => void): () => void;
  /** Stops every watch (the app quits). */
  closeDev(): void;
};

const problem = (code: string, message: string, severity: Problem['severity'] = 'error') => ({
  severity,
  code,
  message,
});

const codeOf = (permission: PluginPermission): string =>
  typeof permission === 'string' ? permission : permission.code;

/** The permissions a manifest asks for (none in version 1). */
function askedOf(manifest: PluginManifest | null): PluginPermission[] {
  return manifest?.manifestVersion === 2 ? [...(manifest.permissions ?? [])] : [];
}

/** `a` and `b` together, each code once and the network hosts joined. */
export function joinPermissions(
  a: readonly PluginPermission[],
  b: readonly PluginPermission[],
): PluginPermission[] {
  const added = permissionsAdded(b, a);
  const out: PluginPermission[] = [];
  const hosts = new Set<string>();
  for (const permission of [...a, ...added]) {
    if (typeof permission === 'string') {
      if (!out.includes(permission)) out.push(permission);
    } else {
      for (const host of permission.hosts) hosts.add(host);
    }
  }
  if (hosts.size > 0) out.push({ code: 'network', hosts: [...hosts].sort() });
  return out;
}

/** The part of `permissions` that `asked` holds (codes, and network hosts asked for). */
export function withinAsked(
  permissions: readonly PluginPermission[],
  asked: readonly PluginPermission[],
): PluginPermission[] {
  const missing = permissionsAdded(permissions, asked);
  const out: PluginPermission[] = [];
  for (const permission of permissions) {
    if (typeof permission === 'string') {
      if (!missing.includes(permission)) out.push(permission);
      continue;
    }
    const gone = missing.find((other) => codeOf(other) === 'network');
    const goneHosts = gone !== undefined && typeof gone !== 'string' ? gone.hosts : [];
    const hosts = permission.hosts.filter((host) => !goneHosts.includes(host));
    if (hosts.length > 0) out.push({ code: 'network', hosts });
  }
  return out;
}

/** The names a source imports or re-exports from `@msm/plugin-api`. */
export function importedApiNames(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(API_IMPORT)) {
    for (const part of (match[1] ?? '').split(',')) {
      const name = part
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        ?.trim();
      if (name !== undefined && /^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  return [...names].sort();
}

/** The API names the sources under `<folder>/src/` import, within the limits. */
export async function scanSources(folder: string): Promise<string[]> {
  const names = new Set<string>();
  let files = 0;
  let bytes = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 12 || files >= DEV_SOURCES_MAX_FILES) return;
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (files >= DEV_SOURCES_MAX_FILES || bytes >= DEV_SOURCES_MAX_BYTES) return;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path, depth + 1);
      else if (entry.isFile() && SOURCE_FILE.test(entry.name)) {
        try {
          const info = await stat(path);
          if (bytes + info.size > DEV_SOURCES_MAX_BYTES) continue;
          bytes += info.size;
          files += 1;
          for (const name of importedApiNames(await readFile(path, 'utf8'))) names.add(name);
        } catch {
          // A file that went away while being read: the next change reads it again.
        }
      }
    }
  };
  await walk(join(folder, 'src'), 0);
  return [...names].sort();
}

/** Whether `child` is `parent` or inside it (both resolved). */
function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** The plugin's files relative to its folder (manifest, bundle, schemas, data, locales). */
function watchedFiles(manifest: PluginManifest | null): string[] {
  const files = [PLUGIN_MANIFEST_FILE];
  if (manifest !== null) {
    files.push(manifest.main, ...manifest.schemas);
    if (manifest.manifestVersion === 2) {
      if (manifest.data !== undefined) files.push(manifest.data);
      files.push(...(manifest.locales ?? []));
    }
  }
  return files.filter((file) => !file.split('/').some((part) => part === '..' || part === ''));
}

/** The folders to watch, with the names in each that matter. */
function watchGroups(folder: string, manifest: PluginManifest | null): Map<string, Set<string>> {
  const groups = new Map<string, Set<string>>([[folder, new Set()]]);
  for (const file of watchedFiles(manifest)) {
    const parts = file.split('/');
    // The top folder also hears a nested folder being made or replaced (a fresh `dist/`).
    groups.get(folder)?.add(parts[0] as string);
    if (parts.length > 1) {
      const dir = join(folder, ...parts.slice(0, -1));
      const names = groups.get(dir) ?? new Set<string>();
      names.add(parts[parts.length - 1] as string);
      groups.set(dir, names);
    }
  }
  return groups;
}

const groupsKey = (groups: Map<string, Set<string>>): string =>
  JSON.stringify([...groups].map(([dir, names]) => [dir, [...names].sort()]).sort());

/** One folder's watch. */
interface FolderWatch {
  key: string;
  handles: { close(): void }[];
  timer: ReturnType<typeof setTimeout> | null;
  longest: ReturnType<typeof setTimeout> | null;
  firstAt: number | null;
  events: number;
}

/**
 * Adds dev mode to the plugin service (see the module comment).
 *
 * @param base - The plugin service over `<msmHome>/plugins/`.
 * @param deps - The MSM home, the folder dialog and the test seams.
 */
export function withPluginDev<S extends PluginsService>(
  base: S,
  deps: PluginDevDeps,
): PluginsWithDev<S> {
  const storePath = join(deps.msmHome, PLUGIN_DEV_FILE);
  const watchDir = deps.watch ?? watchDirectory;
  const debounceMs = deps.debounceMs ?? PLUGIN_DEV_DEBOUNCE_MS;
  const maxWaitMs = deps.maxWaitMs ?? DEV_MAX_WAIT_MS;
  const now = deps.now ?? Date.now;
  const listeners = new Set<(change: DevPluginChange) => void>();
  const watches = new Map<string, FolderWatch>();
  /** Each folder's id at its last reading, by path. */
  const ids = new Map<string, string>();
  let records: DevRecord[] = [];
  let closed = false;

  // Changes to the records run one at a time.
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const save = async (): Promise<void> => {
    const sorted = {
      folders: records.map((record) => ({
        answered: record.answered,
        granted: record.granted,
        off: record.off,
        offForProjects: [...record.offForProjects].sort(),
        path: record.path,
      })),
      version: 1,
    };
    await mkdir(dirname(storePath), { recursive: true });
    const temporary = `${storePath}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
    await rename(temporary, storePath);
  };

  const load = async (): Promise<void> => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(storePath, 'utf8'));
    } catch {
      return;
    }
    const folders = (parsed as { folders?: unknown } | null)?.folders;
    if (!Array.isArray(folders)) return;
    const list = (value: unknown): PluginPermission[] =>
      Array.isArray(value)
        ? value.filter(
            (item): item is PluginPermission =>
              typeof item === 'string' ||
              (typeof item === 'object' &&
                item !== null &&
                (item as { code?: unknown }).code === 'network' &&
                Array.isArray((item as { hosts?: unknown }).hosts) &&
                (item as { hosts: unknown[] }).hosts.every((host) => typeof host === 'string')),
          )
        : [];
    for (const item of folders.slice(0, PLUGIN_DEV_FOLDERS_MAX)) {
      const path = (item as { path?: unknown } | null)?.path;
      if (typeof path !== 'string' || !isAbsolute(path)) continue;
      const record = item as Record<string, unknown>;
      const offFor = record.offForProjects;
      records.push({
        path,
        granted: list(record.granted),
        answered: list(record.answered),
        off: record.off === true,
        offForProjects: Array.isArray(offFor)
          ? offFor.filter((root): root is string => typeof root === 'string')
          : [],
      });
    }
  };

  /** The folder as it is now (its manifest read again; its sources only when `sources`). */
  const describe = async (record: DevRecord, sources = false): Promise<DevPlugin> => {
    const entry = await readEntry(dirname(record.path), basename(record.path));
    const manifest = entry.manifest;
    const asked = askedOf(manifest);
    const plugin: DevPlugin = {
      id: manifest?.id ?? basename(record.path),
      path: record.path,
      manifest,
      problems: entry.problems,
      granted: withinAsked(record.granted, asked),
      newPermissions: manifest === null ? [] : permissionsAdded(asked, record.answered),
      apiNames: sources ? await scanSources(record.path) : [],
    };
    ids.set(record.path, plugin.id);
    return plugin;
  };

  /**
   * Every dev folder with whether it may start: a plugin of the same id installed (or in an
   * earlier dev folder) keeps it from starting, with a problem that says so.
   */
  const describeAll = async (
    sources = false,
  ): Promise<{ record: DevRecord; plugin: DevPlugin }[]> => {
    if (records.length === 0) return [];
    let installed: ExternalPluginEntry[] = [];
    try {
      installed = await base.list();
    } catch {
      installed = [];
    }
    const taken = new Set(installed.map((entry) => entry.id));
    const out: { record: DevRecord; plugin: DevPlugin }[] = [];
    for (const record of records) {
      const plugin = await describe(record, sources);
      if (plugin.manifest !== null && taken.has(plugin.id)) {
        plugin.problems = [
          ...plugin.problems,
          problem(
            PluginProblemCodes.refused,
            `Another copy of ${plugin.id} is already added, so this one cannot start. Remove the other copy, or give the one you are building another id.`,
          ),
        ];
      }
      if (plugin.manifest !== null) taken.add(plugin.id);
      out.push({ record, plugin });
    }
    return out;
  };

  /** Whether a described folder can start (a manifest and no refusal). */
  const startable = (plugin: DevPlugin): boolean =>
    plugin.manifest !== null && !plugin.problems.some((item) => item.severity === 'error');

  /** The status of a dev folder by the switches and safe mode. */
  const statusOf = (
    record: DevRecord,
    plugin: DevPlugin,
    overview: Pick<PluginsOverview, 'safeMode' | 'allOff'>,
  ): PluginStatus => {
    if (!startable(plugin)) return 'invalid';
    if (overview.safeMode.on) {
      return overview.safeMode.reason === 'stopped-twice' ? 'off-for-this-run' : 'safe-mode';
    }
    if (overview.allOff) return 'all-off';
    if (record.off) return 'off';
    return 'on';
  };

  const statusProblems = (status: PluginStatus, plugin: DevPlugin): Problem[] => {
    switch (status) {
      case 'invalid':
        return plugin.problems;
      case 'safe-mode':
      case 'off-for-this-run':
        return [problem(PluginProblemCodes.safeMode, 'Plugins are off for this start.')];
      case 'all-off':
        return [problem(PluginProblemCodes.off, 'All plugins are off.')];
      case 'off':
        return [problem(PluginProblemCodes.off, 'You turned this plugin off.')];
      default:
        return [];
    }
  };

  const switches = async (): Promise<Pick<PluginsOverview, 'safeMode' | 'allOff'>> => {
    try {
      const overview = await base.state();
      return { safeMode: overview.safeMode, allOff: overview.allOff };
    } catch {
      return { safeMode: { on: false, reason: null }, allOff: false };
    }
  };

  /** The dev record whose folder holds the plugin `id` now. */
  const recordOf = async (id: string): Promise<{ record: DevRecord; plugin: DevPlugin } | null> => {
    for (const item of await describeAll()) if (item.plugin.id === id) return item;
    return null;
  };

  // --- The watch --------------------------------------------------------------------------

  const emit = (change: DevPluginChange): void => {
    for (const listener of [...listeners]) listener(change);
  };

  const stopWatch = (path: string): void => {
    const current = watches.get(path);
    if (current === undefined) return;
    for (const handle of current.handles) handle.close();
    if (current.timer !== null) clearTimeout(current.timer);
    if (current.longest !== null) clearTimeout(current.longest);
    watches.delete(path);
  };

  const fire = async (path: string): Promise<void> => {
    const current = watches.get(path);
    if (current === undefined) return;
    if (current.timer !== null) clearTimeout(current.timer);
    if (current.longest !== null) clearTimeout(current.longest);
    const changedAt = current.firstAt ?? now();
    const events = current.events;
    current.timer = null;
    current.longest = null;
    current.firstAt = null;
    current.events = 0;
    const record = records.find((item) => item.path === path);
    if (record === undefined || closed) return;
    const before = ids.get(path);
    const described = (await describeAll()).find((item) => item.record === record);
    if (described === undefined || closed) return;
    described.plugin.apiNames = await scanSources(record.path);
    // A manifest that names other files moves the watch with it.
    startWatch(record, described.plugin.manifest);
    emit({ id: before ?? described.plugin.id, changedAt, events, plugin: described.plugin });
  };

  const heard = (path: string): void => {
    const current = watches.get(path);
    if (current === undefined) return;
    current.events += 1;
    current.firstAt ??= now();
    if (current.timer !== null) clearTimeout(current.timer);
    current.timer = setTimeout(() => void fire(path), debounceMs);
    current.longest ??= setTimeout(() => void fire(path), maxWaitMs);
  };

  /** Watches the folders of `record`'s files (again when they changed). */
  const startWatch = (record: DevRecord, manifest: PluginManifest | null): void => {
    if (closed) return;
    const groups = watchGroups(record.path, manifest);
    const key = groupsKey(groups);
    const current = watches.get(record.path);
    if (current !== undefined && current.key === key) return;
    const handles: { close(): void }[] = [];
    for (const [dir, names] of groups) {
      try {
        handles.push(
          watchDir(dir, (filename) => {
            if (filename !== null && !names.has(basename(filename))) return;
            heard(record.path);
          }),
        );
      } catch {
        // A folder that is not there yet (no `dist/` before the first build): the top folder
        // hears it being made, and the watch moves then.
      }
    }
    if (current === undefined) {
      watches.set(record.path, {
        key,
        handles,
        timer: null,
        longest: null,
        firstAt: null,
        events: 0,
      });
      return;
    }
    for (const handle of current.handles) handle.close();
    current.key = key;
    current.handles = handles;
  };

  const ready = load().then(async () => {
    for (const record of records) {
      try {
        const plugin = await describe(record);
        startWatch(record, plugin.manifest);
      } catch {
        startWatch(record, null);
      }
    }
  });

  // --- Dev mode's own calls ----------------------------------------------------------------

  const devList = async (): Promise<DevPlugin[]> => {
    await ready;
    return (await describeAll(true)).map((item) => item.plugin);
  };

  const failure = (code: string, message: string) => ({ ok: false as const, code, message });

  const devAddPath = (path: string): Promise<DevPluginAddResult> =>
    exclusive(async () => {
      await ready;
      if (!isAbsolute(path)) return failure(PluginProblemCodes.manifestInvalid, 'Pick a folder.');
      let real: string;
      try {
        real = await realpath(path);
        if (!(await stat(real)).isDirectory()) {
          return failure(PluginProblemCodes.manifestInvalid, 'This is not a folder.');
        }
      } catch {
        return failure(PluginProblemCodes.manifestInvalid, 'The folder was not found.');
      }
      let pluginsDir = base.dir;
      try {
        pluginsDir = await realpath(base.dir);
      } catch {
        // No plugins folder yet: nothing can be inside it.
      }
      if (isInside(pluginsDir, real) || isInside(real, pluginsDir)) {
        return failure(
          PluginProblemCodes.refused,
          'This folder is the plugins folder, or inside or around it. Load the folder you build the plugin in.',
        );
      }
      if (records.some((record) => record.path === real)) {
        return failure(PluginProblemCodes.refused, 'This folder is loaded already.');
      }
      if (records.length >= PLUGIN_DEV_FOLDERS_MAX) {
        return failure(
          PluginProblemCodes.tooLarge,
          `At most ${PLUGIN_DEV_FOLDERS_MAX} folders can be loaded at once. Stop loading one first.`,
        );
      }
      try {
        if (!(await stat(join(real, PLUGIN_MANIFEST_FILE))).isFile()) throw new Error('not a file');
      } catch {
        return failure(
          PluginProblemCodes.manifestInvalid,
          `This folder has no ${PLUGIN_MANIFEST_FILE}. Load the folder that holds it.`,
        );
      }
      const record: DevRecord = {
        path: real,
        granted: [],
        answered: [],
        off: false,
        offForProjects: [],
      };
      const plugin = await describe(record, true);
      if (plugin.manifest !== null) {
        const installed = await base.list().catch(() => [] as ExternalPluginEntry[]);
        const others = (await describeAll()).map((item) => item.plugin.id);
        if (installed.some((entry) => entry.id === plugin.id) || others.includes(plugin.id)) {
          return failure(
            PluginProblemCodes.refused,
            `A plugin with the id ${plugin.id} is already added. Remove it in Settings > Plugins first, or give the one you are building another id.`,
          );
        }
      }
      records = [...records, record];
      await save();
      startWatch(record, plugin.manifest);
      return { ok: true as const, plugin };
    });

  const devAdd = async (): Promise<DevPluginAddResult | null> => {
    const path = await deps.pickFolder();
    if (path === null) return null;
    return devAddPath(path);
  };

  const devAnswer = (
    id: string,
    permissions: PluginPermission[],
    agreed: boolean,
  ): Promise<DevPlugin[]> =>
    exclusive(async () => {
      await ready;
      const found = await recordOf(id);
      if (found !== null) {
        const asked = askedOf(found.plugin.manifest);
        const answered = withinAsked(permissions, asked);
        found.record.answered = joinPermissions(found.record.answered, answered);
        if (agreed) found.record.granted = joinPermissions(found.record.granted, answered);
        await save();
      }
      return devList();
    });

  const forget = async (id: string): Promise<boolean> => {
    const found = await recordOf(id);
    if (found === null) return false;
    stopWatch(found.record.path);
    ids.delete(found.record.path);
    records = records.filter((record) => record !== found.record);
    await save();
    return true;
  };

  const devRemove = (id: string): Promise<DevPlugin[]> =>
    exclusive(async () => {
      await ready;
      await forget(id);
      return devList();
    });

  // --- The service's calls, with the dev folders --------------------------------------------

  const list = async (): Promise<ExternalPluginEntry[]> => {
    const listed = await base.list();
    await ready;
    if (records.length === 0) return listed;
    const flags = await switches();
    const dev = (await describeAll()).map(({ record, plugin }): ExternalPluginEntry => {
      const status = statusOf(record, plugin, flags);
      const folder = basename(record.path).slice(0, 255) || 'plugin';
      return status === 'on'
        ? { id: plugin.id, folder, manifest: plugin.manifest, problems: [] }
        : { id: plugin.id, folder, manifest: null, problems: statusProblems(status, plugin) };
    });
    return [...listed, ...dev];
  };

  const readDev = async (record: DevRecord, plugin: DevPlugin): Promise<ExternalPluginBundle> => {
    const manifest = plugin.manifest as PluginManifest;
    const folder = record.path;
    const text = async (path: string, limit: number, what: string): Promise<string> =>
      (await readContained(folder, path, limit, what)).text;
    const main = await text(manifest.main, PLUGIN_MAIN_MAX_BYTES, 'The bundle');
    const schemas: string[] = [];
    for (const schema of manifest.schemas) {
      schemas.push(await text(schema, PLUGIN_SCHEMA_MAX_BYTES, 'The schema file'));
    }
    let data: string | null = null;
    const locales: Record<string, string> = {};
    if (manifest.manifestVersion === 2) {
      if (manifest.data !== undefined) {
        data = await text(manifest.data, PLUGIN_DATA_MAX_BYTES, 'The data file');
      }
      for (const locale of manifest.locales ?? []) {
        locales[locale] = await text(locale, PLUGIN_LOCALE_MAX_BYTES, 'The locale file');
      }
    }
    const pictures: Record<string, string> = {};
    for (const path of homePicturePaths(data)) {
      try {
        const { bytes } = await readContained(
          folder,
          path,
          PLUGIN_PICTURE_MAX_BYTES,
          'The picture',
          true,
        );
        if (isPng(bytes)) pictures[path] = Buffer.from(bytes).toString('base64');
      } catch {
        // Left out: a stand-in is drawn.
      }
    }
    return {
      manifest,
      main,
      schemas,
      granted: plugin.granted,
      data,
      locales,
      ...(Object.keys(pictures).length === 0 ? {} : { pictures }),
    };
  };

  /** The dev folder of a running plugin `id`, or `null` when `id` is not a dev plugin. */
  const usable = async (id: string): Promise<{ record: DevRecord; plugin: DevPlugin } | null> => {
    await ready;
    if (records.length === 0) return null;
    return recordOf(id);
  };

  const read = async (id: string): Promise<ExternalPluginBundle> => {
    const found = await usable(id);
    if (found === null) return base.read(id);
    const status = statusOf(found.record, found.plugin, await switches());
    if (status !== 'on') {
      const first = statusProblems(status, found.plugin)[0];
      throw new Error(
        `${first?.code ?? PluginProblemCodes.off}: ${first?.message ?? 'It cannot start.'}`,
      );
    }
    return readDev(found.record, found.plugin);
  };

  const state = async (): Promise<PluginsOverview> => {
    const overview = await base.state();
    await ready;
    if (records.length === 0) return overview;
    const dev = (await describeAll()).map(({ record, plugin }): InstalledPlugin => {
      const status = statusOf(record, plugin, overview);
      return {
        id: plugin.id,
        folder: basename(record.path).slice(0, 255) || 'plugin',
        manifest: plugin.manifest,
        source: 'dev',
        pinned: false,
        status,
        granted: plugin.granted,
        offForProjects: [...record.offForProjects],
        installedAt: null,
        packageSha256: null,
        previousVersion: null,
        problems: statusProblems(status, plugin),
      };
    });
    const plugins = [...overview.plugins, ...dev].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
    return { ...overview, plugins };
  };

  const setEnabled = async (id: string, enabled: boolean): Promise<PluginsOverview> => {
    const changed = await exclusive(async () => {
      const found = await usable(id);
      if (found === null) return false;
      found.record.off = !enabled;
      await save();
      return true;
    });
    return changed ? state() : base.setEnabled(id, enabled).then(() => state());
  };

  const setOffForProject = async (
    id: string,
    root: string,
    off: boolean,
  ): Promise<PluginsOverview> => {
    const changed = await exclusive(async () => {
      const found = await usable(id);
      if (found === null) return false;
      const without = found.record.offForProjects.filter((item) => item !== root);
      found.record.offForProjects = off ? [...without, root] : without;
      await save();
      return true;
    });
    return changed ? state() : base.setOffForProject(id, root, off).then(() => state());
  };

  const remove = async (id: string): Promise<PluginChangeResult> => {
    const forgotten = await exclusive(async () => {
      await ready;
      return records.length > 0 && (await forget(id));
    });
    return forgotten ? { ok: true, id, version: null } : base.remove(id);
  };

  const restorePrevious = async (id: string): Promise<PluginChangeResult> => {
    if ((await usable(id)) !== null) {
      return failure(
        PluginProblemCodes.refused,
        'A plugin you are building has no version before.',
      );
    }
    return base.restorePrevious(id);
  };

  // The dev plugins' requests go through a broker of their own, to the hosts allowed for them.
  const broker = createPluginBroker({
    ...deps.broker,
    async hostsFor(pluginId) {
      const found = await usable(pluginId);
      if (found === null) return null;
      const network = found.plugin.granted.find((permission) => codeOf(permission) === 'network');
      return network === undefined || typeof network === 'string' ? null : network.hosts;
    },
  });

  const fetch = async (
    pluginId: string,
    request: PluginFetchRequest,
  ): Promise<PluginFetchOutcome> =>
    (await usable(pluginId)) === null
      ? base.fetch(pluginId, request)
      : broker.fetch(pluginId, request);

  return {
    ...base,
    list,
    read,
    state,
    setEnabled,
    setOffForProject,
    remove,
    restorePrevious,
    fetch,
    devList,
    devAdd,
    devAddPath,
    devAnswer,
    devRemove,
    onDevChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    closeDev() {
      closed = true;
      for (const path of [...watches.keys()]) stopWatch(path);
      listeners.clear();
    },
  };
}
