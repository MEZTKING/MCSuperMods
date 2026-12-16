/**
 * Test in Minecraft in the main process (ADR 0026 D5): checks the selected game location,
 * creates the managed Prism instance on request, installs the content jar and Fabric API into
 * its `mods/` folder and starts Prism Launcher or MultiMC on it. File formats, the install
 * record and launcher facts live in `@msm/interop` `fabric/`; this module adds settings, path
 * containment, the download cache folder and the process spawn.
 *
 * NeoForge (ADR 0159 D6, B1414): with `loader` `neoforge` the location must run NeoForge on the
 * target's version (the test instance `MCSuperMods Test NeoForge (<mc>)`, made from its recipe),
 * the NeoForge mod jar goes in alone (no Fabric API), and the official launcher first gets NeoForge
 * from the target's pinned installer, whose profile the user then starts. That half lives in the
 * lazy `neoforge-host.ts`.
 *
 * Writes stay inside the location's game folder (the real game folder inside the real
 * instance folder inside the real instances folder, as for pack installs) and the download
 * cache; files in `mods/` that MSM did not install are never touched.
 *
 * @packageDocumentation
 */

import { spawn } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { dirname, isAbsolute, normalize } from 'node:path';
import type { ModpackMod } from '@msm/core';
import { isModpackKeptPath, isModrinthCdnUrl } from '@msm/core';
import {
  cachedFabricApi,
  contentJarModsFileName,
  createManagedInstance,
  type Downloader,
  defaultPrismDataDirs,
  ensureFabricApi,
  ensureInstance,
  type FabricTestFacts,
  type FindJavaResult,
  fabricReadiness,
  fetchDownloader,
  findLauncherProgram,
  type GameLocation,
  type InstallFileSystem,
  installContentJar,
  installExtraMod,
  isManagedInstance,
  isPathInside,
  joinInstallPath,
  type LauncherProgramEnv,
  launchArguments,
  locationPathKey,
  managedInstanceName,
  type RecipeMod,
  type RecipePack,
  type RecipeTargetFacts,
  readInstalledRecord,
  readInstanceMarker,
  readMmcConfig,
  recipeFor,
  removeUnlistedInstalls,
  type Sha512,
  webCryptoSha512,
} from '@msm/interop';
import { targetById } from '@msm/targets';
import type { ModpackKeptBytes } from '../../shared/modpack-bring-in';
import type {
  FileFilter,
  LaunchableLauncher,
  ModpackTestLoader,
  ModpackTestResult,
  PlayLoader,
  TestInMinecraftChangedCopy,
  TestInMinecraftResult,
  TestInMinecraftStatus,
} from '../../shared/platform';
import { type LocationResolver, toLocationView } from './locations';
import { modpackRecipeTargetFacts, modpackRunAction } from './modpacks';
import type { NeoForgeTest } from './neoforge-host';
import type { RunJava } from './neoforge-installer';
import type { SettingsStore } from './settings';

/**
 * A mod pinned on Modrinth from the download cache (`<cache>/modrinth/<sha512 prefix>/<file>`),
 * downloaded once from Modrinth's CDN and checked against the pinned SHA-512 (ADR 0046 D5): a
 * modpack's extra mod, and the mod an add-on changes (ADR 0151 D11, Play).
 */
export async function cachedModrinthMod(
  deps: { fs: InstallFileSystem; cacheDir: string; download: Downloader; sha512: Sha512 },
  mod: Pick<ModpackMod, 'title' | 'url' | 'fileName' | 'sha512'>,
): Promise<Uint8Array> {
  const { fs } = deps;
  if (!isModrinthCdnUrl(mod.url)) {
    throw new Error(`${mod.title} does not come from Modrinth's download server.`);
  }
  const folder = `${deps.cacheDir}/modrinth/${mod.sha512.slice(0, 16)}`;
  const path = `${folder}/${mod.fileName}`;
  if (await fs.exists(path)) {
    const cached = await fs.readFile(path);
    if ((await deps.sha512(cached)) === mod.sha512) return cached;
  }
  let bytes: Uint8Array;
  try {
    bytes = await deps.download(mod.url);
  } catch (error) {
    throw new Error(`${mod.title} could not be downloaded: ${messageOf(error)}`);
  }
  if ((await deps.sha512(bytes)) !== mod.sha512) {
    throw new Error(`The download of ${mod.title} does not match its pinned checksum.`);
  }
  await fs.mkdirp(folder);
  await fs.writeFile(path, bytes);
  return bytes;
}

