/**
 * NeoForge's pinned installer, run by the main process (ADR 0159 D6, B1414): once for the
 * official launcher's client (Test in Minecraft on a NeoForge mod with the official launcher
 * chosen) and once a build for a local NeoForge server (Play with friends).
 *
 * The installer comes from the download cache, checked by SHA-256 against the target's facts
 * before it is kept and again before every run (`cachedNeoForgeInstaller`); it runs with the Java
 * the game needs, directly (never through a shell), and is ended after a time limit. Its words
 * are the user's: a failure says what to do, with the installer's last line.
 *
 * - The client (B1400 NQ10): the game folder must hold the launcher's profile file, which the
 *   installer adds its profile `NeoForge` to; a folder whose profile is there already is not
 *   installed into again.
 * - A server folder: `--install-server` writes `libraries/` and the arguments file the server
 *   starts from; the app's marker `.msm-neoforge-installed-<build>` then says it finished.
 *
 * @packageDocumentation
 */

import { spawn } from 'node:child_process';
import {
  cachedNeoForgeInstaller,
  type Downloader,
  defaultMinecraftDir,
  defaultPrismDataDirs,
  type FindJavaResult,
  findJava,
  findNeoForgeOfficialProfile,
  type InstallFileSystem,
  type JavaSearchEnv,
  joinInstallPath,
  type NeoForgeInstallerFile,
  neoforgeArgsFile,
  neoforgeClientInstall,
  neoforgeClientReadiness,
  neoforgeInstalledMarker,
  neoforgeInstallerFile,
  neoforgeInstallerPath,
  neoforgeInstallServerArgs,
  neoforgeServerInstalled,
  type RecipeTargetFacts,
  type Sha256,
} from '@msm/interop';
import type { SettingsStore } from './settings';

/** How long the installer may run (the spike's took 6 to 12 s; a slow network downloads libraries). */
export const NEOFORGE_INSTALL_TIMEOUT_MS = 600_000;

/** How a Java program ended. */
export interface JavaRunResult {
  /** The exit code, or `null` when it was ended. */
  code: number | null;
  timedOut: boolean;
  /** The last lines it printed (at most 20). */
  tail: string[];
}

/** Runs Java with `args` in `cwd` and waits for its end, or ends it after `timeoutMs`. */
export type RunJava = (
  program: string,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
) => Promise<JavaRunResult>;

/** {@link RunJava} with Node: no shell, the output read for its last lines. */
export const nodeRunJava: RunJava = (program, args, cwd, timeoutMs) =>
  new Promise((resolve, reject) => {
    const child = spawn(program, [...args], { cwd, shell: false, windowsHide: true });
    const tail: string[] = [];
    let timedOut = false;
    const keep = (chunk: Buffer): void => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (line.trim() === '') continue;
        tail.push(line);
        if (tail.length > 20) tail.shift();
      }
    };
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve({ code, timedOut, tail });
    });
  });

/**
 * Finds Java as the local server does: the launchers' own Java first (Prism's and MultiMC's
 * folders, the official launcher's), then `JAVA_HOME` and the path.
 */
export function launcherJavaFinder(deps: {
  fs: InstallFileSystem;
  javaEnv: JavaSearchEnv;
  settings: Pick<SettingsStore, 'get' | 'minecraftDir'>;
  probe(program: string): Promise<string | null>;
}): (wanted: number) => Promise<FindJavaResult> {
  return async (wanted) => {
    const launchers = (await deps.settings.get()).launchers;
    const minecraftDirs = [defaultMinecraftDir(deps.javaEnv)];
    const chosen = await deps.settings.minecraftDir();
    if (chosen !== null && !minecraftDirs.includes(chosen)) minecraftDirs.push(chosen);
    return findJava(
      {
        fs: deps.fs,
        env: deps.javaEnv,
        launcherRoots: [
          ...defaultPrismDataDirs(deps.javaEnv),
          ...(launchers?.prismDataDirs ?? []),
          ...(launchers?.multimcRoots ?? []),
        ],
        minecraftDirs,
        probe: deps.probe,
      },
      wanted,
    );
  };
}

