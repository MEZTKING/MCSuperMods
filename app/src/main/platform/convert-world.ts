/**
 * Convert a world's main service (ADR 0146 D1, D8 as amended by A2 to A6; B1145): what the
 * `convertWorld:*` channels do. Main owns the dialogs, which folders are worlds, whether the
 * game has one open, the backup, the scratch folder, the converter's and the game's server's
 * processes, and the jobs process (`./convert-world-process.ts`, an Electron utility process)
 * that does the heavy reads: a world's counts, the report, the `.mcworld` packing. Nothing
 * heavy runs on main's thread: main only lists folders, reads `level.dat` files and waits.
 *
 * Rules kept here:
 * - A world, a destination, a plan and a run are named by the ids this service gave them;
 *   paths never come from the window. A world is a folder of a known game folder's `saves/`,
 *   a Bedrock world folder `findBedrockWorldFolders` found, or a folder or `.mcworld` file the
 *   user chose in a dialog.
 * - The user's world is only read. A run backs it up (always), copies it into a scratch folder
 *   under `<msmHome>/convert-scratch/`, and works on the copy; a world the game has open is
 *   refused. The scratch folder is removed at every end.
 * - The result is moved to **Where** only after every converter run ended with "done" (and the
 *   game's upgrade, when the route has one); a failed or cancelled run leaves no result.
 * - One run at a time; progress at most ten events a second, with a heartbeat each second.
 *
 * @packageDocumentation
 */

import { createHash, randomBytes } from 'node:crypto';
import {
  cp,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { totalmem } from 'node:os';
import { basename, dirname, extname, join, normalize } from 'node:path';
import {
  type BedrockEnv,
  type BlockMappingRow,
  type ChunkPosition,
  type ConvertFileSystem,
  cachedChunker,
  cachedServerLauncher,
  chunkerArguments,
  chunkerDownloader,
  chunkerMapping,
  chunkerMappingText,
  copyWorld,
  type Downloader,
  defaultMinecraftDir,
  defaultPrismDataDirs,
  type FindJavaResult,
  fetchDownloader,
  findBedrockWorldFolders,
  findJava,
  type GameLocation,
  heapFor,
  type InstallFileSystem,
  isEulaAcceptance,
  isPathInside,
  isSafeSegment,
  isWorldOpen,
  type JavaSearchEnv,
  listPlayers,
  locationPathKey,
  NO_BLOCK_NAMES,
  type PlannedRun,
  planRuns,
  REPORT_FILE,
  type ReportPlan,
  readBedrockLevel,
  readEula,
  readLevelSummary,
  runChunker,
  type StartProcess,
  upgradeWithServer,
  type WorldCounts,
  type WorldLockFileSystem,
  type WorldPlayers,
  whatWillNotComeAlong,
} from '@msm/interop';
import { nodeBedrockEnv, nodeBedrockFiles } from '@msm/interop/node';
import { defaultTargetId as builtInDefaultTargetId, builtInTargets } from '@msm/targets';
import type {
  ConvertWorldDestination,
  ConvertWorldEdition,
  ConvertWorldListRequest,
  ConvertWorldMappingRow,
  ConvertWorldPlan,
  ConvertWorldPlanAnswer,
  ConvertWorldPlanRequest,
  ConvertWorldPlatform,
  ConvertWorldProgress,
  ConvertWorldRefusal,
  ConvertWorldRefusalCode,
  ConvertWorldReport,
  ConvertWorldSource,
  ConvertWorldSourceKind,
  ConvertWorldSources,
  ConvertWorldStartAnswer,
  ConvertWorldStartRequest,
  ConvertWorldStep,
} from '../../shared/convert-world';
import {
  CONVERT_WORLD_LAST_LINES_MAX,
  CONVERT_WORLD_MAPPING_MAX,
  CONVERT_WORLD_PLAYERS_MAX,
  CONVERT_WORLD_PROGRESS_PER_SECOND,
  CONVERT_WORLD_SOURCES_MAX,
} from '../../shared/convert-world';
import type { WorldBackupSettings } from '../../shared/platform';
import {
  chunkerHeap,
  chunkerRelease,
  chunkerRunFacts,
  pruneFacts,
  reportFacts,
  upgradeTarget,
} from '../convert-world/facts';
import { jobFactsCache } from '../convert-world/job-facts';
import type { ConvertCounters } from '../convert-world/jobs';
import {
  createJobsClient,
  JOB_CANCELLED,
  type JobsChild,
  type JobsClient,
} from '../convert-world/jobs-client';
import {
  finishJavaLevel,
  type JavaLevelMarks,
  nameBedrockLevel,
  readJavaLevelMarks,
} from '../convert-world/level-names';
import { type PlannedMapping, planMapping } from '../convert-world/mapping-rows';
import {
  folderBytes,
  freeBytesOf,
  isBedrockWorldOpen,
  nodeConvertFileSystem,
  nodeStartProcess,
  nodeWorldLock,
} from '../convert-world/node';
import {
  type DetectedSource,
  detectSource,
  ownTarget,
  type PlannedRoute,
  type RouteTarget,
  routesFor,
  type SourceVersion,
} from '../convert-world/routes';
import { isPortFreeNode, nodeJavaProbe } from './local-server';
import type { LocationResolver } from './locations';
import { createWorldBackupService } from './world-backups';

/** The scratch folders' parent under the MSM home directory. */
export const CONVERT_SCRATCH_DIR = 'convert-scratch';
/** The game's server folders of the upgrade step, by version, under the MSM home directory. */
export const CONVERT_SERVERS_DIR = join('convert', 'servers');
/** The jobs process's heap, in megabytes. */
export const CONVERT_JOBS_HEAP_MB = 4096;
/** The largest `level.dat` read, in bytes. */
const LEVEL_DAT_MAX_BYTES = 16 * 1024 * 1024;
/** The plans kept; the oldest go beyond it. */
const PLANS_MAX = 8;
/** The finished runs kept for `report` and `openResult`. */
const RUNS_MAX = 8;
/** The game folder id of the managed Play instance when discovery did not already list it. */
const MANAGED_GAME_FOLDER_ID = 'msm-play';
/** The ports the upgrade's server may bind, on this computer's own address only. */
const UPGRADE_PORTS = { first: 25_700, count: 100 } as const;
/** The heartbeat of a run, in milliseconds. */
const HEARTBEAT_MS = 1000;

/** What the service needs from its host. */
export interface ConvertWorldDeps {
  /** The MSM home directory: the scratch folder, the backups and the upgrade's server folders. */
  msmHome: string;
  /** The download cache (the converter's jar, the server launcher). */
  cacheDir: string;
  locations: Pick<LocationResolver, 'resolve'>;
  managedGameDir?(): string | null;
  settings: {
    backupSettings(): Promise<WorldBackupSettings>;
    get?(): Promise<{
      launchers?:
        | { prismDataDirs?: readonly string[]; multimcRoots?: readonly string[] }
        | undefined;
    }>;
    minecraftDir?(): Promise<string | null>;
  };
  dialogs: {
    pickDirectory(opts: { title: string }): Promise<string | null>;
    openFiles(opts: {
      title: string;
      filters?: { name: string; extensions: string[] }[];
    }): Promise<string[]>;
    saveFilePath(opts: {
      title: string;
      defaultName: string;
      filters?: { name: string; extensions: string[] }[];
    }): Promise<string | null>;
  };
  showItemInFolder(path: string): void;
  /** Opens a file with its program (Electron's `shell.openPath`); resolves an error text or `''`. */
  openPath?(path: string): Promise<string>;
  /** The Java search's host facts. */
  javaEnv: JavaSearchEnv;
  /** Asks a program for its version (`java -version`). */
  probe?(program: string): Promise<string | null>;
  /** Finds Java of at least `wanted` (tests); the launchers' and the system's by default. */
  findJava?(wanted: number): Promise<FindJavaResult>;
  /** Downloads the converter's jar; `chunkerDownloader` over `fetch` by default. */
  download?: Downloader;
  /** Downloads the server launcher; Fabric's meta service over `fetch` by default. */
  serverDownload?: Downloader;
  /** Starts the converter and the server; Node's `spawn` without a shell by default. */
  start?: StartProcess;
  isPortFree?(port: number): Promise<boolean>;
  /** The jobs process; the bundled utility process by default. */
  jobs?: JobsClient;
  /** The targets that convert; the built-in ones by default. */
  targets?(): Promise<RouteTarget[]>;
  defaultTargetId?: string;
  /** The report's panel of what will not come along (B1144); `@msm/interop`'s by default. */
  counters?: Pick<ConvertCounters, 'whatWillNotComeAlong'>;
  /** Where Bedrock keeps its worlds; this computer's by default. */
  bedrockEnv?: BedrockEnv;
  files?: ConvertFileSystem;
  lock?: WorldLockFileSystem;
  memoryBytes?(): number | null;
  freeBytes?(path: string): Promise<number | null>;
  /** The environment the converter and the server get (without Java's option variables). */
  env?: Readonly<Record<string, string | undefined>>;
  now?(): Date;
}

/** The service the IPC layer serves `convertWorld:*` from. */
export interface ConvertWorldService extends Omit<ConvertWorldPlatform, 'onProgress'> {
  /** Progress of runs and surveys, at most ten a second; returns the function that stops it. */
  onProgress(listener: (progress: ConvertWorldProgress) => void): () => void;
  /** Starts the jobs process, asks it one thing (the smoke run's check). */
  ping(): Promise<{ startMs: number; heapLimitMb: number | null }>;
  /** Stops the run, the jobs process and every process; removes the scratch folders. */
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const refuse = (code: ConvertWorldRefusalCode, message: string): ConvertWorldRefusal => ({
  ok: false,
  code,
  message,
});

const shortHash = (text: string): string =>
  createHash('sha1').update(text).digest('hex').slice(0, 12);

async function realOrNull(path: string): Promise<string | null> {
  try {
    return await realpath(normalize(path));
  } catch {
    return null;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function modifiedOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).mtimeMs;
  } catch {
    return null;
  }
}

async function readSmall(path: string, max: number): Promise<Uint8Array | null> {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > max) return null;
    return new Uint8Array(await readFile(path));
  } catch {
    return null;
  }
}

