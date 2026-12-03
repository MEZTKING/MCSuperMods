/**
 * Third-party plugins in main (ADR 0035 D1, D2; ADR 0137 D4, D6, D8, D9): folders under
 * `<msmHome>/plugins/<folder>/msm-plugin.json`. Main validates each manifest and serves the
 * bundle, schema, data and locale files as text; the renderer runs the bundle in a sandboxed
 * worker. Main never runs plugin code.
 *
 * Every file read stays inside its plugin folder by real path (a symbolic link that leads out
 * is refused), and the files have size limits (`plugin.too-large`).
 *
 * Since B843 main also keeps:
 *
 * - **packages**: a `.msmplugin` is checked (`plugin-packages.ts`) and shown before anything is
 *   installed; installing writes it to `plugins/<id>/`, keeps the version before in
 *   `plugins/.previous/<id>/`, and records it in the lock file;
 * - **the lock file** (`plugin-lock.ts`): each installed plugin's hashes and the permissions the
 *   user granted. A plugin whose files changed since install stays off. Folders copied in by hand
 *   (the way before packages) still load, unpinned and granted nothing;
 * - **the switches** in `<msmHome>/plugin-switches.json`: All plugins off, each plugin Off, and
 *   Off for a mod (by the mod's folder; the page applies that one when it opens a mod);
 * - **safe mode** (`safe-mode.ts`) and the window's stops (`crash-recovery.ts`): every plugin off
 *   for the run;
 * - **the broker** (`plugin-broker.ts`): a plugin's `fetch`, to the hosts it was granted only.
 *
 * Since B858 a package can also come from a link or the catalogue (`plugin-catalogue.ts`
 * downloads it and stages its bytes with {@link PluginsService.stageBytes}; where it came from
 * is kept with the staged package, never taken from the renderer), and a version the catalogue
 * recalled stays off (`recalled`) with the reason, removing nothing.
 *
 * @packageDocumentation
 */

import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { PluginFetchRequest, PluginPermission, Problem } from '@msm/plugin-api';
import {
  PLUGIN_DATA_MAX_BYTES,
  PLUGIN_LOCALE_MAX_BYTES,
  PLUGIN_MAIN_MAX_BYTES,
  PLUGIN_PACKAGE_EXTENSION,
  PLUGIN_PACKAGE_MAX_BYTES,
  PLUGIN_SCHEMA_MAX_BYTES,
  PLUGINS_MAX,
  PluginProblemCodes,
  type PluginSource,
  type PluginStatus,
} from '../../shared/ipc-channels';
import {
  PLUGIN_PICTURE_MAX_BYTES,
  PLUGIN_PICTURES_MAX,
  pluginManifestSchema,
} from '../../shared/ipc-contract';
import type {
  ExternalPluginBundle,
  ExternalPluginEntry,
  InstalledPlugin,
  PluginChangeResult,
  PluginFetchOutcome,
  PluginManifest,
  PluginRecallInfo,
  PluginsOverview,
  SafeModeInfo,
  StagedPluginPackage,
  StagePluginResult,
} from '../../shared/platform';
import { PLUGIN_OFF_FOR_THIS_RUN } from '../../shared/recovery-notice';
import { createPluginBroker, type PluginBrokerDeps } from './plugin-broker';
import {
  checkFolder,
  type FolderCheck,
  type LockEntry,
  type LockedVersion,
  lockedVersion,
  PLUGIN_LOCK_FILE,
  type PluginLock,
  readLock,
  recordFolder,
  writeLock,
} from './plugin-lock';
import { type PluginPackage, PluginPackageError, readPluginPackage } from './plugin-packages';

/** The plugins folder under the MSM home. */
export const PLUGINS_DIR = 'plugins';

/** The manifest file name in each plugin folder. */
export const PLUGIN_MANIFEST_FILE = 'msm-plugin.json';

/** The largest manifest main reads, in bytes. */
export const PLUGIN_MANIFEST_MAX_BYTES = 64 * 1024;

/** The switches file under the MSM home. */
export const PLUGIN_SWITCHES_FILE = 'plugin-switches.json';

/** Where the version before an update is kept, under the plugins folder. */
export const PREVIOUS_DIR = '.previous';

/** Where a package is written before it is moved into place, under the plugins folder. */
export const STAGING_DIR = '.staging';

/** How long a checked package waits for "Add it", in milliseconds. */
export const STAGED_TTL_MS = 10 * 60 * 1000;

/** The most checked packages kept at once. */
export const STAGED_MAX = 4;

/** Options of {@link PluginsService.install} that only main passes (B858: links, the catalogue). */
export interface InstallOptions {
  /** Where it came from; `file` when absent. */
  source?: Exclude<PluginSource, 'folder'>;
  /** The link or catalogue URL. */
  sourceUrl?: string;
  /** The SHA-256 the catalogue's signed index names; a package with another is refused. */
  expectedSha256?: string;
}

/** A recalled version, as the catalogue's checked index lists it (`*`: every version). */
export interface RecalledVersion {
  id: string;
  version: string;
  reason: string;
  date: string;
  note?: string;
}

