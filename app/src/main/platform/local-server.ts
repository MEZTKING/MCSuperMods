/**
 * The local server in the main process (ADR 0133 D7 to D9, B763). One server runs at a time,
 * started and stopped in sight:
 *
 * - `prepare` makes or updates the server folder: the Fabric server launcher from the download
 *   cache (downloaded once, its SHA-256 recorded; `cachedServerLauncher`), then `ensureServer`
 *   with the content jars and Fabric API, the user's white list and online mode settings; it
 *   also looks for Java (`findJava`, the launchers' own Java first, then `JAVA_HOME` and the
 *   path, a `java -version` probe only for a Java without a `release` file). Only while no
 *   server runs, and one step at a time.
 * - `acceptEula` writes `eula=true` only with the user's tick (`acceptServerEula`, D8).
 * - `start` prepares again, checks the port is free (else the next free one, written with
 *   `force`), plans the start (`planServerStart`) and spawns Java directly, never through a
 *   shell. The state comes from the log lines (`serverStateAfter`), never from the exit status:
 *   a missing EULA and a taken port both exit 0 (B760 N12).
 * - `stop` writes `stop` on standard input and ends the process after a time-out; `shutdown`
 *   does the same, sooner, when the app quits.
 *
 * A Paper server (`software: 'paper'`, ADR 0134 D7, B789) is the same server with the game's
 * Paper plugin in `plugins/` and no mods, for a game players join without mods (the Plain
 * instance). `prepare` makes its folder and downloads nothing; `start` downloads the target's
 * pinned Paper build from PaperMC (`cachedPaperServer`, the User-Agent of `paperUserAgent`) only
 * once the user's EULA tick is in the folder, compares its SHA-256 with the target's before the
 * first start, and keeps it in the download cache, where Paper's own launcher also keeps
 * Mojang's server jar and the libraries. A target without Paper facts (`server.no-paper`) and a
 * request without the plugin (`server.no-plugin`, the game does not export for Paper) are said
 * in words before anything is written.
 *
 * A NeoForge server (`software: 'neoforge'`, ADR 0159 D6, B1414) holds the NeoForge mod jar in
 * `mods/` and NeoForge's own files from the target's pinned installer: `start` downloads the
 * installer once (checked by SHA-256) and runs its server install in the folder after the EULA
 * tick (`neoforge-installer.ts`), then starts the server from the installer's arguments file. A
 * NeoForge server whose mods fail to load logs "Failed to start FML" and never exits (B1400 S6):
 * the line ends it, and so does a start that has not reached `Done (` within
 * {@link NEOFORGE_START_TIMEOUT_MS}, each with its words.
 *
 * The log is kept in memory, capped at `LOCAL_SERVER_LOG_MAX` lines. Every answer is
 * `{ ok: false, code, message }` on failure, never a throw, as Play's.
 *
 * @packageDocumentation
 */

