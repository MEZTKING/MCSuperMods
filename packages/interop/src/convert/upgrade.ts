/**
 * The game's own upgrade of a Java world (ADR 0146 D3, A2, A5): a target's dedicated server
 * started once on MSM's copy with `--forceUpgrade` and `--eraseCache`, so the result is what
 * Minecraft itself makes of the world. It is the forwards route between Java versions and the
 * second step of a result on a target newer than the converter's newest format.
 *
 * The server is the one `server/` already knows how to get and start: the Fabric server
 * launcher from its download cache, which fetches Minecraft's server from Mojang at its first
 * start, with no mods. It runs in a folder of MSM's own (`serverDir`) and is pointed at the
 * world where it lies (`--universe`, `--world`), bound to this computer only. The EULA is
 * handled as `server/` handles it: `eula=true` is written only with the user's own acceptance.
 *
 * The world upgraded must lie inside MSM's scratch folder: this never runs on a user's world.
 * The server also writes its `usercache.json` beside the world, in that scratch folder, and
 * the game keeps a `level.dat_old` in the world. Started through Fabric's launcher the game
 * marks the world's `level.dat` as opened by a modded server (`ServerBrands`, `WasModded`).
 * The server's state comes from its log lines, never from its exit status. A run that does not
 * end with the server up and then stopped leaves a world nobody may take for a result, so that
 * folder is deleted.
 *
 * No Node imports: the files, the launcher and the process starter are injected.
 *
 * @packageDocumentation
 */

import { type Sha256, webCryptoSha256 } from '../fabric/changes';
import {
  isAbsoluteInstallPath,
  isPathInside,
  isSafeSegment,
  locationPathKey,
} from '../launchers/paths';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import {
  type EulaAcceptance,
  isEulaAcceptance,
  readEula,
  writeEulaAcceptance,
} from '../server/eula';
import {
  SERVER_LAUNCHER_FILE,
  SERVER_STOP_LINE,
  type ServerLauncherJar,
  type ServerLogState,
  serverStartCommand,
  serverStateAfter,
} from '../server/fabric-launcher';
import { propertyLine, SERVER_PROPERTIES_FILE } from '../server/properties';
import {
  type ConsolePattern,
  type ConvertAbortSignal,
  type ConvertProcess,
  type ConvertTimers,
  lineSplitter,
  type StartProcess,
} from './chunker';

/** What the upgrade needs to know of the target whose server runs. */
export interface UpgradeTarget {
  /** The target's Minecraft version, for messages. */
  mcVersion: string;
  /**
   * Whether this target's game re-makes an older chunk's biomes from the world's seed when it
   * opens it (the facts' `save`). Handed back in the answer, so the report can say that the
   * carried biomes were not kept and leave biomes out of its comparison.
   */
  remakesBiomes: boolean;
  /**
   * The server's progress line while it upgrades, when the facts name one; group 1 is the
   * figure in percent. Without it only the states and the heartbeat are told.
   */
  progress?: ConsolePattern;
}

/** What {@link upgradeWithServer} needs. */
export interface UpgradeDeps {
  files: InstallFileSystem;
  /** Starts the server without a shell. */
  start: StartProcess;
  /** The Java program the target's game needs (`findJava`'s `program`). */
  java: string;
  /** The scratch folder MSM made for this conversion; the world must lie inside it. */
  scratch: string;
  /**
   * The folder the server runs in: MSM's own, outside the world, made here when missing. Kept
   * from one conversion to the next it holds the game's own downloads (about 130 MB), so only
   * the first upgrade on a version needs the network.
   */
  serverDir: string;
  /** The verified Fabric server launcher of the target (`cachedServerLauncher`). */
  launcher(): Promise<ServerLauncherJar>;
  /**
   * The user's acceptance of the Minecraft EULA for this server folder. Needed only while the
   * folder's `eula.txt` does not accept it; without it the upgrade is refused and nothing runs.
   */
  eula?: EulaAcceptance;
  /** A port nothing listens on; the server binds it on this computer's own address only. */
  port: number;
  /** The largest heap in megabytes (default: the local server's). */
  memoryMb?: number;
  /** The server's environment (the parent's, as Play with friends starts its server). */
  env?: Readonly<Record<string, string | undefined>>;
  sha256?: Sha256;
  onProgress?: (event: UpgradeEvent) => void;
  /** Cancel: the server is ended and the world folder deleted. */
  signal?: ConvertAbortSignal;
  /** The heartbeat's interval in milliseconds (default 1,000; at most 2,000). */
  heartbeatMs?: number;
  /** How long the server may take to save and end after `stop` before it is ended (default five minutes). */
  stopTimeoutMs?: number;
  timers?: ConvertTimers;
  now?: () => number;
}

