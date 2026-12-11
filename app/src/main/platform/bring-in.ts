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

import { mkdir, readdir, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, normalize } from 'node:path';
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
import { findGameSources, type GameSourceFolder } from '../bring-in/game-sources';
import { isPortableName } from '../bring-in/names';
import type {
  BringInJobProgress,
  BringInJobRequest,
  BringInJobResult,
  FromBringIn,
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
  run<T extends BringInJobRequest>(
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
  dialogs: Pick<NativeDialogs, 'openFiles' | 'pickDirectory'>;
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

/** The service the IPC layer serves `bringIn:*` from. */
export interface BringInService extends Omit<BringInPlatform, 'onProgress'> {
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
  ): Promise<{ path: string; name: string } | BringInOpenAnswer> => {
    switch (source.type) {
      case 'pick': {
        if (source.what === 'folder') {
          const folder = await deps.dialogs.pickDirectory({
            title: 'Choose the folder of the pack to bring in',
          });
          return folder === null ? cancelled() : { path: folder, name: basename(folder) };
        }
        const [file] = await deps.dialogs.openFiles({
          title: 'Bring in a pack or mod',
          filters: [{ name: 'Packs and mods', extensions: ['zip', 'jar'] }],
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
      const where = await resolve(request.source);
      if ('ok' in where) return where;
      try {
        const result = await client.run(
          { type: 'open', path: where.path, name: where.name },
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
    onProgress(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      client.dispose();
    },
  };
}