/** What running the installer needs. */
export interface NeoForgeInstallerDeps {
  fs: InstallFileSystem;
  /** The download cache folder (absolute). */
  cacheDir: string;
  download: Downloader;
  sha256?: Sha256;
  /** Finds a Java of at least `wanted` (the launchers' own first). */
  findJava(wanted: number): Promise<FindJavaResult>;
  runJava?: RunJava;
  timeoutMs?: number;
}

async function run(
  deps: Pick<NeoForgeInstallerDeps, 'runJava' | 'timeoutMs'>,
  java: string,
  args: readonly string[],
  cwd: string,
): Promise<void> {
  const result = await (deps.runJava ?? nodeRunJava)(
    java,
    args,
    cwd,
    deps.timeoutMs ?? NEOFORGE_INSTALL_TIMEOUT_MS,
  );
  if (result.timedOut) {
    throw new Error('The NeoForge installer did not finish in time. Try again.');
  }
  if (result.code !== 0) {
    const last = result.tail.at(-1);
    throw new Error(
      `The NeoForge installer stopped with an error${last === undefined ? '' : ` ("${last}")`}. Try again.`,
    );
  }
}

/** The Java program of at least `wanted`, or a sentence saying none was found. */
async function javaOf(deps: NeoForgeInstallerDeps, wanted: number): Promise<string> {
  const found = await deps.findJava(wanted);
  if (!found.ok) throw new Error(found.message);
  return found.java.program;
}

/** What {@link installNeoForgeClient} did. */
export interface NeoForgeClientResult {
  /** Whether the installer ran now (`false`: the folder had the profile already). */
  installed: boolean;
  /** The profile to start from the Minecraft Launcher. */
  profile: string;
}

/**
 * NeoForge for the official launcher in `gameDir` (B1400 NQ10): the pinned installer's client
 * install, unless the launcher's profile file has the build's profile already.
 *
 * @throws Error With a sentence for the user (no NeoForge for the version, no profile file yet,
 *   a download or checksum failure, no Java, the installer's failure).
 */
export async function installNeoForgeClient(
  deps: NeoForgeInstallerDeps,
  target: RecipeTargetFacts,
  gameDir: string,
): Promise<NeoForgeClientResult> {
  const file = neoforgeInstallerFile(target);
  const install = neoforgeClientInstall(
    target,
    gameDir,
    neoforgeInstallerPath(deps.cacheDir, file),
  );
  const ready = await neoforgeClientReadiness(deps.fs, install);
  if (!ready.ok) throw new Error(ready.sentence);
  const profiles = async (): Promise<string | null> =>
    findNeoForgeOfficialProfile(
      new TextDecoder().decode(await deps.fs.readFile(install.profileFile)),
      install,
    );
  const result = { profile: install.profile.name };
  if ((await profiles()) !== null) return { ...result, installed: false };
  await cachedNeoForgeInstaller(deps, file);
  await run(deps, await javaOf(deps, target.java), install.args, gameDir);
  if ((await profiles()) === null) {
    throw new Error(
      'The NeoForge installer finished without adding its profile to the Minecraft Launcher. Start the launcher once, then try again.',
    );
  }
  return { ...result, installed: true };
}

/**
 * NeoForge's server files in a local server folder (`--install-server`), once a build: skipped
 * when the folder has the app's marker and the arguments file for the build.
 *
 * @returns Whether the installer ran now.
 */
export async function installNeoForgeServerFiles(
  deps: Omit<NeoForgeInstallerDeps, 'findJava'>,
  installer: NeoForgeInstallerFile,
  version: string,
  serverDir: string,
  java: string,
  windows: boolean,
): Promise<boolean> {
  const { fs } = deps;
  if (await neoforgeServerInstalled(fs, serverDir, version, windows)) return false;
  const path = await cachedNeoForgeInstaller(deps, installer);
  await run(deps, java, neoforgeInstallServerArgs(path, serverDir), serverDir);
  // The marker is the app's, written only once the installer's arguments file is there.
  if (!(await fs.exists(joinInstallPath(serverDir, ...neoforgeArgsFile(version, windows))))) {
    throw new Error('The NeoForge installer finished without installing the server. Try again.');
  }
  await fs.writeFile(
    joinInstallPath(serverDir, neoforgeInstalledMarker(version)),
    new TextEncoder().encode(`${version}\n`),
  );
  return true;
}