/**
 * MSM's record of the kept files it put into a modpack's own instance (ADR 0151 F21, B1351),
 * beside the instance's marker: each game-folder path with the SHA-512 of the bytes written.
 */
export const MODPACK_KEPT_RECORD_FILE = '.msm-kept.json';

/** The kept files a record lists, by path; a missing or unreadable record lists none. */
export async function readModpackKeptRecord(
  fs: InstallFileSystem,
  instanceDir: string,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const path = joinInstallPath(instanceDir, MODPACK_KEPT_RECORD_FILE);
  if (!(await fs.exists(path))) return out;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(await fs.readFile(path)));
    const files = (parsed as { files?: unknown } | null)?.files;
    if (typeof files !== 'object' || files === null || Array.isArray(files)) return out;
    for (const [file, hash] of Object.entries(files)) {
      if (isModpackKeptPath(file) && typeof hash === 'string' && /^[0-9a-f]{128}$/.test(hash)) {
        out.set(file, hash);
      }
    }
  } catch {
    // Unreadable: nothing counts as MSM's, so nothing is removed.
  }
  return out;
}

/**
 * Puts a modpack's kept files (all but the server's) into its own instance's game folder and
 * takes out the ones MSM put there earlier that are no longer in the modpack (ADR 0151 F21,
 * B1351). A file is taken out only when MSM's record lists it and its bytes are still the ones
 * written; a file MSM did not write, or one changed since, is never touched. Returns how many
 * were put in and taken out.
 */