/** The plugin service main serves over IPC (`msm:v1:plugins:*`). */
export interface PluginsService {
  /** The plugins folder (absolute). */
  readonly dir: string;
  list(): Promise<ExternalPluginEntry[]>;
  read(id: string): Promise<ExternalPluginBundle>;
  openFolder(): Promise<void>;
  state(): Promise<PluginsOverview>;
  safeMode(): Promise<SafeModeInfo>;
  leaveSafeMode(): Promise<SafeModeInfo>;
  pickPackage(): Promise<StagePluginResult | null>;
  stagePackage(path: string): Promise<StagePluginResult>;
  /**
   * Checks a downloaded package (B858); `options` say where it came from and, for the
   * catalogue, the SHA-256 its signed index names. They are kept with the staged package.
   */
  stageBytes(
    bytes: Uint8Array,
    fileName: string,
    options: InstallOptions,
  ): Promise<StagePluginResult>;
  discardStaged(stageId: string): Promise<void>;
  install(stageId: string, options?: InstallOptions): Promise<PluginChangeResult>;
  remove(id: string): Promise<PluginChangeResult>;
  restorePrevious(id: string): Promise<PluginChangeResult>;
  setEnabled(id: string, enabled: boolean): Promise<PluginsOverview>;
  setAllOff(off: boolean): Promise<PluginsOverview>;
  setOffForProject(id: string, root: string, off: boolean): Promise<PluginsOverview>;
  fetch(pluginId: string, request: PluginFetchRequest): Promise<PluginFetchOutcome>;
}

/** Dependencies of {@link createPluginsService}. */
export interface PluginsServiceDeps {
  /** The MSM home (`MSM_HOME` or `<home>/.msm`). */
  msmHome: string;
  /** Opens a folder in the OS file manager (Electron's `shell.openPath`); returns an error text or `''`. */
  openPath(path: string): Promise<string>;
  /** Safe mode by the flag or the failed starts (`safe-mode.ts`). */
  safeMode?: { info(): SafeModeInfo; leave(): SafeModeInfo };
  /** Whether the window stopped twice in this run (`crash-recovery.ts`). */
  stoppedTwice?: () => boolean;
  /** Turns plugins back on after the window's stops. */
  turnBackOnAfterStops?: () => void;
  /** Asks for a `.msmplugin` with the system dialog; `null` when cancelled. */
  pickPackageFile?: () => Promise<string | null>;
  /** Moves a folder copied in by hand to the recycle bin (Electron's `shell.trashItem`). */
  trashItem?: (path: string) => Promise<void>;
  /** Test seams of the broker. */
  broker?: Omit<PluginBrokerDeps, 'hostsFor'>;
  /**
   * The versions the catalogue recalled, from its last checked index (B858). A plugin whose id
   * and version are listed stays off (`recalled`); nothing is removed.
   */
  recalls?: () => Promise<readonly RecalledVersion[]>;
  /** The clock. */
  now?: () => Date;
}

/** An error whose message starts with a `plugin.*` code, so the renderer can read it. */
export class PluginReadError extends Error {
  readonly code: string;

  /**
   * @param code - A `plugin.*` code.
   * @param message - What went wrong.
   */
  constructor(code: string, message: string) {
    super(`${code}: ${message}`);
    this.code = code;
    this.name = 'PluginReadError';
  }
}

const decoder = new TextDecoder('utf-8', { fatal: true });

function manifestProblem(message: string, path?: string): Problem {
  return {
    severity: 'error',
    code: PluginProblemCodes.manifestInvalid,
    message,
    ...(path === undefined || path === '' ? {} : { path }),
  };
}

/** Whether `child` is `parent` or inside it (both absolute, resolved). */
function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/**
 * Reads a file inside `folder` (its real path) with a size limit, as bytes and UTF-8 text.
 *
 * @throws {@link PluginReadError} `plugin.too-large` over the limit, `plugin.manifest-invalid`
 *   when the file is missing, outside the folder or not UTF-8.
 */
export async function readContained(
  folder: string,
  relativePath: string,
  limit: number,
  what: string,
  binary = false,
): Promise<{ bytes: Uint8Array; text: string }> {
  const realFolder = await realpath(folder);
  const target = resolve(realFolder, ...relativePath.split('/'));
  let real: string;
  try {
    real = await realpath(target);
  } catch {
    throw new PluginReadError(
      PluginProblemCodes.manifestInvalid,
      `${what} ${relativePath} does not exist.`,
    );
  }
  if (!isInside(realFolder, real) || real === realFolder) {
    throw new PluginReadError(
      PluginProblemCodes.manifestInvalid,
      `${what} ${relativePath} lies outside the plugin folder.`,
    );
  }
  const info = await stat(real);
  if (!info.isFile()) {
    throw new PluginReadError(
      PluginProblemCodes.manifestInvalid,
      `${what} ${relativePath} is not a file.`,
    );
  }
  if (info.size > limit) {
    throw new PluginReadError(
      PluginProblemCodes.tooLarge,
      `${what} ${relativePath} is ${info.size} bytes; the limit is ${limit}.`,
    );
  }
  const bytes = await readFile(real);
  if (bytes.byteLength > limit) {
    throw new PluginReadError(
      PluginProblemCodes.tooLarge,
      `${what} ${relativePath} is ${bytes.byteLength} bytes; the limit is ${limit}.`,
    );
  }
  if (binary) return { bytes, text: '' };
  try {
    return { bytes, text: decoder.decode(bytes) };
  } catch {
    throw new PluginReadError(
      PluginProblemCodes.manifestInvalid,
      `${what} ${relativePath} is not UTF-8 text.`,
    );
  }
}