function isSameOrInside(parent: string, child: string): boolean {
  return locationPathKey(parent) === locationPathKey(child) || isPathInside(parent, child);
}

/** A name that is one safe folder name on every system. */
export function safeFolderName(name: string): string {
  const cleaned = name
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it replaces.
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  return cleaned === '' || !isSafeSegment(cleaned) ? 'Converted world' : cleaned;
}

/** A game location that discovery does not know, for the backups folder's name only. */
function standInLocation(id: string, name: string, root: string, instance: string): GameLocation {
  return {
    ref: { launcher: 'official', root, instance },
    id,
    displayName: name,
    mcVersion: null,
    loader: null,
    gameDir: root,
    modsDir: null,
    instanceDir: null,
    problems: [],
  };
}

/** Moves a folder or a file, copying when the two places are on different disks. */
async function moveInto(from: string, to: string): Promise<void> {
  try {
    await rename(from, to);
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'EXDEV') throw error;
    try {
      await cp(from, to, { recursive: true, errorOnExist: true, force: false });
    } catch (copyError) {
      await rm(to, { recursive: true, force: true });
      throw copyError;
    }
    await rm(from, { recursive: true, force: true });
  }
}

/** The first name of `<base>`, `<base> (2)`, … that is free in `dir`. */
async function freeName(dir: string, base: string, extension = ''): Promise<string> {
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? `${base}${extension}` : `${base} (${n})${extension}`;
    try {
      await stat(join(dir, name));
    } catch {
      return name;
    }
  }
  return `${base} ${randomBytes(4).toString('hex')}${extension}`;
}

/** Whether a Java world's land is in Anvil files (or it has no region files at all yet). */
async function hasAnvil(dir: string): Promise<boolean> {
  let names: string[];
  try {
    names = await readdir(join(dir, 'region'));
  } catch {
    return true;
  }
  const anvil = names.some((name) => name.endsWith('.mca'));
  const mcRegion = names.some((name) => name.endsWith('.mcr'));
  return anvil || !mcRegion;
}

const STEP_WORDS: Record<ConvertWorldStep, string> = {
  surveying: 'Counting what the world holds',
  checking: 'Checking the world',
  downloading: 'Downloading the world converter',
  'backing-up': 'Backing up the world',
  copying: 'Copying the world',
  converting: 'Converting',
  packing: 'Packing the Bedrock world (this can take a while)',
  upgrading: 'Minecraft is opening the new world once',
  counting: 'Counting what the new world holds',
  reporting: 'Writing the report',
  placing: 'Putting the new world in place',
  done: 'Done',
  failed: 'The conversion did not finish',
  cancelled: 'The conversion was stopped',
};

// ---------------------------------------------------------------------------------------------
// The state
// ---------------------------------------------------------------------------------------------

interface SourceEntry {
  info: ConvertWorldSource;
  /** The world folder, or the `.mcworld` file. */
  path: string;
  /** Whose backups folder the backup goes in, and under which folder name. */
  location: GameLocation;
  folder: string;
}

interface DestinationEntry {
  info: ConvertWorldDestination;
  /** The folder the new world goes in, or the `.mcworld` file written. */
  path: string;
}

interface Survey {
  key: string;
  counts: WorldCounts;
  positions: ChunkPosition[] | null;
  worldBytes: number;
}

interface PlanState {
  plan: ConvertWorldPlan;
  source: SourceEntry;
  /** The world folder read: the source's, or the unpacked `.mcworld`'s. */
  worldDir: string;
  detected: DetectedSource;
  route: PlannedRoute;
  runs: PlannedRun[];
  mapping: PlannedMapping | null;
  survey: Survey;
  java: string | null;
  /** The player the copy names as the local one: the one chosen, for a world that names none. */
  localPlayer: string | null;
  destination: DestinationEntry | null;
  reportPlan: ReportPlan;
  createdAt: number;
}

interface RunState {
  id: string;
  plan: PlanState;
  controller: AbortController;
  progress: ConvertWorldProgress;
  report: ConvertWorldReport;
  /** The result's path, once placed; the report file beside or inside it. */
  result: { path: string; kind: 'folder' | 'mcworld'; reportPath: string } | null;
  /** The user's acceptance of the Minecraft EULA, for the upgrade's server. */
  eula?: { accepted: true; at: string };
}

/** A run's failure, with its code and the console's last lines. */
class RunFailure extends Error {
  readonly code: ConvertWorldRefusalCode;
  readonly lastLines: string[];
  constructor(code: ConvertWorldRefusalCode, message: string, lastLines: string[] = []) {
    super(message);
    this.name = 'RunFailure';
    this.code = code;
    this.lastLines = lastLines;
  }
}

/** The built-in targets that can convert worlds. */
export async function builtInRouteTargets(): Promise<RouteTarget[]> {
  const out: RouteTarget[] = [];
  for (const { target } of builtInTargets) {
    if (target.loadConversionFacts === undefined || target.fabric === undefined) continue;
    const loadBuilding = target.loadBuildingFacts;
    out.push({
      id: target.id,
      mcVersion: target.mcVersion,
      java: target.java,
      loader: target.fabric.loader,
      facts: await target.loadConversionFacts(),
      ...(loadBuilding === undefined ? {} : { save: async () => (await loadBuilding()).save }),
    });
  }
  return out;
}

/** The jobs process's entry in `out/main`, beside `index.js`. */
export const CONVERT_WORLD_PROCESS_ENTRY = 'convert-world-process.js';