/** What an upgrade tells while it goes. */
export type UpgradeEvent =
  /** The server's state changed: `downloading` at a first start, `running` when the world is up. */
  | { kind: 'state'; state: ServerLogState }
  /** The server's own upgrade figure, when the target names its line. */
  | { kind: 'progress'; percent: number }
  /** The process is alive; at least every two seconds. */
  | { kind: 'heartbeat'; elapsedMs: number; quietMs: number };

/** Why an upgrade gave no world. */
export type UpgradeFailure =
  /** The world is not inside the scratch folder, or the server folder is not a folder of its own. Nothing ran. */
  | 'outside-scratch'
  /** The folder has no `level.dat`. Nothing ran. */
  | 'not-a-world'
  /** The EULA is not accepted in the server folder and no acceptance was given. Nothing ran. */
  | 'eula-needed'
  /** The server launcher could not be had or written. Nothing ran. */
  | 'no-server'
  /** The server could not be started. */
  | 'not-started'
  /** The port was taken, the server crashed, or it ended before the world was up. */
  | 'failed'
  | 'cancelled';

/** {@link upgradeWithServer}'s answer: never throws. */
export type UpgradeResult =
  | {
      ok: true;
      /** The upgraded world: the folder given. */
      world: string;
      /**
       * `true` when the target's game re-makes older chunks' biomes: the result's biomes are the
       * ones Java's generator gives for the world's seed, made as the game loads each chunk.
       */
      biomesRemade: boolean;
      durationMs: number;
      lastLines: string[];
    }
  | {
      ok: false;
      reason: UpgradeFailure;
      /** A sentence for the user. */
      message: string;
      /** `true` when the world folder was deleted (every failure after the server was started). */
      worldRemoved: boolean;
      /** The server's state when it ended, or `null`. */
      state: ServerLogState | null;
      durationMs: number;
      lastLines: string[];
    };

/** The server options of the upgrade. */
export const UPGRADE_SERVER_OPTIONS: readonly string[] = ['--forceUpgrade', '--eraseCache'];

/** How many of the last log lines an answer keeps. */
const LAST_LINES = 40;

function splitWorld(world: string): { parent: string; name: string } | null {
  const trimmed = world.replace(/[/\\]+$/, '');
  const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (at <= 0) return null;
  const name = trimmed.slice(at + 1);
  return isSafeSegment(name) ? { parent: trimmed.slice(0, at), name } : null;
}

/** The server folder's `server.properties`: this computer only, the port given, nothing listening besides. */
function upgradeProperties(port: number): string {
  const values: Record<string, string> = {
    'enable-query': 'false',
    'enable-rcon': 'false',
    'max-tick-time': '-1',
    'server-ip': '127.0.0.1',
    'server-port': String(port),
  };
  return `${Object.entries(values)
    .map(([key, value]) => propertyLine(key, value))
    .join('\n')}\n`;
}

/**
 * Upgrades the world in `world` to the target's version with the target's own server.
 *
 * 1. Checks: the world lies inside `deps.scratch` and has a `level.dat`; the server folder is
 *    outside it; the EULA is accepted in the server folder, or `deps.eula` is the user's
 *    acceptance (then written as `server/` writes it).
 * 2. Puts the launcher into the server folder (when missing or changed) and writes the
 *    folder's `server.properties`.
 * 3. Starts `<java> -Xmx<n>M -jar fabric-server-launch.jar nogui --forceUpgrade --eraseCache
 *    --universe <the world's folder> --world <its name> --port <port>` in the server folder.
 * 4. When the log says the server is up, writes `stop`; when the process has ended, removes
 *    the world's `session.lock`.
 *
 * On a cancel, a crash, a taken port or an end before the server was up, the world folder is
 * deleted: a half-upgraded world is never left for a result.
 *
 * @param world - The world folder to upgrade in place: MSM's copy, or a converter run's output.
 */
