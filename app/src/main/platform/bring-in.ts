/**
 * Bring in a pack or mod's main side (ADR 0151 D1, D2, D7 and D10; B1240): the channels
 * `bringIn:*` over the bring-in process. Main resolves where a thing is (the open dialog, a
 * dropped path, one of the game's packs listed here, a file in the download cache) and hands the
 * path to the process; it never reads a brought-in file itself. The process is started on the
 * first job, kept while a pack is open, stopped after a quiet spell with nothing open and when the
 * app quits. A process that ends while a job waits refuses the job in one sentence.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, normalize, relative } from 'node:path';
import {
  BRING_IN_GAME_SOURCES_MAX,
  type BringInGameSources,
  type BringInOpenAnswer,
  type BringInPlatform,
  type BringInProgress,
  type BringInReadAnswer,
  type BringInRegistered,
  type BringInWriteAnswer,
} from '../../shared/bring-in';
import {
  CHANGED_JAR_MAX_BYTES,
  type ChangedJarFolders,
  type ChangedJarMakeAnswer,
  type ChangedJarMakeRequest,
  type ChangedJarPlaced,
  type ChangedJarPlacedRequest,
  type ChangedJarPutAnswer,
  type ChangedJarPutBackAnswer,
  type ChangedJarPutBackRequest,
  type ChangedJarPutRequest,
  type ChangedJarSaveAnswer,
  type ChangedJarSaveRequest,
} from '../../shared/changed-jar';
import { changedJarFileName } from '../bring-in/changed-jar';
import { findGameSources, type GameSourceFolder } from '../bring-in/game-sources';
import { isPortableName } from '../bring-in/names';
import type {
  BringInJobProgress,
  BringInJobResult,
  BringInProcessRequest,
  FromBringIn,
  ModpackKeptCopy,
  ModpackKeptWritten,
  ToBringIn,
} from '../bring-in/protocol';
import { readRegistered } from '../bring-in/registered';
import type { LocationResolver } from './locations';
import type { NativeDialogs } from './node-platform';

/** The process's entry in `out/main`, beside `index.js`. */
export const BRING_IN_PROCESS_ENTRY = 'bring-in-process.js';
/**
 * The process's heap cap in megabytes. The census's largest pack (B1237 C6: 45,844 entries, one
 * entry of 53 MB, 500 MB in all) needs far less: entries are read one at a time and their bytes
 * live outside the heap; the cap leaves room for a 64 MB entry and the index of 100,000.
 */
export const BRING_IN_HEAP_MB = 1024;
/** How long the process may sit with no pack open and no job before it is stopped. */
export const BRING_IN_IDLE_MS = 2 * 60 * 1000;
/** The download cache's folder of Bring in's files (`<downloads>/bring-in/<sha512>`). */
export const BRING_IN_CACHE_FOLDER = 'bring-in';
/**
 * A Modrinth-pinned base gone from, or changed in, the download cache (B1350); the window's
 * `changed-jar-plan.ts` says the same words (a test holds them equal).
 */
export const PINNED_BASE_NOT_THE_SAME =
  'The file downloaded from Modrinth is not the one your add-on changes, so no changed copy was made.';
/** The game folder id of MSM's own Play instance. */
export const MANAGED_GAME_SOURCE_ID = 'msm-play';

/** The process as the client uses it (Electron's `UtilityProcess`, or a test's double). */
export interface BringInChild {
  postMessage(message: ToBringIn): void;
  onMessage(listener: (message: FromBringIn) => void): void;
  onExit(listener: (code: number | null) => void): void;
  kill(): void;
}

/** The sentence of a job refused because the process ended. */
export const PROCESS_ENDED =
  'MSM’s pack reader stopped before it finished: the pack may be too large for this computer’s memory.';

/** The client of the process: numbered jobs, their progress, and the process's end. */
export interface BringInClient {
  run<T extends BringInProcessRequest>(
    request: T,
    onProgress?: (progress: BringInJobProgress) => void,
  ): Promise<BringInJobResult<T['type']>>;
  /** Calls `listener` when a started process ends. */
  onExit(listener: () => void): void;
  /** Whether the process may be stopped when quiet (no pack open). */
  setBusy(busy: boolean): void;
  dispose(): void;
}

