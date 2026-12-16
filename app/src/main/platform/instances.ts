/**
 * Instances for anything in the main process (ADR 0133, B763): `plan` works out the run recipe
 * of an action with `recipeFor` in `@msm/interop`, its offer card sentences, what MSM already
 * made for it and whether the card shows (D3); `ensure` makes or updates the managed Prism
 * instance with `ensureInstance`; `list`, `remove` (into the recycle bin) and `showInFolder`
 * serve Settings' "Instances MSM made"; `launch` starts the launcher on an instance, joining a
 * server (`--server`) or opening a copied world (`--world`, B760 N3).
 *
 * Launchers (D4, B768): Prism Launcher first (found by itself or added in Settings); without
 * one, the first MultiMC or PolyMC folder added in Settings that the launcher has started in
 * (it holds `multimc.cfg` or `polymc.cfg`), by the same writer. PolyMC has no `--world`, so the
 * launch note says to choose the copied world from Singleplayer; MultiMC and PolyMC bring no
 * Java, which the card says. CurseForge gets no written instance (B760 N6): `curseForgeProfile`
 * makes the profile `.zip` its app imports and saves it where the user chooses, never inside a
 * launcher's folders.
 *
 * Safety (D5): every write goes through `ensureInstance` (inside a folder that holds MSM's
 * marker for the recipe, or a new one built in staging and moved into place with one rename)
 * or the download cache; removal takes only a folder `list` found with MSM's marker, checked
 * again just before. `ensureInstance` and removal run one at a time per launcher folder (B761:
 * a second run's stale-staging clean-up could remove the first run's staging folder).
 *
 * Play without mods and Open this map (D6, B766): `playPlain` and `openMap` copy a world by the
 * map export's plan (`plain-play.ts`), make or update the Plain instance on that copy with
 * `ensureInstance` and start Prism on it with `--world`. A game that needs its mod is refused
 * in words (`needs-mod`); a map that needs its mod opens in its own instance,
 * `MCSuperMods Map <name> (<mc>)`, with the content jar, Fabric API and the copied world (B767).
 *
 * Every answer is `{ ok: false, code, message }` on failure, never a throw, as Play's.
 *
 * @packageDocumentation
 */

import { basename, dirname, join, normalize } from 'node:path';
import {
  buildCurseForgeProfile,
  cachedFabricApi,
  curseForgeManifest,
  curseForgeProfileFileName,
  type Downloader,
  defaultCurseForgeRoots,
  defaultPrismDataDirs,
  describeRecipe,
  devPaths,
  ensureInstance,
  FabricTestError,
  fetchDownloader,
  findLauncherProgram,
  flavourSentences,
  gameWorldFolder,
  type InstallFileSystem,
  InstanceError,
  isAbsoluteInstallPath,
  isPathInside,
  joinInstallPath,
  type LauncherProgramEnv,
  launchArguments,
  listManaged,
  listServers,
  locationPathKey,
  MMC_FLAVOURS,
  mmcFlavourOf,
  neoforgeLauncherRefusal,
  placeInstance,
  placeServer,
  type RecipeLauncher,
  type RecipeMod,
  type RecipePack,
  type RecipeTargetFacts,
  type RunAction,
  type RunRecipe,
  readInstanceMarker,
  readMmcConfig,
  readServerMarker,
  recipeFor,
  ServerError,
  type Sha512,
  serversFolder,
  webCryptoSha512,
} from '@msm/interop';
import { targetById } from '@msm/targets';
import type {
  InstanceCurseForgeRequest,
  InstanceDoneResult,
  InstanceEnsureRequest,
  InstanceEnsureResult,
  InstanceFailure,
  InstanceFailureCode,
  InstanceFileResult,
  InstanceJar,
  InstanceLaunchResult,
  InstanceOpenMapRequest,
  InstancePlainRequest,
  InstancePlanRequest,
  InstancePlanResult,
  InstanceRecipeView,
  InstancesPlatform,
  ManagedKind,
  ManagedThing,
} from '../../shared/platform';
import { MANAGED_MAP_SOURCE } from './map-export';
import {
  NEEDS_MOD_MESSAGE,
  NO_GAME_WORLD_MESSAGE,
  type PlainWorlds,
  type PreparedWorld,
  plainWorldFolder,
} from './plain-play';
import type { SettingsStore } from './settings';
import { messageOf, spawnDetached } from './test-in-minecraft';

/** How long after making an instance Prism is given before `--launch` (B760, B763 notes). */
export const LAUNCH_AFTER_CREATE_MS = 1_000;

/** The main-process instances service; mirrors `PlatformAdapter['instances']`. */
export type InstancesService = InstancesPlatform;