export async function upgradeWithServer(
  world: string,
  target: UpgradeTarget,
  deps: UpgradeDeps,
): Promise<UpgradeResult> {
  const { files, signal } = deps;
  const now = deps.now ?? Date.now;
  const began = now();
  /** Read afresh each time: the user may cancel at any moment. */
  const isAborted = (): boolean => signal?.aborted === true;
  const lastLines: string[] = [];
  let state: ServerLogState | null = null;
  const fail = (reason: UpgradeFailure, message: string, worldRemoved: boolean): UpgradeResult => ({
    ok: false,
    reason,
    message,
    worldRemoved,
    state,
    durationMs: now() - began,
    lastLines,
  });

  const place = splitWorld(world);
  if (
    place === null ||
    !isAbsoluteInstallPath(world) ||
    !isAbsoluteInstallPath(deps.scratch) ||
    !isAbsoluteInstallPath(deps.serverDir) ||
    !isPathInside(deps.scratch, world) ||
    isPathInside(world, deps.serverDir) ||
    isPathInside(deps.serverDir, world) ||
    locationPathKey(world) === locationPathKey(deps.serverDir) ||
    !Number.isInteger(deps.port) ||
    deps.port < 1 ||
    deps.port > 65535
  ) {
    return fail(
      'outside-scratch',
      'The world was not upgraded: the game was asked to work outside the folder of this conversion.',
      false,
    );
  }
  const { serverDir } = deps;
  try {
    if (!(await files.exists(joinInstallPath(world, 'level.dat')))) {
      return fail(
        'not-a-world',
        'This folder is not a Minecraft world: it has no level.dat.',
        false,
      );
    }
    await files.mkdirp(serverDir);
    if ((await readEula(files, serverDir)) !== 'accepted') {
      if (!isEulaAcceptance(deps.eula)) {
        return fail(
          'eula-needed',
          `Minecraft ${target.mcVersion} upgrades the world itself, and its server does not start until you accept the Minecraft EULA.`,
          false,
        );
      }
      await writeEulaAcceptance(files, serverDir, deps.eula);
    }
  } catch (error) {
    return fail(
      'no-server',
      `The world was not upgraded: ${error instanceof Error ? error.message : String(error)}`,
      false,
    );
  }
  try {
    const launcher = await deps.launcher();
    const sha256 = deps.sha256 ?? webCryptoSha256;
    const jarPath = joinInstallPath(serverDir, SERVER_LAUNCHER_FILE);
    let same = false;
    if (await files.exists(jarPath)) {
      try {
        same = (await sha256(await files.readFile(jarPath))) === launcher.sha256;
      } catch {
        same = false;
      }
    }
    if (!same) {
      await files.remove(jarPath);
      await files.writeFile(jarPath, launcher.bytes);
    }
    await files.writeFile(
      joinInstallPath(serverDir, SERVER_PROPERTIES_FILE),
      new TextEncoder().encode(upgradeProperties(deps.port)),
    );
  } catch (error) {
    return fail(
      'no-server',
      `Minecraft ${target.mcVersion}'s server could not be made ready to upgrade the world: ${error instanceof Error ? error.message : String(error)}`,
      false,
    );
  }

  /** Deletes the world folder: from the start of the server on it is not a result until the end says so. */
  const removeWorld = async (): Promise<boolean> => {
    try {
      await files.remove(world);
      return true;
    } catch {
      return false;
    }
  };
  if (isAborted()) {
    return fail(
      'cancelled',
      'The conversion was cancelled. Nothing was kept.',
      await removeWorld(),
    );
  }

  let proc: ConvertProcess;
  try {
    const command =
      deps.memoryMb === undefined
        ? serverStartCommand({ java: deps.java, serverDir })
        : serverStartCommand({ java: deps.java, serverDir, memoryMb: deps.memoryMb });
    const env: Record<string, string> = {};
    for (const [name, value] of Object.entries(deps.env ?? {})) {
      if (value !== undefined) env[name] = value;
    }
    proc = await deps.start({
      program: command.program,
      args: [
        ...command.args,
        ...UPGRADE_SERVER_OPTIONS,
        '--universe',
        place.parent,
        '--world',
        place.name,
        '--port',
        String(deps.port),
      ],
      cwd: command.cwd,
      env,
    });
  } catch (error) {
    return fail(
      'not-started',
      `Minecraft ${target.mcVersion}'s server could not be started: ${error instanceof Error ? error.message : String(error)}`,
      false,
    );
  }

  const emit = (event: UpgradeEvent): void => {
    try {
      deps.onProgress?.(event);
    } catch {
      // A listener's mistake must not end the upgrade.
    }
  };
  const progress =
    target.progress === undefined
      ? null
      : typeof target.progress === 'string'
        ? new RegExp(target.progress)
        : new RegExp(target.progress.source, target.progress.flags.replace(/[gy]/g, ''));
  let lastOutputAt = began;
  let stopAt: number | null = null;
  let ended = false;
  const kill = (): void => {
    try {
      proc.kill();
    } catch {
      // Already gone.
    }
  };
  const splitter = lineSplitter((raw) => {
    const line = raw.trimEnd();
    if (line === '') return;
    lastLines.push(line.length > 2000 ? `${line.slice(0, 2000)}…` : line);
    if (lastLines.length > LAST_LINES) lastLines.shift();
    const found = progress?.exec(line);
    if (found !== null && found !== undefined) {
      const percent = Number(found[1] ?? Number.NaN);
      if (Number.isFinite(percent)) {
        emit({ kind: 'progress', percent: Math.min(100, Math.max(0, percent)) });
      }
    }
    const next = serverStateAfter(state, line);
    if (next === state) return;
    state = next;
    if (next !== null) emit({ kind: 'state', state: next });
    if (next === 'running' && stopAt === null && !ended) {
      // The upgrade ran before the server came up: the world is done, so the server can go.
      stopAt = now();
      proc.write(SERVER_STOP_LINE);
    } else if (next === 'port-taken' || next === 'eula-needed' || next === 'crashed') {
      // It stops by itself; if it does not, the stop time-out below ends it.
      stopAt ??= now();
    }
  });
  proc.onOutput((text) => {
    lastOutputAt = now();
    splitter.push(text);
  });

  const timers = deps.timers ?? {
    setInterval: (callback: () => void, ms: number): unknown => setInterval(callback, ms),
    clearInterval: (handle: unknown): void =>
      clearInterval(handle as ReturnType<typeof setInterval>),
  };
  const stopTimeout = deps.stopTimeoutMs ?? 5 * 60_000;
  const heartbeat = timers.setInterval(
    () => {
      const at = now();
      emit({ kind: 'heartbeat', elapsedMs: at - began, quietMs: at - lastOutputAt });
      if (stopAt !== null && at - stopAt > stopTimeout) kill();
    },
    Math.min(2000, Math.max(50, deps.heartbeatMs ?? 1000)),
  );
  signal?.addEventListener('abort', kill, { once: true });
  if (isAborted()) kill();

  try {
    await proc.exited;
  } catch {
    // The end is all that matters; the state comes from the log.
  } finally {
    ended = true;
    timers.clearInterval(heartbeat);
    signal?.removeEventListener('abort', kill);
  }
  splitter.end();
  // `state` is assigned in the line callback above, which the flow analysis does not follow.
  const final = state as ServerLogState | null;

  if (isAborted()) {
    return fail(
      'cancelled',
      'The conversion was cancelled. Nothing was kept.',
      await removeWorld(),
    );
  }
  if (final === 'running' || final === 'stopping') {
    const worldThere = await files.exists(joinInstallPath(world, 'level.dat')).catch(() => false);
    if (worldThere && stopAt !== null && now() - stopAt <= stopTimeout) {
      try {
        await files.remove(joinInstallPath(world, 'session.lock'));
      } catch {
        // The lock is not held any more; a left-over file harms nothing.
      }
      return {
        ok: true,
        world,
        biomesRemade: target.remakesBiomes,
        durationMs: now() - began,
        lastLines,
      };
    }
  }
  const removed = await removeWorld();
  const why =
    final === 'port-taken'
      ? 'the network port it needs on this computer was in use. Try again'
      : final === 'eula-needed'
        ? 'the Minecraft EULA is not accepted'
        : final === 'crashed'
          ? 'the game crashed while it upgraded the world'
          : 'the game stopped before it had finished';
  return fail(
    'failed',
    `Minecraft ${target.mcVersion} could not upgrade the world: ${why}. Nothing was kept.`,
    removed,
  );
}