interface Pending {
  resolve(result: unknown): void;
  reject(error: Error): void;
  onProgress?(progress: BringInJobProgress): void;
}

/** Creates the client; `start` starts a process. */
export function createBringInClient(
  start: () => Promise<BringInChild>,
  idleMs: number = BRING_IN_IDLE_MS,
): BringInClient {
  let child: Promise<BringInChild> | null = null;
  let nextJob = 1;
  const pending = new Map<number, Pending>();
  const exitListeners: (() => void)[] = [];
  let idle: ReturnType<typeof setTimeout> | null = null;
  let busy = false;

  const rejectAll = (reason: string): void => {
    for (const [job, waiting] of pending) {
      pending.delete(job);
      waiting.reject(new Error(reason));
    }
  };

  const stop = (reason: string): void => {
    const current = child;
    child = null;
    if (idle !== null) clearTimeout(idle);
    idle = null;
    rejectAll(reason);
    void current?.then(
      (process) => process.kill(),
      () => undefined,
    );
    if (current !== null) for (const listener of exitListeners) listener();
  };

  const armIdle = (): void => {
    if (idle !== null) clearTimeout(idle);
    idle = null;
    if (pending.size > 0 || busy || child === null) return;
    idle = setTimeout(() => {
      if (pending.size === 0 && !busy) stop('The pack reader was stopped.');
    }, idleMs);
    (idle as { unref?: () => void }).unref?.();
  };

  const ensure = (): Promise<BringInChild> => {
    if (child !== null) return child;
    const started = start().then((process) => {
      process.onMessage((message) => {
        const waiting = pending.get(message.job);
        if (waiting === undefined) return;
        if (message.kind === 'progress') {
          waiting.onProgress?.(message.progress);
          return;
        }
        pending.delete(message.job);
        if (message.kind === 'done') waiting.resolve(message.result);
        else waiting.reject(new Error(message.message));
        armIdle();
      });
      process.onExit(() => {
        if (child !== started) return;
        child = null;
        rejectAll(PROCESS_ENDED);
        for (const listener of exitListeners) listener();
      });
      return process;
    });
    child = started;
    started.catch(() => {
      if (child === started) child = null;
    });
    return started;
  };

  return {
    async run(request, onProgress) {
      if (idle !== null) clearTimeout(idle);
      idle = null;
      const process = await ensure();
      const job = nextJob++;
      return new Promise((resolve, reject) => {
        pending.set(job, {
          resolve: resolve as (result: unknown) => void,
          reject,
          ...(onProgress === undefined ? {} : { onProgress }),
        });
        process.postMessage({ kind: 'job', job, request });
      });
    },
    onExit(listener) {
      exitListeners.push(listener);
    },
    setBusy(value) {
      busy = value;
      armIdle();
    },
    dispose() {
      stop('The app is closing.');
    },
  };
}