/** Starts the bundled jobs process (an Electron utility process). */
async function startUtilityJobs(): Promise<JobsChild> {
  const { utilityProcess } = await import('electron');
  // Main's third entry, built beside `index.js` so the code it shares with main is one chunk
  // (`electron.vite.config.ts`; the way of Copy a building's worker, B1123b).
  const child = utilityProcess.fork(join(import.meta.dirname, CONVERT_WORLD_PROCESS_ENTRY), [], {
    serviceName: 'MSM world converter',
    // V8's own flag: a utility process ignores a plain `--max-old-space-size` (B1123b).
    execArgv: [`--js-flags=--max-old-space-size=${CONVERT_JOBS_HEAP_MB}`],
    stdio: 'ignore',
  });
  return {
    postMessage: (message) => child.postMessage(message),
    onMessage: (listener) => {
      child.on('message', listener);
    },
    onExit: (listener) => {
      child.on('exit', (code) => listener(typeof code === 'number' ? code : null));
    },
    kill: () => {
      child.kill();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The service
// ---------------------------------------------------------------------------------------------

/** Creates the Convert a world service. */
export function createConvertWorldService(deps: ConvertWorldDeps): ConvertWorldService {
  const now = deps.now ?? (() => new Date());
  const files = deps.files ?? nodeConvertFileSystem();
  const installFs: InstallFileSystem = files;
  const lock = deps.lock ?? nodeWorldLock;
  const start = deps.start ?? nodeStartProcess;
  const isPortFree = deps.isPortFree ?? isPortFreeNode;
  const counters = deps.counters ?? { whatWillNotComeAlong };
  const jobs = deps.jobs ?? createJobsClient(startUtilityJobs);
  const freeBytes = deps.freeBytes ?? freeBytesOf;
  const memoryBytes = deps.memoryBytes ?? (() => totalmem());
  const env = deps.env ?? process.env;
  const defaultTargetId = deps.defaultTargetId ?? builtInDefaultTargetId;
  const scratchRoot = normalize(join(deps.msmHome, CONVERT_SCRATCH_DIR));
  /** The backup before a conversion: made whatever the setting says (ADR 0146 D8). */
  const backups = createWorldBackupService({
    msmHome: deps.msmHome,
    settings: {
      backupSettings: async () => ({
        ...(await deps.settings.backupSettings()),
        beforeInstall: true,
      }),
    },
    now,
  });

  let targetsPromise: Promise<RouteTarget[]> | null = null;
  const targets = (): Promise<RouteTarget[]> => {
    if (targetsPromise === null) {
      targetsPromise = (deps.targets ?? builtInRouteTargets)().then((list) => {
        if (list.length === 0) throw new Error('No target can convert worlds.');
        return list;
      });
      targetsPromise.catch(() => {
        targetsPromise = null;
      });
    }
    return targetsPromise;
  };

  const sources = new Map<string, SourceEntry>();
  /** Folders and files the user chose, by id; kept for the app's run. */
  const chosenSources = new Map<string, SourceEntry>();
  const destinations = new Map<string, DestinationEntry>();
  const chosenDestinations = new Map<string, DestinationEntry>();
  let nextChosen = 1;
  const surveys = new Map<string, Survey>();
  /** The unpacked `.mcworld` of a source, by source id. */
  const unpacked = new Map<string, Promise<string>>();
  const surveyControllers = new Map<string, AbortController>();
  const surveyProgress = new Map<string, ConvertWorldProgress>();
  const plans = new Map<string, PlanState>();
  const runs = new Map<string, RunState>();
  let active: RunState | null = null;
  let disposed = false;
  const jobFacts = jobFactsCache();
  let scratchCleared: Promise<void> | null = null;

  // ---------------------------------------------------------------------------------------
  // Progress
  // ---------------------------------------------------------------------------------------

  const listeners = new Set<(progress: ConvertWorldProgress) => void>();
  const minGapMs = 1000 / CONVERT_WORLD_PROGRESS_PER_SECOND;
  let lastSent = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** The events waiting for the next send, by id: only the latest of each is sent. */
  const waiting = new Map<string, ConvertWorldProgress>();
  const flush = (): void => {
    timer = null;
    lastSent = Date.now();
    const batch = [...waiting.values()];
    waiting.clear();
    // One event a send: the others wait for the next slot.
    const [first, ...rest] = batch;
    for (const progress of rest) waiting.set(progress.id, progress);
    if (first !== undefined) {
      for (const listener of listeners) {
        try {
          listener(first);
        } catch {
          // A listener that throws does not stop the others.
        }
      }
    }
    if (waiting.size > 0) schedule();
  };
  const schedule = (): void => {
    if (timer !== null) return;
    timer = setTimeout(flush, Math.max(0, lastSent + minGapMs - Date.now()));
    (timer as { unref?: () => void }).unref?.();
  };
  const emit = (progress: ConvertWorldProgress): void => {
    waiting.set(progress.id, progress);
    schedule();
  };

  // ---------------------------------------------------------------------------------------
  // Scratch
  // ---------------------------------------------------------------------------------------

  /** Removes what an earlier run of the app left in the scratch folder, once. */
  const clearScratch = (): Promise<void> => {
    if (scratchCleared === null) {
      scratchCleared = rm(scratchRoot, { recursive: true, force: true }).then(
        () => undefined,
        () => undefined,
      );
    }
    return scratchCleared;
  };

  const newScratch = async (name: string): Promise<string> => {
    await clearScratch();
    await mkdir(scratchRoot, { recursive: true });
    const dir = join(scratchRoot, `${name}-${randomBytes(6).toString('hex')}`);
    await mkdir(dir);
    return (await realOrNull(dir)) ?? dir;
  };

  // ---------------------------------------------------------------------------------------
  // Sources and destinations
  // ---------------------------------------------------------------------------------------

  interface GameFolder {
    id: string;
    name: string;
    gameDir: string;
    instanceDir: string | null;
    location: GameLocation;
  }

  const gameFolders = async (): Promise<GameFolder[]> => {
    let locations: GameLocation[] = [];
    try {
      locations = (await deps.locations.resolve()).locations;
    } catch {
      // Discovery failed: the managed instance and chosen folders are still offered.
    }
    const folders: GameFolder[] = locations.map((location) => ({
      id: location.id,
      name: location.displayName,
      gameDir: normalize(location.gameDir),
      instanceDir: location.instanceDir === null ? null : normalize(location.instanceDir),
      location,
    }));
    const managed = deps.managedGameDir?.() ?? null;
    if (managed !== null) {
      const gameDir = normalize(managed);
      const name = basename(dirname(gameDir));
      folders.push({
        id: MANAGED_GAME_FOLDER_ID,
        name,
        gameDir,
        instanceDir: dirname(gameDir),
        location: standInLocation(MANAGED_GAME_FOLDER_ID, name, gameDir, MANAGED_GAME_FOLDER_ID),
      });
    }
    const seen = new Set<string>();
    const out: GameFolder[] = [];
    for (const folder of folders) {
      const key = locationPathKey((await realOrNull(folder.gameDir)) ?? folder.gameDir);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(folder);
    }
    return out;
  };

  /** The real `saves/` of a game folder after the containment checks, or `null`. */
  const realSaves = async (folder: GameFolder): Promise<string | null> => {
    const realGame = await realOrNull(folder.gameDir);
    if (realGame === null) return null;
    if (folder.instanceDir !== null) {
      const realInstance = await realOrNull(folder.instanceDir);
      if (realInstance === null || !isSameOrInside(realInstance, realGame)) return null;
    }
    const saves = await realOrNull(join(folder.gameDir, 'saves'));
    return saves !== null && isPathInside(realGame, saves) ? saves : null;
  };

  /** A Java world folder's entry for the list, or `null` when it is not one. */
  const javaWorld = async (
    dir: string,
    base: Omit<SourceEntry, 'info' | 'path'> & {
      id: string;
      kind: ConvertWorldSourceKind;
      place: string;
    },
  ): Promise<SourceEntry | null> => {
    const level = await readSmall(join(dir, 'level.dat'), LEVEL_DAT_MAX_BYTES);
    if (level === null) return null;
    const summary = readLevelSummary(level);
    if (summary === null) return null;
    const played = summary.lastPlayed;
    const modified =
      played !== null && played > 0 ? played : await modifiedOf(join(dir, 'level.dat'));
    const lastPlayed = modified === null ? null : new Date(modified).toISOString();
    return {
      path: dir,
      location: base.location,
      folder: base.folder,
      info: {
        id: base.id,
        name: summary.name ?? base.folder,
        edition: 'java',
        kind: base.kind,
        place: base.place,
        version: summary.versionName === null ? null : `Java ${summary.versionName}`,
        lastPlayed,
      },
    };
  };

  /** A Bedrock world folder's entry, or `null` when it is not one. */
  const bedrockWorld = async (
    dir: string,
    base: Omit<SourceEntry, 'info' | 'path'> & {
      id: string;
      kind: ConvertWorldSourceKind;
      place: string;
    },
  ): Promise<SourceEntry | null> => {
    if (!(await isFile(join(dir, 'db', 'CURRENT')))) return null;
    const own = ownTarget(await targets());
    const reader = nodeBedrockFiles(dir);
    try {
      const level = await readBedrockLevel(reader, own.facts.bedrock);
      if (!level.ok) return null;
      const played = level.value.lastPlayed;
      return {
        path: dir,
        location: base.location,
        folder: base.folder,
        info: {
          id: base.id,
          name: level.value.name ?? base.folder,
          edition: 'bedrock',
          kind: base.kind,
          place: base.place,
          version: level.value.versionName === null ? null : `Bedrock ${level.value.versionName}`,
          lastPlayed: played !== null && played > 0 ? new Date(played * 1000).toISOString() : null,
        },
      };
    } finally {
      await reader.close();
    }
  };

  const bedrockFolders = async () => {
    try {
      return await findBedrockWorldFolders(deps.bedrockEnv ?? nodeBedrockEnv(), installFs);
    } catch {
      return [];
    }
  };

  /** Reads what the user chose; `null` and a problem when it is not a world MSM converts. */
  const choose = async (
    kind: 'folder' | 'mcworld',
  ): Promise<{ id: string | null; problem: string | null }> => {
    if (kind === 'mcworld') {
      const [file] = await deps.dialogs.openFiles({
        title: 'Choose a Bedrock world file',
        filters: [{ name: 'Bedrock world', extensions: ['mcworld'] }],
      });
      if (file === undefined) return { id: null, problem: null };
      const real = await realOrNull(file);
      if (real === null || !(await isFile(real)) || extname(real).toLowerCase() !== '.mcworld') {
        return { id: null, problem: 'This is not a .mcworld file.' };
      }
      const id = `mcworld:${nextChosen++}`;
      const name = basename(real, extname(real));
      chosenSources.set(id, {
        path: real,
        location: standInLocation(
          'mcworld',
          'A world file you chose',
          dirname(real),
          'chosen-mcworld',
        ),
        folder: safeFolderName(name),
        info: {
          id,
          name,
          edition: 'bedrock',
          kind: 'mcworld',
          place: basename(real),
          version: null,
          lastPlayed: null,
        },
      });
      return { id, problem: null };
    }
    const dir = await deps.dialogs.pickDirectory({ title: 'Choose a world folder' });
    if (dir === null) return { id: null, problem: null };
    const real = await realOrNull(dir);
    if (real === null || !(await isDirectory(real))) {
      return { id: null, problem: 'This folder could not be read.' };
    }
    if (isSameOrInside(scratchRoot, real)) {
      return { id: null, problem: 'This folder is MSM’s own working folder, not a world.' };
    }
    if (!(await isFile(join(real, 'level.dat')))) {
      return { id: null, problem: 'This folder has no level.dat, so it is not a world.' };
    }
    const id = `folder:${nextChosen++}`;
    const folder = safeFolderName(basename(real));
    const base = {
      id,
      kind: 'folder' as const,
      place: real,
      location: standInLocation('folder', 'A folder you chose', dirname(real), 'chosen-folder'),
      folder,
    };
    const entry = (await bedrockWorld(real, base)) ?? (await javaWorld(real, base));
    if (entry === null) {
      return { id: null, problem: 'MSM cannot read this world’s level.dat.' };
    }
    chosenSources.set(id, entry);
    return { id, problem: null };
  };

  const listSources = async (request?: ConvertWorldListRequest): Promise<ConvertWorldSources> => {
    const picked =
      request?.choose === undefined ? { id: null, problem: null } : await choose(request.choose);
    const found = new Map<string, SourceEntry>(chosenSources);
    const places = new Map<string, DestinationEntry>();
    for (const folder of await gameFolders()) {
      const saves = await realSaves(folder);
      if (saves === null) continue;
      const destination = `saves:${folder.id}`;
      places.set(destination, {
        path: saves,
        info: { id: destination, kind: 'saves', edition: 'java', name: folder.name },
      });
      let names: string[];
      try {
        names = (await readdir(saves, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
          .map((entry) => entry.name);
      } catch {
        continue;
      }
      for (const name of names) {
        if (found.size >= CONVERT_WORLD_SOURCES_MAX) break;
        if (!isSafeSegment(name)) continue;
        const dir = await realOrNull(join(saves, name));
        if (dir === null || !isPathInside(saves, dir)) continue;
        const id = `game:${folder.id}/${name}`;
        const entry = await javaWorld(dir, {
          id,
          kind: 'game',
          place: folder.name,
          location: folder.location,
          folder: name,
        });
        if (entry !== null) found.set(id, entry);
      }
    }
    for (const world of await bedrockFolders()) {
      if (found.size >= CONVERT_WORLD_SOURCES_MAX) break;
      const dir = await realOrNull(world.path);
      if (dir === null) continue;
      const parent = dirname(dir);
      const destination = `bedrock:${shortHash(locationPathKey(parent))}`;
      const place =
        world.install === 'preview'
          ? 'Minecraft Bedrock Preview'
          : world.install === 'store-app'
            ? 'Minecraft Bedrock (Store app)'
            : world.user === null || world.user === 'Shared'
              ? 'Minecraft Bedrock'
              : `Minecraft Bedrock (${world.user})`;
      places.set(destination, {
        path: parent,
        info: { id: destination, kind: 'bedrock', edition: 'bedrock', name: place },
      });
      const id = `bedrock:${shortHash(locationPathKey(dir))}`;
      const entry = await bedrockWorld(dir, {
        id,
        kind: 'bedrock',
        place,
        location: standInLocation('bedrock', place, parent, `bedrock-${world.install}`),
        folder: safeFolderName(world.folder),
      });
      if (entry !== null) found.set(id, entry);
    }
    sources.clear();
    for (const [id, entry] of found) sources.set(id, entry);
    destinations.clear();
    for (const [id, entry] of places) destinations.set(id, entry);
    for (const [id, entry] of chosenDestinations) destinations.set(id, entry);
    const list = [...found.values()]
      .map((entry) => entry.info)
      .sort((a, b) => {
        const left = a.lastPlayed ?? '';
        const right = b.lastPlayed ?? '';
        if (left !== right) return left < right ? 1 : -1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      })
      .slice(0, CONVERT_WORLD_SOURCES_MAX);
    const own = ownTarget(await targets());
    const { chunker } = own.facts;
    return {
      sources: list,
      destinations: [...destinations.values()].map((entry) => entry.info),
      converter: {
        name: 'Chunker',
        tag: chunker.tag,
        licence: chunker.licence,
        copyright: chunker.copyright,
        downloaded: await isFile(join(deps.cacheDir, 'chunker', chunker.sha256, chunker.asset)),
      },
      chosen: picked.id,
      chosenProblem: picked.problem,
    };
  };

  // ---------------------------------------------------------------------------------------
  // Survey: the source's version, lock and counts
  // ---------------------------------------------------------------------------------------

  /** The world folder a source is read from: its own, or its `.mcworld` unpacked. */
  const worldDirOf = async (entry: SourceEntry, signal: AbortSignal): Promise<string> => {
    if (entry.info.kind !== 'mcworld') return entry.path;
    let pending = unpacked.get(entry.info.id);
    if (pending === undefined) {
      pending = (async () => {
        const scratch = await newScratch('survey');
        const into = join(scratch, 'world');
        await mkdir(into);
        await jobs.run({ type: 'unpack', file: entry.path, into }, { signal });
        return into;
      })();
      unpacked.set(entry.info.id, pending);
      pending.catch(() => {
        if (unpacked.get(entry.info.id) === pending) unpacked.delete(entry.info.id);
      });
    }
    return pending;
  };

  const sourceVersion = async (
    entry: SourceEntry,
    worldDir: string,
  ): Promise<SourceVersion | null> => {
    if (entry.info.edition === 'java') {
      const level = await readSmall(join(worldDir, 'level.dat'), LEVEL_DAT_MAX_BYTES);
      const summary = level === null ? null : readLevelSummary(level);
      if (summary === null) return null;
      return {
        edition: 'java',
        dataVersion: summary.dataVersion,
        versionName: summary.versionName,
        anvil: await hasAnvil(worldDir),
      };
    }
    const own = ownTarget(await targets());
    const reader = nodeBedrockFiles(worldDir);
    try {
      const level = await readBedrockLevel(reader, own.facts.bedrock);
      if (!level.ok) return null;
      return {
        edition: 'bedrock',
        version: level.value.version === null ? null : level.value.version.slice(0, 3),
        versionName: level.value.versionName,
      };
    } finally {
      await reader.close();
    }
  };

  const openState = async (entry: SourceEntry, worldDir: string) => {
    if (entry.info.kind === 'mcworld') return 'closed' as const;
    return entry.info.edition === 'java'
      ? isWorldOpen(lock, worldDir)
      : isBedrockWorldOpen(lock, worldDir);
  };

  const OPEN_MESSAGE =
    'Minecraft has this world open. Close it in the game (or quit the game), then try again.';
  const CANNOT_TELL =
    'MSM cannot tell whether Minecraft has this world open. Close it in the game before you convert it.';

  /** Counts the source once for each change of its `level.dat`. */
  const survey = async (
    entry: SourceEntry,
    worldDir: string,
    detected: DetectedSource,
  ): Promise<Survey> => {
    const levelFile = join(worldDir, 'level.dat');
    const key = `${worldDir}|${(await modifiedOf(levelFile)) ?? 0}|${detected.target.id}`;
    const known = surveys.get(entry.info.id);
    if (known !== undefined && known.key === key) return known;
    surveyControllers.get(entry.info.id)?.abort();
    const controller = new AbortController();
    surveyControllers.set(entry.info.id, controller);
    const began = Date.now();
    let beat = 0;
    const tell = (percent: number | null): void => {
      const progress: ConvertWorldProgress = {
        id: entry.info.id,
        step: 'surveying',
        message: STEP_WORDS.surveying,
        percent,
        run: null,
        elapsedMs: Date.now() - began,
        quietMs: 0,
        beat: beat++,
      };
      surveyProgress.set(entry.info.id, progress);
      emit(progress);
    };
    tell(null);
    try {
      const [counted, worldBytes] = await Promise.all([
        jobs.run(
          {
            type: 'count',
            world: worldDir,
            edition: detected.edition,
            facts: await jobFacts(detected.target),
            ...(detected.edition === 'java' ? { sample: true } : {}),
          },
          {
            signal: controller.signal,
            onProgress: (progress) =>
              tell(
                progress.total === null || progress.total === 0
                  ? null
                  : Math.min(100, (progress.done / progress.total) * 100),
              ),
          },
        ),
        folderBytes(worldDir),
      ]);
      const result: Survey = {
        key,
        counts: counted.counts,
        positions: counted.positions,
        worldBytes,
      };
      surveys.set(entry.info.id, result);
      return result;
    } finally {
      if (surveyControllers.get(entry.info.id) === controller) {
        surveyControllers.delete(entry.info.id);
      }
      surveyProgress.delete(entry.info.id);
    }
  };

  // ---------------------------------------------------------------------------------------
  // Java and the place
  // ---------------------------------------------------------------------------------------

  const findJavaOf = async (wanted: number): Promise<FindJavaResult> => {
    if (deps.findJava !== undefined) return deps.findJava(wanted);
    const launchers = (await deps.settings.get?.())?.launchers;
    const launcherRoots = [
      ...defaultPrismDataDirs(deps.javaEnv),
      ...(launchers?.prismDataDirs ?? []),
      ...(launchers?.multimcRoots ?? []),
    ];
    const minecraftDirs = [defaultMinecraftDir(deps.javaEnv)];
    const chosen = (await deps.settings.minecraftDir?.()) ?? null;
    if (chosen !== null && !minecraftDirs.includes(chosen)) minecraftDirs.push(chosen);
    return findJava(
      {
        fs: installFs,
        env: deps.javaEnv,
        launcherRoots,
        minecraftDirs,
        probe: deps.probe ?? nodeJavaProbe,
      },
      wanted,
    );
  };

  const serverDirOf = (mcVersion: string): string =>
    join(deps.msmHome, CONVERT_SERVERS_DIR, safeFolderName(mcVersion));

  /** Where the request puts the result, after a dialog when it asks for one. */
  const whereOf = async (
    request: ConvertWorldPlanRequest['where'],
    edition: ConvertWorldEdition,
    resultName: string,
  ): Promise<{ destination: DestinationEntry | null; problem: string | null }> => {
    if (request === undefined) {
      return { destination: null, problem: 'Choose where the new world goes.' };
    }
    if (request.kind === 'destination') {
      const destination = destinations.get(request.destination);
      if (destination === undefined) {
        return { destination: null, problem: 'That place is no longer there. Choose again.' };
      }
      if (destination.info.edition !== null && destination.info.edition !== edition) {
        return {
          destination: null,
          problem:
            edition === 'java'
              ? 'That place is for Bedrock worlds. Choose a Java game folder or a folder.'
              : 'That place is for Java worlds. Choose a Bedrock folder, a folder or a .mcworld file.',
        };
      }
      return { destination, problem: null };
    }
    if (request.kind === 'mcworld') {
      if (edition !== 'bedrock') {
        return {
          destination: null,
          problem: 'Only a Bedrock world can be saved as a .mcworld file.',
        };
      }
      const path = await deps.dialogs.saveFilePath({
        title: 'Save the Bedrock world as',
        defaultName: `${safeFolderName(resultName)}.mcworld`,
        filters: [{ name: 'Bedrock world', extensions: ['mcworld'] }],
      });
      if (path === null) return { destination: null, problem: 'Choose where the new world goes.' };
      const id = `chosen:${nextChosen++}`;
      const entry: DestinationEntry = {
        path: normalize(path.toLowerCase().endsWith('.mcworld') ? path : `${path}.mcworld`),
        info: { id, kind: 'mcworld', edition: 'bedrock', name: basename(path) },
      };
      chosenDestinations.set(id, entry);
      destinations.set(id, entry);
      return { destination: entry, problem: null };
    }
    const dir = await deps.dialogs.pickDirectory({ title: 'Choose the folder for the new world' });
    const real = dir === null ? null : await realOrNull(dir);
    if (real === null || !(await isDirectory(real))) {
      return { destination: null, problem: 'Choose where the new world goes.' };
    }
    if (isSameOrInside(scratchRoot, real)) {
      return { destination: null, problem: 'That is MSM’s own working folder. Choose another.' };
    }
    const id = `chosen:${nextChosen++}`;
    const entry: DestinationEntry = {
      path: real,
      info: { id, kind: 'folder', edition: null, name: basename(real) || real },
    };
    chosenDestinations.set(id, entry);
    destinations.set(id, entry);
    return { destination: entry, problem: null };
  };

  // ---------------------------------------------------------------------------------------
  // The plan
  // ---------------------------------------------------------------------------------------

  const keepPlan = (state: PlanState): void => {
    plans.set(state.plan.id, state);
    while (plans.size > PLANS_MAX) {
      const oldest = [...plans.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
      if (oldest === undefined) break;
      plans.delete(oldest.plan.id);
    }
  };

  const plan = async (request: ConvertWorldPlanRequest): Promise<ConvertWorldPlanAnswer> => {
    const entry = sources.get(request.source) ?? chosenSources.get(request.source);
    if (entry === undefined) {
      return refuse('unknown-source', 'That world is no longer in the list. Choose it again.');
    }
    const list = await targets();
    const own = ownTarget(list);
    const controller = new AbortController();
    let worldDir: string;
    try {
      worldDir = await worldDirOf(entry, controller.signal);
    } catch (error) {
      return refuse('not-a-world', `This .mcworld file could not be read: ${messageOf(error)}`);
    }
    const open = await openState(entry, worldDir);
    if (open === 'open') return refuse('world-open', OPEN_MESSAGE);
    const version = await sourceVersion(entry, worldDir);
    if (version === null) {
      return refuse(
        'not-a-world',
        'MSM cannot read this world’s level.dat, so it cannot convert it.',
      );
    }
    const detected = detectSource(version, list);
    if (!detected.ok) return refuse('unsupported-version', detected.message);
    const routes = routesFor(detected, list, defaultTargetId);
    const route =
      request.route === undefined
        ? (routes.find((candidate) => candidate.default) ?? routes[0])
        : routes.find((candidate) => candidate.id === request.route);
    if (route === undefined) {
      return refuse('no-route', 'MSM cannot convert this world to that version.');
    }
    let found: Survey;
    try {
      found = await survey(entry, worldDir, detected);
    } catch (error) {
      if (messageOf(error).startsWith(JOB_CANCELLED)) {
        return refuse('cancelled', 'Counting the world was stopped.');
      }
      return refuse('failed', `MSM could not read this world: ${messageOf(error)}`);
    }
    const facts = detected.target.facts;
    const converts = route.format !== null;
    const problems: ConvertWorldPlan['problems'] = [];
    const notes: string[] = [];
    if (open === 'unknown') notes.push(CANNOT_TELL);

    // Players (A3): the converter carries one, the local player or the one the user chose.
    let players: WorldPlayers = { players: [], local: null };
    if (detected.edition === 'java') {
      players = await listPlayers(worldDir, { files });
    }
    const asked = request.player?.toLowerCase();
    const chosenPlayer =
      asked === undefined
        ? null
        : (players.players.find((player) => player.uuid === asked)?.uuid ?? null);
    if (asked !== undefined && chosenPlayer === null) {
      problems.push({ code: 'needs-player', message: 'That player is not in this world.' });
    }
    const localPlayer =
      players.local === null
        ? null
        : players.local.kind === 'uuid'
          ? players.local.uuid
          : 'embedded';
    const needsPlayer =
      converts && localPlayer === null && players.players.length > 0 && chosenPlayer === null;
    if (needsPlayer) {
      problems.push({
        code: 'needs-player',
        message:
          'This world names no player as you. Choose which player is you: the converter carries one player.',
      });
    }

    // The mapping (A4) and the runs.
    let mapping: PlannedMapping | null = null;
    let runs: PlannedRun[] = [];
    if (converts) {
      if (detected.edition === 'java') {
        let dropped: BlockMappingRow[] = [];
        if (facts.formats.copyFixes.includes('stand_in_blocks')) {
          try {
            dropped = (
              await jobs.run({
                type: 'droppedProperties',
                facts: await jobFacts(detected.target),
                format: await jobFacts(own),
                blocks: [...new Set(found.counts.dimensions.flatMap((d) => Object.keys(d.blocks)))],
              })
            ).rows;
          } catch (error) {
            return refuse('failed', `MSM could not read its block tables: ${messageOf(error)}`);
          }
        }
        mapping = planMapping(found.counts, facts, request.projectBlocks ?? [], dropped);
      }
      runs = planRuns({
        source: { edition: detected.edition },
        to: { edition: route.edition, format: route.format as string },
        mapping:
          mapping === null
            ? null
            : chunkerMapping(
                { blocks: mapping.blocks, items: mapping.items },
                mapping.catchAll ?? undefined,
              ),
        javaFormat: own.facts.formats.java.format,
      });
    }

    // Java, the space and the heap.
    const wanted = Math.max(
      converts ? facts.chunker.minJava : 0,
      route.upgradeWith === null ? 0 : route.upgradeWith.java,
    );
    let java: string | null = null;
    const javaFound = await findJavaOf(wanted);
    if (javaFound.ok) java = javaFound.java.program;
    else {
      problems.push({
        code: 'no-java',
        message: `${javaFound.message} The conversion needs Java ${wanted} or newer.`,
      });
    }
    const neededBytes = found.worldBytes * facts.run.freeSpaceFactor;
    await mkdir(deps.msmHome, { recursive: true }).catch(() => undefined);
    const free = await freeBytes(deps.msmHome);
    if (free !== null && free < neededBytes) {
      problems.push({
        code: 'no-space',
        message: `The conversion needs about ${Math.ceil(neededBytes / 1024 ** 2).toLocaleString('en-GB')} MB free where MSM keeps its files, and ${Math.floor(free / 1024 ** 2).toLocaleString('en-GB')} MB are free.`,
      });
    }
    const heap = converts ? heapFor(found.worldBytes, memoryBytes(), chunkerHeap(facts)) : null;
    if (heap?.mayBeTooLarge === true) {
      notes.push(
        'This world is large for this computer’s memory: the converter may run out of memory. You can still try.',
      );
    }
    if (detected.edition === 'java' && !facts.formats.javaIsOwn && converts) {
      notes.push(
        `The converter reads Java ${detected.target.mcVersion} worlds as ${facts.formats.java.name} worlds: blocks new in ${detected.target.mcVersion} become the nearest older block, and biome borders come out approximate.`,
      );
    }
    if (route.note !== null) notes.push(route.note);
    let eulaNeeded = false;
    if (route.upgradeWith !== null) {
      eulaNeeded =
        (await readEula(installFs, serverDirOf(route.upgradeWith.mcVersion))) !== 'accepted';
    }

    // The place.
    const resultName = `${entry.info.name} (${route.name})`;
    const where = await whereOf(request.where, route.edition, resultName);
    if (where.problem !== null) problems.push({ code: 'no-where', message: where.problem });

    const remakesBiomes = route.upgradeWith?.facts.save.remakesOlderBiomes === true;
    const reportPlan: ReportPlan = {
      source: {
        name: entry.info.name,
        edition: detected.edition,
        version: detected.display,
        ...(detected.edition === 'java' && !facts.formats.javaIsOwn && converts
          ? { biomesApproximate: true }
          : {}),
      },
      result: {
        name: resultName,
        edition: route.edition,
        version: route.name,
        ...(remakesBiomes ? { remakesBiomes: true } : {}),
      },
      runs,
      carriesPlayer:
        detected.edition === 'bedrock' || localPlayer !== null || chosenPlayer !== null,
      copiesDatapacks: detected.edition === 'java' && route.edition === 'java',
    };
    const willNotComeAlong = counters.whatWillNotComeAlong(
      found.counts,
      reportPlan,
      reportFacts(facts, NO_BLOCK_NAMES),
    );
    const downloadsConverter =
      converts &&
      !(await isFile(join(deps.cacheDir, 'chunker', facts.chunker.sha256, facts.chunker.asset)));

    const id = `plan-${randomBytes(8).toString('hex')}`;
    const shownPlayers = players.players.slice(0, CONVERT_WORLD_PLAYERS_MAX).map((player) => ({
      uuid: player.uuid,
      name: player.name,
      lastPlayed: player.modified === null ? null : new Date(player.modified).toISOString(),
    }));
    const result: ConvertWorldPlan = {
      id,
      source: {
        id: entry.info.id,
        name: entry.info.name,
        edition: detected.edition,
        version: detected.display,
      },
      routes: routes.map(({ format: _f, upgradeWith: _u, resultTarget: _r, ...shown }) => shown),
      route: route.id,
      runs: runs.length,
      upgrade: route.upgradeWith !== null,
      where:
        where.destination === null
          ? null
          : {
              destination: where.destination.info.id,
              kind: where.destination.info.kind,
              name: where.destination.info.name,
              path: where.destination.path,
            },
      resultName,
      players: shownPlayers,
      needsPlayer,
      player: chosenPlayer ?? (localPlayer === 'embedded' ? null : localPlayer),
      space: { worldBytes: found.worldBytes, neededBytes, freeBytes: free },
      heap,
      mapping: (mapping?.shown ?? []).slice(
        0,
        CONVERT_WORLD_MAPPING_MAX,
      ) as ConvertWorldMappingRow[],
      willNotComeAlong: willNotComeAlong.map((line) => ({
        key: line.key,
        text: line.text,
        ...(line.count === undefined ? {} : { count: line.count }),
      })),
      notes,
      eulaNeeded,
      downloadsConverter,
      problems,
      canStart: problems.length === 0,
    };
    keepPlan({
      plan: result,
      source: entry,
      worldDir,
      detected,
      route,
      runs,
      mapping,
      survey: found,
      java,
      localPlayer: localPlayer === null && converts ? chosenPlayer : null,
      destination: where.destination,
      reportPlan,
      createdAt: Date.now(),
    });
    return { ok: true, plan: result };
  };

  // ---------------------------------------------------------------------------------------
  // The run
  // ---------------------------------------------------------------------------------------

  const keepRun = (run: RunState): void => {
    runs.set(run.id, run);
    while (runs.size > RUNS_MAX) {
      const oldest = [...runs.keys()].find((id) => runs.get(id) !== active);
      if (oldest === undefined) break;
      runs.delete(oldest);
    }
  };

  const freePort = async (): Promise<number> => {
    const offset = Math.floor(Math.random() * UPGRADE_PORTS.count);
    for (let i = 0; i < UPGRADE_PORTS.count; i++) {
      const port = UPGRADE_PORTS.first + ((offset + i) % UPGRADE_PORTS.count);
      if (await isPortFree(port)) return port;
    }
    throw new RunFailure(
      'failed',
      'No free port was found for Minecraft’s server on this computer.',
    );
  };

  const execute = async (run: RunState): Promise<void> => {
    const state = run.plan;
    const { route, detected, source } = state;
    const facts = detected.target.facts;
    const own = ownTarget(await targets());
    const signal = run.controller.signal;
    const began = Date.now();
    let beat = 0;
    let quietMs = 0;
    let lastLines: string[] = [];
    const tell = (
      step: ConvertWorldStep,
      percent: number | null = null,
      index: number | null = null,
      message?: string,
    ): void => {
      run.progress = {
        id: run.id,
        step,
        message: message ?? STEP_WORDS[step],
        percent: percent === null ? null : Math.max(0, Math.min(100, percent)),
        run: index,
        elapsedMs: Date.now() - began,
        quietMs,
        beat,
      };
      if (run.report.state === 'running') run.report = { state: 'running', progress: run.progress };
      emit(run.progress);
    };
    const heartbeat = setInterval(() => {
      beat++;
      tell(run.progress.step, run.progress.percent, run.progress.run, run.progress.message);
    }, HEARTBEAT_MS);
    (heartbeat as { unref?: () => void }).unref?.();
    const checkCancel = (): void => {
      if (signal.aborted) throw new RunFailure('cancelled', 'The conversion was stopped.');
    };
    let scratch: string | null = null;
    let placed: string | null = null;
    const clearScratch = async (): Promise<void> => {
      if (scratch === null) return;
      const folder = scratch;
      scratch = null;
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    };
    try {
      // Checking: the world is still closed and readable.
      tell('checking');
      if (state.destination === null) {
        throw new RunFailure('no-where', 'Choose where the new world goes.');
      }
      const open = await openState(source, state.worldDir);
      if (open === 'open') throw new RunFailure('world-open', OPEN_MESSAGE);
      if (state.java === null)
        throw new RunFailure('no-java', 'No Java was found for the conversion.');
      checkCancel();

      // Downloading: the converter's jar, checked against its pinned SHA-256.
      let jar: string | null = null;
      if (state.runs.length > 0) {
        tell('downloading');
        const release = chunkerRelease(facts);
        const cached = await cachedChunker(release, {
          files: installFs,
          cacheDir: deps.cacheDir,
          download: deps.download ?? chunkerDownloader(release),
        });
        if (!cached.ok) throw new RunFailure('failed', cached.message);
        jar = cached.jarPath;
      }
      checkCancel();

      // Backing up: always, but for a `.mcworld` file, which is only read.
      let backup: string | null = null;
      if (source.info.kind !== 'mcworld') {
        tell('backing-up');
        try {
          const made = await backups.beforeInstall(source.location, source.folder, source.path);
          if (made === null) throw new Error('No backup was made.');
          backup = made.path;
        } catch (error) {
          throw new RunFailure(
            'failed',
            `The world could not be backed up, so nothing was converted: ${messageOf(error)}`,
          );
        }
      }
      checkCancel();

      // Copying, with the copy's fixes (A2, A3).
      tell('copying', 0);
      scratch = await newScratch('run');
      const scratchDir = scratch;
      const prune =
        detected.edition === 'java' &&
        state.runs.length > 0 &&
        facts.formats.copyFixes.includes('prune_unfinished_chunks')
          ? pruneFacts(facts, own.facts)
          : undefined;
      const copied = await copyWorld(state.worldDir, scratchDir, {
        files,
        name: 'source',
        ...(prune === undefined ? {} : { prune }),
        ...(state.localPlayer === null ? {} : { localPlayer: state.localPlayer }),
        spaceFactor: facts.run.freeSpaceFactor,
        signal,
        onProgress: (done) =>
          tell('copying', done.totalBytes === 0 ? null : (done.bytes / done.totalBytes) * 100),
      });
      if (!copied.ok) {
        throw new RunFailure(
          copied.code === 'convert.no-space'
            ? 'no-space'
            : copied.code === 'convert.cancelled'
              ? 'cancelled'
              : copied.code === 'convert.no-player'
                ? 'needs-player'
                : 'failed',
          copied.message,
        );
      }
      const copy = copied.copy;

      // The source's counts: the plan's, unless the world changed since; else counted now,
      // while the converter runs.
      const levelKey = `${state.worldDir}|${(await modifiedOf(join(state.worldDir, 'level.dat'))) ?? 0}|${detected.target.id}`;
      const sourceFacts = await jobFacts(detected.target);
      const sourceCounts: Promise<{ counts: WorldCounts; positions: ChunkPosition[] | null }> =
        levelKey === state.survey.key
          ? Promise.resolve({ counts: state.survey.counts, positions: state.survey.positions })
          : jobs.run(
              {
                type: 'count',
                world: copy,
                edition: detected.edition,
                facts: sourceFacts,
                ...(detected.edition === 'java' ? { sample: true } : {}),
              },
              { signal },
            );
      sourceCounts.catch(() => undefined);

      // Converting: one run, or two to Bedrock with a mapping (A4).
      let world = copy;
      const missing = new Map<string, Set<string>>();
      for (const [index, planned] of state.runs.entries()) {
        checkCancel();
        const number = index + 1;
        tell('converting', 0, number);
        const output = join(scratchDir, `out-${number}`);
        let mappingFile: { file: string } | undefined;
        if (planned.mapping !== null) {
          const file = join(scratchDir, `mapping-${number}.json`);
          await writeFile(file, chunkerMappingText(planned.mapping), 'utf8');
          mappingFile = { file };
        }
        const heapMb =
          state.plan.heap?.megabytes ??
          heapFor(state.plan.space.worldBytes, memoryBytes(), chunkerHeap(facts)).megabytes;
        const args = chunkerArguments({
          jar: jar as string,
          input: world,
          output,
          format: planned.format,
          heapMb,
          settings: facts.run.settings,
          ...(mappingFile === undefined ? {} : { mapping: mappingFile }),
        });
        const result = await runChunker(start, args, {
          java: state.java,
          scratch: scratchDir,
          files: installFs,
          facts: chunkerRunFacts(facts),
          env,
          signal,
          onProgress: (event) => {
            if (event.kind === 'progress') tell('converting', event.percent, number);
            else if (event.kind === 'step') {
              tell(
                event.step === 'packing' ? 'packing' : 'converting',
                run.progress.percent,
                number,
              );
            } else if (event.kind === 'heartbeat') quietMs = event.quietMs;
          },
        });
        lastLines = result.lastLines;
        if (!result.ok) {
          throw new RunFailure(
            result.reason === 'cancelled' ? 'cancelled' : 'failed',
            result.message,
            result.lastLines,
          );
        }
        for (const [kind, names] of Object.entries(result.missing)) {
          const set = missing.get(kind) ?? new Set<string>();
          for (const name of names) set.add(name);
          missing.set(kind, set);
        }
        if (world !== copy) await rm(world, { recursive: true, force: true });
        world = output;
        quietMs = 0;
      }

      // Upgrading: the game's own server opens the world once (A1).
      if (route.upgradeWith !== null) {
        checkCancel();
        const target = route.upgradeWith;
        tell(
          'upgrading',
          null,
          null,
          `Minecraft ${target.mcVersion} is opening the new world once`,
        );
        const upgradeWorld = world;
        const marks: JavaLevelMarks | null = await readJavaLevelMarks(upgradeWorld);
        const serverDir = serverDirOf(target.mcVersion);
        await mkdir(serverDir, { recursive: true });
        const upgraded = await upgradeWithServer(
          upgradeWorld,
          upgradeTarget(target.mcVersion, target.facts),
          {
            files: installFs,
            start,
            java: state.java,
            scratch: scratchDir,
            serverDir,
            launcher: () =>
              cachedServerLauncher(
                {
                  fs: installFs,
                  cacheDir: deps.cacheDir,
                  download: deps.serverDownload ?? fetchDownloader,
                },
                { mcVersion: target.mcVersion, loader: target.loader },
              ),
            ...(run.eula === undefined ? {} : { eula: run.eula }),
            port: await freePort(),
            env,
            signal,
            onProgress: (event) => {
              if (event.kind === 'progress')
                tell('upgrading', event.percent, null, run.progress.message);
              else if (event.kind === 'heartbeat') quietMs = event.quietMs;
            },
          },
        );
        lastLines = upgraded.lastLines;
        if (!upgraded.ok) {
          throw new RunFailure(
            upgraded.reason === 'cancelled'
              ? 'cancelled'
              : upgraded.reason === 'eula-needed'
                ? 'eula-needed'
                : 'failed',
            upgraded.message,
            upgraded.lastLines,
          );
        }
        // B1142: the server leaves `fabric` in `ServerBrands`, `WasModded` and `level.dat_old`.
        await finishJavaLevel(upgradeWorld, { marks, dropOld: true });
        world = upgradeWorld;
        quietMs = 0;
      }
      checkCancel();

      // The data packs on a Java to Java run: the converter does not carry them.
      if (
        detected.edition === 'java' &&
        route.edition === 'java' &&
        world !== copy &&
        (await isDirectory(join(source.path, 'datapacks'))) &&
        !(await isDirectory(join(world, 'datapacks')))
      ) {
        const from = (await isDirectory(join(copy, 'datapacks')))
          ? join(copy, 'datapacks')
          : join(state.worldDir, 'datapacks');
        await cp(from, join(world, 'datapacks'), { recursive: true });
      }

      // Counting the result over the source's sample (A6).
      tell('counting');
      const counted = await sourceCounts;
      const resultCounts = await jobs.run(
        {
          type: 'count',
          world,
          edition: route.edition,
          facts: await jobFacts(route.resultTarget),
          ...(counted.positions === null ? {} : { positions: counted.positions }),
        },
        { signal },
      );
      checkCancel();

      // The report, written into the result.
      tell('reporting');
      const reportTarget = detected.edition === 'java' ? detected.target : route.resultTarget;
      const missingKinds = Object.fromEntries(
        [...missing].map(([kind, names]) => [kind, [...names].sort()]),
      );
      const written = await jobs.run(
        {
          type: 'report',
          facts: await jobFacts(reportTarget),
          input: {
            ...state.reportPlan,
            ...(backup === null ? {} : { backup: basename(backup) }),
            sourceCounts: counted.counts,
            resultCounts: resultCounts.counts,
            ...(state.mapping === null
              ? {}
              : { mappingRows: { blocks: state.mapping.blocks, items: state.mapping.items } }),
            missingKinds,
            sampled: counted.counts.sampled,
          },
        },
        { signal },
      );
      const resultName = state.plan.resultName;
      if (route.edition === 'java') await finishJavaLevel(world, { name: resultName });
      else await nameBedrockLevel(world, resultName);
      await writeFile(join(world, REPORT_FILE), written.text, 'utf8');
      checkCancel();

      // Placing: only now, after every run ended with "done".
      tell('placing');
      const destination = state.destination;
      if (destination === null)
        throw new RunFailure('no-where', 'Choose where the new world goes.');
      let result: RunState['result'];
      if (destination.info.kind === 'mcworld') {
        const out = destination.path;
        const partial = `${out}.${randomBytes(4).toString('hex')}.msm-partial`;
        placed = partial;
        tell('packing');
        await jobs.run(
          { type: 'pack', folder: world, out: partial, levelName: resultName },
          { signal },
        );
        await rename(partial, out);
        placed = null;
        const reportPath = join(dirname(out), `${basename(out, extname(out))} - ${REPORT_FILE}`);
        await writeFile(reportPath, written.text, 'utf8');
        result = { path: out, kind: 'mcworld', reportPath };
      } else {
        const parent = destination.path;
        const name = await freeName(parent, safeFolderName(resultName));
        const target = join(parent, name);
        placed = target;
        await moveInto(world, target);
        placed = null;
        result = { path: target, kind: 'folder', reportPath: join(target, REPORT_FILE) };
      }
      run.result = result;
      // The scratch folder goes before the run says it ended, so a caller
      // that sees "done" never finds half-removed files.
      await clearScratch();
      run.report = {
        state: 'done',
        result: { name: resultName, path: result.path, kind: result.kind },
        text: written.text,
        summary: written.summary,
        backup,
      };
      tell('done', 100);
    } catch (error) {
      const cancelled =
        signal.aborted ||
        (error instanceof RunFailure && error.code === 'cancelled') ||
        messageOf(error).startsWith(JOB_CANCELLED);
      const failure =
        error instanceof RunFailure
          ? error
          : new RunFailure(cancelled ? 'cancelled' : 'failed', messageOf(error), lastLines);
      if (placed !== null)
        await rm(placed, { recursive: true, force: true }).catch(() => undefined);
      await clearScratch();
      run.report = {
        state: cancelled ? 'cancelled' : 'failed',
        code: cancelled ? 'cancelled' : failure.code,
        message: cancelled ? 'The conversion was stopped; nothing was changed.' : failure.message,
        lastLines: (failure.lastLines.length > 0 ? failure.lastLines : lastLines)
          .slice(-CONVERT_WORLD_LAST_LINES_MAX)
          .map((line) => line.slice(0, 2000)),
      };
      tell(cancelled ? 'cancelled' : 'failed', null, null, run.report.message);
    } finally {
      clearInterval(heartbeat);
      await clearScratch();
      if (active === run) active = null;
    }
  };

  const startRun = async (request: ConvertWorldStartRequest): Promise<ConvertWorldStartAnswer> => {
    const state = plans.get(request.plan);
    if (state === undefined) {
      return refuse('unknown-plan', 'That plan is no longer there. Make the plan again.');
    }
    if (active !== null) {
      return refuse('busy', 'A conversion is already running. Wait for it, or stop it first.');
    }
    const [first] = state.plan.problems;
    if (first !== undefined) return refuse(first.code, first.message);
    if (state.plan.eulaNeeded && !isEulaAcceptance(request.eula)) {
      return refuse(
        'eula-needed',
        'Minecraft’s server only opens the world once you have read and accepted the Minecraft End User Licence Agreement (EULA).',
      );
    }
    const id = `run-${randomBytes(8).toString('hex')}`;
    const run: RunState = {
      id,
      plan: state,
      controller: new AbortController(),
      progress: {
        id,
        step: 'checking',
        message: STEP_WORDS.checking,
        percent: null,
        run: null,
        elapsedMs: 0,
        quietMs: 0,
        beat: 0,
      },
      report: { state: 'running', progress: null },
      result: null,
      ...(request.eula === undefined ? {} : { eula: { accepted: true, at: request.eula.at } }),
    };
    active = run;
    keepRun(run);
    plans.delete(state.plan.id);
    void execute(run);
    return { ok: true, run: id };
  };

  return {
    listSources,
    plan,
    start: startRun,
    async progress({ id }) {
      return runs.get(id)?.progress ?? surveyProgress.get(id) ?? null;
    },
    async cancel({ id }) {
      const run = runs.get(id);
      if (run !== undefined && run.report.state === 'running') {
        run.controller.abort();
        return { ok: true };
      }
      const survey = surveyControllers.get(id);
      if (survey !== undefined) {
        survey.abort();
        return { ok: true };
      }
      return { ok: false };
    },
    async report({ run: id }) {
      const run = runs.get(id);
      if (run === undefined) {
        return {
          state: 'failed',
          code: 'unknown-plan',
          message: 'MSM does not know that conversion (it may be from before the app restarted).',
          lastLines: [],
        };
      }
      return run.report;
    },
    async openResult({ run: id, what }) {
      const run = runs.get(id);
      const result = run?.result ?? null;
      if (result === null) return { ok: false };
      const path = what === 'report' ? result.reportPath : result.path;
      if (!(await isFile(path)) && !(await isDirectory(path))) return { ok: false };
      if (what === 'report' && deps.openPath !== undefined) {
        return { ok: (await deps.openPath(path)) === '' };
      }
      deps.showItemInFolder(path);
      return { ok: true };
    },
    onProgress(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async ping() {
      const began = Date.now();
      const answer = await jobs.run({ type: 'ping' });
      return { startMs: Date.now() - began, heapLimitMb: answer.heapLimitMb };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active?.controller.abort();
      for (const controller of surveyControllers.values()) controller.abort();
      jobs.dispose();
      if (timer !== null) clearTimeout(timer);
      void rm(scratchRoot, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}