import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { normalize } from 'node:path';
import {
  acceptServerEula,
  cachedFabricApi,
  cachedPaperServer,
  cachedServerLauncher,
  DEFAULT_SERVER_PORT,
  type Downloader,
  defaultMinecraftDir,
  defaultPrismDataDirs,
  type EnsuredServer,
  ensureServer,
  type FindJavaResult,
  fetchDownloader,
  findJava,
  type InstallFileSystem,
  isSafeSegment,
  type JavaSearchEnv,
  joinInstallPath,
  type MsmServerKey,
  type PaperServerSetup,
  paperDownloader,
  plainLogLine,
  planServerStart,
  type RecipeMod,
  type RecipeTargetFacts,
  type RunRecipe,
  recipeFor,
  SERVER_STOP_LINE,
  ServerError,
  type ServerLogState,
  type ServerStartCommand,
  type Sha256,
  type Sha512,
  serverStateAfter,
  serversFolder,
  webCryptoSha256,
  webCryptoSha512,
} from '@msm/interop';
import type { PaperFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { LOCAL_SERVER_LINE_MAX, LOCAL_SERVER_LOG_MAX } from '../../shared/ipc-contract';
import type {
  InstanceJar,
  LocalServerEulaAcceptance,
  LocalServerLog,
  LocalServerPlatform,
  LocalServerRequest,
  LocalServerResult,
  LocalServerSoftware,
  LocalServerState,
  LocalServerStatus,
} from '../../shared/platform';
import { builtInRecipeFacts, failure, failureOf } from './instances';
import type { RunJava } from './neoforge-installer';
import type { SettingsStore } from './settings';
import { messageOf } from './test-in-minecraft';

/** How long `stop` waits for the server to save and end before it is killed. */
export const SERVER_STOP_TIMEOUT_MS = 30_000;
/** How long the app's quit waits for the server before it is killed. */
export const SERVER_QUIT_TIMEOUT_MS = 10_000;
/** How many ports after a taken one are tried. */
export const SERVER_PORT_TRIES = 20;
/** The fewest milliseconds between two status pushes for new log lines alone. */
export const LOG_PUSH_INTERVAL_MS = 250;
/**
 * How long a NeoForge server may take from its start to `Done (` before it is ended (the spike
 * B1400 measured 11 to 14 s; a first start fetches more).
 */
export const NEOFORGE_START_TIMEOUT_MS = 300_000;

/** The words when NeoForge's mods failed to load (its "Failed to start FML"). */
export const NEOFORGE_FAILED_MESSAGE =
  'NeoForge could not load the mods, so MCSuperMods stopped the server. Its log says why.';
/** The words when a NeoForge server did not finish starting in time. */
export const NEOFORGE_SLOW_MESSAGE =
  'The NeoForge server did not finish starting in time, so MCSuperMods stopped it. Its log says why.';

/** The state's words for the server panel. */
export const LOCAL_SERVER_LABELS: Readonly<Record<LocalServerState, string>> = {
  stopped: 'Stopped',
  preparing: 'Getting the server ready…',
  starting: 'Starting…',
  downloading: "Downloading Minecraft's server files…",
  running: 'Running',
  stopping: 'Stopping…',
  'eula-needed': 'Needs the Minecraft EULA',
  'port-taken': 'Port in use',
  crashed: 'Stopped with an error',
};

/** A started server process, as the service drives it. */
export interface ServerProcess {
  /** Calls `listener` with each line of standard output and standard error. */
  onLine(listener: (line: string) => void): void;
  /** Calls `listener` once the process has ended and its output is read. */
  onExit(listener: () => void): void;
  /** Writes to standard input; ignored once it is closed. */
  write(text: string): void;
  /** Ends the process. */
  kill(): void;
}

/** The main-process local server service: the platform's methods plus the app's quit. */
export interface LocalServerService extends LocalServerPlatform {
  /** Whether a server process runs now. */
  isRunning(): boolean;
  /** Whether the server in `serverDir` runs now (Settings may not remove it). */
  runs(serverDir: string): boolean;
  /** Stops the running server for the app's quit (a shorter time-out), then resolves. */
  shutdown(): Promise<void>;
  /** Kills the running server at once (the process is exiting). */
  killNow(): void;
}

/** What the service needs from its host. */
export interface LocalServerDeps {
  fs: InstallFileSystem;
  /** Host facts for the Java search: `JAVA_HOME`, `PATH` and `LOCALAPPDATA` included. */
  javaEnv: JavaSearchEnv;
  settings: Pick<SettingsStore, 'get' | 'localServerSettings' | 'minecraftDir'>;
  msmHome: string;
  /** The download cache folder (absolute), shared with Play. */
  cacheDir: string;
  download?: Downloader;
  /**
   * Downloads from PaperMC (B789). Default: `download` when one is given (tests), else
   * `paperDownloader` with the app's version in the User-Agent.
   */
  paperDownload?: Downloader;
  /** The app's version, for PaperMC's User-Agent (ADR 0134 question 2). */
  appVersion?(): Promise<string>;
  sha512?: Sha512;
  sha256?: Sha256;
  /** The recipe facts of a target. Defaults to the built-in targets'. */
  targetFacts?(targetId: string): RecipeTargetFacts;
  /** A target's Paper facts, or `undefined` when it has none. Defaults to the built-in targets'. */
  paperFacts?(targetId: string): PaperFacts | undefined;
  /** Asks a Java program for its version (`java -version`'s text), or `null`. */
  probe?(program: string): Promise<string | null>;
  /** Starts the server process without a shell; rejects when it cannot be started. */
  spawnServer?(command: ServerStartCommand): Promise<ServerProcess>;
  /** Whether nothing listens on `port`. */
  isPortFree?(port: number): Promise<boolean>;
  /** The computer's addresses on its networks (IPv4, not internal). */
  lanAddresses?(): string[];
  stopTimeoutMs?: number;
  quitTimeoutMs?: number;
  /** Runs NeoForge's installer (tests); defaults to Node's child process. */
  runJava?: RunJava;
  /** The start limit of a NeoForge server ({@link NEOFORGE_START_TIMEOUT_MS}). */
  neoforgeStartTimeoutMs?: number;
  /** Whether the host is Windows (NeoForge's arguments file is `win_args.txt` there). */
  windows?: boolean;
}

/** Splits a stream's text into lines, keeping a partial last line until more comes. */
function lineSplitter(emit: (line: string) => void): { push(text: string): void; end(): void } {
  let rest = '';
  return {
    push(text) {
      const parts = (rest + text).split(/\r?\n/);
      rest = parts.pop() ?? '';
      for (const part of parts) emit(part);
    },
    end() {
      if (rest !== '') emit(rest);
      rest = '';
    },
  };
}

/**
 * Spawns a server command with Node, directly (no shell), so ending the process ends the
 * server on Windows too (B760 N12).
 */
export function nodeSpawnServer(command: ServerStartCommand): Promise<ServerProcess> {
  return new Promise((resolve, reject) => {
    const child = spawn(command.program, command.args, {
      cwd: command.cwd,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const lineListeners: ((line: string) => void)[] = [];
    const exitListeners: (() => void)[] = [];
    let exited = false;
    const emit = (line: string): void => {
      for (const listener of lineListeners) listener(line);
    };
    const out = lineSplitter(emit);
    const err = lineSplitter(emit);
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => out.push(chunk));
    child.stderr?.on('data', (chunk: string) => err.push(chunk));
    // A server that ended closes its input: a late `stop` must not crash main.
    child.stdin?.on('error', () => {});
    child.once('close', () => {
      out.end();
      err.end();
      exited = true;
      for (const listener of exitListeners) listener();
    });
    child.once('error', (error) => {
      if (!exited && child.pid === undefined) reject(error);
    });
    child.once('spawn', () => {
      resolve({
        onLine: (listener) => {
          lineListeners.push(listener);
        },
        onExit: (listener) => {
          if (exited) listener();
          else exitListeners.push(listener);
        },
        write: (text) => {
          if (child.stdin?.writable) child.stdin.write(text);
        },
        kill: () => {
          if (!exited) child.kill();
        },
      });
    });
  });
}

/** Whether nothing listens on `port` (a listen on every address, closed at once). */
export function isPortFreeNode(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

/** `java -version`'s text (it prints to standard error), or `null` when it cannot run. */
export function nodeJavaProbe(program: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      program,
      ['-version'],
      { timeout: 10_000, windowsHide: true, maxBuffer: 64 * 1024 },
      (error, stdout, stderr) => {
        const text = `${stderr}${stdout}`;
        resolve(error !== null && text.trim() === '' ? null : text);
      },
    );
  });
}