/** What the service needs from its host. */
export interface InstancesDeps {
  fs: InstallFileSystem;
  env: LauncherProgramEnv;
  settings: Pick<
    SettingsStore,
    'get' | 'launcherPrograms' | 'instanceSettings' | 'rememberInstanceKind'
  >;
  /** The MSM home (the servers folder is `<msmHome>/servers`). */
  msmHome: string;
  /** The download cache folder (absolute), shared with Play. */
  cacheDir: string;
  download?: Downloader;
  sha512?: Sha512;
  /** The recipe facts of a target. Defaults to the built-in targets'. */
  targetFacts?(targetId: string): RecipeTargetFacts;
  /** Starts the launcher detached; rejects when it cannot be started. */
  spawnLauncher?(program: string, args: readonly string[]): Promise<void>;
  /** Moves a folder to the recycle bin (Electron's `shell.trashItem`). */
  trashItem?(path: string): Promise<void>;
  /** Shows a folder in the file manager (Electron's `shell.showItemInFolder`). */
  showItemInFolder?(path: string): void;
  /** Whether the local server in `serverDir` runs now. */
  serverRunning?(serverDir: string): boolean;
  /** Milliseconds since the epoch. */
  now?(): number;
  sleep?(ms: number): Promise<void>;
  /** The launcher folders' queue, shared with Play and Test in Minecraft (B765); a new one by default. */
  queue?: <T>(key: string, step: () => Promise<T>) => Promise<T>;
  /** The worlds Play without mods and Open this map copy (B766); without it both fail plainly. */
  plainWorlds?: PlainWorlds;
  /** Shows a save dialog; the chosen absolute path, or `null` when cancelled (B768). */
  saveFilePath?(opts: {
    title: string;
    defaultName: string;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<string | null>;
  /** Writes a whole file in one step (the platform's atomic write); defaults to `fs.writeFile`. */
  writeFileAtomic?(path: string, data: Uint8Array): Promise<void>;
}

/** The recipe facts of a built-in target. */
export function builtInRecipeFacts(targetId: string): RecipeTargetFacts {
  const target = targetById(targetId)?.target;
  if (target === undefined) {
    throw new InstanceError('recipe.bad-input', `Unknown target ${JSON.stringify(targetId)}.`);
  }
  return {
    mcVersion: target.mcVersion,
    channel: target.channel,
    java: target.java,
    ...(target.fabric === undefined ? {} : { fabric: target.fabric }),
  };
}

/** A failure in plain words. */
export function failure(code: InstanceFailureCode, message: string): InstanceFailure {
  return { ok: false, code, message };
}

const INSTANCE_CODES: Readonly<Record<InstanceError['code'], InstanceFailureCode>> = {
  'recipe.bad-input': 'bad-input',
  'recipe.needs-mod': 'needs-mod',
  'recipe.no-fabric': 'no-fabric',
  // NeoForge (ADR 0159 D6): no build for the version yet, or a launcher whose metadata lacks
  // the pinned build (its words name Prism Launcher).
  'recipe.no-neoforge': 'not-yet',
  'instance.launcher-lacks-loader': 'no-launcher',
  'instance.server-recipe': 'bad-input',
  'instance.loader-not-supported': 'not-yet',
  'instance.no-launcher': 'no-launcher',
  'instance.no-free-name': 'no-free-name',
  'instance.outside-root': 'not-managed',
  'instance.foreign-file': 'not-managed',
  'instance.foreign-world': 'not-managed',
  'instance.cannot-stage': 'failed',
  'instance.taken': 'busy',
};

const SERVER_CODES: Readonly<Record<ServerError['code'], InstanceFailureCode>> = {
  'server.bad-recipe': 'bad-input',
  'server.loader-not-supported': 'not-yet',
  'server.no-paper': 'no-paper',
  'server.no-plugin': 'not-for-paper',
  'server.checksum-mismatch': 'download-failed',
  'server.no-folder': 'failed',
  'server.no-free-name': 'no-free-name',
  'server.outside-root': 'not-managed',
  'server.foreign-file': 'not-managed',
  'server.foreign-world': 'not-managed',
  'server.not-ours': 'not-managed',
  'server.launcher-changed': 'launcher-changed',
  'server.download-failed': 'download-failed',
  'server.eula-not-accepted': 'eula-needed',
  'server.eula-needed': 'eula-needed',
  'server.no-java': 'no-java',
  'server.java-too-old': 'no-java',
  'server.cannot-stage': 'failed',
};

/** Any error as a failure: interop's coded errors keep their meaning, the rest is `failed`. */
export function failureOf(error: unknown): InstanceFailure {
  if (error instanceof InstanceError) {
    return failure(INSTANCE_CODES[error.code] ?? 'failed', error.message);
  }
  if (error instanceof ServerError) {
    return failure(SERVER_CODES[error.code] ?? 'failed', error.message);
  }
  if (error instanceof FabricTestError) {
    const code: InstanceFailureCode =
      error.code === 'fabric.foreign-file' || error.code === 'fabric.instance-not-managed'
        ? 'not-managed'
        : error.code === 'fabric.download-failed' || error.code === 'fabric.checksum-mismatch'
          ? 'download-failed'
          : 'bad-input';
    return failure(code, error.message);
  }
  return failure('failed', messageOf(error));
}

/** The run action of a request, or `not-yet` for what a later brief brings. */
function runActionOf(request: InstancePlanRequest): RunAction | InstanceFailure {
  const action = request.action;
  switch (action.kind) {
    case 'test':
    case 'game': {
      // ADR 0159 D6 (B1414): the test instance on NeoForge.
      const loader = action.loader === undefined ? {} : { loader: action.loader };
      return action.join === undefined
        ? { kind: action.kind, ...loader }
        : {
            kind: action.kind,
            join: { host: action.join.host, port: action.join.port },
            ...loader,
          };
    }
    case 'plain':
      // B789: the Plain instance joins a local Paper server.
      return action.join === undefined
        ? { kind: 'plain' }
        : { kind: 'plain', join: { host: action.join.host, port: action.join.port } };
    case 'modpack':
      return { kind: 'modpack', name: action.name, modIds: [...action.modIds] };
    case 'map': {
      // The world is named for the card (`It opens a copy of the world …`); `ensure` makes the
      // instance without it, and `openMap` copies it in (B767).
      const folder = plainWorldFolder(action.name);
      return { kind: 'map', name: action.name, world: { folder, source: folder } };
    }
    case 'server':
      return { kind: 'server' };
  }
}

/** The card's sentences with a launcher's own ones before the closing "not touched" line. */
function withFlavour(sentences: readonly string[], extra: readonly string[]): string[] {
  if (extra.length === 0) return [...sentences];
  const at = sentences.indexOf('Your other instances are not touched.');
  if (at === -1) return [...sentences, ...extra];
  return [...sentences.slice(0, at), ...extra, ...sentences.slice(at)];
}

/** The kind a recipe makes. */
export function kindOf(recipe: RunRecipe): ManagedKind {
  return recipe.place.kind === 'server' ? 'server' : recipe.place.role;
}

/** A recipe without paths, for the renderer. */
export function recipeView(recipe: RunRecipe): InstanceRecipeView {
  return {
    purpose: recipe.purpose,
    owner: recipe.owner,
    mcVersion: recipe.mcVersion,
    channel: recipe.channel,
    java: recipe.java,
    loader: { kind: recipe.loader.kind, version: recipe.loader.version },
    place: { kind: recipe.place.kind, name: recipe.place.name },
    mods: recipe.mods.map((mod) => ({ role: mod.role, fileName: mod.fileName })),
    resourcePacks: recipe.resourcePacks.map((pack) => pack.fileName),
    world:
      recipe.world === null
        ? null
        : { folder: recipe.world.folder, copied: recipe.world.source !== null },
    join: recipe.join === null ? null : { host: recipe.join.host, port: recipe.join.port },
  };
}

const NO_PRISM_MESSAGE =
  'Prism Launcher was not found. Install it and start it once, then try again.';

/** A launcher data folder MSM makes instances in (D4, B768). */
interface LauncherRoot {
  root: string;
  launcher: RecipeLauncher;
}

const CURSEFORGE_IN_LAUNCHER_MESSAGE =
  "MCSuperMods does not save into a launcher's folders. Save the profile somewhere else, such as Downloads, then import it in the CurseForge app.";

/** The ids `list` gives: the kind of folder and its path. */
export function instanceId(instanceDir: string): string {
  return `instance:${normalize(instanceDir)}`;
}

export function serverId(serverDir: string): string {
  return `server:${normalize(serverDir)}`;
}

/** One found thing with what the service needs besides the view. */
interface FoundThing {
  view: ManagedThing;
  /** The folder whose queue removal waits in (the launcher root or the servers folder). */
  queueKey: string;
  check(): Promise<boolean>;
}

/**
 * Runs `step` after every earlier step queued under the same key (a launcher data folder or the
 * servers folder), so `ensureInstance` and removals never overlap in one folder.
 */
export function createFolderQueue(): <T>(key: string, step: () => Promise<T>) => Promise<T> {
  const tails = new Map<string, Promise<unknown>>();
  return <T>(key: string, step: () => Promise<T>): Promise<T> => {
    const previous = tails.get(key) ?? Promise.resolve();
    const next = previous.then(step, step);
    const tail = next.then(
      () => undefined,
      () => undefined,
    );
    tails.set(key, tail);
    void tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    return next;
  };
}

/** Creates the instances service. */
export function createInstancesService(deps: InstancesDeps): InstancesService {
  const { fs } = deps;
  const download = deps.download ?? fetchDownloader;
  const sha512 = deps.sha512 ?? webCryptoSha512;
  const facts = deps.targetFacts ?? builtInRecipeFacts;
  const spawnLauncher = deps.spawnLauncher ?? spawnDetached;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const serversDir = serversFolder(deps.msmHome);
  const queue = deps.queue ?? createFolderQueue();
  /** Instance folders made in this run, and when (Prism is given a moment before `--launch`). */
  const madeAt = new Map<string, number>();

  const prismRoots = async (): Promise<string[]> => {
    const manual = (await deps.settings.get()).launchers?.prismDataDirs ?? [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const root of [...defaultPrismDataDirs(deps.env), ...manual]) {
      const key = locationPathKey(root);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(root);
    }
    return out;
  };

  /** The first Prism data folder that exists (as Play finds it), or `null`. */
  const prismRoot = async (): Promise<string | null> => {
    for (const root of await prismRoots()) {
      if (await fs.exists(root)) return root;
    }
    return null;
  };

  /**
   * Where instances are made (D4): the first Prism data folder, else the first MultiMC or
   * PolyMC folder from Settings whose launcher has started there (it holds its config file,
   * so a folder that is not a launcher's is never written into). `null` when there is none.
   */
  const launcherRoot = async (): Promise<LauncherRoot | null> => {
    const prism = await prismRoot();
    if (prism !== null) return { root: prism, launcher: 'prism' };
    const prismKeys = new Set((await prismRoots()).map(locationPathKey));
    for (const root of (await deps.settings.get()).launchers?.multimcRoots ?? []) {
      if (prismKeys.has(locationPathKey(root)) || !(await fs.exists(root))) continue;
      const launcher = await mmcFlavourOf(fs, root);
      if (launcher !== null) return { root, launcher };
    }
    return null;
  };

  /** Every launcher data folder MSM knows (Prism, MultiMC, PolyMC, CurseForge), for the save check. */
  const knownLauncherFolders = async (): Promise<string[]> => {
    const launchers = (await deps.settings.get()).launchers;
    return [
      ...(await prismRoots()),
      ...(launchers?.multimcRoots ?? []),
      ...defaultCurseForgeRoots(deps.env),
      ...(launchers?.curseForgeRoots ?? []),
    ];
  };

  /** Whether `path` (or, when the file system reports real paths, its folder's) is in a launcher's folder. */
  const inLauncherFolder = async (path: string): Promise<boolean> => {
    const folders = await knownLauncherFolders();
    const candidates = [normalize(path)];
    if (fs.realpath !== undefined) {
      try {
        candidates.push(join(await fs.realpath(dirname(path)), basename(path)));
      } catch {
        // A folder that cannot be resolved is checked by its name only.
      }
    }
    for (const folder of folders) {
      const real = fs.realpath === undefined ? null : await fs.realpath(folder).catch(() => null);
      for (const candidate of candidates) {
        if (isPathInside(folder, candidate)) return true;
        if (real !== null && isPathInside(real, candidate)) return true;
      }
    }
    return false;
  };

  const recipeOf = async (request: InstancePlanRequest): Promise<RunRecipe | InstanceFailure> => {
    const action = runActionOf(request);
    if ('ok' in action) return action;
    try {
      const own = facts(request.targetId);
      const asked = 'loader' in action ? action.loader : undefined;
      return recipeFor(
        action,
        request.project,
        asked === 'neoforge'
          ? await (await import('./neoforge-host')).withNeoForgeFacts(request.targetId, own)
          : own,
      );
    } catch (error) {
      return failureOf(error);
    }
  };

  const askFor = async (kind: ManagedKind): Promise<boolean> => {
    const settings = await deps.settings.instanceSettings();
    if (settings.ask === 'never') return false;
    if (settings.ask === 'always') return true;
    return !settings.madeByItself.includes(kind);
  };

  /** The instances folder of a Prism root. */
  const instancesDirOf = async (root: string): Promise<string | null> =>
    (await readMmcConfig(fs, root)).instanceDirs[0] ?? null;

  /** MSM's existing instance for an instance recipe in the Prism root, or `null`. */
  const existingInstance = async (
    root: string,
    recipe: RunRecipe,
  ): Promise<{ folder: string; instanceDir: string } | null> => {
    const instancesDir = await instancesDirOf(root);
    if (instancesDir === null || !(await fs.exists(instancesDir))) return null;
    const placement = await placeInstance(fs, instancesDir, recipe);
    return placement.kind === 'existing'
      ? { folder: placement.folder, instanceDir: placement.instanceDir }
      : null;
  };

  const gameDirOf = async (instanceDir: string): Promise<string> => {
    const dotGame = joinInstallPath(instanceDir, '.minecraft');
    return (await fs.exists(dotGame)) ? dotGame : joinInstallPath(instanceDir, 'minecraft');
  };

  const jarOf = (jars: readonly InstanceJar[], modId: string): Uint8Array => {
    const jar = jars.find((candidate) => candidate.modId === modId);
    if (jar === undefined) {
      throw new InstanceError(
        'recipe.bad-input',
        `The mod ${modId} was not sent. Export the project once, then try again.`,
      );
    }
    return jar.data;
  };

  const bytesOf =
    (jars: readonly InstanceJar[]) =>
    async (item: RecipeMod | RecipePack): Promise<Uint8Array> => {
      if (!('role' in item)) {
        throw new InstanceError(
          'recipe.bad-input',
          'Resource packs in an instance come in a later version.',
        );
      }
      switch (item.role) {
        case 'content':
          return jarOf(jars, item.modId);
        case 'fabric-api':
          return (
            await cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, item.version)
          ).bytes;
        case 'extra':
          throw new InstanceError(
            'recipe.bad-input',
            "A modpack's Modrinth mods in its own instance come in a later version.",
          );
      }
    };

  /** Every instance and server MSM made, with what removal needs. */
  const scan = async (): Promise<FoundThing[]> => {
    const found: FoundThing[] = [];
    const launchers = (await deps.settings.get()).launchers;
    const roots: { root: string; launcher: 'prism' | 'multimc' | 'polymc' }[] = [];
    const seen = new Set<string>();
    const addRoot = (root: string, launcher: 'prism' | 'multimc' | 'polymc'): void => {
      const key = locationPathKey(root);
      if (seen.has(key)) return;
      seen.add(key);
      roots.push({ root, launcher });
    };
    for (const root of await prismRoots()) addRoot(root, 'prism');
    for (const root of launchers?.multimcRoots ?? []) {
      addRoot(root, (await fs.exists(joinInstallPath(root, 'polymc.cfg'))) ? 'polymc' : 'multimc');
    }
    for (const { root, launcher } of roots) {
      let entries: Awaited<ReturnType<typeof listManaged>>;
      try {
        entries = await listManaged(fs, [root]);
      } catch {
        continue;
      }
      for (const entry of entries) {
        found.push({
          view: {
            id: instanceId(entry.instanceDir),
            kind: entry.role,
            name: entry.folder,
            owner: entry.owner,
            mcVersion: entry.mcVersion,
            loader: { kind: entry.loaderKind, version: entry.loaderVersion },
            launcher,
            path: entry.instanceDir,
            eulaAccepted: null,
            running: false,
          },
          queueKey: locationPathKey(root),
          check: async () => {
            const marker = await readInstanceMarker(fs, entry.instanceDir);
            return marker !== 'absent' && marker !== 'unreadable';
          },
        });
      }
    }
    let servers: Awaited<ReturnType<typeof listServers>> = [];
    try {
      servers = await listServers(fs, serversDir);
    } catch {
      // An unreadable servers folder lists nothing.
    }
    for (const entry of servers) {
      found.push({
        view: {
          id: serverId(entry.serverDir),
          kind: 'server',
          name: entry.folder,
          owner: entry.owner,
          mcVersion: entry.mcVersion,
          // A Paper server runs no mod loader (B789); its folder name ends in `-paper`.
          loader:
            entry.kind === 'paper'
              ? { kind: 'none', version: null }
              : { kind: entry.kind, version: entry.loaderVersion },
          launcher: null,
          path: entry.serverDir,
          eulaAccepted: entry.eulaAccepted,
          running: deps.serverRunning?.(entry.serverDir) === true,
        },
        queueKey: locationPathKey(serversDir),
        check: async () => {
          const marker = await readServerMarker(fs, entry.serverDir);
          return marker !== 'absent' && marker !== 'unreadable';
        },
      });
    }
    return found;
  };

  const findThing = async (id: string): Promise<FoundThing | null> =>
    (await scan()).find((thing) => thing.view.id === id) ?? null;

  const NOT_OURS = failure(
    'not-found',
    'MCSuperMods did not make this, or it is gone, so MCSuperMods leaves it alone.',
  );

  /**
   * Starts the launcher on MSM's instance `found` for `recipe`: joining its server or opening its
   * copied world. PolyMC cannot open a world (B760 N3): it starts the instance and the note says
   * which world to choose.
   */
  const launchFound = async (
    where: LauncherRoot,
    recipe: RunRecipe,
    found: { folder: string; instanceDir: string },
  ): Promise<InstanceLaunchResult> => {
    if (recipe.join !== null && recipe.place.kind === 'instance' && recipe.place.role === 'test') {
      // B760 N14: a play request left from an earlier Play could open the test world
      // instead of joining the server.
      const playRequest = devPaths(await gameDirOf(found.instanceDir)).play;
      if (await fs.exists(playRequest)) await fs.remove(playRequest);
    }
    const { root } = where;
    const facts = MMC_FLAVOURS[where.launcher];
    const program = await findLauncherProgram(
      fs,
      facts.program,
      root,
      deps.env,
      (await deps.settings.launcherPrograms())[facts.program],
    );
    const copiedWorld =
      recipe.join === null && recipe.world !== null && recipe.world.source !== null
        ? recipe.world.folder
        : null;
    if (program === null) {
      return {
        ok: true,
        name: found.folder,
        launched: false,
        note:
          `Start ${facts.name} and choose "${found.folder}".` +
          (copiedWorld === null ? '' : ` Then choose "${copiedWorld}" from Singleplayer.`),
      };
    }
    const args = launchArguments(
      { launcher: facts.program, root, instance: found.folder },
      deps.env,
    );
    let note: string | null = null;
    if (recipe.join !== null) args.push('--server', `${recipe.join.host}:${recipe.join.port}`);
    else if (copiedWorld !== null) {
      if (facts.opensWorld) args.push('--world', copiedWorld);
      else
        note = `${facts.name} cannot open the world by itself: choose "${copiedWorld}" from Singleplayer.`;
    }
    // B760: a running Prism lists a new instance folder a moment after it appears.
    const made = madeAt.get(normalize(found.instanceDir));
    if (made !== undefined) {
      const wait = made + LAUNCH_AFTER_CREATE_MS - now();
      if (wait > 0) await sleep(wait);
    }
    try {
      await spawnLauncher(program, args);
    } catch (error) {
      return failure('failed', `${facts.name} could not be started: ${messageOf(error)}`);
    }
    return { ok: true, name: found.folder, launched: true, note };
  };

  /**
   * Play without mods and Open this map (D6): the copied world into the Plain instance (made or
   * brought up to date) through `ensureInstance`, in the launcher folder's queue, then Prism
   * started on it. A map that needs its mod goes the same way into its own instance with
   * `jars` (`role` `map`, B767). The work folder of the copy is removed whatever happens.
   */
  const playCopied = async (
    request: { targetId: string; project: InstancePlainRequest['project'] },
    action: (world: PreparedWorld) => RunAction,
    prepare: () => Promise<PreparedWorld>,
    role: 'plain' | 'map' = 'plain',
    jars: readonly InstanceJar[] = [],
  ): Promise<InstanceLaunchResult> => {
    const where = await launcherRoot();
    if (where === null) return failure('no-launcher', NO_PRISM_MESSAGE);
    const { root } = where;
    const world = await prepare();
    try {
      const recipe = recipeFor(action(world), request.project, facts(request.targetId));
      if (recipe.place.kind !== 'instance' || recipe.place.role !== role) {
        return failure('needs-mod', NEEDS_MOD_MESSAGE);
      }
      const ensured = await queue(locationPathKey(root), () =>
        ensureInstance({ fs, sha512, bytesOf: bytesOf(jars) }, root, recipe),
      );
      if (ensured.created) madeAt.set(normalize(ensured.instanceDir), now());
      return await launchFound(where, recipe, {
        folder: ensured.folder,
        instanceDir: ensured.instanceDir,
      });
    } finally {
      await world.dispose().catch(() => {});
    }
  };

  /**
   * Open in my launcher for a map that needs its mod (B767): the map's own instance,
   * `MCSuperMods Map <name> (<mc>)` (Fabric, the content jar, Fabric API), on a copy of the world
   * it was exported from (the map export's plan; the data and resources travel in the jar).
   */
  const openModdedMap = async (request: InstanceOpenMapRequest): Promise<InstanceLaunchResult> => {
    const worlds = deps.plainWorlds;
    if (worlds === undefined) return failure('failed', 'Opening a map is not available here.');
    const folder = plainWorldFolder(request.mapName);
    // The map's name, the mod and the target are checked before anything is read.
    const checked = recipeFor(
      { kind: 'map', name: request.mapName, world: { folder, source: folder } },
      request.project,
      facts(request.targetId),
    );
    for (const mod of checked.mods) {
      if (mod.role === 'content' && !request.jars.some((jar) => jar.modId === mod.modId)) {
        return failure(
          'bad-input',
          `The mod ${mod.modId} was not sent. Export the map again, then try again.`,
        );
      }
    }
    if ((await worlds.locate(request.targetId, request.sourceId, request.worldDir)) === null) {
      return failure('not-found', 'That world is no longer there. Choose it again from the list.');
    }
    return playCopied(
      request,
      (world) => ({
        kind: 'map',
        name: request.mapName,
        world: { folder: world.folder, source: world.source, replace: true },
      }),
      () =>
        worlds.prepare({
          targetId: request.targetId,
          sourceId: request.sourceId,
          worldDir: request.worldDir,
          folder,
          keepPlayerData: request.keepPlayerData === true,
        }),
      'map',
      request.jars,
    );
  };

  return {
    async plan(request): Promise<InstancePlanResult> {
      try {
        const recipe = await recipeOf(request);
        if ('ok' in recipe) return recipe;
        const kind = kindOf(recipe);
        const found = recipe.place.kind === 'server' ? null : await launcherRoot();
        // A launcher whose metadata lacks the pinned NeoForge build is refused before the card
        // (B1400 NQ10: MultiMC lags behind, PolyMC may have none).
        const refusal =
          found === null
            ? null
            : neoforgeLauncherRefusal(recipe.mcVersion, recipe.loader, found.launcher);
        if (refusal !== null) return failure('no-launcher', refusal);
        const description = describeRecipe(recipe, { launcher: found?.launcher ?? 'prism' });
        const sentences =
          found === null
            ? description.sentences
            : withFlavour(description.sentences, flavourSentences(recipe, found.launcher));
        let launcher: RecipeLauncher | null = null;
        let existing: { id: string; name: string } | null = null;
        if (recipe.place.kind === 'server') {
          if (await fs.exists(serversDir)) {
            const placement = await placeServer(fs, serversDir, recipe);
            if (placement.kind === 'existing') {
              existing = { id: serverId(placement.serverDir), name: placement.folder };
            }
          }
        } else if (found !== null) {
          launcher = found.launcher;
          const made = await existingInstance(found.root, recipe);
          if (made !== null) existing = { id: instanceId(made.instanceDir), name: made.folder };
        }
        return {
          ok: true,
          recipe: recipeView(recipe),
          kind,
          title: description.title,
          sentences,
          launcher,
          existing,
          ask: existing === null && (await askFor(kind)),
        };
      } catch (error) {
        return failureOf(error);
      }
    },

    async ensure(request: InstanceEnsureRequest): Promise<InstanceEnsureResult> {
      try {
        const recipe = await recipeOf(request);
        if ('ok' in recipe) return recipe;
        if (recipe.place.kind === 'server') {
          return failure('bad-input', 'A server is not a launcher instance: make it as a server.');
        }
        const found = await launcherRoot();
        if (found === null) return failure('no-launcher', NO_PRISM_MESSAGE);
        const { root } = found;
        const kind = kindOf(recipe);
        // A map's world is copied by `openMap`, never by `ensure` (B767).
        const made = recipe.purpose === 'map' ? { ...recipe, world: null } : recipe;
        const ensured = await queue(locationPathKey(root), () =>
          ensureInstance({ fs, sha512, bytesOf: bytesOf(request.jars) }, root, made),
        );
        if (ensured.created) madeAt.set(normalize(ensured.instanceDir), now());
        try {
          const settings = await deps.settings.instanceSettings();
          if (request.remember === true || (ensured.created && settings.ask === 'first-time')) {
            await deps.settings.rememberInstanceKind(kind);
          }
        } catch {
          // An unwritable settings file only means the card shows again next time.
        }
        return {
          ok: true,
          id: instanceId(ensured.instanceDir),
          name: ensured.folder,
          created: ensured.created,
          updated: ensured.updated,
          gameDir: ensured.gameDir,
          mods: ensured.mods.files,
        };
      } catch (error) {
        return failureOf(error);
      }
    },

    async list() {
      try {
        return (await scan()).map((thing) => thing.view);
      } catch {
        return [];
      }
    },

    async remove(id): Promise<InstanceDoneResult> {
      try {
        const thing = await findThing(id);
        if (thing === null) return NOT_OURS;
        if (thing.view.running) {
          return failure('running', 'The server is running. Stop it first, then remove it.');
        }
        if (deps.trashItem === undefined) {
          return failure('failed', 'The recycle bin is not available, so nothing was removed.');
        }
        const trash = deps.trashItem;
        return await queue(thing.queueKey, async (): Promise<InstanceDoneResult> => {
          // Checked again just before: the folder must still hold MSM's marker.
          if (!(await thing.check())) return NOT_OURS;
          if (thing.view.kind === 'server' && deps.serverRunning?.(thing.view.path) === true) {
            return failure('running', 'The server is running. Stop it first, then remove it.');
          }
          await trash(normalize(thing.view.path));
          madeAt.delete(normalize(thing.view.path));
          return { ok: true };
        });
      } catch (error) {
        return failure('failed', `It could not be moved to the recycle bin: ${messageOf(error)}`);
      }
    },

    async showInFolder(id): Promise<InstanceDoneResult> {
      try {
        const thing = await findThing(id);
        if (thing === null) return NOT_OURS;
        if (deps.showItemInFolder === undefined) {
          return failure('failed', 'The file manager is not available here.');
        }
        deps.showItemInFolder(normalize(thing.view.path));
        return { ok: true };
      } catch (error) {
        return failureOf(error);
      }
    },

    async launch(request): Promise<InstanceLaunchResult> {
      try {
        const recipe = await recipeOf(request);
        if ('ok' in recipe) return recipe;
        if (recipe.place.kind === 'server') {
          return failure('bad-input', 'A server is not started from a launcher.');
        }
        const where = await launcherRoot();
        if (where === null) return failure('no-launcher', NO_PRISM_MESSAGE);
        const found = await existingInstance(where.root, recipe);
        if (found === null) {
          return failure('not-found', `${recipe.place.name} is not made yet. Make it first.`);
        }
        return await launchFound(where, recipe, found);
      } catch (error) {
        return failureOf(error);
      }
    },

    async playPlain(request: InstancePlainRequest): Promise<InstanceLaunchResult> {
      try {
        if (!request.project.playsWithoutMods) return failure('needs-mod', NEEDS_MOD_MESSAGE);
        // The namespace and target are checked before anything is read.
        recipeFor({ kind: 'plain' }, request.project, facts(request.targetId));
        const worlds = deps.plainWorlds;
        if (worlds === undefined) {
          return failure('failed', 'Playing without mods is not available here.');
        }
        const worldDir = request.world ?? gameWorldFolder(request.project.namespace);
        if ((await worlds.locate(request.targetId, MANAGED_MAP_SOURCE, worldDir)) === null) {
          return failure('not-found', NO_GAME_WORLD_MESSAGE);
        }
        return await playCopied(
          request,
          (world) => ({
            kind: 'plain',
            world: { folder: world.folder, source: world.source, replace: true },
          }),
          () =>
            worlds.prepare({
              targetId: request.targetId,
              sourceId: MANAGED_MAP_SOURCE,
              worldDir,
              folder: worldDir,
              keepPlayerData: false,
              dataPack: request.dataPack,
              resourcePack: request.resourcePack,
            }),
        );
      } catch (error) {
        return failureOf(error);
      }
    },

    async openMap(request: InstanceOpenMapRequest): Promise<InstanceLaunchResult> {
      try {
        if (!request.project.playsWithoutMods) return await openModdedMap(request);
        const worlds = deps.plainWorlds;
        if (worlds === undefined) {
          return failure('failed', 'Opening a map is not available here.');
        }
        const folder = plainWorldFolder(request.mapName);
        // The map's name, namespace and target are checked before anything is read.
        recipeFor(
          { kind: 'map', name: request.mapName, world: { folder, source: folder } },
          request.project,
          facts(request.targetId),
        );
        if ((await worlds.locate(request.targetId, request.sourceId, request.worldDir)) === null) {
          return failure(
            'not-found',
            'That world is no longer there. Choose it again from the list.',
          );
        }
        return await playCopied(
          request,
          (world) => ({
            kind: 'map',
            name: request.mapName,
            world: { folder: world.folder, source: world.source, replace: true },
          }),
          () =>
            worlds.prepare({
              targetId: request.targetId,
              sourceId: request.sourceId,
              worldDir: request.worldDir,
              folder,
              keepPlayerData: request.keepPlayerData === true,
              dataPack: request.dataPack,
              resourcePack: request.resourcePack,
            }),
        );
      } catch (error) {
        return failureOf(error);
      }
    },

    async curseForgeProfile(request: InstanceCurseForgeRequest): Promise<InstanceFileResult> {
      try {
        // The test recipe: the content jar and Fabric API on the target's Fabric Loader.
        const recipe = recipeFor({ kind: 'test' }, request.project, facts(request.targetId));
        // Checked before the dialog: the manifest and the content jars the recipe names.
        curseForgeManifest(recipe);
        for (const mod of recipe.mods) if (mod.role === 'content') jarOf(request.jars, mod.modId);
        if (deps.saveFilePath === undefined) {
          return failure('failed', 'Saving a file is not available here.');
        }
        const path = await deps.saveFilePath({
          title: 'Save the CurseForge profile',
          defaultName: curseForgeProfileFileName(recipe),
          filters: [{ name: 'CurseForge profile', extensions: ['zip'] }],
        });
        if (path === null) return { ok: true, path: null };
        if (!isAbsoluteInstallPath(path))
          return failure('bad-input', 'The save path must be absolute.');
        // D5: never a write inside a launcher's folders (the CurseForge app's own included).
        if (await inLauncherFolder(path)) {
          return failure('not-managed', CURSEFORGE_IN_LAUNCHER_MESSAGE);
        }
        // Fabric API comes from the download cache only now, once there is somewhere to save.
        const profile = await buildCurseForgeProfile(recipe, { bytesOf: bytesOf(request.jars) });
        if (deps.writeFileAtomic !== undefined) await deps.writeFileAtomic(path, profile.bytes);
        else await fs.writeFile(path, profile.bytes);
        return { ok: true, path };
      } catch (error) {
        return failureOf(error);
      }
    },
  };
}