export async function installModpackKeptFiles(
  deps: { fs: InstallFileSystem; sha512: Sha512 },
  instanceDir: string,
  gameDir: string,
  kept: readonly ModpackKeptBytes[],
): Promise<{ installed: number; removed: number }> {
  const { fs } = deps;
  const at = (path: string): string => joinInstallPath(gameDir, ...path.split('/'));
  const wanted = kept.filter((file) => file.side !== 'server' && isModpackKeptPath(file.path));
  const wantedPaths = new Set(wanted.map((file) => file.path));
  const before = await readModpackKeptRecord(fs, instanceDir);
  let removed = 0;
  for (const [path, hash] of before) {
    if (wantedPaths.has(path)) continue;
    const file = at(path);
    if (!(await fs.exists(file))) continue;
    try {
      if ((await deps.sha512(await fs.readFile(file))) !== hash) continue;
    } catch {
      continue;
    }
    await fs.remove(file);
    removed += 1;
  }
  const record: Record<string, string> = {};
  for (const file of wanted) {
    const parts = file.path.split('/');
    await fs.mkdirp(joinInstallPath(gameDir, ...parts.slice(0, -1)));
    await fs.writeFile(at(file.path), file.data);
    record[file.path] = await deps.sha512(file.data);
  }
  // No record is written for a modpack that never had kept files in this instance.
  if (before.size > 0 || wanted.length > 0) {
    const sorted = Object.fromEntries(
      Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    await fs.writeFile(
      joinInstallPath(instanceDir, MODPACK_KEPT_RECORD_FILE),
      new TextEncoder().encode(`${JSON.stringify({ files: sorted, formatVersion: 1 }, null, 2)}\n`),
    );
  }
  return { installed: wanted.length, removed };
}

/** The id an add-on's changed copy of its mod is recorded with (ADR 0151 R2, B1258, B1349). */
export const ADD_ON_CHANGED_ID = 'add-on-changed';

/**
 * Why an add-on's changed copy cannot go into `mods/` (ADR 0151 R2 decision 4, B1349): the mod's
 * own file is there and MSM did not put it in, so the game would load both.
 */
export function changedCopyBesideOriginalMessage(fileName: string): string {
  return `The mods folder holds ${fileName}, the mod your add-on changes, so the changed copy cannot go in beside it. Take ${fileName} out of the mods folder, or use Put it in my game… on the add-on's page, then press Test in Minecraft again.`;
}

/** The main-process Test in Minecraft service; mirrors `PlatformAdapter['testInMinecraft']`. */
export interface TestInMinecraftService {
  status(targetId: string, loader?: PlayLoader): Promise<TestInMinecraftStatus>;
  createInstance(targetId: string, loader?: PlayLoader): Promise<TestInMinecraftStatus>;
  run(
    targetId: string,
    modId: string,
    data: Uint8Array,
    changed?: TestInMinecraftChangedCopy,
    loader?: PlayLoader,
  ): Promise<TestInMinecraftResult>;
  runModpack(
    targetId: string,
    jars: readonly { modId: string; data: Uint8Array }[],
    mods: readonly ModpackMod[],
    name?: string,
    kept?: readonly ModpackKeptBytes[],
    /** A NeoForge modpack's loader (ADR 0159 D6); absent: Fabric. */
    loader?: ModpackTestLoader,
  ): Promise<ModpackTestResult>;
  pickLauncherProgram(launcher: LaunchableLauncher): Promise<string | null>;
}

/** What the service needs from its host. */
export interface TestInMinecraftDeps {
  fs: InstallFileSystem;
  env: LauncherProgramEnv;
  locations: LocationResolver;
  settings: Pick<SettingsStore, 'get' | 'set' | 'launcherPrograms' | 'setLauncherProgram'>;
  /** The download cache folder (absolute), in the app's user-data folder. */
  cacheDir: string;
  /** Defaults to `fetch` over HTTPS. */
  download?: Downloader;
  /** Defaults to Web Crypto. */
  sha512?: Sha512;
  /** The Fabric facts of a target. Defaults to the built-in targets' `Target.fabric`. */
  facts?(targetId: string): FabricTestFacts;
  /** Starts the launcher program detached; rejects when it cannot be started. */
  spawnLauncher?(program: string, args: readonly string[]): Promise<void>;
  /** Shows an open dialog for one program; returns its absolute path, or `null`. */
  pickProgram(opts: { title: string; filters?: FileFilter[] | undefined }): Promise<string | null>;
  /** Resolves symlinks in an existing absolute path. Defaults to `fs.realpath`. */
  realpath?(absPath: string): Promise<string>;
  /** The launcher folders' queue shared with the instances service (B765). */
  queue?: FolderQueue;
  /** Waits (Prism is given a moment to list a new instance before `--launch`, B767). */
  sleep?(ms: number): Promise<void>;
  /**
   * A target's recipe facts with its NeoForge facts (ADR 0159 D6). Defaults to the built-in
   * targets' (`Target.loadNeoForgeFacts`, through `neoforge-host.ts`).
   */
  neoforgeFacts?(targetId: string): Promise<RecipeTargetFacts>;
  /** Finds Java for NeoForge's installer (the official launcher's route). */
  findJava?(wanted: number): Promise<FindJavaResult>;
  /** Runs NeoForge's installer (tests). */
  runJava?: RunJava;
}

/**
 * Runs `step` after every earlier step under the same key (a launcher data folder): main's
 * instances service makes one (`createFolderQueue`) and hands it to Play and Test in Minecraft
 * too, so making the test instance and `instances.ensure` never stage in one Prism folder at
 * once (B763, B765).
 */
export type FolderQueue = <T>(key: string, step: () => Promise<T>) => Promise<T>;

/**
 * How long a modpack's new instance is given before Prism is asked to `--launch` it: a running
 * Prism lists a new instance folder a moment after it appears (B760, as `instances.ts`).
 */
export const MODPACK_LAUNCH_WAIT_MS = 1_000;

/**
 * Why a modpack test refuses the shared test instance when it cannot have its own (B767: the
 * test instance is Play's and Test in Minecraft's, and a modpack test no longer clears it).
 */
export const MODPACK_NOT_IN_TEST_INSTANCE =
  "A modpack is tested in its own instance, never in MCSuperMods Test, so Play's mods stay as they are. Install Prism Launcher and start it once, or choose one of your own Fabric instances in Settings.";

/**
 * Why a NeoForge modpack cannot be tested without Prism Launcher (ADR 0159 D6, B1414): it runs
 * only in its own instance, which MCSuperMods makes in Prism.
 */
export const MODPACK_NEOFORGE_NEEDS_PRISM =
  'A NeoForge modpack is tested in its own instance in Prism Launcher. Install Prism Launcher and start it once, then try again.';

/** The recipe facts of a target from its Fabric facts (the channel and Java from the built-in target when known). */
export function modpackRecipeFacts(targetId: string, facts: FabricTestFacts): RecipeTargetFacts {
  const target = targetById(targetId)?.target;
  return {
    mcVersion: facts.mcVersion,
    channel: target?.channel ?? 'release',
    java: target?.java ?? 0,
    fabric: { ...target?.fabric, loader: facts.loader, api: facts.api },
  } as RecipeTargetFacts;
}

/** Runs the step at once: the default without a shared queue. */
export const NO_QUEUE: FolderQueue = (_key, step) => step();

/** The launchers' display names, for messages. */
export const LAUNCHER_NAMES: Record<LaunchableLauncher, string> = {
  prism: 'Prism Launcher',
  multimc: 'MultiMC',
};

/** The Fabric facts of a built-in target. */
export function builtInFabricFacts(targetId: string): FabricTestFacts {
  const target = targetById(targetId)?.target;
  if (target === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
  if (target.fabric === undefined) {
    throw new Error(`Minecraft ${target.mcVersion} has no Fabric versions in MSM yet.`);
  }
  return { mcVersion: target.mcVersion, loader: target.fabric.loader, api: target.fabric.api };
}

/** Starts `program` detached with its output ignored, so it outlives the app. */
export function spawnDetached(program: string, args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, [...args], {
      cwd: dirname(program),
      detached: true,
      stdio: 'ignore',
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/** An error's message, or the value as text. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The real path of `path`, or `null` when it does not exist. */
export async function realOrNull(
  resolveReal: (absPath: string) => Promise<string>,
  path: string,
): Promise<string | null> {
  try {
    return await resolveReal(normalize(path));
  } catch {
    return null;
  }
}

/**
 * The first existing Prism data folder: the detected ones, then those added in Settings.
 * Shared with Play (`play.ts`).
 */
export async function findPrismRoot(
  fs: InstallFileSystem,
  env: LauncherProgramEnv,
  settings: Pick<SettingsStore, 'get'>,
): Promise<string | null> {
  const current = await settings.get();
  const manual = current.launchers?.prismDataDirs ?? [];
  for (const root of [...defaultPrismDataDirs(env), ...manual]) {
    if (await fs.exists(root)) return root;
  }
  return null;
}

/**
 * Checks that `location`'s real game folder sits inside its real instance folder, which sits
 * inside the real instances folder (as for pack installs), then creates `folder` when missing
 * and checks that it resolves inside the game folder (or, with `allowGameDir`, is the game
 * folder itself). Returns `folder` normalised. `what` names the folder in the error ("The
 * mods folder"). Shared with Play (`play.ts`).
 */
export async function checkedFolderInGame(
  deps: { fs: InstallFileSystem; realpath: (absPath: string) => Promise<string> },
  location: GameLocation,
  folder: string,
  what = 'The mods folder',
  allowGameDir = false,
): Promise<string> {
  const realGame = await realOrNull(deps.realpath, location.gameDir);
  if (realGame === null) throw new Error('The game folder of this location does not exist.');
  if (location.instanceDir !== null) {
    const instanceDir = normalize(location.instanceDir);
    const [realInstance, realInstances] = await Promise.all([
      realOrNull(deps.realpath, instanceDir),
      realOrNull(deps.realpath, dirname(instanceDir)),
    ]);
    if (
      realInstance === null ||
      realInstances === null ||
      !isPathInside(realInstances, realInstance) ||
      !(
        locationPathKey(realInstance) === locationPathKey(realGame) ||
        isPathInside(realInstance, realGame)
      )
    ) {
      throw new Error(
        `The game folder of ${JSON.stringify(location.displayName)} is outside its instance folder.`,
      );
    }
  }
  const target = normalize(folder);
  await deps.fs.mkdirp(target);
  const realTarget = await realOrNull(deps.realpath, target);
  const isGameDir =
    allowGameDir &&
    realTarget !== null &&
    locationPathKey(realTarget) === locationPathKey(realGame);
  if (realTarget === null || !(isGameDir || isPathInside(realGame, realTarget))) {
    throw new Error(`${what} is outside the game folder.`);
  }
  return target;
}

/** Creates the service. */
export function createTestInMinecraftService(deps: TestInMinecraftDeps): TestInMinecraftService {
  const { fs } = deps;
  const factsFor = deps.facts ?? builtInFabricFacts;
  const sha512 = deps.sha512 ?? webCryptoSha512;
  const download = deps.download ?? fetchDownloader;
  const spawnLauncher = deps.spawnLauncher ?? spawnDetached;
  const resolveReal = deps.realpath ?? ((path: string) => realpath(path));
  const queue = deps.queue ?? NO_QUEUE;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  /** The first existing Prism data folder: detected ones, then those added in Settings. */
  const prismRoot = (): Promise<string | null> => findPrismRoot(fs, deps.env, deps.settings);

  /** The target's recipe facts with its NeoForge facts (ADR 0159 D6). */
  const neoforgeFactsFor =
    deps.neoforgeFacts ??
    (async (targetId: string) =>
      (await import('./neoforge-host')).builtInNeoForgeRecipeFacts(targetId));

  const launcherProgram = async (location: GameLocation): Promise<string | null> => {
    const launcher = location.ref.launcher;
    if (launcher !== 'prism' && launcher !== 'multimc') return null;
    const programs = await deps.settings.launcherPrograms();
    return findLauncherProgram(fs, launcher, location.ref.root, deps.env, programs[launcher]);
  };

  const computeStatus = async (
    targetId: string,
  ): Promise<{ status: TestInMinecraftStatus; selected: GameLocation | null }> => {
    const facts = factsFor(targetId);
    const { selected } = await deps.locations.selected();
    const readiness = fabricReadiness(selected, facts);
    const status: TestInMinecraftStatus = {
      mcVersion: facts.mcVersion,
      loader: facts.loader,
      api: facts.api,
      location: selected === null ? null : toLocationView(selected, facts.mcVersion),
      mode: readiness.mode,
      reason:
        readiness.mode === 'blocked'
          ? readiness.reason
          : readiness.mode === 'install-only'
            ? readiness.note
            : null,
      launcherProgram:
        readiness.mode === 'launch' && selected !== null ? await launcherProgram(selected) : null,
      managedInstanceName: managedInstanceName(facts.mcVersion),
      managedInstanceSelected: selected !== null && (await isManagedInstance(fs, selected)),
      canCreateInstance: (await prismRoot()) !== null,
    };
    return { status, selected };
  };

  /**
   * The real game folder after the containment checks of pack installs, then the mods folder
   * (created when missing) checked to resolve inside it.
   */
  const checkedModsDir = (location: GameLocation, modsDir: string): Promise<string> =>
    checkedFolderInGame({ fs, realpath: resolveReal }, location, modsDir);

  /** Starts the launcher when the location allows it; otherwise says how to start the game. */
  const launch = async (
    readiness: ReturnType<typeof fabricReadiness>,
    status: TestInMinecraftStatus,
    selected: GameLocation,
  ): Promise<{ launched: boolean; note: string | null }> => {
    if (readiness.mode === 'install-only') return { launched: false, note: readiness.note };
    const launcher = selected.ref.launcher === 'multimc' ? 'multimc' : 'prism';
    const program = status.launcherProgram;
    if (program === null) {
      return {
        launched: false,
        note: `${LAUNCHER_NAMES[launcher]} was not found, so it was not started. Start "${selected.displayName}" from it, or choose its program in the Test in Minecraft dialog.`,
      };
    }
    try {
      await spawnLauncher(program, launchArguments(selected.ref, deps.env));
      return { launched: true, note: null };
    } catch (error) {
      return {
        launched: false,
        note: `${LAUNCHER_NAMES[launcher]} could not be started (${messageOf(error)}). Start "${selected.displayName}" from it.`,
      };
    }
  };

  /** A modpack's extra mod from the download cache ({@link cachedModrinthMod}). */
  const cachedModrinthFile = (mod: ModpackMod): Promise<Uint8Array> =>
    cachedModrinthMod({ fs, cacheDir: deps.cacheDir, download, sha512 }, mod);

  /**
   * A modpack's own instance (ADR 0133 D2, B767): `MCSuperMods Pack <name> (<mc>)` in the Prism
   * folder `root`, made or brought up to date by `ensureInstance` (inside MSM's marked folder
   * only, D5) with the modpack's jars, its Modrinth mods (cached, checked) and Fabric API, then
   * started. The shared test instance is not touched. A NeoForge modpack's instance runs NeoForge
   * (its own build when it came with one) and gets no Fabric API (ADR 0159 D6, B1414).
   */
  const runModpackInstance = async (
    root: string,
    targetId: string,
    facts: FabricTestFacts,
    name: string,
    jars: readonly { modId: string; data: Uint8Array }[],
    mods: readonly ModpackMod[],
    kept: readonly ModpackKeptBytes[],
    loader?: ModpackTestLoader,
  ): Promise<ModpackTestResult> => {
    // A NeoForge modpack runs NeoForge, its own build when it came with one (B1415's helpers).
    const modpack = {
      name,
      mods: [...mods],
      ...(loader === undefined ? {} : { loader: loader.loader }),
      ...(loader?.neoforge === undefined ? {} : { neoforge: loader.neoforge }),
    };
    const recipe = recipeFor(
      modpackRunAction(
        modpack,
        jars.map((jar) => jar.modId),
      ),
      // A modpack is no project: its first mod stands in for the namespace the recipe checks.
      { namespace: jars[0]?.modId ?? 'modpack', modId: null, playsWithoutMods: false },
      loader === undefined
        ? modpackRecipeFacts(targetId, facts)
        : modpackRecipeTargetFacts(await neoforgeFactsFor(targetId), modpack),
    );
    // Every extra mod is fetched (or read from the cache) before anything is written.
    const extras = new Map<string, Uint8Array>();
    for (const mod of mods) extras.set(mod.fileName, await cachedModrinthFile(mod));
    const bytesOf = async (item: RecipeMod | RecipePack): Promise<Uint8Array> => {
      if ('role' in item) {
        if (item.role === 'content') {
          const jar = jars.find((candidate) => candidate.modId === item.modId);
          if (jar !== undefined) return jar.data;
        } else if (item.role === 'fabric-api') {
          return (
            await cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, item.version)
          ).bytes;
        } else {
          const bytes = extras.get(item.fileName);
          if (bytes !== undefined) return bytes;
        }
      }
      throw new Error(`${'fileName' in item ? item.fileName : 'A file'} was not sent.`);
    };
    const ensured = await queue(locationPathKey(root), () =>
      ensureInstanceFor(root, recipe, bytesOf),
    );
    const instanceName = ensured.folder;
    const modsDir = joinInstallPath(ensured.gameDir, 'mods');
    // ADR 0151 R3 (B1343): a brought-in modpack's kept files, all but the server's, at their
    // paths; those MSM put in earlier and no longer in the modpack come out (F21, B1351).
    const { installed: keptInstalled } = await installModpackKeptFiles(
      { fs, sha512 },
      ensured.instanceDir,
      ensured.gameDir,
      kept,
    );
    const apiFile = recipe.mods.find((mod) => mod.role === 'fabric-api')?.fileName ?? '';
    const result: ModpackTestResult = {
      modsDir: normalize(modsDir),
      installed: ensured.mods.files.filter((file) => file !== apiFile),
      removed: ensured.mods.removed,
      fabricApi: apiFile === '' || ensured.apiWasThere ? 'present' : 'installed',
      fabricApiFile: apiFile,
      launched: false,
      note: null,
      instanceName,
      ...(kept.length === 0 ? {} : { kept: { installed: keptInstalled, notInstalled: 0 } }),
    };
    const programs = await deps.settings.launcherPrograms();
    const program = await findLauncherProgram(fs, 'prism', root, deps.env, programs.prism);
    if (program === null) {
      return {
        ...result,
        note: `Prism Launcher was not found, so it was not started. Start "${instanceName}" from it.`,
      };
    }
    if (ensured.created) await sleep(MODPACK_LAUNCH_WAIT_MS);
    try {
      await spawnLauncher(
        program,
        launchArguments({ launcher: 'prism', root, instance: instanceName }, deps.env),
      );
      return { ...result, launched: true };
    } catch (error) {
      return {
        ...result,
        note: `Prism Launcher could not be started (${messageOf(error)}). Start "${instanceName}" from it.`,
      };
    }
  };

  /** `ensureInstance`, noting whether Fabric API was in the instance's `mods/` before. */
  const ensureInstanceFor = async (
    root: string,
    recipe: ReturnType<typeof recipeFor>,
    bytesOf: (item: RecipeMod | RecipePack) => Promise<Uint8Array>,
  ) => {
    let apiWasThere = true;
    const ensured = await ensureInstance(
      {
        fs,
        sha512,
        bytesOf: async (item) => {
          if ('role' in item && item.role === 'fabric-api') apiWasThere = false;
          return bytesOf(item);
        },
      },
      root,
      recipe,
    );
    return { ...ensured, apiWasThere };
  };

  /**
   * Test in Minecraft on NeoForge (ADR 0159 D6), from NeoForge's lazy chunk
   * (`neoforge-host.ts`), loaded on first use.
   */
  let neoforgeTest: Promise<NeoForgeTest> | null = null;
  const neoforge = (): Promise<NeoForgeTest> => {
    neoforgeTest ??= import('./neoforge-host').then((host) =>
      host.neoforgeTestInMinecraft({
        deps,
        fs,
        download,
        sha512,
        queue,
        facts: neoforgeFactsFor,
        prismRoot,
        launcherProgram,
        checkedModsDir,
        launch,
        toLocationView,
        changedCopyBesideOriginal: changedCopyBesideOriginalMessage,
        addOnChangedId: ADD_ON_CHANGED_ID,
      }),
    );
    return neoforgeTest;
  };

  return {
    async status(targetId, loader) {
      if (loader === 'neoforge') return (await neoforge()).status(targetId);
      return (await computeStatus(targetId)).status;
    },

    async createInstance(targetId, loader) {
      if (loader === 'neoforge') return (await neoforge()).createInstance(targetId);
      const facts = factsFor(targetId);
      const root = await prismRoot();
      if (root === null) {
        throw new Error(
          'No Prism Launcher data folder was found. Install Prism Launcher and start it once, or add its folder in Settings.',
        );
      }
      const [instancesDir] = (await readMmcConfig(fs, root)).instanceDirs;
      if (instancesDir === undefined) throw new Error('Prism Launcher has no instances folder.');
      // In the launcher folder's queue: never at the same time as `instances.ensure` (B765).
      const created = await queue(locationPathKey(root), async () => {
        await fs.mkdirp(instancesDir);
        return createManagedInstance(fs, instancesDir, facts);
      });
      await deps.settings.set({
        installTarget: { launcher: 'prism', root: normalize(root), instance: created.folder },
      });
      return (await computeStatus(targetId)).status;
    },

    async run(targetId, modId, data, changed, loader) {
      if (loader === 'neoforge') return (await neoforge()).run(targetId, modId, data, changed);
      const facts = factsFor(targetId);
      const { status, selected } = await computeStatus(targetId);
      const readiness = fabricReadiness(selected, facts);
      if (readiness.mode === 'blocked' || selected === null) {
        throw new Error(status.reason ?? 'No game location is selected.');
      }
      const modsDir = await checkedModsDir(selected, readiness.modsDir);
      const installDeps = { fs, sha512 };
      // An add-on's changed copy goes in place of the mod, alone (ADR 0151 R2 decision 4, B1349):
      // a copy of the mod MSM did not install stops it before anything is written; one MSM
      // installed (Play's) is taken out below as every unlisted install is.
      if (
        changed !== undefined &&
        (await fs.exists(joinInstallPath(modsDir, changed.replaces))) &&
        (await readInstalledRecord(fs, modsDir)).files[changed.replaces] === undefined
      ) {
        throw new Error(changedCopyBesideOriginalMessage(changed.replaces));
      }
      const api = await ensureFabricApi(installDeps, modsDir, facts.api, () =>
        cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, facts.api),
      );
      const jar = await installContentJar(installDeps, modsDir, modId, data);
      // Only this project runs: jars MSM installed for other projects or modpacks go.
      const keep = new Set([contentJarModsFileName(modId)]);
      if (changed !== undefined) {
        await installExtraMod(
          installDeps,
          modsDir,
          changed.fileName,
          ADD_ON_CHANGED_ID,
          changed.data,
        );
        keep.add(changed.fileName);
      }
      const removed = await removeUnlistedInstalls(installDeps, modsDir, keep);
      const result: TestInMinecraftResult = {
        jarPath: normalize(jar.path),
        replaced: jar.replaced,
        removed,
        fabricApi: api.state,
        fabricApiFile: api.file,
        launched: false,
        note: null,
      };
      return { ...result, ...(await launch(readiness, status, selected)) };
    },

    async runModpack(targetId, jars, mods, name, kept = [], loader) {
      const facts = factsFor(targetId);
      // B767: a named modpack gets its own Prism instance, `MCSuperMods Pack <name> (<mc>)`.
      if (name !== undefined) {
        const root = await prismRoot();
        if (root !== null) {
          return runModpackInstance(root, targetId, facts, name, jars, mods, kept, loader);
        }
      }
      // A NeoForge modpack runs only in its own instance (ADR 0159 D6).
      if (loader !== undefined) throw new Error(MODPACK_NEOFORGE_NEEDS_PRISM);
      const { status, selected } = await computeStatus(targetId);
      const readiness = fabricReadiness(selected, facts);
      if (readiness.mode === 'blocked' || selected === null) {
        throw new Error(status.reason ?? 'No game location is selected.');
      }
      // The shared test instance is never cleared for a modpack (B767).
      if (selected.instanceDir !== null) {
        const marker = await readInstanceMarker(fs, selected.instanceDir);
        if (marker !== 'absent' && marker !== 'unreadable' && marker.role === 'test') {
          throw new Error(MODPACK_NOT_IN_TEST_INSTANCE);
        }
      }
      const modsDir = await checkedModsDir(selected, readiness.modsDir);
      const installDeps = { fs, sha512 };
      // Every extra mod is fetched (or read from the cache) before anything is written.
      const extras: { mod: ModpackMod; bytes: Uint8Array }[] = [];
      for (const mod of mods) extras.push({ mod, bytes: await cachedModrinthFile(mod) });
      const api = await ensureFabricApi(installDeps, modsDir, facts.api, () =>
        cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, facts.api),
      );
      const installed: string[] = [];
      for (const jar of jars) {
        await installContentJar(installDeps, modsDir, jar.modId, jar.data);
        installed.push(contentJarModsFileName(jar.modId));
      }
      for (const { mod, bytes } of extras) {
        await installExtraMod(installDeps, modsDir, mod.fileName, mod.projectId, bytes);
        installed.push(mod.fileName);
      }
      const removed = await removeUnlistedInstalls(installDeps, modsDir, new Set(installed));
      const result: ModpackTestResult = {
        modsDir: normalize(modsDir),
        installed: [...installed].sort(),
        removed,
        fabricApi: api.state,
        fabricApiFile: api.file,
        launched: false,
        note: null,
        // Kept files go only into the modpack's own instance, never another game folder (B1343).
        ...(kept.length === 0
          ? {}
          : {
              kept: {
                installed: 0,
                notInstalled: kept.filter((file) => file.side !== 'server').length,
              },
            }),
      };
      return { ...result, ...(await launch(readiness, status, selected)) };
    },

    async pickLauncherProgram(launcher) {
      const path = await deps.pickProgram({
        title: `Choose the ${LAUNCHER_NAMES[launcher]} program`,
        filters:
          deps.env.platform === 'win32' ? [{ name: 'Programs', extensions: ['exe'] }] : undefined,
      });
      if (path === null) return null;
      if (!isAbsolute(path)) throw new Error('The launcher program must be an absolute path.');
      await deps.settings.setLauncherProgram(launcher, path);
      return normalize(path);
    },
  };
}