/** Starts the bundled process (an Electron utility process). */
async function startUtilityProcess(): Promise<BringInChild> {
  const { utilityProcess } = await import('electron');
  // Main's fourth entry, built beside `index.js` so the code it shares with main is one chunk
  // (`electron.vite.config.ts`; the way of Copy a building's worker, B1123b).
  const child = utilityProcess.fork(join(import.meta.dirname, BRING_IN_PROCESS_ENTRY), [], {
    serviceName: 'MSM pack reader',
    // V8's own flag: a utility process ignores a plain `--max-old-space-size` (B1123b).
    execArgv: [`--js-flags=--max-old-space-size=${BRING_IN_HEAP_MB}`],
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

/** What the service needs from its host. */
export interface BringInDeps {
  dialogs: Pick<NativeDialogs, 'openFiles' | 'pickDirectory'> &
    Partial<Pick<NativeDialogs, 'saveFilePath'>>;
  /** Discovers the game folders (ADR 0019). */
  locations: Pick<LocationResolver, 'resolve'>;
  /** The managed Play instance's game folder, when Play has reported it (ADR 0084). */
  managedGameDir(): string | null;
  /** The download cache folder; Bring in's files are in its `bring-in/`. */
  cacheDir: string;
  /** Starts the process; Electron's utility process by default (tests run the jobs in place). */
  start?(): Promise<BringInChild>;
  idleMs?: number;
}

/** The changed copy of a mod's jar (ADR 0151 R2; B1258), served as `changedJar:*`. */
export interface ChangedJarService {
  makeChangedJar(request: ChangedJarMakeRequest): Promise<ChangedJarMakeAnswer>;
  changedJarFolders(): Promise<ChangedJarFolders>;
  putChangedJarInGame(request: ChangedJarPutRequest): Promise<ChangedJarPutAnswer>;
  changedJarPlaced(request: ChangedJarPlacedRequest): Promise<ChangedJarPlaced>;
  putOriginalBack(request: ChangedJarPutBackRequest): Promise<ChangedJarPutBackAnswer>;
  saveChangedJar(request: ChangedJarSaveRequest): Promise<ChangedJarSaveAnswer>;
}

/** The service the IPC layer serves `bringIn:*` and `changedJar:*` from. */
export interface BringInService extends Omit<BringInPlatform, 'onProgress'>, ChangedJarService {
  /**
   * Copies an opened modpack's kept files into its new folder (ADR 0151 R3, B1343), for main's
   * modpack service only; the window never calls it.
   */
  writeModpackKept(request: {
    handle: string;
    target: string;
    files: ModpackKeptCopy[];
  }): Promise<ModpackKeptWritten[]>;
  /** Every progress event of an open or a write that named a `progressId`. */
  onProgress(listener: (progress: BringInProgress) => void): () => void;
  /** Stops the process (the app quits). */
  dispose(): void;
}

/** What main remembers of an open pack: where it came from, for `original/`. */
interface Opened {
  path: string;
  name: string;
  isArchive: boolean;
}

const cancelled = (): BringInOpenAnswer => ({
  ok: false,
  cancelled: true,
  reason: 'Nothing was chosen.',
  kind: null,
});

const refused = (reason: string): BringInOpenAnswer => ({
  ok: false,
  cancelled: false,
  reason,
  kind: null,
});

// The changed copy in a game folder (ADR 0151 R2; B1258) --------------------------------------

/** The folder in `mods/` that holds the mods a changed copy replaces (Fabric skips dot folders). */
export const REPLACED_FOLDER = '.msm-replaced';
/** The record of the copies MSM put in and the mods it moved aside, in {@link REPLACED_FOLDER}. */
export const REPLACED_RECORD = '.msm-replaced.json';

/** One changed copy in a `mods/` folder, keyed by its file name in the record. */
export interface ReplacedEntry {
  /** When it was put in (ISO 8601). */
  at: string;
  /** The mod's name, for the words. */
  mod: string;
  /** The copy's SHA-512 as written. */
  sha512: string;
  /** The mod's own file name, and its SHA-512 as brought in. */
  original: string;
  originalSha512: string;
  /** The name it has in {@link REPLACED_FOLDER}, or `null` when it was not in the game. */
  aside: string | null;
}

/** The record's contents. */
export interface ReplacedRecord {
  formatVersion: 1;
  copies: Record<string, ReplacedEntry>;
}

/** The sentence when a file is locked (Windows, while the game runs). */
export const CLOSE_THE_GAME = 'Close Minecraft, then try again.';

const isJarName = (name: string): boolean =>
  /\.jar$/i.test(name) && !name.startsWith('.') && isPortableName(name);

/** A file's SHA-512, streamed, or `null` when it cannot be read. */
async function fileSha512(path: string): Promise<string | null> {
  try {
    const hash = createHash('sha512');
    for await (const chunk of createReadStream(path, { highWaterMark: 1024 * 1024 })) {
      hash.update(chunk as Buffer);
    }
    return hash.digest('hex');
  } catch {
    return null;
  }
}

function sha512Of(bytes: Uint8Array): string {
  return createHash('sha512').update(bytes).digest('hex');
}

/** Writes `bytes` beside `path` and renames it over, so no half file is left in `mods/`. */
async function writeWhole(path: string, bytes: Uint8Array): Promise<void> {
  const temporary = `${path}.msm-writing`;
  await writeFile(temporary, bytes);
  try {
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/** Reads the record of a `mods/` folder; a missing or unreadable one is empty. */
export async function readReplacedRecord(modsDir: string): Promise<ReplacedRecord> {
  const empty: ReplacedRecord = { formatVersion: 1, copies: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(join(modsDir, REPLACED_FOLDER, REPLACED_RECORD), 'utf8'));
  } catch {
    return empty;
  }
  const copies = (parsed as { copies?: unknown } | null)?.copies;
  if (typeof copies !== 'object' || copies === null || Array.isArray(copies)) return empty;
  const out: Record<string, ReplacedEntry> = {};
  for (const [name, value] of Object.entries(copies as Record<string, unknown>)) {
    const entry = value as Partial<ReplacedEntry> | null;
    if (
      !isJarName(name) ||
      entry === null ||
      typeof entry !== 'object' ||
      typeof entry.at !== 'string' ||
      typeof entry.mod !== 'string' ||
      typeof entry.sha512 !== 'string' ||
      typeof entry.original !== 'string' ||
      !isJarName(entry.original) ||
      typeof entry.originalSha512 !== 'string' ||
      !(entry.aside === null || (typeof entry.aside === 'string' && isJarName(entry.aside)))
    ) {
      continue;
    }
    out[name] = {
      at: entry.at,
      mod: entry.mod,
      sha512: entry.sha512,
      original: entry.original,
      originalSha512: entry.originalSha512,
      aside: entry.aside,
    };
  }
  return { formatVersion: 1, copies: out };
}

async function writeReplacedRecord(modsDir: string, record: ReplacedRecord): Promise<void> {
  const folder = join(modsDir, REPLACED_FOLDER);
  const names = Object.keys(record.copies).sort();
  if (names.length === 0) {
    await rm(join(folder, REPLACED_RECORD), { force: true });
    const left = await readdir(folder).catch(() => null);
    if (left !== null && left.length === 0) await rm(folder, { recursive: true, force: true });
    return;
  }
  await mkdir(folder, { recursive: true });
  const copies: Record<string, ReplacedEntry> = {};
  for (const name of names) {
    const entry = record.copies[name] as ReplacedEntry;
    copies[name] = Object.fromEntries(
      Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ) as unknown as ReplacedEntry;
  }
  await writeWhole(
    join(folder, REPLACED_RECORD),
    new TextEncoder().encode(`${JSON.stringify({ copies, formatVersion: 1 }, null, 2)}\n`),
  );
}

const isLocked = (error: unknown): boolean =>
  ['EBUSY', 'EPERM', 'EACCES'].includes((error as { code?: string } | null)?.code ?? '');

/** What {@link putCopyInMods} is given. */
export interface PutCopyInput {
  fileName: string;
  bytes: Uint8Array;
  base: { fileName: string; sha512: string };
  modName: string;
  now?: () => string;
}

/**
 * Puts a changed copy into `modsDir` (B1341 "Two copies": never both jars of one mod in `mods/`):
 * the mod's own file, found by its SHA-512, is moved into {@link REPLACED_FOLDER} first, then the
 * copy is written; a copy MSM put in earlier for the same mod is replaced. Files MSM did not put
 * there are never removed or overwritten. Returns whether the mod was moved aside, or a sentence.
 */
export async function putCopyInMods(
  modsDir: string,
  input: PutCopyInput,
): Promise<{ movedAside: boolean } | string> {
  if (!isJarName(input.fileName) || !isJarName(input.base.fileName)) {
    return 'That file name cannot be used in a mods folder.';
  }
  const record = await readReplacedRecord(modsDir);
  const earlier = Object.entries(record.copies).find(
    ([, entry]) => entry.originalSha512 === input.base.sha512,
  );
  const copyPath = join(modsDir, input.fileName);
  let aside: string | null = null;
  let original = input.base.fileName;
  let movedNow: { from: string; to: string } | null = null;
  try {
    if (earlier?.[0] !== input.fileName && (await stat(copyPath).catch(() => null)) !== null) {
      return `The mods folder already holds ${input.fileName}, which MCSuperMods did not put there. Remove or rename it, then try again.`;
    }
    if (earlier !== undefined) {
      const [name, entry] = earlier;
      aside = entry.aside;
      original = entry.original;
      const there = await fileSha512(join(modsDir, name));
      if (there !== null && there !== entry.sha512) {
        return `The changed copy of ${input.modName} in this game was changed outside MCSuperMods. Take it out of the mods folder yourself, then try again.`;
      }
      if (there !== null) await rm(join(modsDir, name));
      delete record.copies[name];
    } else {
      // The mod's own file: every jar of the folder whose bytes are the mod as brought in.
      const names = (await readdir(modsDir, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && isJarName(entry.name))
        .map((entry) => entry.name)
        .sort();
      const found: string[] = [];
      for (const name of names) {
        if ((await fileSha512(join(modsDir, name))) === input.base.sha512) found.push(name);
      }
      if (found.length > 1) {
        return `This game's mods folder holds ${input.modName} more than once. Take the extra copies out, then try again.`;
      }
      const [name] = found;
      if (name !== undefined) {
        const folder = join(modsDir, REPLACED_FOLDER);
        await mkdir(folder, { recursive: true });
        let target = name;
        for (let n = 2; (await stat(join(folder, target)).catch(() => null)) !== null; n++) {
          target = `${name.replace(/\.jar$/i, '')} (${n}).jar`;
        }
        await rename(join(modsDir, name), join(folder, target));
        aside = target;
        original = name;
        movedNow = { from: join(folder, target), to: join(modsDir, name) };
      }
    }
    try {
      await writeWhole(copyPath, input.bytes);
    } catch (error) {
      if (movedNow !== null) await rename(movedNow.from, movedNow.to).catch(() => undefined);
      throw error;
    }
    record.copies[input.fileName] = {
      at: (input.now ?? (() => new Date().toISOString()))(),
      mod: input.modName,
      sha512: sha512Of(input.bytes),
      original,
      originalSha512: input.base.sha512,
      aside,
    };
    await writeReplacedRecord(modsDir, record);
    return { movedAside: aside !== null };
  } catch (error) {
    if (isLocked(error)) return CLOSE_THE_GAME;
    throw error;
  }
}

/**
 * **Put the original back** in `modsDir`: the copy MSM put in is taken out first (only while its
 * bytes are still the copy's), then the mod's own file comes back from {@link REPLACED_FOLDER}.
 * `null` when done, else the sentence.
 */
export async function putOriginalBackInMods(
  modsDir: string,
  baseSha512: string,
): Promise<string | null> {
  const record = await readReplacedRecord(modsDir);
  const found = Object.entries(record.copies).find(
    ([, entry]) => entry.originalSha512 === baseSha512,
  );
  if (found === undefined) return 'MCSuperMods put no changed copy of this mod in this game.';
  const [name, entry] = found;
  try {
    const there = await fileSha512(join(modsDir, name));
    if (there !== null && there !== entry.sha512) {
      return `The changed copy of ${entry.mod} in this game was changed outside MCSuperMods, so it was left alone. Take it out of the mods folder yourself, then press Put the original back again.`;
    }
    if (entry.aside !== null) {
      const from = join(modsDir, REPLACED_FOLDER, entry.aside);
      const to = join(modsDir, entry.original);
      const inPlace = await fileSha512(to);
      if (inPlace !== null && inPlace !== entry.originalSha512) {
        return `The mods folder already holds a different ${entry.original}. Remove or rename it, then try again.`;
      }
      if (there !== null) await rm(join(modsDir, name));
      if ((await stat(from).catch(() => null)) !== null) {
        if (inPlace === null) await rename(from, to);
        else await rm(from);
      }
    } else if (there !== null) {
      await rm(join(modsDir, name));
    }
    delete record.copies[name];
    await writeReplacedRecord(modsDir, record);
    return null;
  } catch (error) {
    if (isLocked(error)) return CLOSE_THE_GAME;
    throw error;
  }
}

/** A game folder's stable id for the changed copy's channels. */
function gameFolderId(gameDir: string): string {
  return `game-${createHash('sha1').update(normalize(gameDir)).digest('hex').slice(0, 16)}`;
}

/** The game's `mods/` folder, inside its game folder however links lie; `null` when not there. */
async function modsFolderOf(gameDir: string): Promise<string | null> {
  const realGame = await realpath(gameDir).catch(() => null);
  const realMods = await realpath(join(gameDir, 'mods')).catch(() => null);
  if (realGame === null || realMods === null) return null;
  const inside = relative(realGame, realMods);
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) return null;
  return (await stat(realMods).catch(() => null))?.isDirectory() === true ? realMods : null;
}

/** Creates the bring-in service. */
export function createBringInService(deps: BringInDeps): BringInService {
  const client = createBringInClient(deps.start ?? startUtilityProcess, deps.idleMs);
  const opened = new Map<string, Opened>();
  const gameSources = new Map<string, string>();
  let nextSource = 1;
  const listeners = new Set<(progress: BringInProgress) => void>();
  client.onExit(() => {
    opened.clear();
    client.setBusy(false);
  });

  const progressTo =
    (id: string | undefined) =>
    (progress: BringInJobProgress): void => {
      if (id === undefined) return;
      for (const listener of listeners) listener({ id, ...progress });
    };

  /** Where the thing to open is, or a refusal. */
  const resolve = async (
    source: Parameters<BringInPlatform['open']>[0]['source'],
    modpack = false,
  ): Promise<{ path: string; name: string } | BringInOpenAnswer> => {
    switch (source.type) {
      case 'pick': {
        if (modpack) {
          // ADR 0151 R3 (B1343): the Modpack Studio's Bring in a modpack….
          const [file] = await deps.dialogs.openFiles({
            title: 'Bring in a modpack',
            filters: [{ name: 'Modrinth modpacks', extensions: ['mrpack'] }],
          });
          return file === undefined ? cancelled() : { path: file, name: basename(file) };
        }
        if (source.what === 'folder') {
          const folder = await deps.dialogs.pickDirectory({
            title: 'Choose the folder of the pack to bring in',
          });
          return folder === null ? cancelled() : { path: folder, name: basename(folder) };
        }
        const [file] = await deps.dialogs.openFiles({
          title: 'Bring in a pack or mod',
          filters: [{ name: 'Packs and mods', extensions: ['zip', 'jar', 'mcpack', 'mcaddon'] }],
        });
        return file === undefined ? cancelled() : { path: file, name: basename(file) };
      }
      case 'path':
        if (!isAbsolute(source.path)) return refused('That file or folder could not be found.');
        return { path: normalize(source.path), name: basename(source.path) };
      case 'game': {
        const path = gameSources.get(source.id);
        if (path === undefined) {
          return refused('That pack is no longer listed. Look through your game again.');
        }
        return { path, name: basename(path) };
      }
      case 'download': {
        const path = join(deps.cacheDir, BRING_IN_CACHE_FOLDER, source.sha512.toLowerCase());
        if (!isPortableName(source.fileName))
          return refused('That download has a name MSM cannot use.');
        const info = await stat(path).catch(() => null);
        if (info === null || !info.isFile()) {
          return refused('That download is no longer there. Bring it in again.');
        }
        return { path, name: source.fileName };
      }
    }
  };

  const gameFolders = async (): Promise<GameSourceFolder[]> => {
    const { locations } = await deps.locations.resolve();
    const folders: GameSourceFolder[] = locations.map((location) => ({
      id: location.id,
      name: location.displayName,
      gameDir: location.gameDir,
    }));
    const managed = deps.managedGameDir();
    if (managed !== null) {
      folders.push({
        id: MANAGED_GAME_SOURCE_ID,
        name: basename(dirname(normalize(managed))),
        gameDir: managed,
      });
    }
    return folders;
  };

  return {
    async open(request) {
      const modpack = request.accept === 'modpack';
      const where = await resolve(request.source, modpack);
      if ('ok' in where) return where;
      try {
        const result = await client.run(
          { type: 'open', path: where.path, name: where.name, ...(modpack ? { modpack } : {}) },
          progressTo(request.progressId),
        );
        if (!result.ok) return { ...result, cancelled: false };
        opened.set(result.opened.handle, {
          path: where.path,
          name: where.name,
          isArchive: result.opened.source === 'archive',
        });
        client.setBusy(true);
        return result;
      } catch (error) {
        return refused(error instanceof Error ? error.message : PROCESS_ENDED);
      }
    },
    async read(request): Promise<BringInReadAnswer[]> {
      if (!opened.has(request.handle)) {
        throw new Error('This pack is no longer open. Open it again.');
      }
      return client.run({ type: 'read', handle: request.handle, files: request.files });
    },
    async close(request) {
      if (!opened.delete(request.handle)) return;
      try {
        await client.run({ type: 'close', handle: request.handle });
      } catch {
        // The process ended: the pack is closed with it.
      }
      client.setBusy(opened.size > 0);
    },
    async writeProject(request): Promise<BringInWriteAnswer> {
      const pack = opened.get(request.handle);
      if (pack === undefined) {
        return { ok: false, reason: 'This pack is no longer open. Open it again.' };
      }
      if (!isAbsolute(request.parent) || !isPortableName(request.folderName)) {
        return { ok: false, reason: 'That folder name cannot be used. Choose another.' };
      }
      const parent = normalize(request.parent);
      let parentInfo = await stat(parent).catch(() => null);
      if (
        parentInfo === null &&
        (await stat(dirname(parent)).catch(() => null))?.isDirectory() === true
      ) {
        // A first-time user's mods folder is made only with the first mod: make it, one level only.
        await mkdir(parent).catch(() => {});
        parentInfo = await stat(parent).catch(() => null);
      }
      if (parentInfo === null || !parentInfo.isDirectory()) {
        return { ok: false, reason: 'The folder to put the new mod in is not there.' };
      }
      // A plain check before the process writes: the writer checks again, atomically enough.
      const target = join(parent, request.folderName);
      const existing = await readdir(target).catch(() => null);
      if (existing !== null && existing.length > 0) {
        return {
          ok: false,
          reason:
            'A folder of that name is already there and is not empty. Choose another name or folder.',
        };
      }
      try {
        return await client.run(
          {
            type: 'write',
            handle: request.handle,
            target,
            files: request.files,
            copies: request.copies,
            original:
              request.keepOriginal && pack.isArchive ? { path: pack.path, name: pack.name } : null,
          },
          progressTo(request.progressId),
        );
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : PROCESS_ENDED };
      }
    },
    async writeModpackKept(request) {
      if (!opened.has(request.handle)) {
        throw new Error('This modpack is no longer open. Open it again.');
      }
      return client.run({
        type: 'modpackKept',
        handle: request.handle,
        target: request.target,
        files: request.files,
      });
    },
    async gameSources(): Promise<BringInGameSources> {
      const found = await findGameSources(await gameFolders());
      gameSources.clear();
      const sources = found.slice(0, BRING_IN_GAME_SOURCES_MAX).map(({ path, ...source }) => {
        const id = `game-${nextSource++}`;
        gameSources.set(id, path);
        return { id, ...source };
      });
      return { sources, cut: found.length > sources.length };
    },
    registered(request): Promise<BringInRegistered | null> {
      return readRegistered({
        mcVersion: request.mcVersion,
        managedGameDir: deps.managedGameDir(),
      });
    },
    async makeChangedJar(request): Promise<ChangedJarMakeAnswer> {
      // The base: the add-on's own copy, or the Modrinth-pinned file in the download cache
      // (ADR 0151 F17, B1350), checked by its SHA-512 in the process either way.
      let path: string;
      let baseFileName: string;
      let sha512: string;
      if ('download' in request.base) {
        sha512 = request.base.download.sha512.toLowerCase();
        path = join(deps.cacheDir, BRING_IN_CACHE_FOLDER, sha512);
        baseFileName = request.base.download.fileName;
      } else {
        if (!isAbsolute(request.base.original.path)) {
          return { ok: false, code: 'missing', reason: 'The copy of the mod could not be found.' };
        }
        path = normalize(request.base.original.path);
        baseFileName = basename(path);
        sha512 = request.base.original.sha512;
      }
      if (!isJarName(baseFileName)) {
        return { ok: false, code: 'not-allowed', reason: 'Only a mod’s jar has a changed copy.' };
      }
      try {
        const result = await client.run({
          type: 'changedJar',
          path,
          sha512,
          maxBytes: CHANGED_JAR_MAX_BYTES,
          put: request.put,
          remove: request.remove,
        });
        if (
          !result.ok &&
          'download' in request.base &&
          (result.code === 'missing' || result.code === 'changed')
        ) {
          // The cache's file is gone or is not the pinned one.
          return { ok: false, code: result.code, reason: PINNED_BASE_NOT_THE_SAME };
        }
        if (!result.ok) return { ok: false, code: result.code, reason: result.reason };
        const { stats } = result;
        return {
          ok: true,
          fileName: changedJarFileName(baseFileName),
          bytes: result.bytes,
          sha512: result.sha512,
          baseFileName,
          counts: {
            copied: stats.copied,
            replaced: stats.replaced,
            added: stats.added,
            removed: stats.removed,
          },
          signed: stats.signatureFiles.length > 0,
        };
      } catch (error) {
        return {
          ok: false,
          code: 'failed',
          reason: error instanceof Error ? error.message : PROCESS_ENDED,
        };
      }
    },
    async changedJarFolders(): Promise<ChangedJarFolders> {
      const folders = (await gameFolders()).filter(
        (folder) => folder.id !== MANAGED_GAME_SOURCE_ID,
      );
      const seen = new Set<string>();
      const out: ChangedJarFolders['folders'] = [];
      for (const folder of folders) {
        const id = gameFolderId(folder.gameDir);
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ id, name: folder.name });
      }
      return { folders: out.slice(0, 500) };
    },
    async putChangedJarInGame(request): Promise<ChangedJarPutAnswer> {
      const folder = (await gameFolders()).find(
        (each) =>
          each.id !== MANAGED_GAME_SOURCE_ID && gameFolderId(each.gameDir) === request.folderId,
      );
      if (folder === undefined) {
        return { ok: false, reason: 'That game is no longer listed. Choose it again.' };
      }
      const modsDir = await modsFolderOf(folder.gameDir);
      if (modsDir === null) {
        return {
          ok: false,
          reason: `${folder.name} has no mods folder. Put Fabric in that game first, then try again.`,
        };
      }
      try {
        const done = await putCopyInMods(modsDir, request);
        return typeof done === 'string'
          ? { ok: false, reason: done }
          : { ok: true, folderName: folder.name, movedAside: done.movedAside };
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) };
      }
    },
    async changedJarPlaced(request): Promise<ChangedJarPlaced> {
      const places: ChangedJarPlaced['places'] = [];
      const seen = new Set<string>();
      for (const folder of await gameFolders()) {
        const id = gameFolderId(folder.gameDir);
        if (folder.id === MANAGED_GAME_SOURCE_ID || seen.has(id)) continue;
        seen.add(id);
        const modsDir = await modsFolderOf(folder.gameDir);
        if (modsDir === null) continue;
        const record = await readReplacedRecord(modsDir);
        for (const [fileName, entry] of Object.entries(record.copies)) {
          if (entry.originalSha512 !== request.baseSha512) continue;
          places.push({ folderId: id, folderName: folder.name, fileName, at: entry.at });
        }
      }
      return { places: places.slice(0, 500) };
    },
    async putOriginalBack(request): Promise<ChangedJarPutBackAnswer> {
      const folder = (await gameFolders()).find(
        (each) =>
          each.id !== MANAGED_GAME_SOURCE_ID && gameFolderId(each.gameDir) === request.folderId,
      );
      const modsDir = folder === undefined ? null : await modsFolderOf(folder.gameDir);
      if (folder === undefined || modsDir === null) {
        return {
          ok: false,
          reason: 'That game is no longer listed. Look through your games again.',
        };
      }
      try {
        const said = await putOriginalBackInMods(modsDir, request.baseSha512);
        return said === null ? { ok: true, folderName: folder.name } : { ok: false, reason: said };
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) };
      }
    },
    async saveChangedJar(request): Promise<ChangedJarSaveAnswer> {
      if (deps.dialogs.saveFilePath === undefined) {
        return { ok: false, reason: 'Saving a file is not available here.' };
      }
      const path = await deps.dialogs.saveFilePath({
        title: 'Save the changed copy',
        defaultName: request.fileName,
        filters: [{ name: 'Mods', extensions: ['jar'] }],
      });
      if (path === null) return { ok: true, saved: false };
      if (!isAbsolute(path)) return { ok: false, reason: 'That place cannot be used.' };
      try {
        await writeWhole(path, request.bytes);
        return { ok: true, saved: true };
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : String(error) };
      }
    },
    onProgress(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      client.dispose();
    },
  };
}
