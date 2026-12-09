/**
 * Copy a building's main service (ADR 0145 D10, D11 as amended by A6, A7 and A8; B1123): what
 * the `copyBuilding:*` channels do. Everything heavy (the readers, the voxeliser, the plan
 * generator, the mesher, the colour table, a save's region files) runs in a worker of its own,
 * an Electron utility process started from `./copy-building-worker.ts` (the amendment of
 * 2026-12-09), one a dialog session; this file owns what only main may do: the open dialogs,
 * which folders are worlds, whether the game has a world open, the backup before a write, a
 * model's pictures, and the worker's life.
 *
 * Rules kept here:
 * - A world is named only by the id this service gave it. It is a folder inside the `saves/`
 *   of a game folder the app knows, or a folder the user chose through the folder dialog; real
 *   paths throughout, and it must hold `level.dat`. Paths never come from the window.
 * - A save is written only by `placeInSave` and `takeBackOut`, after the world was found closed
 *   and backed up (this backup cannot be switched off), and the box that is covered was kept as
 *   `<msmHome>/backups/<location>/<world>/placed-<stamp>.nbt`.
 * - One job at a time a session, each with a number; `cancel` kills the session's worker.
 *   A write that has begun is not stopped half way: `cancel` waits for it.
 * - A worker that ends before it answers (past its heap cap, or killed by the system) refuses
 *   its job in plain words ({@link COPY_BUILDING_TOO_LARGE}); the app goes on, and the
 *   session's next job starts a fresh one.
 * - Main keeps each session's copies as packed typed arrays, so a worker that was stopped
 *   gets them again with its next job and nothing has to be read twice.
 *
 * @packageDocumentation
 */

import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, normalize } from 'node:path';
import {
  dimensionFolders,
  FIRST_FLAT_CHUNK_DATA_VERSION,
  type GameLocation,
  isPathInside,
  isSafeSegment,
  isWorldOpen,
  locationPathKey,
  readLevelSummary,
  type WorldLockFileSystem,
  type WorldOpenState,
} from '@msm/interop';
import type { BuildingFacts, Problem } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { NbtFile } from 'deepslate/nbt';
import {
  COPY_BUILDING_FILE_MAX_BYTES,
  COPY_BUILDING_MESSAGE_MAX_BYTES,
  COPY_BUILDING_MODEL_FILES_MAX,
  COPY_BUILDING_PICTURE_MAX_SIDE,
  COPY_BUILDING_WORLDS_MAX,
  type CopyBuildingContext,
  type CopyBuildingExportMcstructureAnswer,
  type CopyBuildingExportMcstructureRequest,
  type CopyBuildingListWorldsAnswer,
  type CopyBuildingPlaceAnswer,
  type CopyBuildingPlaced,
  type CopyBuildingPlaceRefusal,
  type CopyBuildingPlatform,
  type CopyBuildingSourceAnswer,
  type CopyBuildingTakeBackOutAnswer,
  type CopyBuildingVec3,
  type CopyBuildingVoxeliseAnswer,
  type CopyBuildingWorld,
  type CopyBuildingWorldDetail,
} from '../../shared/copy-building';
import type { WorldBackupRef, WorldBackupSettings } from '../../shared/platform';
import type {
  ColourSource,
  DecodedPicture,
  FromWorker,
  JobEnvelope,
  PackedCopy,
  PlaceResult,
  SourceResult,
  ToWorker,
  WorkerNeed,
  WorkerReplies,
  WorkerRequest,
  WorkerResults,
} from '../copy-building/protocol';
import { nodeLockFileSystem, type WorldPaths } from '../copy-building/world-files';
import type { LocationResolver } from './locations';
import { backupStamp, createWorldBackupService, locationSlug } from './world-backups';

/** The largest `level.dat` read, in bytes. */
const LEVEL_DAT_MAX_BYTES = 16 * 1024 * 1024;
/** The game folder id of the managed Play instance when discovery did not already list it. */
const MANAGED_GAME_FOLDER_ID = 'msm-play';
/**
 * The worker's heap limit in megabytes (ADR 0145 A6 and the amendment of 2026-12-09). It bounds
 * the JavaScript heap only: the typed arrays the readers and the mesher work on live outside it.
 * The worker is a process of its own because a worker thread past its cap stopped the whole app
 * in Electron 45.2.2 (ten of eleven scratch runs, measured by B1123); a process past it ends
 * alone, and its job is refused. The sizes checked before any work (file bytes, the formats'
 * block and volume limits, a building's limits) still keep a job small.
 */
export const COPY_BUILDING_WORKER_HEAP_MB = 1024;
/** The refusal of a job whose worker ended before it answered. */
export const COPY_BUILDING_TOO_LARGE =
  'This was too large for MCSuperMods to work on at once. Try a smaller part or a lower size.';
/** The copies main keeps for a session (the newest stay); the worker keeps as many. */
const SESSION_COPIES_MAX = 4;
/** The sessions kept at once; the one used longest ago is let go beyond it. */
const SESSIONS_MAX = 8;
/** A session's worker is stopped after this long without a job; its copies stay in main. */
const WORKER_IDLE_MS = 5 * 60 * 1000;
/** The records of buildings put straight into one save that are kept; the oldest go beyond it. */
const PLACED_RECORDS_MAX = 20;
/** The names of the records `placeInSave` keeps beside a world's backups. */
const PLACED_NAME = /^placed-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-\d{1,4})?$/;
/** The session the channels without one share (the colour table for a Studio). */
const SHARED_SESSION = '*';
/** The session of `ping` when it is given none (no id from the window has a `~`). */
const PING_SESSION = '~ping';

/** Past this many bytes of decoded pictures, a model's later pictures are at most 1024 px a side. */
const PICTURES_SMALLER_ABOVE_BYTES = 64 * 1024 * 1024;
/** Past this many, at most 512 px a side. */
const PICTURES_SMALLEST_ABOVE_BYTES = 128 * 1024 * 1024;

/** The start of a rejected call's message when `cancel` stopped it. */
export const COPY_BUILDING_CANCELLED = 'copyBuilding.cancelled';

/** What a call rejects with when `cancel` stopped it. */
export class CopyBuildingCancelled extends Error {
  constructor() {
    super(`${COPY_BUILDING_CANCELLED}: The work was stopped.`);
    this.name = 'CopyBuildingCancelled';
  }
}

/**
 * The part of a worker the service uses: the utility process by default, through
 * {@link startUtilityWorker} (a test gives its own). `terminate` ends it at once.
 */