/** The computer's IPv4 addresses on its networks (not loopback). */
export function nodeLanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const entry of list ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) out.push(entry.address);
    }
  }
  return [...new Set(out)].sort().slice(0, 16);
}

/** The JAVA search facts of this process (`nodeEnv` has none of them, B762). */
export function processJavaEnv(
  env: Readonly<Record<string, string | undefined>>,
): Pick<JavaSearchEnv, 'javaHome' | 'path' | 'localAppData'> {
  return {
    javaHome: env.JAVA_HOME,
    path: env.PATH ?? env.Path,
    localAppData: env.LOCALAPPDATA,
  };
}

/** The built-in targets' Paper facts (none for an unknown target or one without Paper). */
export function builtInPaperFacts(targetId: string): PaperFacts | undefined {
  return targetById(targetId)?.target.paper;
}

interface Current {
  folder: string;
  serverDir: string;
  name: string;
  software: LocalServerSoftware;
  targetId: string;
  mcVersion: string;
  owner: string;
  port: number;
  eulaAccepted: boolean;
}

/** Creates the local server service. */
export function createLocalServerService(deps: LocalServerDeps): LocalServerService {
  const { fs } = deps;
  const download = deps.download ?? fetchDownloader;
  const sha512 = deps.sha512 ?? webCryptoSha512;
  const sha256 = deps.sha256 ?? webCryptoSha256;
  const facts = deps.targetFacts ?? builtInRecipeFacts;
  const paperFactsOf = deps.paperFacts ?? builtInPaperFacts;
  const paperDownload: Downloader =
    deps.paperDownload ??
    deps.download ??
    (async (url) => paperDownloader((await deps.appVersion?.()) ?? '0.0.0')(url));
  const spawnServer = deps.spawnServer ?? nodeSpawnServer;
  const isPortFree = deps.isPortFree ?? isPortFreeNode;
  const lanAddresses = deps.lanAddresses ?? nodeLanAddresses;
  const probe = deps.probe ?? nodeJavaProbe;
  const stopTimeoutMs = deps.stopTimeoutMs ?? SERVER_STOP_TIMEOUT_MS;
  const quitTimeoutMs = deps.quitTimeoutMs ?? SERVER_QUIT_TIMEOUT_MS;
  const serversDir = serversFolder(deps.msmHome);

  let current: Current | null = null;
  let java: LocalServerStatus['java'] = null;
  let state: LocalServerState = 'stopped';
  let progress: string | null = null;
  let message: string | null = null;
  let busy = false;
  let child: ServerProcess | null = null;
  let runningDir: string | null = null;
  let logState: ServerLogState | null = null;
  let exited: Promise<void> = Promise.resolve();
  const lines: string[] = [];
  let logFrom = 0;
  let logSeq = 0;
  const listeners = new Set<(status: LocalServerStatus) => void>();
  let pushTimer: ReturnType<typeof setTimeout> | null = null;

  const snapshot = (): LocalServerStatus => ({
    state,
    label: LOCAL_SERVER_LABELS[state],
    server:
      current === null
        ? null
        : {
            folder: current.folder,
            name: current.name,
            software: current.software,
            targetId: current.targetId,
            mcVersion: current.mcVersion,
            owner: current.owner,
            port: current.port,
            eulaAccepted: current.eulaAccepted,
            path: current.serverDir,
          },
    java,
    progress,
    message,
    addresses:
      state === 'running' && current !== null
        ? lanAddresses().map((address) => `${address}:${(current as Current).port}`)
        : [],
    logSeq,
  });

  const push = (): void => {
    if (pushTimer !== null) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    const status = snapshot();
    for (const listener of listeners) {
      try {
        listener(status);
      } catch {
        // A listener's failure never stops the server.
      }
    }
  };

  /** New log lines alone are pushed at most every {@link LOG_PUSH_INTERVAL_MS}. */
  const pushSoon = (): void => {
    if (pushTimer !== null) return;
    pushTimer = setTimeout(() => {
      pushTimer = null;
      push();
    }, LOG_PUSH_INTERVAL_MS);
    pushTimer.unref?.();
  };

  const setState = (next: LocalServerState, nextProgress: string | null = null): void => {
    state = next;
    progress = nextProgress;
    push();
  };

  const setProgress = (line: string): void => {
    progress = line;
    push();
  };

  const appendLine = (raw: string): void => {
    // Paper colours its console even into a pipe; the log shows the words only.
    const plain = plainLogLine(raw);
    const line =
      plain.length > LOCAL_SERVER_LINE_MAX ? plain.slice(0, LOCAL_SERVER_LINE_MAX) : plain;
    lines.push(line);
    logSeq++;
    while (lines.length > LOCAL_SERVER_LOG_MAX) {
      lines.shift();
      logFrom++;
    }
  };

  const ok = (): LocalServerResult => ({ ok: true, status: snapshot() });

  const softwareOf = (request: LocalServerRequest): LocalServerSoftware =>
    request.software ?? 'fabric';

  const recipeOf = async (request: LocalServerRequest): Promise<RunRecipe> => {
    if (softwareOf(request) === 'neoforge') {
      // ADR 0159 D6: the NeoForge mod jar alone, on the target's pinned NeoForge build.
      return (await import('./neoforge-host')).neoforgeServerRecipe(
        request.targetId,
        request.project,
        facts(request.targetId),
      );
    }
    if (softwareOf(request) === 'paper') {
      // A Paper server runs no mod: the game is its plugin, and players join without mods.
      return recipeFor(
        { kind: 'server' },
        { ...request.project, playsWithoutMods: true },
        facts(request.targetId),
      );
    }
    return recipeFor({ kind: 'server' }, request.project, facts(request.targetId));
  };

  /** A Paper request's setup, or a plain reason before anything is written. */
  const paperOf = (request: LocalServerRequest, mcVersion: string): PaperServerSetup | null => {
    if (softwareOf(request) !== 'paper') return null;
    const paper = paperFactsOf(request.targetId);
    if (paper === undefined) {
      throw new ServerError(
        'server.no-paper',
        `There is no Paper server for Minecraft ${mcVersion} yet. Paper is made only for released versions of Minecraft. Use the Fabric server instead.`,
      );
    }
    if (request.plugin === undefined) {
      throw new ServerError(
        'server.no-plugin',
        'This game does not work on a Paper server, so MCSuperMods cannot start one for it. Use the Fabric server instead.',
      );
    }
    return {
      build: paper.minBuild,
      sha256: paper.sha256,
      plugin: { fileName: request.plugin.fileName, bytes: request.plugin.data },
    };
  };

  const jarOf = (jars: readonly InstanceJar[], modId: string): Uint8Array => {
    const jar = jars.find((candidate) => candidate.modId === modId);
    if (jar === undefined) {
      throw new Error(`The mod ${modId} was not sent. Export the project once, then try again.`);
    }
    return jar.data;
  };

  const ensure = async (
    request: LocalServerRequest,
    recipe: RunRecipe,
    port: { port: number; force: readonly MsmServerKey[] } | null,
  ): Promise<EnsuredServer> => {
    const loader = recipe.loader.version;
    if (loader === null) throw new Error('unreachable: a server recipe has Fabric.');
    const paper = paperOf(request, recipe.mcVersion);
    const neoforge = recipe.loader.kind === 'neoforge' ? await neoforgeOf(request) : null;
    const settings = await deps.settings.localServerSettings();
    const ensured = await ensureServer(
      {
        fs,
        sha512,
        sha256,
        bytesOf: async (mod: RecipeMod) => {
          if (mod.role === 'content') return jarOf(request.jars, mod.modId);
          if (mod.role === 'fabric-api') {
            setProgress('Getting Fabric API…');
            return (
              await cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, mod.version)
            ).bytes;
          }
          throw new Error('A server takes no Modrinth mods yet.');
        },
        launcher: () => {
          if (paper !== null) throw new Error('unreachable: a Paper server has no launcher.');
          setProgress('Downloading the Fabric server launcher…');
          return cachedServerLauncher(
            { fs, cacheDir: deps.cacheDir, download, sha256 },
            { mcVersion: recipe.mcVersion, loader },
          );
        },
      },
      serversDir,
      recipe,
      {
        whiteList: settings.whiteList,
        onlineMode: settings.onlineMode,
        ...(port === null ? {} : { port: port.port, force: port.force }),
        ...(paper === null ? {} : { paper }),
        ...(neoforge === null ? {} : { neoforge: { sha256: neoforge.sha256 } }),
      },
    );
    current = {
      folder: ensured.folder,
      serverDir: ensured.serverDir,
      name: ensured.name,
      software: ensured.kind,
      targetId: request.targetId,
      mcVersion: recipe.mcVersion,
      owner: recipe.owner,
      port: ensured.port,
      eulaAccepted: ensured.eula === 'accepted',
    };
    return ensured;
  };

  /** The target's pinned NeoForge installer (ADR 0159 D6), checked. */
  const neoforgeOf = async (request: LocalServerRequest) =>
    (await import('./neoforge-host')).neoforgeServerInstaller(
      request.targetId,
      facts(request.targetId),
    );

  const lookForJava = async (wanted: number): Promise<FindJavaResult> => {
    progress = 'Looking for Java…';
    push();
    const launchers = (await deps.settings.get()).launchers;
    const launcherRoots = [
      ...defaultPrismDataDirs(deps.javaEnv),
      ...(launchers?.prismDataDirs ?? []),
      ...(launchers?.multimcRoots ?? []),
    ];
    const minecraftDirs = [defaultMinecraftDir(deps.javaEnv)];
    const chosen = await deps.settings.minecraftDir();
    if (chosen !== null && !minecraftDirs.includes(chosen)) minecraftDirs.push(chosen);
    const found = await findJava(
      { fs, env: deps.javaEnv, launcherRoots, minecraftDirs, probe },
      wanted,
    );
    java = found.ok
      ? { ok: true, version: found.java.version, path: found.java.program }
      : { ok: false, message: found.message };
    return found;
  };

  /** Runs one step at a time; refuses while another runs. */
  const step = async (
    run: () => Promise<LocalServerResult>,
    options: { whileRunning?: boolean } = {},
  ): Promise<LocalServerResult> => {
    if (busy)
      return failure('busy', 'The server is busy with another step. Try again in a moment.');
    if (child !== null && options.whileRunning !== true) {
      return failure(
        'running',
        `${current?.name ?? 'A server'} is running. Stop it first, then try again.`,
      );
    }
    busy = true;
    try {
      return await run();
    } catch (error) {
      const result = failureOf(error);
      message = result.message;
      return result;
    } finally {
      busy = false;
      if (child === null && (state === 'preparing' || state === 'starting')) state = 'stopped';
      progress = null;
      push();
    }
  };

  const prepareStep = async (request: LocalServerRequest): Promise<LocalServerResult> => {
    const recipe = await recipeOf(request);
    message = null;
    setState('preparing', 'Making the server folder…');
    await ensure(request, recipe, null);
    await lookForJava(recipe.java);
    state = 'stopped';
    return ok();
  };

  const finalState = (): LocalServerState =>
    logState === 'eula-needed' || logState === 'port-taken' || logState === 'crashed'
      ? logState
      : 'stopped';

  const MESSAGES: Partial<Record<LocalServerState, (port: number) => string>> = {
    'eula-needed': () => 'The server stopped because the Minecraft EULA is not accepted.',
    'port-taken': (port) =>
      `Another program is using port ${port}. Close it, or start the server again to use another port.`,
    crashed: () => 'The server stopped with an error. Its log says why.',
  };

  const liveState = (): LocalServerState => {
    switch (logState) {
      case null:
        return 'starting';
      case 'downloading':
      case 'running':
      case 'stopping':
      case 'eula-needed':
      case 'port-taken':
      case 'crashed':
        return logState;
    }
  };

  const startStep = async (request: LocalServerRequest): Promise<LocalServerResult> => {
    const recipe = await recipeOf(request);
    message = null;
    setState('preparing', 'Making the server folder…');
    let ensured = await ensure(request, recipe, null);
    const found = await lookForJava(recipe.java);
    if (!found.ok) {
      state = 'stopped';
      message = found.message;
      return failure('no-java', found.message);
    }
    if (!(await isPortFree(ensured.port))) {
      let free: number | null = null;
      for (let port = ensured.port + 1; port <= ensured.port + SERVER_PORT_TRIES; port++) {
        if (port > 65535) break;
        if (await isPortFree(port)) {
          free = port;
          break;
        }
      }
      if (free === null) {
        state = 'stopped';
        message = `Port ${ensured.port} and the ${SERVER_PORT_TRIES} after it are in use. Close the program using them, then try again.`;
        return failure('port-taken', message);
      }
      ensured = await ensure(request, recipe, { port: free, force: ['server-port'] });
    }
    const paper = paperOf(request, recipe.mcVersion);
    if (paper !== null) {
      // ADR 0134 question 1: Paper is downloaded only for the server the user asked for, after
      // their EULA tick, never before.
      if (ensured.eula !== 'accepted') {
        state = 'stopped';
        message = 'The server does not start until you accept the Minecraft EULA.';
        return failure('eula-needed', message);
      }
      setProgress('Downloading the Paper server from papermc.io…');
      await cachedPaperServer(
        { fs, cacheDir: deps.cacheDir, download: paperDownload, sha256 },
        { mcVersion: recipe.mcVersion, build: paper.build, sha256: paper.sha256 },
      );
    }
    const windows = deps.windows ?? process.platform === 'win32';
    // NeoForge's half (its installer, its log's failure line) is a lazy chunk (`neoforge-host.ts`).
    const host = recipe.loader.kind === 'neoforge' ? await import('./neoforge-host') : null;
    if (host !== null) {
      // As Paper: NeoForge's installer (and the game files it fetches) only after the EULA tick.
      if (ensured.eula !== 'accepted') {
        state = 'stopped';
        message = 'The server does not start until you accept the Minecraft EULA.';
        return failure('eula-needed', message);
      }
      setProgress('Installing NeoForge in the server…');
      try {
        await host.installNeoForgeServerFiles(
          {
            fs,
            cacheDir: deps.cacheDir,
            download,
            sha256,
            ...(deps.runJava === undefined ? {} : { runJava: deps.runJava }),
          },
          await neoforgeOf(request),
          recipe.loader.version ?? '',
          ensured.serverDir,
          found.java.program,
          windows,
        );
      } catch (error) {
        if (error instanceof ServerError) throw error;
        state = 'stopped';
        message = messageOf(error);
        return failure('failed', message);
      }
    }
    const plan = await planServerStart(
      { fs, sha256 },
      serversDir,
      ensured.serverDir,
      found.java.program,
      { cacheDir: deps.cacheDir, windows },
    );
    if (!plan.ok) {
      state = 'stopped';
      message = plan.message;
      return failureOf(new ServerError(plan.code, plan.message));
    }
    progress = 'Starting the server…';
    push();
    let proc: ServerProcess;
    try {
      proc = await spawnServer(plan.command);
    } catch (error) {
      state = 'stopped';
      message = `Java could not be started: ${messageOf(error)}`;
      return failure('failed', message);
    }
    child = proc;
    runningDir = ensured.serverDir;
    logState = null;
    lines.length = 0;
    logFrom = logSeq;
    state = 'starting';
    let resolveExit: () => void = () => {};
    exited = new Promise<void>((resolve) => {
      resolveExit = resolve;
    });
    // NeoForge never exits after a failed load (B1400 S6): its line, or a start past the limit,
    // ends it, with words of its own.
    let ended: string | null = null;
    const end = (why: string): void => {
      if (child !== proc || ended !== null) return;
      ended = why;
      proc.kill();
    };
    const slow =
      recipe.loader.kind === 'neoforge'
        ? setTimeout(() => {
            if (logState === null || logState === 'downloading') end(NEOFORGE_SLOW_MESSAGE);
          }, deps.neoforgeStartTimeoutMs ?? NEOFORGE_START_TIMEOUT_MS)
        : null;
    slow?.unref?.();
    proc.onLine((line) => {
      appendLine(line);
      if (child !== proc) return;
      const before = state;
      logState = serverStateAfter(logState, line);
      state = liveState();
      if (host?.isNeoForgeStartFailure(line)) {
        end(NEOFORGE_FAILED_MESSAGE);
      }
      // A failure the log names (a taken port, the EULA) is said at once: the real server
      // takes a while to exit after it, and a status naming the failure without its words
      // (the state from the log, the words only from the exit) was seen in between (B714).
      const said = MESSAGES[state];
      if (ended !== null) message = ended;
      else if (said !== undefined) message = said(current?.port ?? DEFAULT_SERVER_PORT);
      if (state !== before) push();
      else pushSoon();
    });
    proc.onExit(() => {
      if (slow !== null) clearTimeout(slow);
      if (child === proc) {
        child = null;
        runningDir = null;
        state = ended === null ? finalState() : 'crashed';
        const port = current?.port ?? DEFAULT_SERVER_PORT;
        message = ended ?? MESSAGES[state]?.(port) ?? 'The server stopped.';
        progress = null;
        push();
      }
      resolveExit();
    });
    return ok();
  };

  const waitFor = (promise: Promise<void>, ms: number): Promise<boolean> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), ms);
      void promise.then(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });

  /** Asks the running server to stop, then kills it after `timeoutMs`. */
  const stopProcess = async (timeoutMs: number): Promise<void> => {
    const proc = child;
    if (proc === null) return;
    state = 'stopping';
    progress = 'Stopping the server…';
    push();
    proc.write(SERVER_STOP_LINE);
    if (!(await waitFor(exited, timeoutMs))) {
      proc.kill();
      await waitFor(exited, 5_000);
    }
  };

  const stop = async (): Promise<LocalServerResult> => {
    if (child === null) return failure('not-running', 'No server is running.');
    if (busy)
      return failure('busy', 'The server is busy with another step. Try again in a moment.');
    busy = true;
    try {
      await stopProcess(stopTimeoutMs);
      return ok();
    } finally {
      busy = false;
    }
  };

  return {
    async status() {
      return snapshot();
    },

    prepare: (request) => step(() => prepareStep(request)),

    acceptEula: (folder: string, acceptance: LocalServerEulaAcceptance) =>
      step(async () => {
        if (!isSafeSegment(folder) || folder.startsWith('.')) {
          return failure('bad-input', 'That is not a server MCSuperMods made.');
        }
        await acceptServerEula(fs, serversDir, joinInstallPath(serversDir, folder), acceptance);
        if (current !== null && current.folder === folder) current.eulaAccepted = true;
        message = null;
        return ok();
      }),

    start: (request) => step(() => startStep(request)),

    stop,

    async restart(request) {
      if (child !== null) {
        const stopped = await stop();
        if (!stopped.ok) return stopped;
      }
      return step(() => startStep(request));
    },

    async log(since): Promise<LocalServerLog> {
      const from = Math.min(Math.max(since, logFrom), logSeq);
      return { from, next: logSeq, lines: lines.slice(from - logFrom) };
    },

    onStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    isRunning: () => child !== null,

    runs: (serverDir) => runningDir !== null && normalize(runningDir) === normalize(serverDir),

    async shutdown() {
      if (child === null) return;
      await stopProcess(quitTimeoutMs);
    },

    killNow() {
      child?.kill();
    },
  };
}