/** The PNG signature. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Whether `bytes` start as a PNG does. */
export function isPng(bytes: Uint8Array): boolean {
  return bytes.byteLength > 24 && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

/**
 * The picture paths a data file's Home row names (B849): `homeRows[].cards[].picture`, plain
 * relative `.png` paths only, at most {@link PLUGIN_PICTURES_MAX}.
 */
export function homePicturePaths(data: string | null): string[] {
  if (data === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return [];
  }
  const rows = (parsed as { homeRows?: unknown } | null)?.homeRows;
  if (!Array.isArray(rows)) return [];
  const paths: string[] = [];
  for (const row of rows) {
    const cards = (row as { cards?: unknown } | null)?.cards;
    if (!Array.isArray(cards)) continue;
    for (const card of cards) {
      const picture = (card as { picture?: unknown } | null)?.picture;
      if (
        typeof picture === 'string' &&
        /^[A-Za-z0-9_][A-Za-z0-9_./-]{0,255}\.png$/.test(picture) &&
        !picture.split('/').some((part) => part === '..' || part === '.' || part === '') &&
        !paths.includes(picture)
      ) {
        paths.push(picture);
      }
    }
  }
  return paths.slice(0, PLUGIN_PICTURES_MAX);
}

/** Reads and validates one folder's manifest. */
export async function readEntry(dir: string, folder: string): Promise<ExternalPluginEntry> {
  const fallback = (problem: Problem): ExternalPluginEntry => ({
    id: folder,
    folder,
    manifest: null,
    problems: [problem],
  });
  let text: string;
  try {
    ({ text } = await readContained(
      join(dir, folder),
      PLUGIN_MANIFEST_FILE,
      PLUGIN_MANIFEST_MAX_BYTES,
      'The manifest',
    ));
  } catch (error) {
    const message =
      error instanceof PluginReadError && error.code === PluginProblemCodes.tooLarge
        ? `${PLUGIN_MANIFEST_FILE} is larger than ${PLUGIN_MANIFEST_MAX_BYTES} bytes.`
        : `The folder has no readable ${PLUGIN_MANIFEST_FILE}.`;
    return fallback(manifestProblem(message));
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return fallback(
      manifestProblem(`${PLUGIN_MANIFEST_FILE} is not valid JSON: ${(error as Error).message}`),
    );
  }
  const parsed = pluginManifestSchema.safeParse(json);
  if (!parsed.success) {
    const id =
      typeof json === 'object' && json !== null && typeof (json as { id?: unknown }).id === 'string'
        ? (json as { id: string }).id.slice(0, 64) || folder
        : folder;
    return {
      id,
      folder,
      manifest: null,
      problems: parsed.error.issues.slice(0, 16).map((issue) => {
        const path = issue.path.length === 0 ? '' : `/${issue.path.map(String).join('/')}`;
        return manifestProblem(
          `${PLUGIN_MANIFEST_FILE}${path === '' ? '' : ` ${path}`}: ${issue.message}`,
          path,
        );
      }),
    };
  }
  const manifest: PluginManifest = parsed.data;
  return { id: manifest.id, folder, manifest, problems: [] };
}

// --- Switches --------------------------------------------------------------------------------

/** The off switches (ADR 0137 D8), kept by main. */
interface Switches {
  allOff: boolean;
  off: string[];
  offForProjects: Record<string, string[]>;
}

async function readSwitches(path: string): Promise<Switches> {
  try {
    const json = JSON.parse(await readFile(path, 'utf8')) as Partial<Switches>;
    const strings = (value: unknown): string[] =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    const offForProjects: Record<string, string[]> = {};
    if (typeof json.offForProjects === 'object' && json.offForProjects !== null) {
      for (const [id, roots] of Object.entries(json.offForProjects)) {
        const list = strings(roots);
        if (list.length > 0) offForProjects[id] = list;
      }
    }
    return { allOff: json.allOff === true, off: strings(json.off), offForProjects };
  } catch {
    return { allOff: false, off: [], offForProjects: {} };
  }
}

async function writeSwitches(path: string, switches: Switches): Promise<void> {
  const sorted = {
    allOff: switches.allOff,
    off: [...new Set(switches.off)].sort(),
    offForProjects: Object.fromEntries(
      Object.entries(switches.offForProjects)
        .filter(([, roots]) => roots.length > 0)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([id, roots]) => [id, [...new Set(roots)].sort()]),
    ),
  };
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  await rename(temporary, path);
}

// --- Permissions -----------------------------------------------------------------------------

const codeOf = (permission: PluginPermission): string =>
  typeof permission === 'string' ? permission : permission.code;

/**
 * The permissions `asked` holds that `granted` does not: whole codes, and for `network` the hosts
 * not granted before (ADR 0137 D4: an update that asks for more needs the user's yes again).
 */