export interface CopyBuildingWorker {
  postMessage(message: ToWorker, transfer?: readonly ArrayBuffer[]): void;
  on(event: 'message', listener: (message: FromWorker) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
  terminate(): unknown;
}

/** What a worker is started with. */
export interface CopyBuildingWorkerOptions {
  /** Its name in the system's list of processes. */
  name: string;
  /** Its JavaScript heap cap, in megabytes. */
  heapMb: number;
}

/** What `ping` answers. */
export interface CopyBuildingPing {
  /** From asking to the answer, the start of a process included when one was started. */
  startMs: number;
  /** The cap the worker was started with, in megabytes. */
  heapLimitMb: number;
  /** V8's own limit in the worker's process, in megabytes (the cap and the young generation). */
  heapSizeLimitMb?: number;
  /** The file the worker's process runs. */
  entry?: string;
  pid?: number;
}

/**
 * The worker's entry as built: main's second entry (`electron.vite.config.ts`), beside the
 * chunk this file is bundled into, in `app.asar` when packaged.
 */
export const COPY_BUILDING_WORKER_ENTRY = 'copy-building-worker.js';

/**
 * Starts the bundled entry as an Electron utility process, and resolves once it runs. Its
 * messages are copied across, not transferred: Electron's ports transfer only ports.
 */
export async function startUtilityWorker(
  options: CopyBuildingWorkerOptions,
): Promise<CopyBuildingWorker> {
  // Loaded when the first worker is wanted: a test that never starts one needs no Electron.
  const { utilityProcess } = await import('electron');
  const entry = join(import.meta.dirname, COPY_BUILDING_WORKER_ENTRY);
  const child = utilityProcess.fork(entry, [], {
    serviceName: options.name,
    // V8's own flag: a utility process ignores a plain `--max-old-space-size` (its heap limit
    // stayed at 4192 MB, measured by B1123b) and takes this one (1120 MB with a cap of 1024).
    execArgv: [`--js-flags=--max-old-space-size=${options.heapMb}`],
  });
  await new Promise<void>((resolve, reject) => {
    const ended = (code: number): void => {
      reject(new Error(`The worker's process ended as it started (code ${code}).`));
    };
    child.once('exit', ended);
    child.once('spawn', () => {
      child.off('exit', ended);
      resolve();
    });
  });
  return {
    postMessage: (message) => child.postMessage(message),
    on: (event: 'message' | 'error' | 'exit', listener: (value: never) => void) => {
      if (event === 'error') {
        child.on('error', (type, location) => {
          listener(new Error(`${type} at ${location}`) as never);
        });
      } else {
        child.on(event as 'message', listener as (value: unknown) => void);
      }
    },
    terminate: () => child.kill(),
  };
}

/** One picture of a model as main decoded it: BGRA with the alpha multiplied in. */
export interface DecodedImage {
  width: number;
  height: number;
  bgra: Uint8Array;
}

/** What the service needs from its host. */
export interface CopyBuildingDeps {
  /** The MSM home directory: the backups and the colour table's file are under it. */
  msmHome: string;
  /** Discovers game locations (ADR 0019). */
  locations: Pick<LocationResolver, 'resolve'>;
  /** The managed Play instance's game folder, when Play has reported it (ADR 0084). */
  managedGameDir?(): string | null;
  /** The stored backup settings (`backups.beforeInstall` rules `installForGame`). */
  settings: { backupSettings(): Promise<WorldBackupSettings> };
  /** The native dialogs. */
  dialogs: {
    openFiles(opts: {
      title: string;
      filters?: { name: string; extensions: string[] }[];
    }): Promise<string[]>;
    pickDirectory(opts: { title: string }): Promise<string | null>;
    /** The save dialog of **Export this building…**'s Bedrock structure; absent: refused. */
    saveFilePath?(opts: {
      title: string;
      defaultName: string;
      filters?: { name: string; extensions: string[] }[];
    }): Promise<string | null>;
  };
  /** The valid asset cache of a Minecraft version (ADR 0005), or `null` without one. */
  assetCache(mcVersion: string): Promise<{ dir: string; jarSha1: string } | null>;
  /**
   * Decodes a PNG or JPEG picture, made smaller when a side is longer than `maxSide` (A7:
   * Electron's `nativeImage` in the app); `null` when it cannot be read. Without it no model
   * picture is read and every surface takes its plain colour.
   */
  decodePicture?(
    bytes: Uint8Array,
    maxSide: number,
  ): DecodedImage | null | Promise<DecodedImage | null>;
  /** Starts a worker; the bundled entry as a utility process by default. */
  createWorker?(
    options: CopyBuildingWorkerOptions,
  ): CopyBuildingWorker | Promise<CopyBuildingWorker>;
  /** How the machine tells whether the game has a world open; Node's file system by default. */
  lock?: WorldLockFileSystem;
  /** The current time (stamps). */
  now?(): Date;
  /** How long a worker may sit without a job, in milliseconds. */
  idleMs?: number;
}

/** The service the IPC layer serves `copyBuilding:*` from. */
export interface CopyBuildingService extends CopyBuildingPlatform {
  exportMcstructure(
    request: CopyBuildingExportMcstructureRequest,
  ): Promise<CopyBuildingExportMcstructureAnswer>;
  /**
   * Asks a worker one thing (the smoke run's check). Without a session, a worker is started for
   * it and stopped again; with one, the session's worker answers and stays. `runaway` has the
   * worker fill its heap until its process ends, so the answer is a rejection with
   * {@link COPY_BUILDING_TOO_LARGE} (the smoke run's check that the app outlives it).
   */
  ping(options?: { session?: string; runaway?: boolean }): Promise<CopyBuildingPing>;
  /** Stops every worker (the app is quitting). */
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

const problem = (severity: Problem['severity'], code: string, message: string): Problem => ({
  severity,
  code,
  message,
});

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const yieldToLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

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

/** A file's bytes when it is a regular file of at most `max` bytes, else `null`. */
async function readSmallFile(path: string, max: number): Promise<Uint8Array | null> {
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size > max) return null;
    return ownBytes(await readFile(path));
  } catch {
    return null;
  }
}

/** Bytes over a buffer of their own, so they can be handed to the worker without a copy. */
function ownBytes(bytes: Uint8Array): Uint8Array {
  if (
    bytes.buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength &&
    bytes.constructor === Uint8Array
  ) {
    return bytes;
  }
  return Uint8Array.prototype.slice.call(bytes);
}

const megabytes = (bytes: number): string =>
  Math.ceil(bytes / (1024 * 1024)).toLocaleString('en-GB');

function isSameOrInside(parent: string, child: string): boolean {
  return locationPathKey(parent) === locationPathKey(child) || isPathInside(parent, child);
}

/** A game folder whose `saves/` holds worlds. */
interface GameFolder {
  id: string;
  name: string;
  gameDir: string;
  instanceDir: string | null;
  /** Whose backups folder its worlds' backups go in. */
  location: GameLocation;
}

/** A world after every check. */
interface FoundWorld {
  id: string;
  /** The folder's own name: a safe path segment. */
  folder: string;
  /** The real world folder. */
  dir: string;
  gameFolder: { id: string; name: string } | null;
  location: GameLocation;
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

/** What `placeInSave` writes beside the covered box. */
interface PlacedRecord {
  schema: 1;
  building: string;
  dimension: string;
  at: CopyBuildingVec3;
  size: CopyBuildingVec3;
  placedAt: string;
  backup: string;
  /** The `UUID`s of the entities the write added, four ints each; empty until it finished. */
  addedEntities: number[];
  /** Whether the write finished. */
  done: boolean;
}

function isVec3(value: unknown): value is CopyBuildingVec3 {
  return Array.isArray(value) && value.length === 3 && value.every((n) => Number.isInteger(n));
}

function placedRecordOf(value: unknown): PlacedRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Partial<PlacedRecord>;
  if (
    record.schema !== 1 ||
    typeof record.building !== 'string' ||
    typeof record.dimension !== 'string' ||
    !isVec3(record.at) ||
    !isVec3(record.size) ||
    typeof record.placedAt !== 'string' ||
    typeof record.backup !== 'string' ||
    !Array.isArray(record.addedEntities) ||
    !record.addedEntities.every((n) => Number.isInteger(n)) ||
    typeof record.done !== 'boolean'
  ) {
    return null;
  }
  return record as PlacedRecord;
}

// ---------------------------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------------------------

type AnyResult = WorkerResults[keyof WorkerResults];
type AnyReply = WorkerReplies[keyof WorkerReplies];

/** Answers what a running job asks main for. */
type NeedHandler = (need: WorkerNeed) => Promise<{ reply: AnyReply; transfer?: ArrayBuffer[] }>;

interface Running {
  job: number;
  resolve(result: AnyResult): void;
  reject(error: Error): void;
  onNeed: NeedHandler | undefined;
  /** A save's files are being changed: the job is not stopped. */
  writing: boolean;
}

/** The model a session voxelises: a file main picked, or bytes the window gave. */
interface SessionModel {
  name: string;
  size: number;
  /** A picked file's real path. */
  path?: string;
  /** A given model's bytes and the other files it names. */
  given?: Uint8Array;
  files?: Map<string, Uint8Array>;
}

interface Session {
  id: string;
  worker: CopyBuildingWorker | null;
  running: Running | null;
  /** The end of the session's line of calls. */
  tail: Promise<void>;
  /** Raised by `cancel`: a call that waited in line under an older number is not started. */
  generation: number;
  context: CopyBuildingContext | undefined;
  contextKey: string;
  /** What the worker was last told the context is. */
  workerContextKey: string;
  copies: Map<string, PackedCopy>;
  /** The copies the worker is known to hold. */
  workerCopies: Set<string>;
  model: SessionModel | null;
  workerHasModel: boolean;
  nextCopy: number;
  lastUsed: number;
  idle: ReturnType<typeof setTimeout> | null;
}

/** Creates the Copy a building service. */
export function createCopyBuildingService(deps: CopyBuildingDeps): CopyBuildingService {
  const now = deps.now ?? (() => new Date());
  const idleMs = deps.idleMs ?? WORKER_IDLE_MS;
  const lock = deps.lock ?? nodeLockFileSystem;
  const createWorker = deps.createWorker ?? startUtilityWorker;
  const backups = createWorldBackupService({
    msmHome: deps.msmHome,
    settings: deps.settings,
    now,
  });
  /** The backup before a write into a save: made whatever the setting says (ADR 0145 D11). */
  const forcedBackups = createWorldBackupService({
    msmHome: deps.msmHome,
    settings: {
      backupSettings: async () => ({
        ...(await deps.settings.backupSettings()),
        beforeInstall: true,
      }),
    },
    now,
  });

  const sessions = new Map<string, Session>();
  /** World folders the user chose in this run, by id. */
  const chosen = new Map<string, { dir: string; folder: string }>();
  let nextChosen = 1;
  let nextJob = 1;
  const facts = new Map<string, Promise<BuildingFacts>>();

  const startWorker = async (): Promise<CopyBuildingWorker> =>
    createWorker({ name: 'MCSuperMods Copy a building', heapMb: COPY_BUILDING_WORKER_HEAP_MB });

  // -------------------------------------------------------------------------------------------
  // The target
  // -------------------------------------------------------------------------------------------

  const factsOf = (targetId: string): Promise<BuildingFacts> => {
    let pending = facts.get(targetId);
    if (pending === undefined) {
      const load = targetById(targetId)?.target.loadBuildingFacts;
      if (load === undefined) {
        return Promise.reject(new Error(`Unknown target ${JSON.stringify(targetId)}.`));
      }
      pending = load();
      facts.set(targetId, pending);
    }
    return pending;
  };

  /** Where the worker finds or makes the target's block colour table. */
  const colourSource = async (targetId: string): Promise<ColourSource | null> => {
    const version = targetById(targetId)?.target.mcVersion;
    if (version === undefined) return null;
    let cache: { dir: string; jarSha1: string } | null = null;
    try {
      cache = await deps.assetCache(version);
    } catch {
      cache = null;
    }
    if (cache === null) return null;
    return {
      cacheDir: cache.dir,
      // Beside the asset cache, and made again when the cache's jar is another (ADR 0145 D5).
      tableFile: join(deps.msmHome, 'cache', 'block-colours', `${version}.json`),
      jarSha1: cache.jarSha1,
    };
  };

  // -------------------------------------------------------------------------------------------
  // Sessions and the worker
  // -------------------------------------------------------------------------------------------

  const stopWorker = (session: Session): void => {
    const { worker } = session;
    if (session.idle !== null) clearTimeout(session.idle);
    session.idle = null;
    session.worker = null;
    session.workerContextKey = 'null';
    session.workerCopies.clear();
    session.workerHasModel = false;
    if (worker !== null) {
      try {
        void Promise.resolve(worker.terminate()).catch(() => undefined);
      } catch {
        // Already gone.
      }
    }
  };

  const sessionOf = (id: string): Session => {
    let session = sessions.get(id);
    if (session === undefined) {
      session = {
        id,
        worker: null,
        running: null,
        tail: Promise.resolve(),
        generation: 0,
        context: undefined,
        contextKey: 'null',
        workerContextKey: 'null',
        copies: new Map(),
        workerCopies: new Set(),
        model: null,
        workerHasModel: false,
        nextCopy: 1,
        lastUsed: 0,
        idle: null,
      };
      sessions.set(id, session);
      // The session used longest ago that is doing nothing is let go.
      while (sessions.size > SESSIONS_MAX) {
        let oldest: Session | undefined;
        for (const other of sessions.values()) {
          if (other === session || other.running !== null) continue;
          if (oldest === undefined || other.lastUsed < oldest.lastUsed) oldest = other;
        }
        if (oldest === undefined) break;
        stopWorker(oldest);
        sessions.delete(oldest.id);
      }
    }
    session.lastUsed = now().getTime();
    return session;
  };

  const restIdle = (session: Session): void => {
    if (session.idle !== null) clearTimeout(session.idle);
    session.idle = null;
    if (session.worker === null) return;
    session.idle = setTimeout(() => {
      session.idle = null;
      if (session.running === null) stopWorker(session);
    }, idleMs);
    session.idle.unref?.();
  };

  const answerNeed = async (
    session: Session,
    worker: CopyBuildingWorker,
    running: Running,
    need: WorkerNeed,
  ): Promise<void> => {
    let message: ToWorker;
    let transfer: ArrayBuffer[] = [];
    try {
      if (running.onNeed === undefined) throw new Error('Nothing answers this question.');
      const answered = await running.onNeed(need);
      message = { kind: 'reply', job: running.job, reply: answered.reply };
      transfer = answered.transfer ?? [];
    } catch (error) {
      message = { kind: 'replyFailed', job: running.job, message: messageOf(error) };
    }
    if (session.worker !== worker || session.running !== running) return;
    try {
      worker.postMessage(message, transfer);
    } catch (error) {
      worker.postMessage({ kind: 'replyFailed', job: running.job, message: messageOf(error) });
    }
  };

  const workerOf = async (session: Session): Promise<CopyBuildingWorker> => {
    if (session.worker !== null) return session.worker;
    const generation = session.generation;
    const worker = await startWorker();
    if (generation !== session.generation || session.worker !== null) {
      // Cancelled while the worker started.
      void Promise.resolve(worker.terminate()).catch(() => undefined);
      throw new CopyBuildingCancelled();
    }
    session.worker = worker;
    session.workerContextKey = 'null';
    session.workerCopies.clear();
    session.workerHasModel = false;
    worker.on('message', (message) => {
      const { running } = session;
      if (session.worker !== worker || running === null || message.job !== running.job) return;
      if (message.kind === 'need') {
        void answerNeed(session, worker, running, message.need);
        return;
      }
      session.running = null;
      if (message.kind === 'done') running.resolve(message.result);
      else running.reject(new Error(message.message));
    });
    // The process ended without an answer (past its heap cap, or killed by the system): the
    // job is refused, and the session's next job starts a fresh process. A worker that main
    // stopped itself is no longer the session's, so its end says nothing.
    const lost = (): void => {
      if (session.worker !== worker) return;
      const { running } = session;
      session.running = null;
      stopWorker(session);
      running?.reject(new Error(COPY_BUILDING_TOO_LARGE));
    };
    worker.on('error', lost);
    worker.on('exit', lost);
    return worker;
  };

  /** One job: sent to the session's worker, answered by its result. */
  const exchange = async <K extends keyof WorkerResults>(
    session: Session,
    targetId: string,
    request: Extract<WorkerRequest, { type: K }>,
    options: { transfer?: ArrayBuffer[]; restore?: PackedCopy[]; onNeed?: NeedHandler } = {},
  ): Promise<WorkerResults[K]> => {
    const generation = session.generation;
    const colours = await colourSource(targetId);
    if (generation !== session.generation) throw new CopyBuildingCancelled();
    const worker = await workerOf(session);
    if (session.idle !== null) clearTimeout(session.idle);
    session.idle = null;
    const job = nextJob;
    nextJob += 1;
    const envelope: JobEnvelope = { kind: 'job', job, targetId, colours, request };
    if (session.contextKey !== session.workerContextKey && session.context !== undefined) {
      envelope.context = session.context;
    }
    if (options.restore !== undefined && options.restore.length > 0) {
      envelope.restore = options.restore;
    }
    try {
      return await new Promise<WorkerResults[K]>((resolve, reject) => {
        session.running = {
          job,
          resolve: resolve as (result: AnyResult) => void,
          reject,
          onNeed: options.onNeed,
          writing: false,
        };
        try {
          worker.postMessage(envelope, options.transfer ?? []);
          session.workerContextKey = session.contextKey;
          for (const copy of options.restore ?? []) session.workerCopies.add(copy.id);
        } catch (error) {
          session.running = null;
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    } finally {
      restIdle(session);
    }
  };

  /** Runs `task` when the session's earlier calls are done, unless `cancel` came first. */
  const inLine = <T>(session: Session, task: () => Promise<T>): Promise<T> => {
    const generation = session.generation;
    const run = session.tail.then(() => {
      if (generation !== session.generation) throw new CopyBuildingCancelled();
      return task();
    });
    session.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const useContext = (session: Session, context: CopyBuildingContext | undefined): void => {
    if (context === undefined) return;
    session.context = context;
    session.contextKey = JSON.stringify(context);
  };

  const keepCopy = (session: Session, packed: PackedCopy): void => {
    session.copies.delete(packed.id);
    session.copies.set(packed.id, packed);
    session.workerCopies.add(packed.id);
    while (session.copies.size > SESSION_COPIES_MAX) {
      const oldest = session.copies.keys().next().value;
      if (oldest === undefined) break;
      session.copies.delete(oldest);
      session.workerCopies.delete(oldest);
    }
  };

  const newCopyId = (session: Session): string => {
    const id = `c${session.nextCopy}`;
    session.nextCopy += 1;
    return id;
  };

  const GONE: Problem = problem(
    'error',
    'buildings.copy-gone',
    'This copy is no longer held. Make it again from its file, world, model or plan.',
  );

  /**
   * A job about one of the session's copies: the copy goes along when the worker is not known
   * to hold it, and again when the worker says it has let it go.
   */
  const withCopy = async <K extends 'mesh' | 'makePieces' | 'place'>(
    session: Session,
    targetId: string,
    copyId: string | undefined,
    request: Extract<WorkerRequest, { type: K }>,
    onNeed?: NeedHandler,
  ): Promise<WorkerResults[K] | { ok: false; needCopy: string }> => {
    const first =
      copyId !== undefined && !session.workerCopies.has(copyId)
        ? session.copies.get(copyId)
        : undefined;
    const options = {
      ...(first === undefined ? {} : { restore: [first] }),
      ...(onNeed === undefined ? {} : { onNeed }),
    };
    const result = await exchange(session, targetId, request, options);
    if (!('needCopy' in result)) return result;
    session.workerCopies.delete(result.needCopy);
    const packed = session.copies.get(result.needCopy);
    if (packed === undefined) return result;
    return exchange(session, targetId, request, {
      restore: [packed],
      ...(onNeed === undefined ? {} : { onNeed }),
    });
  };

  /** A source job's result as the window gets it; the copy stays in main. */
  const sourceAnswer = (
    session: Session,
    result: SourceResult | { ok: false; problems: Problem[] },
  ): CopyBuildingSourceAnswer => {
    if (!result.ok) return { ok: false, problems: result.problems };
    keepCopy(session, result.packed);
    return { ok: true, copy: result.copy };
  };

  /** A failure as problems, unless it is a `cancel`, which rejects the call. */
  const failed = (error: unknown): { ok: false; problems: Problem[] } => {
    if (error instanceof CopyBuildingCancelled) throw error;
    return { ok: false, problems: [problem('error', 'buildings.failed', messageOf(error))] };
  };

  // -------------------------------------------------------------------------------------------
  // Worlds
  // -------------------------------------------------------------------------------------------

  /** Every known game folder once (by real path), discovery order, the managed one last. */
  const gameFolders = async (): Promise<GameFolder[]> => {
    let locations: GameLocation[] = [];
    try {
      locations = (await deps.locations.resolve()).locations;
    } catch {
      // Discovery failed: only the managed instance and chosen folders are offered.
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
      const instanceDir = dirname(gameDir);
      const name = basename(instanceDir);
      folders.push({
        id: MANAGED_GAME_FOLDER_ID,
        name,
        gameDir,
        instanceDir,
        location: standInLocation(MANAGED_GAME_FOLDER_ID, name, gameDir, MANAGED_GAME_FOLDER_ID),
      });
    }
    const seen = new Set<string>();
    const out: GameFolder[] = [];
    for (const folder of folders) {
      const real = await realOrNull(folder.gameDir);
      const key = locationPathKey(real ?? folder.gameDir);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(folder);
    }
    return out;
  };

  /** The real `saves/` folder of a game folder after the containment checks, or `null`. */
  const realSaves = async (folder: GameFolder): Promise<string | null> => {
    const realGame = await realOrNull(folder.gameDir);
    if (realGame === null) return null;
    if (folder.instanceDir !== null) {
      const realInstance = await realOrNull(folder.instanceDir);
      if (realInstance === null || !isSameOrInside(realInstance, realGame)) return null;
    }
    const saves = await realOrNull(join(folder.gameDir, 'saves'));
    if (saves === null || !isPathInside(realGame, saves)) return null;
    return saves;
  };

  /** The real world folder of `<saves>/<folder>`, or `null` when it is not inside `saves`. */
  const realWorld = async (saves: string, folder: string): Promise<string | null> => {
    if (!isSafeSegment(folder)) return null;
    const real = await realOrNull(join(saves, folder));
    return real !== null && isPathInside(saves, real) ? real : null;
  };

  const chosenLocation = (dir: string): GameLocation =>
    standInLocation('folder', 'A folder you chose', dirname(dir), 'chosen-folder');

  /** The world an id names, after every check; `null` when it is not (or no longer) one. */
  const findWorld = async (id: string): Promise<FoundWorld | null> => {
    const picked = chosen.get(id);
    if (picked !== undefined) {
      const real = await realOrNull(picked.dir);
      if (real === null || locationPathKey(real) !== locationPathKey(picked.dir)) return null;
      if ((await readSmallFile(join(real, 'level.dat'), LEVEL_DAT_MAX_BYTES)) === null) return null;
      return {
        id,
        folder: picked.folder,
        dir: real,
        gameFolder: null,
        location: chosenLocation(real),
      };
    }
    const slash = id.lastIndexOf('/');
    const folderId = id.slice(0, slash);
    const name = id.slice(slash + 1);
    if (slash <= 0 || !isSafeSegment(name)) return null;
    const folder = (await gameFolders()).find((candidate) => candidate.id === folderId);
    const saves = folder === undefined ? null : await realSaves(folder);
    const dir = folder === undefined || saves === null ? null : await realWorld(saves, name);
    if (folder === undefined || dir === null) return null;
    return {
      id,
      folder: name,
      dir,
      gameFolder: { id: folder.id, name: folder.name },
      location: folder.location,
    };
  };

  /**
   * The folders the worker may touch for a world: the world folder, and the folders beside it
   * that a server keeps the other dimensions in. A folder beside it counts only when it is a
   * real folder under exactly that name (never a link to somewhere else).
   */
  const pathsOf = async (world: FoundWorld, targetId: string): Promise<WorldPaths> => {
    const { save } = await factsOf(targetId);
    const suffixes = new Set<string>();
    for (const layout of [save.folders.current, save.folders.older, save.folders.bukkit]) {
      for (const folders of Object.values(layout)) {
        if (folders.worldSuffix !== undefined && folders.worldSuffix !== '') {
          suffixes.add(folders.worldSuffix);
        }
      }
    }
    const beside: string[] = [];
    for (const suffix of suffixes) {
      const wanted = normalize(`${world.dir}${suffix}`);
      const real = await realOrNull(wanted);
      if (
        real !== null &&
        locationPathKey(real) === locationPathKey(wanted) &&
        (await isDirectory(real))
      ) {
        beside.push(real);
      }
    }
    return { dir: world.dir, beside };
  };

  /** One world for the list; `null` when the folder has no readable `level.dat`. */
  const worldInfo = async (
    world: Pick<FoundWorld, 'id' | 'folder' | 'dir' | 'gameFolder'>,
  ): Promise<{ info: CopyBuildingWorld; level: Uint8Array } | null> => {
    const levelPath = join(world.dir, 'level.dat');
    const level = await readSmallFile(levelPath, LEVEL_DAT_MAX_BYTES);
    if (level === null) return null;
    const summary = readLevelSummary(level);
    let lastPlayed: string | null = null;
    const played = summary?.lastPlayed ?? null;
    if (played !== null && played > 0) {
      lastPlayed = new Date(played).toISOString();
    } else {
      try {
        lastPlayed = (await stat(levelPath)).mtime.toISOString();
      } catch {
        lastPlayed = null;
      }
    }
    const dataVersion = summary?.dataVersion ?? null;
    return {
      level,
      info: {
        id: world.id,
        name: summary?.name ?? world.folder,
        folder: world.folder,
        gameFolder: world.gameFolder,
        lastPlayed,
        versionName: summary?.versionName ?? null,
        dataVersion,
        readable:
          summary !== null &&
          (dataVersion === null || dataVersion >= FIRST_FLAT_CHUNK_DATA_VERSION),
      },
    };
  };

  const listWorlds = async (): Promise<CopyBuildingWorld[]> => {
    const worlds: CopyBuildingWorld[] = [];
    for (const [id, picked] of chosen) {
      const found = await worldInfo({
        id,
        folder: picked.folder,
        dir: picked.dir,
        gameFolder: null,
      });
      if (found !== null) worlds.push(found.info);
    }
    for (const folder of await gameFolders()) {
      if (worlds.length >= COPY_BUILDING_WORLDS_MAX) break;
      const saves = await realSaves(folder);
      if (saves === null) continue;
      let entries: string[];
      try {
        entries = (await readdir(saves, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
          .map((entry) => entry.name);
      } catch {
        continue;
      }
      for (const name of entries) {
        if (worlds.length >= COPY_BUILDING_WORLDS_MAX) break;
        const dir = await realWorld(saves, name);
        if (dir === null) continue;
        const found = await worldInfo({
          id: `${folder.id}/${name}`,
          folder: name,
          dir,
          gameFolder: { id: folder.id, name: folder.name },
        });
        if (found !== null) worlds.push(found.info);
      }
    }
    // Most recently played first; ties by id.
    return worlds.sort((a, b) => {
      const left = a.lastPlayed ?? '';
      const right = b.lastPlayed ?? '';
      if (left !== right) return left < right ? 1 : -1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  };

  /** The dimensions a save has region files for, the Overworld first. */
  const dimensionsOf = async (paths: WorldPaths, targetId: string): Promise<string[]> => {
    const { save } = await factsOf(targetId);
    const found = new Set<string>();
    const known = new Set<string>();
    for (const layout of [save.folders.current, save.folders.older, save.folders.bukkit]) {
      for (const id of Object.keys(layout)) known.add(id);
    }
    for (const id of known) {
      for (const folders of dimensionFolders(save, id)) {
        const root = normalize(`${paths.dir}${folders.worldSuffix ?? ''}`);
        if (
          ![paths.dir, ...paths.beside].some(
            (dir) => locationPathKey(dir) === locationPathKey(root),
          )
        ) {
          continue;
        }
        if (await isDirectory(join(root, ...folders.region.split('/')))) {
          found.add(id);
          break;
        }
      }
    }
    // A data pack's own dimensions: dimensions/<namespace>/<path>/region.
    const walk = async (dir: string, namespace: string, path: string[], depth: number) => {
      if (found.size >= 64) return;
      let entries: string[];
      try {
        entries = (await readdir(dir, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort();
      } catch {
        return;
      }
      if (path.length > 0 && entries.includes('region')) {
        found.add(`${namespace}:${path.join('/')}`);
        return;
      }
      if (depth >= 4) return;
      for (const name of entries) {
        if (!/^[a-z0-9_.-]+$/.test(name)) continue;
        await walk(join(dir, name), namespace, [...path, name], depth + 1);
      }
    };
    try {
      const namespaces = (await readdir(join(paths.dir, 'dimensions'), { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && /^[a-z0-9_.-]+$/.test(entry.name))
        .map((entry) => entry.name)
        .sort();
      for (const namespace of namespaces) {
        await walk(join(paths.dir, 'dimensions', namespace), namespace, [], 0);
      }
    } catch {
      // No such folder.
    }
    const first = ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'];
    return [...found].sort((a, b) => {
      const [ia, ib] = [first.indexOf(a), first.indexOf(b)];
      if (ia !== ib) return (ia === -1 ? first.length : ia) - (ib === -1 ? first.length : ib);
      return a < b ? -1 : a > b ? 1 : 0;
    });
  };

  /**
   * Where the player stood when the game last saved, from `level.dat`'s `Data.Player` (a
   * single-player save keeps it there; a save without it answers `null`).
   */
  const playerOf = (level: Uint8Array): CopyBuildingWorldDetail['player'] => {
    try {
      const player = NbtFile.read(level).root.getCompound('Data').getCompound('Player');
      const pos = player.getList('Pos');
      if (pos.length !== 3) return null;
      const at = [0, 1, 2].map((axis) => Math.floor(pos.getNumber(axis)));
      if (!at.every((n) => Number.isFinite(n))) return null;
      const dimension = player.getString('Dimension');
      return {
        dimension: dimension === '' ? 'minecraft:overworld' : dimension,
        pos: [at[0] as number, at[1] as number, at[2] as number],
      };
    } catch {
      return null;
    }
  };

  /** The folder a world's backups and `placed-<stamp>` records are in (it may not exist). */
  const recordsDir = (world: FoundWorld): string =>
    join(backups.folder, locationSlug(world.location.ref), world.folder);

  const readRecord = async (
    world: FoundWorld,
    name: string,
  ): Promise<{ record: PlacedRecord; box: string; json: string } | null> => {
    if (!PLACED_NAME.test(name)) return null;
    const dir = recordsDir(world);
    const json = join(dir, `${name}.json`);
    const box = join(dir, `${name}.nbt`);
    const text = await readSmallFile(json, 4 * 1024 * 1024);
    if (text === null) return null;
    let record: PlacedRecord | null = null;
    try {
      record = placedRecordOf(JSON.parse(new TextDecoder().decode(text)));
    } catch {
      record = null;
    }
    if (record === null) return null;
    try {
      if (!(await stat(box)).isFile()) return null;
    } catch {
      return null;
    }
    return { record, box, json };
  };

  const placedOf = async (world: FoundWorld): Promise<CopyBuildingPlaced[]> => {
    let names: string[];
    try {
      names = (await readdir(recordsDir(world)))
        .filter((name) => name.endsWith('.json') && PLACED_NAME.test(name.slice(0, -5)))
        .map((name) => name.slice(0, -5))
        .sort()
        .reverse();
    } catch {
      return [];
    }
    const out: CopyBuildingPlaced[] = [];
    for (const name of names.slice(0, PLACED_RECORDS_MAX)) {
      const found = await readRecord(world, name);
      if (found === null) continue;
      const { record } = found;
      out.push({
        name,
        building: record.building,
        dimension: record.dimension,
        at: record.at,
        size: record.size,
        placedAt: record.placedAt,
        backup: record.backup,
      });
    }
    return out;
  };

  const UNKNOWN_WORLD = 'That world is no longer there. Pick it again from the list.';
  const CLOSE_FIRST = 'Close Minecraft first.';
  const CANNOT_TELL =
    'MCSuperMods cannot tell whether Minecraft has this world open, so it does not write into it. Use In the game.';

  /** What a failure after the backup adds, so the user knows the way back. */
  const backedUp = (backup: WorldBackupRef): string =>
    ` The world was backed up first, as ${backup.fileName}: Settings, World backups can put it back.`;

  const openRefusal = (state: WorldOpenState): CopyBuildingPlaceRefusal | null =>
    state === 'open'
      ? { reason: 'open', message: CLOSE_FIRST }
      : state === 'unknown'
        ? { reason: 'cannot_tell', message: CANNOT_TELL }
        : null;

  /**
   * What a write waits for before it changes a file: the world found closed once more, the
   * backup that cannot be skipped, and (for a placement) the covered box kept as a record.
   */
  const beforeWrite = async (
    world: FoundWorld,
    covered: Uint8Array,
    record: Omit<PlacedRecord, 'schema' | 'backup' | 'addedEntities' | 'done' | 'placedAt'> | null,
    made: { backup?: WorldBackupRef; name?: string; json?: string; record?: PlacedRecord },
  ): Promise<WorkerReplies['beforeWrite']> => {
    const refusal = openRefusal(await isWorldOpen(lock, world.dir));
    if (refusal !== null) {
      return {
        ok: false,
        reason: refusal.reason as 'open' | 'cannot_tell',
        message: refusal.message,
      };
    }
    let backup: WorldBackupRef | null;
    try {
      backup = await forcedBackups.beforeInstall(world.location, world.folder, world.dir);
      if (backup === null) throw new Error('No backup was made.');
    } catch (error) {
      return {
        ok: false,
        reason: 'backup_failed',
        message: `The world could not be backed up, so nothing was changed: ${messageOf(error)}`,
      };
    }
    made.backup = backup;
    if (record === null) return { ok: true };
    try {
      const dir = dirname(backup.path);
      const stamp = backupStamp(now());
      let name = `placed-${stamp}`;
      for (let n = 2; (await realOrNull(join(dir, `${name}.json`))) !== null; n += 1) {
        name = `placed-${stamp}-${n}`;
      }
      const full: PlacedRecord = {
        schema: 1,
        ...record,
        placedAt: now().toISOString(),
        backup: backup.fileName,
        addedEntities: [],
        done: false,
      };
      await writeFile(join(dir, `${name}.nbt`), covered);
      await writeFile(join(dir, `${name}.json`), `${JSON.stringify(full, null, 2)}\n`);
      made.name = name;
      made.json = join(dir, `${name}.json`);
      made.record = full;
      // The oldest records beyond the number kept are let go.
      const names = (await readdir(dir))
        .filter((entry) => entry.endsWith('.json') && PLACED_NAME.test(entry.slice(0, -5)))
        .map((entry) => entry.slice(0, -5))
        .sort();
      for (const old of names.slice(0, Math.max(0, names.length - PLACED_RECORDS_MAX))) {
        await rm(join(dir, `${old}.json`), { force: true });
        await rm(join(dir, `${old}.nbt`), { force: true });
      }
    } catch (error) {
      return {
        ok: false,
        reason: 'backup_failed',
        message: `What the building would cover could not be kept, so nothing was changed: ${messageOf(error)}`,
      };
    }
    return { ok: true };
  };

  /** A write job's question handler; marks the job as writing once leave is given. */
  const writeNeeds =
    (
      session: Session,
      world: FoundWorld,
      record: Parameters<typeof beforeWrite>[2],
      made: Parameters<typeof beforeWrite>[3],
    ): NeedHandler =>
    async (need) => {
      if (need.need !== 'beforeWrite') throw new Error('Nothing answers this question.');
      const { running } = session;
      const reply = await beforeWrite(
        world,
        need.covered,
        record === null ? null : { ...record, at: need.at, size: need.size },
        made,
      );
      if (reply.ok) {
        if (running !== null && session.running === running) {
          running.writing = true;
        } else if (made.json !== undefined) {
          // Stopped while the backup was made: nothing is written, so no record is offered.
          await rm(made.json, { force: true }).catch(() => undefined);
          await rm(made.json.replace(/\.json$/, '.nbt'), { force: true }).catch(() => undefined);
        }
      }
      return { reply };
    };

  // -------------------------------------------------------------------------------------------
  // Models
  // -------------------------------------------------------------------------------------------

  /** A file a model names, from beside it; `undefined` when there is none or it is elsewhere. */
  const fileBeside = async (model: SessionModel, name: string): Promise<Uint8Array | undefined> => {
    if (model.files !== undefined || model.path === undefined) {
      const given = model.files?.get(name);
      return given === undefined ? undefined : ownBytes(given.slice());
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(name) || name.includes('\0')) return undefined;
    const folder = dirname(model.path);
    const names = [name];
    try {
      const decoded = decodeURIComponent(name);
      if (decoded !== name) names.push(decoded);
    } catch {
      // Not percent escapes.
    }
    for (const candidate of names) {
      const real = await realOrNull(join(folder, ...candidate.split(/[/\\]/)));
      // Only files in the model's own folder or below it.
      if (real === null || !isPathInside(folder, real)) continue;
      const bytes = await readSmallFile(real, COPY_BUILDING_FILE_MAX_BYTES);
      if (bytes !== null) return bytes;
    }
    return undefined;
  };

  /** Answers a voxelise job's questions: the model's other files and its pictures. */
  const modelNeeds =
    (model: SessionModel): NeedHandler =>
    async (need) => {
      if (need.need === 'files') {
        const files: { name: string; bytes: Uint8Array }[] = [];
        let total = 0;
        for (const name of need.names.slice(0, COPY_BUILDING_MODEL_FILES_MAX)) {
          const bytes = await fileBeside(model, name);
          if (bytes === undefined) continue;
          total += bytes.byteLength;
          if (total > COPY_BUILDING_FILE_MAX_BYTES) break;
          files.push({ name, bytes });
        }
        return {
          reply: { files },
          transfer: files.map((file) => file.bytes.buffer as ArrayBuffer),
        };
      }
      if (need.need === 'pictures') {
        const pictures: DecodedPicture[] = [];
        // What the pictures decoded so far hold: a model of many large pictures gets its later
        // ones smaller, so one model never holds more than about 200 MB of pixels.
        let held = 0;
        // One at a time, with a turn of the loop between (ADR 0145 A7).
        for (const picture of need.pictures.slice(0, COPY_BUILDING_MODEL_FILES_MAX)) {
          await yieldToLoop();
          const maxSide =
            held > PICTURES_SMALLEST_ABOVE_BYTES
              ? COPY_BUILDING_PICTURE_MAX_SIDE / 8
              : held > PICTURES_SMALLER_ABOVE_BYTES
                ? COPY_BUILDING_PICTURE_MAX_SIDE / 4
                : COPY_BUILDING_PICTURE_MAX_SIDE;
          const bytes =
            picture.bytes ??
            (picture.uri === undefined ? undefined : await fileBeside(model, picture.uri));
          if (bytes === undefined) continue;
          let decoded: DecodedImage | null = null;
          try {
            decoded = (await deps.decodePicture?.(bytes, maxSide)) ?? null;
          } catch {
            decoded = null;
          }
          if (decoded === null || decoded.bgra.byteLength !== decoded.width * decoded.height * 4) {
            continue;
          }
          held += decoded.bgra.byteLength;
          pictures.push({
            index: picture.index,
            width: decoded.width,
            height: decoded.height,
            bgra: ownBytes(decoded.bgra),
          });
        }
        return {
          reply: { pictures },
          transfer: pictures.map((picture) => picture.bgra.buffer as ArrayBuffer),
        };
      }
      throw new Error('Nothing answers this question.');
    };

  const modelBytes = async (model: SessionModel): Promise<Uint8Array> => {
    if (model.given !== undefined) return model.given.slice();
    if (model.path === undefined) throw new Error('The model has to be chosen again.');
    const info = await stat(model.path);
    if (!info.isFile() || info.size > COPY_BUILDING_FILE_MAX_BYTES) {
      throw new Error('The model file can no longer be read. Choose it again.');
    }
    return ownBytes(await readFile(model.path));
  };

  const tooLarge = (what: string, size: number): Problem =>
    problem(
      'error',
      'buildings.file-too-large',
      `This ${what} is ${megabytes(size)} MB. MCSuperMods reads files of at most ${megabytes(COPY_BUILDING_FILE_MAX_BYTES)} MB.`,
    );

  // -------------------------------------------------------------------------------------------
  // The channels
  // -------------------------------------------------------------------------------------------

  return {
    readFile(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async (): Promise<CopyBuildingSourceAnswer> => {
        let name: string;
        let bytes: Uint8Array;
        if (request.file !== undefined) {
          name = basename(request.file.name);
          bytes = ownBytes(request.file.data);
        } else {
          const [path] = await deps.dialogs.openFiles({
            title: 'Choose a building file',
            filters: [
              {
                name: 'Building files',
                extensions: ['nbt', 'schem', 'schematic', 'litematic', 'mcstructure'],
              },
            ],
          });
          if (path === undefined) return { ok: false, cancelled: true, problems: [] };
          try {
            const info = await stat(path);
            if (!info.isFile()) throw new Error('This is not a file.');
            if (info.size > COPY_BUILDING_FILE_MAX_BYTES) {
              return { ok: false, problems: [tooLarge('file', info.size)] };
            }
            bytes = ownBytes(await readFile(path));
          } catch (error) {
            return {
              ok: false,
              problems: [
                problem(
                  'error',
                  'buildings.file-unreadable',
                  `The file cannot be read: ${messageOf(error)}`,
                ),
              ],
            };
          }
          name = basename(path);
        }
        try {
          const result = await exchange(
            session,
            request.targetId,
            { type: 'readFile', copyId: newCopyId(session), file: { name, bytes } },
            { transfer: [bytes.buffer as ArrayBuffer] },
          );
          return sourceAnswer(session, result);
        } catch (error) {
          return failed(error);
        }
      });
    },

    async listWorldBox(request) {
      const answer: CopyBuildingListWorldsAnswer = { worlds: [] };
      if (request.chooseFolder === true) {
        answer.chosen = null;
        const picked = await deps.dialogs.pickDirectory({ title: 'Choose a world folder' });
        if (picked !== null) {
          const real = await realOrNull(picked);
          const folder = real === null ? '' : basename(real);
          if (
            real === null ||
            !isSafeSegment(folder) ||
            (await readSmallFile(join(real, 'level.dat'), LEVEL_DAT_MAX_BYTES)) === null
          ) {
            answer.refused =
              'This folder is not a Minecraft world: it has no level.dat file. Choose the folder named after the world, the one inside saves.';
          } else {
            let id: string | undefined;
            for (const [known, entry] of chosen) {
              if (locationPathKey(entry.dir) === locationPathKey(real)) id = known;
            }
            if (id === undefined) {
              id = `folder:${nextChosen}/${folder}`;
              nextChosen += 1;
              chosen.set(id, { dir: real, folder });
            }
            answer.chosen = id;
          }
        }
      }
      answer.worlds = await listWorlds();
      const wanted = request.world ?? (answer.chosen === null ? undefined : answer.chosen);
      if (wanted !== undefined) {
        const world = await findWorld(wanted);
        const found = world === null ? null : await worldInfo(world);
        if (world !== null && found !== null) {
          const paths = await pathsOf(world, request.targetId);
          const summary = readLevelSummary(found.level);
          answer.detail = {
            ...found.info,
            dimensions: await dimensionsOf(paths, request.targetId),
            player: playerOf(found.level),
            spawn:
              summary === null || summary.spawn === null
                ? null
                : {
                    dimension: summary.spawn.dimension,
                    pos: [summary.spawn.x, summary.spawn.y, summary.spawn.z],
                  },
            open: await isWorldOpen(lock, world.dir),
            placed: await placedOf(world),
          };
        }
      }
      return answer;
    },

    readWorldBox(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async () => {
        try {
          const world = await findWorld(request.world);
          const found = world === null ? null : await worldInfo(world);
          if (world === null || found === null) {
            return {
              ok: false as const,
              problems: [problem('error', 'world.unknown', UNKNOWN_WORLD)],
            };
          }
          const as = request.as ?? 'copy';
          const result = await exchange(session, request.targetId, {
            type: 'readWorldBox',
            as,
            id: as === 'ground' ? 'ground' : newCopyId(session),
            world: await pathsOf(world, request.targetId),
            worldName: found.info.name,
            dimension: request.dimension,
            from: request.from,
            to: request.to,
          });
          if (!result.ok) return { ok: false as const, problems: result.problems };
          if ('ground' in result) return result;
          keepCopy(session, result.packed);
          return { ok: true as const, copy: result.copy, report: result.report };
        } catch (error) {
          return failed(error);
        }
      });
    },

    readHeights(request) {
      const session = sessionOf(request.session);
      return inLine(session, async () => {
        try {
          const world = await findWorld(request.world);
          if (world === null) {
            return {
              ok: false as const,
              problems: [problem('error', 'world.unknown', UNKNOWN_WORLD)],
            };
          }
          return await exchange(session, request.targetId, {
            type: 'readHeights',
            world: await pathsOf(world, request.targetId),
            dimension: request.dimension,
            centre: request.centre,
            radius: request.radius,
          });
        } catch (error) {
          return failed(error);
        }
      });
    },

    voxelise(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async (): Promise<CopyBuildingVoxeliseAnswer> => {
        const settings = request.settings ?? {};
        try {
          if (request.model === 'pick') {
            const [path] = await deps.dialogs.openFiles({
              title: 'Choose a 3D model',
              filters: [
                { name: '3D models', extensions: ['glb', 'gltf', 'obj', 'stl', 'bbmodel'] },
              ],
            });
            if (path === undefined) return { ok: false, cancelled: true, problems: [] };
            const real = await realOrNull(path);
            const info = real === null ? null : await stat(real);
            if (real === null || info === null || !info.isFile()) {
              return {
                ok: false,
                problems: [
                  problem('error', 'buildings.file-unreadable', 'The file cannot be read.'),
                ],
              };
            }
            if (info.size > COPY_BUILDING_FILE_MAX_BYTES) {
              return { ok: false, problems: [tooLarge('model', info.size)] };
            }
            session.model = { name: basename(real), size: info.size, path: real };
            session.workerHasModel = false;
          } else if (request.model !== 'current') {
            session.model = {
              name: basename(request.model.name),
              size: request.model.data.byteLength,
              given: request.model.data,
              files: new Map((request.model.files ?? []).map((file) => [file.name, file.data])),
            };
            session.workerHasModel = false;
          }
          const { model } = session;
          if (model === null) {
            return {
              ok: false,
              problems: [problem('error', 'buildings.model-gone', 'Choose the model again.')],
            };
          }
          let file: Uint8Array | null = null;
          for (let attempt = 0; ; attempt += 1) {
            const send = !session.workerHasModel || attempt > 0;
            const bytes = send ? await modelBytes(model) : undefined;
            if (
              bytes !== undefined &&
              request.keep === true &&
              bytes.byteLength <= COPY_BUILDING_MESSAGE_MAX_BYTES
            ) {
              file = bytes.slice();
            }
            const result = await exchange(
              session,
              request.targetId,
              {
                type: 'voxelise',
                copyId: newCopyId(session),
                settings,
                ...(bytes === undefined ? {} : { model: { name: model.name, bytes } }),
              },
              {
                onNeed: modelNeeds(model),
                ...(bytes === undefined ? {} : { transfer: [bytes.buffer as ArrayBuffer] }),
              },
            );
            if ('needModel' in result) {
              session.workerHasModel = false;
              if (attempt > 0) throw new Error('The model could not be handed over.');
              continue;
            }
            if (!result.ok) {
              session.workerHasModel = false;
              return { ok: false, problems: result.problems };
            }
            session.workerHasModel = true;
            keepCopy(session, result.packed);
            if (
              request.keep === true &&
              file === null &&
              model.size <= COPY_BUILDING_MESSAGE_MAX_BYTES
            ) {
              file = await modelBytes(model);
            }
            return {
              ok: true,
              copy: result.copy,
              model: { name: model.name, bytes: model.size, triangles: result.triangles, file },
            };
          }
        } catch (error) {
          return failed(error);
        }
      });
    },

    buildPlan(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async () => {
        try {
          const result = await exchange(session, request.targetId, {
            type: 'buildPlan',
            copyId: newCopyId(session),
            plan: request.plan,
          });
          return sourceAnswer(session, result);
        } catch (error) {
          return failed(error);
        }
      });
    },

    blockColours(request) {
      if (targetById(request.targetId) === undefined) {
        return Promise.resolve({
          available: false as const,
          reason: 'unknown-target' as const,
          message: 'This mod is made for a Minecraft version MCSuperMods does not know.',
        });
      }
      const session = sessionOf(SHARED_SESSION);
      return inLine(session, () => exchange(session, request.targetId, { type: 'colours' }));
    },

    mesh(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async () => {
        try {
          const { what } = request;
          const result = await withCopy(
            session,
            request.targetId,
            what.type === 'copy' ? what.copy : undefined,
            {
              type: 'mesh',
              what,
              ...(request.only === undefined ? {} : { only: request.only }),
              ...(request.from === undefined ? {} : { from: request.from }),
            },
          );
          if ('needCopy' in result) return { ok: false as const, problems: [GONE] };
          return result;
        } catch (error) {
          return failed(error);
        }
      });
    },

    makePieces(request) {
      const session = sessionOf(request.session);
      return inLine(session, async () => {
        try {
          const result = await withCopy(session, request.targetId, request.copy, {
            type: 'makePieces',
            copy: request.copy,
            id: request.id,
            ...(request.review === undefined ? {} : { review: request.review }),
            ...(request.origin === undefined ? {} : { origin: request.origin }),
            ...(request.source === undefined ? {} : { source: request.source }),
            ...(request.from === undefined ? {} : { from: request.from }),
          });
          if ('needCopy' in result) return { ok: false as const, problems: [GONE] };
          return result;
        } catch (error) {
          return failed(error);
        }
      });
    },

    placeInSave(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async (): Promise<CopyBuildingPlaceAnswer> => {
        const made: Parameters<typeof beforeWrite>[3] = {};
        try {
          const world = await findWorld(request.world);
          if (world === null) return { ok: false, reason: 'unknown_world', message: UNKNOWN_WORLD };
          const refusal = openRefusal(await isWorldOpen(lock, world.dir));
          if (refusal !== null) return { ok: false, ...refusal };
          const check = request.check === true;
          const { what } = request;
          const building =
            request.building ??
            (what.type === 'copy'
              ? (session.copies.get(what.copy)?.name ?? 'building')
              : 'building');
          const result = await withCopy(
            session,
            request.targetId,
            what.type === 'copy' ? what.copy : undefined,
            {
              type: 'place',
              world: await pathsOf(world, request.targetId),
              dimension: request.dimension,
              spot: request.spot,
              what,
              turns: request.turns ?? 0,
              check,
              ...(request.origin === undefined ? {} : { origin: request.origin }),
            },
            check
              ? undefined
              : writeNeeds(
                  session,
                  world,
                  { building, dimension: request.dimension, at: [0, 0, 0], size: [0, 0, 0] },
                  made,
                ),
          );
          if ('needCopy' in result) return { ok: false, reason: 'failed', message: GONE.message };
          if (!result.ok) {
            return made.backup === undefined
              ? result
              : { ...result, message: `${result.message}${backedUp(made.backup)}` };
          }
          if (result.checked) return result;
          if (made.backup === undefined || made.name === undefined) {
            throw new Error('The write finished without its backup.');
          }
          if (made.json !== undefined && made.record !== undefined) {
            const done: PlacedRecord = {
              ...made.record,
              addedEntities: Array.from(result.addedEntities),
              done: true,
            };
            await writeFile(made.json, `${JSON.stringify(done, null, 2)}\n`).catch(() => undefined);
          }
          return {
            ok: true,
            checked: false,
            at: result.at,
            size: result.size,
            blocks: result.blocks,
            backup: made.backup,
            placed: made.name,
          };
        } catch (error) {
          if (error instanceof CopyBuildingCancelled) throw error;
          const backup = made.backup === undefined ? '' : backedUp(made.backup);
          return { ok: false, reason: 'failed', message: `${messageOf(error)}${backup}` };
        }
      });
    },

    takeBackOut(request) {
      const session = sessionOf(request.session);
      return inLine(session, async (): Promise<CopyBuildingTakeBackOutAnswer> => {
        const made: Parameters<typeof beforeWrite>[3] = {};
        try {
          const world = await findWorld(request.world);
          if (world === null) return { ok: false, reason: 'unknown_world', message: UNKNOWN_WORLD };
          const found = await readRecord(world, request.placed);
          const box =
            found === null ? null : await readSmallFile(found.box, COPY_BUILDING_FILE_MAX_BYTES);
          if (found === null || box === null) {
            return {
              ok: false,
              reason: 'failed',
              message:
                'What was there before is no longer kept, so the building cannot be taken back out. A backup of the world can be put back in Settings, World backups.',
            };
          }
          const refusal = openRefusal(await isWorldOpen(lock, world.dir));
          if (refusal !== null) return { ok: false, ...refusal };
          const removeEntities = Int32Array.from(found.record.addedEntities);
          const result: PlaceResult = await exchange(
            session,
            request.targetId,
            {
              type: 'putBack',
              world: await pathsOf(world, request.targetId),
              dimension: found.record.dimension,
              at: found.record.at,
              box,
              removeEntities,
            },
            {
              transfer: [box.buffer as ArrayBuffer, removeEntities.buffer],
              onNeed: writeNeeds(session, world, null, made),
            },
          );
          if (!result.ok) return result;
          if (result.checked || made.backup === undefined) {
            throw new Error('The write finished without its backup.');
          }
          // Taken out: the record is no longer offered.
          await rm(found.json, { force: true }).catch(() => undefined);
          await rm(found.box, { force: true }).catch(() => undefined);
          return { ok: true, backup: made.backup, blocks: result.blocks };
        } catch (error) {
          if (error instanceof CopyBuildingCancelled) throw error;
          return { ok: false, reason: 'failed', message: messageOf(error) };
        }
      });
    },

    async installForGame(request) {
      try {
        const world = await findWorld(request.world);
        if (world === null) return { ok: false, message: UNKNOWN_WORLD };
        const fileName = request.pack.fileName;
        if (!isSafeSegment(fileName) || !/\.zip$/i.test(fileName)) {
          return { ok: false, message: 'The data pack needs a file name that ends in .zip.' };
        }
        let backup: WorldBackupRef | null;
        try {
          backup = await backups.beforeInstall(world.location, world.folder, world.dir);
        } catch (error) {
          return {
            ok: false,
            message: `The world could not be backed up, so nothing was installed: ${messageOf(error)} Try again, or turn off "Back up a world before installing into it" in Settings, World backups.`,
          };
        }
        const datapacks = join(world.dir, 'datapacks');
        await mkdir(datapacks, { recursive: true });
        const real = await realOrNull(datapacks);
        if (real === null || !isPathInside(world.dir, real)) {
          return { ok: false, message: 'The datapacks folder is outside the world folder.' };
        }
        const path = join(real, fileName);
        // Through a temporary file, so the game never reads half a pack.
        const temporary = join(real, `.${fileName}.${randomBytes(6).toString('hex')}.tmp`);
        try {
          await writeFile(temporary, request.pack.data);
          await rename(temporary, path);
        } catch (error) {
          await rm(temporary, { force: true }).catch(() => undefined);
          throw error;
        }
        const { run } = request;
        return {
          ok: true,
          path,
          backup,
          line:
            run === undefined
              ? null
              : `execute in ${run.dimension} positioned ${run.spot[0]} ${run.spot[1]} ${run.spot[2]} run function ${run.function}`,
        };
      } catch (error) {
        return { ok: false, message: messageOf(error) };
      }
    },

    exportMcstructure(request) {
      const session = sessionOf(request.session);
      useContext(session, request.context);
      return inLine(session, async (): Promise<CopyBuildingExportMcstructureAnswer> => {
        try {
          const result = await exchange(session, request.targetId, {
            type: 'exportMcstructure',
            what: request.what,
          });
          if (!result.ok) return result;
          const save = deps.dialogs.saveFilePath;
          if (save === undefined) {
            return {
              ok: false,
              problems: [
                problem('error', 'buildings.failed', 'This window cannot ask where to save.'),
              ],
            };
          }
          const name = basename(request.name).replace(/[^A-Za-z0-9._ -]/g, '_') || 'building';
          const path = await save({
            title: 'Export as a Bedrock structure',
            defaultName: `${name}.mcstructure`,
            filters: [{ name: 'Bedrock structure', extensions: ['mcstructure'] }],
          });
          if (path === null) return { ok: false, cancelled: true, problems: [] };
          await writeFile(path, result.bytes);
          return { ok: true, path, problems: result.problems };
        } catch (error) {
          return failed(error);
        }
      });
    },

    async cancel(request) {
      const session = sessions.get(request.session);
      if (session === undefined) return;
      session.generation += 1;
      const { running } = session;
      if (running?.writing === true) {
        // A save's files are being changed: the write is let finish.
        await session.tail;
      } else if (running !== null) {
        session.running = null;
        stopWorker(session);
        running.reject(new CopyBuildingCancelled());
      }
      if (request.forget === true) {
        stopWorker(session);
        if (sessions.get(request.session) === session) sessions.delete(request.session);
      }
    },

    async ping(options = {}) {
      const id = options.session ?? PING_SESSION;
      const session = sessionOf(id);
      try {
        return await inLine(session, async () => {
          const started = performance.now();
          const { ok: _ok, ...answer } = await exchange(session, '', {
            type: 'ping',
            ...(options.runaway === true ? { runaway: true } : {}),
          });
          return { startMs: Math.round(performance.now() - started), ...answer };
        });
      } finally {
        if (options.session === undefined) {
          stopWorker(session);
          if (sessions.get(id) === session) sessions.delete(id);
        }
      }
    },

    dispose() {
      for (const session of sessions.values()) {
        const { running } = session;
        session.running = null;
        stopWorker(session);
        running?.reject(new CopyBuildingCancelled());
      }
      sessions.clear();
    },
  };
}