export function permissionsAdded(
  asked: readonly PluginPermission[],
  granted: readonly PluginPermission[],
): PluginPermission[] {
  const out: PluginPermission[] = [];
  for (const permission of asked) {
    if (typeof permission === 'string') {
      if (!granted.some((other) => codeOf(other) === permission)) out.push(permission);
      continue;
    }
    const before = granted.find((other) => codeOf(other) === 'network');
    const hostsBefore = before !== undefined && typeof before !== 'string' ? before.hosts : [];
    const hosts = permission.hosts.filter((host) => !hostsBefore.includes(host));
    if (hosts.length > 0) out.push({ code: 'network', hosts });
  }
  return out;
}

/** The permissions a manifest asks for (none in version 1). */
function askedPermissions(manifest: PluginManifest): PluginPermission[] {
  return manifest.manifestVersion === 2 ? [...(manifest.permissions ?? [])] : [];
}

// --- The service -----------------------------------------------------------------------------

/** One folder as a scan found it, with its lock entry and state. */
interface Scanned {
  entry: ExternalPluginEntry;
  lock: LockEntry | undefined;
  check: FolderCheck | null;
  status: PluginStatus;
  problems: Problem[];
  /** The catalogue's recall of its version (B858), if any. */
  recall: RecalledVersion | undefined;
}

/** What one scan of the plugins folder found. */
interface Scan {
  folders: Scanned[];
  lock: PluginLock;
  switches: Switches;
}

const problem = (code: string, message: string): Problem => ({ severity: 'error', code, message });

/** The recall that applies to a plugin's id and version, if any. */
export function recallFor(
  recalls: readonly RecalledVersion[],
  id: string,
  version: string | undefined,
): RecalledVersion | undefined {
  return recalls.find(
    (line) => line.id === id && (line.version === '*' || line.version === version),
  );
}

/** A recall as Settings > Plugins shows it. */
const recallInfo = (line: RecalledVersion | undefined): PluginRecallInfo | null =>
  line === undefined ? null : { reason: line.reason, note: line.note ?? null, date: line.date };

/**
 * The plugin service over `<msmHome>/plugins/`.
 *
 * @param deps - The MSM home, the folder opener, and the parts of safe mode and the window.
 */
export function createPluginsService(deps: PluginsServiceDeps): PluginsService {
  const dir = join(deps.msmHome, PLUGINS_DIR);
  const lockPath = join(deps.msmHome, PLUGIN_LOCK_FILE);
  const switchesPath = join(deps.msmHome, PLUGIN_SWITCHES_FILE);
  const now = deps.now ?? (() => new Date());
  const staged = new Map<
    string,
    { pkg: PluginPackage; fileName: string; at: number; options: InstallOptions }
  >();

  // Changes run one at a time (install, remove, switches, lock writes).
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const safeModeInfo = (): SafeModeInfo => {
    const info = deps.safeMode?.info();
    if (info?.on === true) return info;
    if (deps.stoppedTwice?.() === true) return { on: true, reason: 'stopped-twice' };
    return { on: false, reason: null };
  };

  const statusProblem = (status: PluginStatus, info: SafeModeInfo, reason: string): Problem[] => {
    switch (status) {
      case 'recalled':
        return [
          problem(
            PluginProblemCodes.recalled,
            `MCSuperMods turned this version off: ${reason} Nothing was removed; update it or go back to the version before when one is offered.`,
          ),
        ];
      case 'changed':
        return [
          problem(
            PluginProblemCodes.changedSinceInstall,
            `This plugin changed since you installed it (${reason}), so it stays off. Add it again from its package to use it.`,
          ),
        ];
      case 'safe-mode':
        return [
          problem(
            PluginProblemCodes.safeMode,
            info.reason === 'flag'
              ? 'Plugins are off: MCSuperMods was started with plugins off.'
              : 'Plugins are off: MCSuperMods could not start twice in a row with them on.',
          ),
        ];
      case 'off-for-this-run':
        return [
          problem(
            PLUGIN_OFF_FOR_THIS_RUN,
            'Turned off for now: MCSuperMods had to start its window again twice in a short time. ' +
              'Plugins come back on the next time you start MCSuperMods.',
          ),
        ];
      case 'all-off':
        return [problem(PluginProblemCodes.off, 'All plugins are off.')];
      case 'off':
        return [problem(PluginProblemCodes.off, 'You turned this plugin off.')];
      case 'missing':
        return [
          problem(
            PluginProblemCodes.manifestInvalid,
            'Its folder is gone. Remove it, or add it again from its package.',
          ),
        ];
      default:
        return [];
    }
  };

  /** Lists the folders, matches the lock file, checks pinned folders and works out states. */
  const scan = async (): Promise<Scan> => {
    const [lock, switches, recalls] = await Promise.all([
      readLock(lockPath),
      readSwitches(switchesPath),
      (deps.recalls?.() ?? Promise.resolve([])).catch((): readonly RecalledVersion[] => []),
    ]);
    const info = safeModeInfo();
    let names: string[];
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      names = entries
        .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
        .map((entry) => entry.name)
        .filter((name) => !name.startsWith('.'))
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    } catch {
      names = [];
    }
    const byFolder = new Map(Object.values(lock.plugins).map((entry) => [entry.folder, entry]));
    const folders: Scanned[] = [];
    const seen = new Map<string, string>();
    const times = new Map<string, LockEntry>();
    for (const folder of names.slice(0, PLUGINS_MAX)) {
      try {
        if (!(await stat(join(dir, folder))).isDirectory()) continue;
      } catch {
        continue;
      }
      let entry = await readEntry(dir, folder);
      if (entry.manifest !== null) {
        const first = seen.get(entry.manifest.id);
        if (first !== undefined) {
          entry = {
            ...entry,
            manifest: null,
            problems: [
              problem(
                PluginProblemCodes.refused,
                `The folder ${first} already holds the plugin ${entry.manifest.id}; this copy is ignored.`,
              ),
            ],
          };
        } else {
          seen.set(entry.manifest.id, folder);
        }
      }
      const locked = byFolder.get(folder);
      let check: FolderCheck | null = null;
      if (locked !== undefined) {
        check = await checkFolder(join(dir, folder), locked.files);
        if (check.ok && entry.manifest !== null && entry.manifest.id !== locked.id) {
          check = { ok: false, reason: 'it names another plugin' };
        }
        if (check.ok && check.updated !== null) {
          lock.plugins[locked.id] = { ...locked, files: check.updated };
          times.set(locked.id, { ...locked, files: check.updated });
        }
      }
      let status: PluginStatus;
      let reason = '';
      const recall =
        entry.manifest === null
          ? undefined
          : recallFor(recalls, entry.manifest.id, entry.manifest.version);
      if (check !== null && !check.ok) {
        status = 'changed';
        reason = check.reason;
      } else if (entry.manifest === null) status = 'invalid';
      else if (recall !== undefined) {
        status = 'recalled';
        reason = recall.reason;
      } else if (info.on)
        status = info.reason === 'stopped-twice' ? 'off-for-this-run' : 'safe-mode';
      else if (switches.allOff) status = 'all-off';
      else if (switches.off.includes(entry.manifest.id)) status = 'off';
      else status = 'on';
      folders.push({
        entry,
        lock: locked === undefined ? undefined : lock.plugins[locked.id],
        check,
        status,
        problems: status === 'invalid' ? entry.problems : statusProblem(status, info, reason),
        recall,
      });
    }
    if (times.size > 0) persistTimes(times);
    return { folders, lock, switches };
  };

  /**
   * Files whose time changed but whose hash did not: their new times go into the lock file after
   * whatever change is running, read afresh so that no change is lost (not awaited: a scan may
   * run inside a change).
   */
  const persistTimes = (updates: ReadonlyMap<string, LockEntry>): void => {
    void exclusive(async () => {
      const fresh = await readLock(lockPath);
      let changed = false;
      for (const [id, updated] of updates) {
        const entry = fresh.plugins[id];
        if (entry === undefined || entry.packageSha256 !== updated.packageSha256) continue;
        const files = { ...entry.files };
        for (const [path, file] of Object.entries(updated.files)) {
          const before = files[path];
          if (
            before !== undefined &&
            before.sha256 === file.sha256 &&
            before.mtimeMs !== file.mtimeMs
          ) {
            files[path] = file;
            changed = true;
          }
        }
        fresh.plugins[id] = { ...entry, files };
      }
      if (changed) await writeLock(lockPath, fresh);
    }).catch(() => undefined);
  };

  const installedOf = (scanned: Scanned, switches: Switches): InstalledPlugin => {
    const locked = scanned.lock;
    const id = scanned.entry.manifest?.id ?? locked?.id ?? scanned.entry.id;
    return {
      id,
      folder: scanned.entry.folder,
      manifest: scanned.entry.manifest,
      source: locked?.source ?? 'folder',
      pinned: locked !== undefined,
      status: scanned.status,
      granted: locked === undefined ? [] : [...locked.permissions],
      offForProjects: [...(switches.offForProjects[id] ?? [])],
      installedAt: locked?.installedAt ?? null,
      packageSha256: locked?.packageSha256 ?? null,
      previousVersion: locked?.previous?.version ?? null,
      recall: recallInfo(scanned.recall),
      problems: scanned.problems,
    };
  };

  const overview = async (): Promise<PluginsOverview> => {
    const { folders, lock, switches } = await scan();
    const plugins = folders.map((scanned) => installedOf(scanned, switches));
    const present = new Set(folders.map((scanned) => scanned.entry.folder));
    for (const locked of Object.values(lock.plugins)) {
      if (present.has(locked.folder)) continue;
      plugins.push({
        id: locked.id,
        folder: locked.folder,
        manifest: null,
        source: locked.source,
        pinned: true,
        status: 'missing',
        granted: [...locked.permissions],
        offForProjects: [...(switches.offForProjects[locked.id] ?? [])],
        installedAt: locked.installedAt,
        packageSha256: locked.packageSha256,
        previousVersion: locked.previous?.version ?? null,
        problems: statusProblem('missing', safeModeInfo(), ''),
      });
    }
    plugins.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return { safeMode: safeModeInfo(), allOff: switches.allOff, plugins };
  };

  const list = async (): Promise<ExternalPluginEntry[]> => {
    const { folders } = await scan();
    return folders.map(({ entry, status, problems }) =>
      status === 'on' || status === 'invalid' ? entry : { ...entry, manifest: null, problems },
    );
  };

  /** The running plugin with this id, or why it is not running. */
  const running = async (id: string): Promise<Scanned> => {
    const { folders } = await scan();
    const found = folders.find(
      (scanned) =>
        (scanned.entry.manifest?.id ?? scanned.lock?.id) === id && scanned.status !== 'invalid',
    );
    if (found === undefined || found.entry.manifest === null) {
      const changed = found?.problems[0];
      if (changed !== undefined) throw new PluginReadError(changed.code, changed.message);
      throw new PluginReadError(
        PluginProblemCodes.manifestInvalid,
        `No usable plugin ${id} was found.`,
      );
    }
    if (found.status !== 'on') {
      const first = found.problems[0];
      throw new PluginReadError(
        first?.code ?? PluginProblemCodes.off,
        first?.message ?? 'It is off.',
      );
    }
    return found;
  };

  const broker = createPluginBroker({
    ...deps.broker,
    async hostsFor(pluginId) {
      let found: Scanned;
      try {
        found = await running(pluginId);
      } catch {
        return null;
      }
      const network = found.lock?.permissions.find(
        (permission) => codeOf(permission) === 'network',
      );
      return network === undefined || typeof network === 'string' ? null : network.hosts;
    },
  });

  const read = async (id: string): Promise<ExternalPluginBundle> => {
    const found = await running(id);
    const manifest = found.entry.manifest as PluginManifest;
    const folder = join(dir, found.entry.folder);
    const locked = found.lock;
    // A pinned plugin's files are served only as installed (a change after the scan is caught).
    const pinnedBytes = async (
      path: string,
      limit: number,
      what: string,
      binary = false,
    ): Promise<{ bytes: Uint8Array; text: string }> => {
      const read = await readContained(folder, path, limit, what, binary);
      const { bytes } = read;
      if (locked !== undefined) {
        const hash = createHash('sha256').update(bytes).digest('hex');
        if (locked.files[path]?.sha256 !== hash) {
          throw new PluginReadError(
            PluginProblemCodes.changedSinceInstall,
            `${path} changed since the plugin was installed, so it stays off.`,
          );
        }
      }
      return read;
    };
    const pinned = async (path: string, limit: number, what: string): Promise<string> =>
      (await pinnedBytes(path, limit, what)).text;
    const main = await pinned(manifest.main, PLUGIN_MAIN_MAX_BYTES, 'The bundle');
    const schemas: string[] = [];
    for (const schema of manifest.schemas) {
      schemas.push(await pinned(schema, PLUGIN_SCHEMA_MAX_BYTES, 'The schema file'));
    }
    let data: string | null = null;
    const locales: Record<string, string> = {};
    if (manifest.manifestVersion === 2) {
      if (manifest.data !== undefined) {
        data = await pinned(manifest.data, PLUGIN_DATA_MAX_BYTES, 'The data file');
      }
      for (const locale of manifest.locales ?? []) {
        locales[locale] = await pinned(locale, PLUGIN_LOCALE_MAX_BYTES, 'The locale file');
      }
    }
    // The Home row's pictures its data file names (B849): PNGs of at most 64 KB, served as
    // base64; one that is missing, too large or not a PNG is left out (a stand-in is drawn).
    const pictures: Record<string, string> = {};
    for (const path of homePicturePaths(data)) {
      try {
        const { bytes } = await pinnedBytes(path, PLUGIN_PICTURE_MAX_BYTES, 'The picture', true);
        if (isPng(bytes)) pictures[path] = Buffer.from(bytes).toString('base64');
      } catch (error) {
        if (
          error instanceof PluginReadError &&
          error.code === PluginProblemCodes.changedSinceInstall
        ) {
          throw error;
        }
      }
    }
    return {
      manifest,
      main,
      schemas,
      granted: locked === undefined ? [] : [...locked.permissions],
      data,
      locales,
      ...(Object.keys(pictures).length === 0 ? {} : { pictures }),
    };
  };

  // --- Packages ------------------------------------------------------------------------------

  const failure = (code: string, message: string) => ({ ok: false as const, code, message });

  const dropExpired = (): void => {
    const at = now().getTime();
    for (const [id, item] of staged) if (at - item.at > STAGED_TTL_MS) staged.delete(id);
  };

  const stagePackage = async (path: string): Promise<StagePluginResult> => {
    dropExpired();
    if (!isAbsolute(path))
      return failure(PluginProblemCodes.packageInvalid, 'The file was not found.');
    if (extname(path).toLowerCase() !== `.${PLUGIN_PACKAGE_EXTENSION}`) {
      return failure(
        PluginProblemCodes.packageInvalid,
        `This is not a plugin package (a .${PLUGIN_PACKAGE_EXTENSION} file).`,
      );
    }
    let bytes: Uint8Array;
    try {
      const info = await stat(path);
      if (!info.isFile()) return failure(PluginProblemCodes.packageInvalid, 'This is not a file.');
      if (info.size > PLUGIN_PACKAGE_MAX_BYTES) {
        return failure(
          PluginProblemCodes.packageInvalid,
          `The package is ${info.size} bytes; the most is ${PLUGIN_PACKAGE_MAX_BYTES}.`,
        );
      }
      bytes = await readFile(path);
    } catch {
      return failure(PluginProblemCodes.packageInvalid, 'The file could not be read.');
    }
    return stageBytes(bytes, basename(path), {});
  };

  const stageBytes = async (
    bytes: Uint8Array,
    fileName: string,
    options: InstallOptions,
  ): Promise<StagePluginResult> => {
    dropExpired();
    let pkg: PluginPackage;
    try {
      pkg = readPluginPackage(bytes);
    } catch (error) {
      if (error instanceof PluginPackageError) return failure(error.code, error.message);
      throw error;
    }
    const lock = await readLock(lockPath);
    const before = lock.plugins[pkg.manifest.id];
    const permissions = askedPermissions(pkg.manifest);
    if (options.expectedSha256 !== undefined && options.expectedSha256 !== pkg.sha256) {
      return failure(
        PluginProblemCodes.packageInvalid,
        'The downloaded file is not the one the catalogue checked, so it was not added.',
      );
    }
    const stageId = randomBytes(16).toString('hex');
    staged.set(stageId, { pkg, fileName, at: now().getTime(), options });
    while (staged.size > STAGED_MAX) {
      const oldest = staged.keys().next().value;
      if (oldest === undefined) break;
      staged.delete(oldest);
    }
    const result: StagedPluginPackage = {
      stageId,
      fileName,
      manifest: pkg.manifest,
      packageSha256: pkg.sha256,
      packedBytes: pkg.packedBytes,
      unpackedBytes: pkg.unpackedBytes,
      files: pkg.files.size,
      permissions,
      replaces:
        before === undefined ? null : { version: before.version, granted: [...before.permissions] },
      newPermissions: permissionsAdded(permissions, before?.permissions ?? []),
      source: options.source ?? 'file',
    };
    return { ok: true, staged: result };
  };

  const writePackage = async (target: string, pkg: PluginPackage): Promise<void> => {
    await mkdir(target, { recursive: true });
    for (const [path, data] of pkg.files) {
      const file = join(target, ...path.split('/'));
      if (!isInside(target, resolve(file)))
        throw new PluginPackageError(`${path} leaves the folder.`);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, data, { flag: 'wx' });
    }
  };

  const install = (stageId: string, extra: InstallOptions = {}): Promise<PluginChangeResult> =>
    exclusive(async () => {
      dropExpired();
      const item = staged.get(stageId);
      if (item === undefined) {
        return failure(
          PluginProblemCodes.packageInvalid,
          'The package is no longer ready. Add it again.',
        );
      }
      const { pkg } = item;
      // Where it came from is what main recorded when it staged the package.
      const options: InstallOptions = { ...extra, ...item.options };
      if (options.expectedSha256 !== undefined && options.expectedSha256 !== pkg.sha256) {
        return failure(
          PluginProblemCodes.packageInvalid,
          'The package is not the one the catalogue checked.',
        );
      }
      const id = pkg.manifest.id;
      const { folders, lock } = await scan();
      const elsewhere = folders.find(
        (scanned) => scanned.entry.folder !== id && scanned.entry.manifest?.id === id,
      );
      if (elsewhere !== undefined) {
        return failure(
          PluginProblemCodes.refused,
          `The folder ${elsewhere.entry.folder} already holds this plugin. Remove it first.`,
        );
      }
      const current = lock.plugins[id];
      const inTheWay = folders.find((scanned) => scanned.entry.folder === id);
      if (inTheWay !== undefined && (current === undefined || current.folder !== id)) {
        return failure(
          PluginProblemCodes.refused,
          `A folder named ${id} that was not added from a package is in the plugins folder. Remove it first.`,
        );
      }
      if (current === undefined && folders.length >= PLUGINS_MAX) {
        return failure(PluginProblemCodes.refused, `At most ${PLUGINS_MAX} plugins can be added.`);
      }
      const target = join(dir, id);
      const previousDir = join(dir, PREVIOUS_DIR, id);
      const stagingDir = join(dir, STAGING_DIR, randomBytes(8).toString('hex'));
      try {
        await writePackage(stagingDir, pkg);
        const hasCurrent = current !== undefined && inTheWay !== undefined;
        if (hasCurrent) {
          await rm(previousDir, { recursive: true, force: true });
          await mkdir(dirname(previousDir), { recursive: true });
          await rename(target, previousDir);
        }
        try {
          await rename(stagingDir, target);
        } catch (error) {
          if (hasCurrent) await rename(previousDir, target).catch(() => undefined);
          throw error;
        }
        const files = await recordFolder(target, pkg.files);
        const installed = lockedVersion({
          id,
          version: pkg.manifest.version,
          folder: id,
          source: options.source ?? 'file',
          ...(options.sourceUrl === undefined ? {} : { sourceUrl: options.sourceUrl }),
          packageSha256: pkg.sha256,
          packageBytes: pkg.packedBytes,
          files,
          permissions: askedPermissions(pkg.manifest) as LockedVersion['permissions'],
          installedAt: now().toISOString(),
        });
        let previous: LockedVersion | undefined;
        if (hasCurrent && current !== undefined) {
          const { previous: _older, ...rest } = current;
          previous = rest;
        }
        lock.plugins[id] = previous === undefined ? installed : { ...installed, previous };
        await writeLock(lockPath, lock);
        staged.delete(stageId);
        return { ok: true as const, id, version: pkg.manifest.version };
      } catch (error) {
        await rm(stagingDir, { recursive: true, force: true }).catch(() => undefined);
        return failure(
          PluginProblemCodes.refused,
          `The plugin could not be added: ${(error as Error).message}`,
        );
      }
    });

  const remove = (id: string): Promise<PluginChangeResult> =>
    exclusive(async () => {
      const { folders, lock, switches } = await scan();
      const locked = lock.plugins[id];
      let version: string | null = null;
      if (locked !== undefined) {
        version = locked.version;
        await rm(join(dir, locked.folder), { recursive: true, force: true });
        await rm(join(dir, PREVIOUS_DIR, id), { recursive: true, force: true });
        delete lock.plugins[id];
        await writeLock(lockPath, lock);
      } else {
        const byHand = folders.find(
          (scanned) => scanned.entry.manifest?.id === id || scanned.entry.folder === id,
        );
        if (byHand === undefined) {
          return failure(PluginProblemCodes.manifestInvalid, `No plugin ${id} was found.`);
        }
        version = byHand.entry.manifest?.version ?? null;
        const path = join(dir, byHand.entry.folder);
        // A folder copied in by hand is the user's own: it goes to the recycle bin where possible.
        if (deps.trashItem !== undefined) await deps.trashItem(path);
        else await rm(path, { recursive: true, force: true });
      }
      if (switches.off.includes(id) || switches.offForProjects[id] !== undefined) {
        switches.off = switches.off.filter((other) => other !== id);
        delete switches.offForProjects[id];
        await writeSwitches(switchesPath, switches);
      }
      return { ok: true as const, id, version };
    });

  const restorePrevious = (id: string): Promise<PluginChangeResult> =>
    exclusive(async () => {
      const lock = await readLock(lockPath);
      const locked = lock.plugins[id];
      const previous = locked?.previous;
      if (locked === undefined || previous === undefined) {
        return failure(PluginProblemCodes.refused, 'There is no version before to go back to.');
      }
      const previousDir = join(dir, PREVIOUS_DIR, id);
      const check = await checkFolder(previousDir, previous.files);
      if (!check.ok) {
        return failure(
          PluginProblemCodes.changedSinceInstall,
          `The version before changed since it was installed (${check.reason}).`,
        );
      }
      const target = join(dir, locked.folder);
      const swap = join(dir, STAGING_DIR, randomBytes(8).toString('hex'));
      await mkdir(dirname(swap), { recursive: true });
      await rename(target, swap);
      try {
        await rename(previousDir, target);
      } catch (error) {
        await rename(swap, target).catch(() => undefined);
        return failure(
          PluginProblemCodes.refused,
          `It could not go back: ${(error as Error).message}`,
        );
      }
      await rename(swap, previousDir);
      const { previous: _older, ...newer } = locked;
      const newerFiles = await checkFolder(previousDir, newer.files);
      lock.plugins[id] = {
        ...previous,
        folder: locked.folder,
        files: check.updated ?? previous.files,
        previous: {
          ...newer,
          files: newerFiles.ok && newerFiles.updated !== null ? newerFiles.updated : newer.files,
        },
      };
      await writeLock(lockPath, lock);
      return { ok: true as const, id, version: previous.version };
    });

  const changeSwitches = (change: (switches: Switches) => void): Promise<PluginsOverview> =>
    exclusive(async () => {
      const switches = await readSwitches(switchesPath);
      change(switches);
      await writeSwitches(switchesPath, switches);
    }).then(overview);

  return {
    dir,
    list,
    read,
    async openFolder() {
      await mkdir(dir, { recursive: true });
      const failed = await deps.openPath(dir);
      if (failed !== '') throw new Error(`The plugins folder could not be opened: ${failed}`);
    },
    state: overview,
    safeMode: async () => safeModeInfo(),
    async leaveSafeMode() {
      deps.safeMode?.leave();
      deps.turnBackOnAfterStops?.();
      return safeModeInfo();
    },
    async pickPackage() {
      const path = (await deps.pickPackageFile?.()) ?? null;
      return path === null ? null : stagePackage(path);
    },
    stagePackage,
    stageBytes,
    async discardStaged(stageId) {
      staged.delete(stageId);
    },
    install,
    remove,
    restorePrevious,
    setEnabled: (id, enabled) =>
      changeSwitches((switches) => {
        switches.off = enabled
          ? switches.off.filter((other) => other !== id)
          : [...switches.off, id];
      }),
    setAllOff: (off) =>
      changeSwitches((switches) => {
        switches.allOff = off;
      }),
    setOffForProject: (id, root, off) =>
      changeSwitches((switches) => {
        const roots = (switches.offForProjects[id] ?? []).filter((other) => other !== root);
        switches.offForProjects[id] = off ? [...roots, root] : roots;
      }),
    fetch: (pluginId, request) => broker.fetch(pluginId, request),
  };
}
