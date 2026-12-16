/**
 * One-click Play and Reload in the main process (ADR 0084). Play installs the content jar and
 * Fabric API into the managed Prism instance `MCSuperMods Test (<mc>)` (created on the first
 * Play), writes the dev session files into its game folder (`msm-dev/`, the dev resource pack
 * and the `options.txt` line) and starts Prism on it; when the game is already running it asks
 * it to quit first and waits (D5). Reload compares the lowered project with `installed.json`
 * and writes what can change in place (the world's dev data pack, script and event overlays,
 * the dev resource pack) with a reload or reopen request; what needs a restart comes back as
 * reasons in plain words (D6). Main polls `status.json` every second while a window is
 * focused and pushes the status when it changes (D7).
 *
 * Safety (D9): every write goes into the managed instance (its game folder, plus the instance
 * files `createManagedInstance` writes) or the download cache, and only into an instance that
 * holds the `.msm-managed.json` marker. The user's other instances and settings are never
 * touched (Play does not change the install target).
 *
 * Play my game (ADR 0116 D1, B554) is the same Play with `PlayInput.game`: it opens or makes
 * `msm-game-<ns>` with the world setup's world preset (the content jar's data, which every Play
 * installs), game mode and difficulty; the runtime picks a random seed and reports it in
 * `status.json`. Its setup function has no lines (no test area, chests or game rules). Reload
 * works in it as in the test world; Start over renames it as New test world does.
 *
 * Put it in my world (ADR 0145 D11, B1122): `runFunction` writes a `run_function` request for
 * the game's open world (a project's `build/` function at a spot); the game answers in
 * `status.json`, whose `handled.result` and `player` (Where I am standing now) the status
 * passes on.
 *
 * Measure in Minecraft (ADR 0154 D7, B1294): `measure` writes the runtime's `measure` request
 * (`measure-results.ts`, `docs/reference/dev-measure-format.md`); the game answers in
 * `status.json` when the measure is over, and `measureResult` reads `msm-dev/measure.json`.
 * `@msm/interop`'s parser does not know the request, so its `seq` is read here and every later
 * request continues after it.
 *
 * NeoForge (ADR 0159 D6, B1414): with `loader: 'neoforge'` Play uses the test instance
 * `MCSuperMods Test NeoForge (<mc>)` (made or brought up to date by `ensureInstance` from the
 * NeoForge recipe, so no Fabric API), installs the NeoForge mod jar and writes the same dev files;
 * the runtime reads them alike on both loaders. Each loader keeps its own status, restart reasons
 * and launch time; the service remembers the loader each target was last played or asked about
 * on, which Reload, Measure in Minecraft, Put it in my world and New test world use when they
 * name none.
 *
 * File formats, change sorting and the setup function live in `@msm/interop` `fabric/`; this
 * module adds the managed instance, path containment, scripts, the clock and the spawn.
 *
 * @packageDocumentation
 */

import { realpath as realpathNode, rename as renameNode } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import {
  cachedFabricApi,
  checkedGame,
  classifyChanges,
  contentJarModsFileName,
  createManagedInstance,
  DEV_RESOURCE_PACK_ID,
  type DevChanges,
  type DevJarFacts,
  type DevOutput,
  type DevOutputSource,
  type DevRequest,
  type DevSequence,
  type DevStatus,
  type Downloader,
  definitionKind,
  devDataPackPath,
  devFileText,
  devInfo,
  devPaths,
  ensureFabricApi,
  ensureInstance,
  type FabricApiInstall,
  type FabricTestFacts,
  fetchDownloader,
  findLauncherProgram,
  GAME_SETUP_FUNCTION,
  type GameLocation,
  gameSetupFunctionText,
  hashOutputs,
  type InstallFileSystem,
  installContentJar,
  installExtraMod,
  installedDevRecord,
  installedFiles,
  instanceBaseName,
  isGameRunning,
  isGameWorldFolder,
  isHandled,
  type LauncherProgramEnv,
  launchArguments,
  locationPathKey,
  MANAGED_INSTANCE_MARKER,
  managedInstanceName,
  nextPlayRequest,
  nextRequest,
  nextRunFunctionRequest,
  ONBOARD_ACCESSIBILITY_KEY,
  oldWorldFolder,
  overlayAfterReload,
  overlayTarget,
  type PlayRequest,
  parseDevInfo,
  parseDevRequest,
  parseDevStatus,
  parseInstalledDevRecord,
  parsePlayRequest,
  playWorldFolder,
  QUIT_WAIT_MS,
  type RecipeTargetFacts,
  type RestartReason,
  type RunRecipe,
  readMmcConfig,
  removeUnlistedInstalls,
  type Sha256,
  type Sha512,
  setupFunctionLines,
  setupFunctionText,
  stableJson,
  webCryptoSha256,
  webCryptoSha512,
  withDefaultOption,
  withResourcePack,
} from '@msm/interop';
import type { DevFacts, PackFormat } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { unzipSync } from 'fflate';
import type {
  PlayAddOn,
  PlayFailureCode,
  PlayFailure as PlayFailureResult,
  PlayGameState,
  PlayInput,
  PlayLoader,
  PlayMeasureInput,
  PlayMeasureReport,
  PlayOutputFile,
  PlayRestartReason,
  PlayResult,
  PlayRunFunctionInput,
  PlayStatus,
  PlayWorldKind,
  ReloadInput,
  ReloadResult,
  ScriptTranspileOutcome,
  TestWorldResult,
} from '../../shared/platform';
import {
  isMeasureSeconds,
  measureRequest,
  measureWaitMs,
  readMeasureResults,
} from './measure-results';
import type { SettingsStore } from './settings';
import {
  ADD_ON_CHANGED_ID,
  builtInFabricFacts,
  cachedModrinthMod,
  checkedFolderInGame,
  type FolderQueue,
  findPrismRoot,
  messageOf,
  NO_QUEUE,
  spawnDetached,
} from './test-in-minecraft';

/**
 * An add-on's files (ADR 0151 D11, B1252): those in the namespaces of the mod it changes go into
 * the test world's data pack and the dev resource pack, which the game puts above every mod
 * (B1247 G1, G2), and are recorded as the overlay; the rest stay with the content jar.
 */
export function splitAddOnOutputs(
  outputs: readonly DevOutput[],
  namespaces: readonly string[],
): { jar: DevOutput[]; base: DevOutput[] } {
  const inBase = (path: string): boolean =>
    namespaces.some(
      (name) => path.startsWith(`data/${name}/`) || path.startsWith(`assets/${name}/`),
    );
  return {
    jar: outputs.filter((file) => !inBase(file.path)),
    base: outputs.filter((file) => inBase(file.path)),
  };
}

/** The id an add-on's copy of its mod is recorded with in `mods/.msm-installed.json`. */
export const ADD_ON_ORIGINAL_ID = 'add-on-original';
/** The id an add-on's changed copy of its mod is recorded with (ADR 0151 R2, B1258). */
export { ADD_ON_CHANGED_ID };

/**
 * `installed.json` after a Play: the content jar's files, and an add-on's files in its mod's
 * namespaces as the overlay (so a Reload finds them in place, not new).
 */
export function playedRecord(
  jar: DevJarFacts,
  split: { jar: readonly DevOutput[]; base: readonly DevOutput[] },
): ReturnType<typeof installedDevRecord> {
  const record = installedDevRecord(jar, installedFiles(split.jar));
  for (const file of split.base) record.overlay[file.path] = file.sha256;
  return record;
}

/** The record of what a changed copy Play put in holds (ADR 0151 R2, B1349), in `msm-dev/`. */
export const CHANGED_COPY_RECORD_FILE = 'changed-copy.json';

/**
 * What Play put into the changed copy it installed: the mod's namespaces and the add-on's files
 * there with their SHA-256. A Reload finds the add-on's changes since by it and sends none of
 * them, since the copy is open in the game (ADR 0151 F18).
 */
export interface ChangedCopyRecord {
  format: 1;
  namespaces: string[];
  files: Record<string, string>;
}

/** The record of a changed copy made from `base` (the add-on's files in the mod's namespaces). */
export function changedCopyRecord(
  namespaces: readonly string[],
  base: readonly DevOutput[],
): ChangedCopyRecord {
  const files: Record<string, string> = {};
  for (const file of base) files[file.path] = file.sha256;
  return { format: 1, namespaces: [...namespaces], files };
}

/** Reads {@link CHANGED_COPY_RECORD_FILE}; `null` when missing or not one. */
export function parseChangedCopyRecord(text: string | null): ChangedCopyRecord | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null) return null;
    const { format, namespaces, files } = value as Record<string, unknown>;
    if (format !== 1 || !Array.isArray(namespaces) || namespaces.length === 0) return null;
    if (!namespaces.every((name) => typeof name === 'string' && /^[a-z0-9_.-]{1,64}$/.test(name)))
      return null;
    if (typeof files !== 'object' || files === null || Array.isArray(files)) return null;
    const entries = Object.entries(files);
    if (!entries.every(([, sha]) => typeof sha === 'string' && /^[0-9a-f]{64}$/.test(sha)))
      return null;
    return { format: 1, namespaces, files: Object.fromEntries(entries) as Record<string, string> };
  } catch {
    return null;
  }
}

/** Reload's restart reason when the add-on changed what is inside the changed copy (B1349). */
export const CHANGED_COPY_RESTART_TEXT =
  'You changed what your add-on changes in its mod. Minecraft keeps the changed copy open while it runs, so these changes go into the copy the next time you press Play.';

/**
 * The add-on's files a Reload leaves for the next Play because they are inside the changed copy
 * in the game (B1349): `null` when nothing changed since that copy was made.
 */
export function changedCopyRestart(
  record: ChangedCopyRecord,
  base: readonly DevOutput[],
): PlayRestartReason | null {
  const now = new Map(base.map((file) => [file.path, file.sha256]));
  const moved = [
    ...base.filter((file) => record.files[file.path] !== file.sha256).map((file) => file.path),
    ...Object.keys(record.files).filter((path) => !now.has(path)),
  ].sort();
  const [path] = moved;
  return path === undefined
    ? null
    : { reason: 'changed-copy', path, text: CHANGED_COPY_RESTART_TEXT };
}

/** How long after starting Prism the status says "Starting…" without a word from the game. */
export const STARTING_WINDOW_MS = 180_000;
/**
 * After the game has handled a quit request, how long without a new status counts as gone
 * (the runtime writes one every 2 seconds while it runs).
 */
export const QUIT_SETTLE_MS = 5_000;
/** How often Play looks at the status and the jar while it waits for the game to close. */
export const QUIT_POLL_MS = 500;
/** How often main reads `status.json` while a window is focused (ADR 0084 D7). */
export const STATUS_POLL_MS = 1_000;

/** The plain message when the game does not close or keeps the jar locked (ADR 0084 D5). */
export const CLOSE_MINECRAFT_MESSAGE = 'Close Minecraft, then press Play again.';

/** The status chip's words (ADR 0084 D7), by state. */
export const PLAY_STATE_LABELS: Readonly<Record<PlayGameState, string>> = {
  'no-prism': 'Prism Launcher not found',
  'not-running': 'Game not running',
  starting: 'Starting…',
  'test-world': 'In the test world',
  'game-world': 'In my game',
  'other-world': 'In another world',
};
/** The chip's words when a Reload found changes that need a restart and the game runs. */
export const RESTART_NEEDED_LABEL = 'Restart needed';

/** The main-process Play service; mirrors `PlatformAdapter['play']` plus main-only parts. */
export interface PlayService {
  /**
   * The managed instance and the game, for `targetId` on `loader` (remembered for the calls that
   * name none; absent: the one last used, else Fabric). Never writes.
   */
  status(targetId: string, loader?: PlayLoader): Promise<PlayStatus>;
  /** Installs, writes the dev files and starts the game (restarting it when it runs). */
  play(input: PlayInput): Promise<PlayResult>;
  /** Writes what reloads in place and a reload or reopen request; lists restart reasons. */
  reload(input: ReloadInput): Promise<ReloadResult>;
  /** Restart: the same as {@link play} (asks the running game to quit, then starts it). */
  restart(input: PlayInput): Promise<PlayResult>;
  /**
   * Renames the test world (or, with `kind` `game`, Play my game's world: Start over) to
   * `<world>-old-<n>`; the next Play creates a fresh one.
   */
  newTestWorld(
    targetId: string,
    namespace: string,
    kind?: PlayWorldKind,
    loader?: PlayLoader,
  ): Promise<TestWorldResult>;
  /**
   * Writes a `run_function` request for the game's open world and answers its `seq` (ADR 0145
   * D11). Throws a plain sentence when the game is not in a world, Play or Reload runs, another
   * request waits for the game, or the function is not one of the project's `build/` functions.
   */
  runFunction(input: PlayRunFunctionInput): Promise<{ seq: number }>;
  /**
   * Writes a `measure` request for the game's open world and answers its `seq` (ADR 0154 D7).
   * Throws a plain sentence as {@link runFunction} does, while a measure is under way, for
   * seconds outside 5 to 30, or a trace that is not one of the project's functions.
   */
  measure(input: PlayMeasureInput): Promise<{ seq: number }>;
  /** The checked `measure.json` of the measure `seq`, or `null`. Never writes. */
  measureResult(
    targetId: string,
    seq: number,
    loader?: PlayLoader,
  ): Promise<PlayMeasureReport | null>;
  /** Subscribes to status changes (polls and operations); returns an unsubscribe function. */
  onStatus(listener: (status: PlayStatus) => void): () => void;
  /**
   * Turns the once-a-second status poll on (a window is focused) or off. The poll watches the
   * target of the last call; nothing is polled before one.
   */
  setPolling(on: boolean): void;
}

/** What the service needs from its host. */
export interface PlayDeps {
  fs: InstallFileSystem;
  env: LauncherProgramEnv;
  settings: Pick<SettingsStore, 'get' | 'launcherPrograms'>;
  /** The download cache folder (absolute). */
  cacheDir: string;
  /** The app's version, for `dev.json`. */
  appVersion(): Promise<string>;
  /** Transpiles a script for the overlay (main's scripting service). */
  transpile(source: string, name: string): Promise<ScriptTranspileOutcome>;
  download?: Downloader;
  sha512?: Sha512;
  sha256?: Sha256;
  /** The Fabric facts of a target. Defaults to the built-in targets'. */
  facts?(targetId: string): FabricTestFacts;
  /** The dev facts and pack formats of a target. Defaults to the built-in targets'. */
  devFacts?(targetId: string): TargetDevFacts;
  /**
   * A target's recipe facts with its NeoForge facts, for Play on NeoForge (ADR 0159 D6).
   * Defaults to the built-in targets' (`Target.loadNeoForgeFacts`).
   */
  recipeFacts?(targetId: string): Promise<RecipeTargetFacts>;
  spawnLauncher?(program: string, args: readonly string[]): Promise<void>;
  realpath?(absPath: string): Promise<string>;
  /** Renames a folder (New test world). Defaults to `fs.rename`. */
  rename?(from: string, to: string): Promise<void>;
  /** Milliseconds since the epoch. */
  now?(): number;
  sleep?(ms: number): Promise<void>;
  /** Interval timer for the status poll. */
  setInterval?(fn: () => void, ms: number): unknown;
  clearInterval?(handle: unknown): void;
  /**
   * The launcher folders' queue shared with the instances service (B765): Play makes or updates
   * the test instance in it, so it never stages in a Prism folder while `instances.ensure` does.
   */
  queue?: FolderQueue;
}

/** The version facts Play needs beyond the Fabric versions. */
export interface TargetDevFacts {
  dev: DevFacts;
  packFormats: { resource: PackFormat; data: PackFormat };
}

/** The dev facts of a built-in target. */
export function builtInDevFacts(targetId: string): TargetDevFacts {
  const target = targetById(targetId)?.target;
  if (target === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
  if (target.dev === undefined) {
    throw new Error(`Minecraft ${target.mcVersion} has no test world facts in MSM yet.`);
  }
  return { dev: target.dev, packFormats: target.packFormats };
}

/** The kinds whose definitions may get an event overlay (B369: never potion, particle, additions). */
const EVENT_OVERLAY_KINDS: readonly string[] = ['block', 'item', 'entity', 'effect'];

/** Plain words for definition kinds, in restart reasons. */
const KIND_WORDS: Readonly<Record<string, [one: string, many: string]>> = {
  block: ['block', 'blocks'],
  item: ['item', 'items'],
  entity: ['mob', 'mobs'],
  effect: ['effect', 'effects'],
  potion: ['potion', 'potions'],
  particle: ['particle', 'particles'],
  biome_addition: ['world addition', 'world additions'],
  loot_addition: ['extra drop', 'extra drops'],
};

/**
 * A restart reason in plain words (ADR 0084 D6), for example "You added a new block: Ruby
 * Lamp. New blocks are only read when Minecraft starts."
 */
export function restartReasonText(reason: RestartReason, name: string): string {
  const [one, many] = KIND_WORDS[reason.kind ?? ''] ?? ['thing', 'things'];
  switch (reason.reason) {
    case 'new-definition':
      return `You added a new ${one}: ${name}. New ${many} are only read when Minecraft starts.`;
    case 'definition-changed':
      return reason.kind !== undefined && !EVENT_OVERLAY_KINDS.includes(reason.kind)
        ? `You changed the ${one} ${name}. Changes to ${many} are only read when Minecraft starts.`
        : `You changed more than what ${name} does when something happens. Changes like that are only read when Minecraft starts.`;
    case 'definition-renamed':
      return `You renamed the ${one} ${name}. New names are only read when Minecraft starts.`;
    case 'file-removed':
      return reason.kind !== undefined
        ? `You removed the ${one} ${name}. Minecraft keeps it until it starts again.`
        : `You removed ${name}. Minecraft keeps it until it starts again.`;
    case 'sound-events':
      return 'You added or removed a sound. Sounds are only read when Minecraft starts.';
    case 'mod-file':
      return reason.path === 'fabric.mod.json'
        ? "Your mod's details changed. They are only read when Minecraft starts."
        : `The file ${reason.path} changed. It is only read when Minecraft starts.`;
    case 'mod-id':
      return "Your mod's id changed. It is only read when Minecraft starts.";
    case 'runtime-version':
      return 'MCSuperMods has a new version of its runtime. It is only loaded when Minecraft starts.';
    case 'fabric-api-version':
      return 'The Fabric API version changed. It is only loaded when Minecraft starts.';
  }
}

function plainName(reason: RestartReason, names: Readonly<Record<string, string>>): string {
  if (reason.elementId !== undefined) {
    const name = names[reason.elementId];
    if (name !== undefined && name.trim() !== '') return name;
    return reason.elementId;
  }
  return reason.path;
}

/** The jar-level facts of a content jar: its `fabric.mod.json` hash and nested runtime. */
export function jarFacts(
  jar: Uint8Array,
  modId: string,
  fabricApi: string,
  sha256: Sha256,
): Promise<DevJarFacts> {
  return modJarFacts(jar, modId, fabricApi, sha256, 'fabric.mod.json', 'jars');
}

/**
 * {@link jarFacts} of a NeoForge mod jar (ADR 0159 D6): its `META-INF/neoforge.mods.toml` hash
 * and the runtime nested under `META-INF/jarjar/`; `fabricApi` holds `neoforge-<build>`, so a new
 * NeoForge build asks for a restart as a new Fabric API does.
 */
export function neoforgeJarFacts(
  jar: Uint8Array,
  modId: string,
  build: string,
  sha256: Sha256,
): Promise<DevJarFacts> {
  return modJarFacts(
    jar,
    modId,
    `neoforge-${build}`,
    sha256,
    'META-INF/neoforge.mods.toml',
    'jarjar',
  );
}

async function modJarFacts(
  jar: Uint8Array,
  modId: string,
  fabricApi: string,
  sha256: Sha256,
  details: string,
  nested: string,
): Promise<DevJarFacts> {
  const names: string[] = [];
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(jar, {
      filter(file) {
        names.push(file.name);
        return file.name === details;
      },
    });
  } catch (error) {
    throw new Error(`The mod jar could not be read (${messageOf(error)}).`);
  }
  const modJson = files[details];
  if (modJson === undefined) throw new Error(`The mod jar has no ${details}.`);
  const runtime = names
    .map((name) => new RegExp(`^META-INF/${nested}/msm_runtime-(.+)\\.jar$`).exec(name)?.[1])
    .find((version) => version !== undefined);
  return { modId, runtime: runtime ?? 'separate', fabricApi, modJson: await sha256(modJson) };
}

/** The restart reason's words when the NeoForge build changed (the reason Fabric API's is). */
export const NEOFORGE_VERSION_CHANGED =
  'The NeoForge version changed. It is only loaded when Minecraft starts.';

function packMcmeta(format: PackFormat, description: string): Uint8Array {
  return new TextEncoder().encode(
    stableJson({
      pack: {
        description,
        max_format: [format.major, format.minor],
        min_format: [format.major, format.minor],
        pack_format: format.major,
      },
    }),
  );
}

const DEV_PACK_DESCRIPTION = 'MCSuperMods test changes';

function isLockError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

class PlayFailure extends Error {
  readonly code: PlayFailureCode;

  constructor(code: PlayFailureCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The lowered files as `@msm/interop` hashes them (the layer is not hashed). */
function devSources(outputs: readonly PlayOutputFile[]): DevOutputSource[] {
  return outputs.map((file) => ({
    path: file.path,
    contents: file.contents,
    layer: file.path.startsWith('assets/')
      ? 'resourcepack'
      : file.path.startsWith('data/')
        ? 'datapack'
        : 'msm',
    ...(file.elementId === undefined ? {} : { elementId: file.elementId }),
  }));
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** Creates the service. */
export function createPlayService(deps: PlayDeps): PlayService {
  const { fs } = deps;
  const factsFor = deps.facts ?? builtInFabricFacts;
  const devFactsFor = deps.devFacts ?? builtInDevFacts;
  // The built-in targets' through NeoForge's lazy chunk (`neoforge-host.ts`).
  const recipeFactsFor =
    deps.recipeFacts ??
    (async (targetId: string) =>
      (await import('./neoforge-host')).builtInNeoForgeRecipeFacts(targetId));
  const sha512 = deps.sha512 ?? webCryptoSha512;
  const sha256 = deps.sha256 ?? webCryptoSha256;
  const download = deps.download ?? fetchDownloader;
  const spawnLauncher = deps.spawnLauncher ?? spawnDetached;
  const resolveReal = deps.realpath ?? ((path: string) => realpathNode(path));
  const rename = deps.rename ?? renameNode;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const queue = deps.queue ?? NO_QUEUE;
  const startInterval = deps.setInterval ?? ((fn: () => void, ms: number) => setInterval(fn, ms));
  const stopInterval =
    deps.clearInterval ?? ((handle: unknown) => clearInterval(handle as NodeJS.Timeout));

  /** Per test instance ({@link slot}): when Prism was last started, and the last Reload's restart reasons. */
  const launchedAt = new Map<string, number>();
  const restartNeeded = new Map<string, PlayRestartReason[]>();
  /** Per target: the loader Play last used or a status asked for (ADR 0159 D6). */
  const loaders = new Map<string, PlayLoader>();
  /** The loader for a call on `targetId`: the one asked for (then remembered), else the last. */
  const loaderOf = (targetId: string, asked?: PlayLoader): PlayLoader => {
    if (asked !== undefined) loaders.set(targetId, asked);
    return asked ?? loaders.get(targetId) ?? 'fabric';
  };
  /** A test instance's key: the target id for Fabric's (as before), with the loader for NeoForge's. */
  const slot = (targetId: string, loader: PlayLoader): string =>
    loader === 'neoforge' ? `${targetId}\u0000neoforge` : targetId;
  /**
   * The NeoForge test instance's recipe (ADR 0159 D6): `MCSuperMods Test NeoForge (<mc>)` with the
   * content jar alone. Without a mod at hand (a status), `msm` stands in: the place is the same.
   */
  const neoforgeRecipe = async (
    targetId: string,
    kind: PlayWorldKind = 'test',
    namespace = 'msm',
    modId = 'msm',
  ): Promise<RunRecipe> => {
    try {
      const facts = await recipeFactsFor(targetId);
      return (await import('./neoforge-host')).neoforgePlayRecipe(facts, kind, namespace, modId);
    } catch (error) {
      throw new PlayFailure('bad-input', messageOf(error));
    }
  };
  let busy: { targetId: string; op: 'play' | 'reload' | 'restart'; progress: string } | null = null;
  let watchedTarget: string | null = null;
  const listeners = new Set<(status: PlayStatus) => void>();
  let lastPushed = '';
  // Pushes read the status asynchronously and can finish out of order (a slow read from an
  // earlier poll or operation finishing after a later one): only the newest read is pushed.
  let pushesStarted = 0;
  let newestPushed = 0;
  let pollHandle: unknown = null;
  let polling = false;

  const readText = async (path: string): Promise<string | null> => {
    try {
      return textDecoder.decode(await fs.readFile(path));
    } catch {
      return null;
    }
  };

  /** The managed instance's location, when it exists with its marker. Never writes. */
  const findManaged = async (
    targetId: string,
    loader: PlayLoader,
  ): Promise<
    | { kind: 'no-prism' }
    | { kind: 'missing'; root: string }
    | { kind: 'ready'; root: string; location: GameLocation }
  > => {
    const root = await findPrismRoot(fs, deps.env, deps.settings);
    if (root === null) return { kind: 'no-prism' };
    const facts = factsFor(targetId);
    if (loader === 'neoforge') {
      const found = await (await import('./neoforge-host')).findNeoForgePlayInstance(fs, root, () =>
        recipeFactsFor(targetId),
      );
      if (found === null) return { kind: 'missing', root };
      const location = managedLocation(root, found.instanceDir, found.folder, facts, {
        kind: 'neoforge',
        version: found.version,
        gameDir: found.gameDir,
      });
      return { kind: 'ready', root, location };
    }
    const folder = managedInstanceName(facts.mcVersion);
    const { instanceDirs } = await readMmcConfig(fs, root);
    for (const instancesDir of instanceDirs) {
      const instanceDir = join(instancesDir, folder);
      if (!(await fs.exists(join(instanceDir, MANAGED_INSTANCE_MARKER)))) continue;
      return { kind: 'ready', root, location: managedLocation(root, instanceDir, folder, facts) };
    }
    return { kind: 'missing', root };
  };

  const managedLocation = (
    root: string,
    instanceDir: string,
    folder: string,
    facts: FabricTestFacts,
    neoforge?: { kind: 'neoforge'; version: string | null; gameDir: string },
  ): GameLocation => {
    // Prism's game root is `minecraft/`; `createManagedInstance` always creates it.
    const gameDir = neoforge?.gameDir ?? join(instanceDir, 'minecraft');
    return {
      ref: { launcher: 'prism', root: normalize(root), instance: folder },
      id: `prism:${folder}`,
      displayName: folder,
      mcVersion: facts.mcVersion,
      loader:
        neoforge === undefined
          ? { kind: 'fabric', version: facts.loader }
          : { kind: 'neoforge', version: neoforge.version },
      gameDir,
      modsDir: join(gameDir, 'mods'),
      instanceDir,
      problems: [],
    };
  };

  const readSession = async (gameDir: string) => {
    const paths = devPaths(gameDir);
    const [info, play, requestText, status] = await Promise.all([
      readText(paths.info).then(parseDevInfo),
      readText(paths.play).then(parsePlayRequest),
      readText(paths.request),
      readText(paths.status).then(parseDevStatus),
    ]);
    const request = parseDevRequest(requestText);
    // A `measure` request (B1294) is not one `@msm/interop` parses: its seq is kept apart.
    const measureSeq = request === null ? rawMeasureSeq(requestText) : null;
    return { paths, info, play, request, measureSeq, status };
  };

  /** Per game folder: the last measure asked for in this run, and when. */
  const measures = new Map<string, { seq: number; at: number; seconds: number }>();

  /** Whether the game is still measuring (asked in this run, unanswered, within its wait). */
  const measuring = (
    gameDir: string,
    session: { measureSeq: number | null; status: DevStatus | null },
  ): boolean => {
    const last = measures.get(gameDir);
    if (last === undefined || session.measureSeq !== last.seq) return false;
    return !isHandled(session.status, last.seq) && now() - last.at < measureWaitMs(last.seconds);
  };

  const computeStatus = async (targetId: string, loader: PlayLoader): Promise<PlayStatus> => {
    const facts = factsFor(targetId);
    const instanceName =
      loader === 'neoforge'
        ? instanceBaseName('test', facts.mcVersion, null, 'neoforge')
        : managedInstanceName(facts.mcVersion);
    const managed = await findManaged(targetId, loader);
    const key = slot(targetId, loader);
    const reasons = restartNeeded.get(key) ?? [];
    const base = {
      targetId,
      ...(loader === 'neoforge' ? { loader } : {}),
      mcVersion: facts.mcVersion,
      instanceName,
      restartNeeded: reasons,
      busy: busy !== null && busy.targetId === targetId ? busy.op : null,
      progress: busy !== null && busy.targetId === targetId ? busy.progress : null,
    };
    if (managed.kind !== 'ready') {
      const state: PlayGameState = managed.kind === 'no-prism' ? 'no-prism' : 'not-running';
      return {
        ...base,
        instance: managed.kind,
        gameDir: null,
        state,
        testWorld: null,
        world: null,
        seed: null,
        handled: null,
        canReload: false,
        label: PLAY_STATE_LABELS[state],
      };
    }
    const { info, status } = await readSession(managed.location.gameDir);
    const time = now();
    const running = isGameRunning(status, time);
    const testWorld = info?.world ?? null;
    let state: PlayGameState;
    if (running && status !== null) {
      state =
        status.state === 'world'
          ? status.world !== null && status.world === testWorld
            ? isGameWorldFolder(testWorld)
              ? 'game-world'
              : 'test-world'
            : 'other-world'
          : 'starting';
    } else {
      const started = launchedAt.get(key);
      // The starting window only applies before the first sign of life: a game that wrote any
      // status after the launch and then stopped is simply not running.
      const sawGame = status !== null && started !== undefined && status.time >= started;
      state =
        !sawGame && started !== undefined && time - started < STARTING_WINDOW_MS
          ? 'starting'
          : 'not-running';
    }
    const label =
      reasons.length > 0 && state !== 'not-running'
        ? RESTART_NEEDED_LABEL
        : PLAY_STATE_LABELS[state];
    return {
      ...base,
      instance: 'ready',
      gameDir: normalize(managed.location.gameDir),
      state,
      testWorld,
      world: running ? (status?.world ?? null) : null,
      seed: running && status?.state === 'world' ? (status.seed ?? null) : null,
      handled: playHandled(status?.handled ?? null),
      ...(running && status?.state === 'world' && status.player !== undefined
        ? { player: { ...status.player } }
        : {}),
      canReload: state === 'test-world' || state === 'game-world',
      label,
    };
  };

  const push = async (targetId: string): Promise<void> => {
    if (listeners.size === 0) return;
    const order = ++pushesStarted;
    let status: PlayStatus;
    try {
      status = await computeStatus(targetId, loaderOf(targetId));
    } catch {
      return;
    }
    if (order < newestPushed) return;
    newestPushed = order;
    const key = JSON.stringify(status);
    if (key === lastPushed) return;
    lastPushed = key;
    for (const listener of listeners) {
      try {
        listener(status);
      } catch {
        // A listener's failure must not stop the others.
      }
    }
  };

  const setProgress = (targetId: string, op: 'play' | 'reload' | 'restart', progress: string) => {
    busy = { targetId, op, progress };
    void push(targetId);
  };

  /** Writes `data` to `path` inside the game folder, creating its folder after the containment check. */
  const writeInGame = async (
    location: GameLocation,
    checked: Set<string>,
    path: string,
    data: Uint8Array,
  ): Promise<void> => {
    const folder = dirname(path);
    if (!checked.has(folder)) {
      await checkedFolderInGame(
        { fs, realpath: resolveReal },
        location,
        folder,
        'A test folder',
        true,
      );
      checked.add(folder);
    }
    await fs.writeFile(path, data);
  };

  /** Removes `path` after checking its folder is inside the game folder. */
  const removeInGame = async (location: GameLocation, path: string): Promise<void> => {
    if (!(await fs.exists(path))) return;
    await checkedFolderInGame(
      { fs, realpath: resolveReal },
      location,
      dirname(path),
      'A test folder',
    );
    await fs.remove(path);
  };

  /** Waits for the running game to close after a quit request; false when it does not. */
  const waitForQuit = async (
    gameDir: string,
    seq: number,
    install: () => Promise<boolean>,
  ): Promise<boolean> => {
    const deadline = now() + QUIT_WAIT_MS;
    for (;;) {
      const status = parseDevStatus(await readText(devPaths(gameDir).status));
      const time = now();
      const gone =
        !isGameRunning(status, time) ||
        (isHandled(status, seq) && status !== null && time - status.time >= QUIT_SETTLE_MS);
      if (gone && (await install())) return true;
      if (time >= deadline) return false;
      await sleep(QUIT_POLL_MS);
    }
  };

  const runPlay = async (input: PlayInput, op: 'play' | 'restart'): Promise<PlayResult> => {
    const { targetId } = input;
    // A Play names its loader; none is Fabric's (every Play before ADR 0159).
    const loader = loaderOf(targetId, input.loader ?? 'fabric');
    const neoforge = loader === 'neoforge';
    const facts = factsFor(targetId);
    const target = devFactsFor(targetId);
    const namespace = input.namespaces[0];
    if (namespace === undefined)
      throw new PlayFailure('bad-input', 'The project has no namespace.');
    let game: ReturnType<typeof checkedGame> | undefined;
    try {
      game = input.game === undefined ? undefined : checkedGame(input.game);
    } catch (error) {
      throw new PlayFailure('bad-input', messageOf(error));
    }
    const world = playWorldFolder(game === undefined ? 'test' : 'game', namespace);

    setProgress(targetId, op, 'Getting the test instance ready…');
    const root = await findPrismRoot(fs, deps.env, deps.settings);
    if (root === null) {
      throw new PlayFailure(
        'no-prism',
        'Prism Launcher was not found. Install Prism Launcher, sign in with your Microsoft account and start it once, then press Play again.',
      );
    }
    const [instancesDir] = (await readMmcConfig(fs, root)).instanceDirs;
    if (instancesDir === undefined) {
      throw new PlayFailure('no-prism', 'Prism Launcher has no instances folder.');
    }
    let created: { folder: string; instanceDir: string; created: boolean };
    let location: GameLocation;
    let neoforgeBuild = '';
    if (neoforge) {
      // NeoForge's test instance by its recipe (ADR 0159 D6): NeoForge's component for Prism from
      // the target's facts, the content jar alone.
      const recipe = await neoforgeRecipe(
        targetId,
        game === undefined ? 'test' : 'game',
        namespace,
        input.modId,
      );
      neoforgeBuild = recipe.loader.version ?? '';
      try {
        const made = await queue(locationPathKey(root), () =>
          ensureInstance(
            { fs, sha512, bytesOf: async () => input.jar, launcher: 'prism' },
            root,
            recipe,
          ),
        );
        created = made;
        location = managedLocation(root, made.instanceDir, made.folder, facts, {
          kind: 'neoforge',
          version: neoforgeBuild,
          gameDir: made.gameDir,
        });
      } catch (error) {
        throw new PlayFailure('instance-not-managed', messageOf(error));
      }
    } else {
      try {
        // The renderer makes a missing test instance through `instances.ensure` first (the offer
        // card, ADR 0133 D3); here it is only checked and brought up to date, in the launcher
        // folder's queue so the two never overlap (B765).
        created = await queue(locationPathKey(root), async () => {
          await fs.mkdirp(instancesDir);
          return createManagedInstance(fs, instancesDir, facts);
        });
      } catch (error) {
        throw new PlayFailure('instance-not-managed', messageOf(error));
      }
      location = managedLocation(root, created.instanceDir, created.folder, facts);
    }
    const checked = new Set<string>();
    const modsDir = await checkedFolderInGame(
      { fs, realpath: resolveReal },
      location,
      join(location.gameDir, 'mods'),
    );
    const gameDir = normalize(location.gameDir);
    checked.add(modsDir);

    // Everything that may download or fail is done before the game is asked to quit.
    const jar = neoforge
      ? await neoforgeJarFacts(input.jar, input.modId, neoforgeBuild, sha256)
      : await jarFacts(input.jar, input.modId, facts.api, sha256);
    const outputs = await hashOutputs(devSources(input.outputs), sha256);
    const split = splitAddOnOutputs(outputs, input.addOn?.namespaces ?? []);
    // **Play with it** (ADR 0151 R2, B1258): the changed copy goes in place of the mod, and the
    // add-on's files in the mod's namespaces, which are inside it, are not put above it (B1341).
    const changed = input.addOn?.changed;
    const copyRecord =
      changed === undefined || input.addOn === undefined
        ? undefined
        : changedCopyRecord(input.addOn.namespaces, split.base);
    if (changed !== undefined) split.base = [];
    if (input.addOn !== undefined && changed === undefined)
      setProgress(targetId, op, 'Getting the mod your add-on changes…');
    const base =
      input.addOn === undefined
        ? undefined
        : changed !== undefined
          ? { fileName: changed.fileName, id: ADD_ON_CHANGED_ID, bytes: changed.data }
          : await addOnBaseFile(input.addOn);
    let setup: ReturnType<typeof setupFunctionLines>;
    try {
      setup =
        game === undefined
          ? setupFunctionLines({ gameRules: target.dev.gameRules, items: input.items })
          : GAME_SETUP_FUNCTION;
    } catch (error) {
      throw new PlayFailure('bad-input', messageOf(error));
    }
    // NeoForge needs no Fabric API (its component conflicts with Fabric Loader).
    if (!neoforge) setProgress(targetId, op, 'Getting Fabric API…');
    const api = neoforge
      ? null
      : await cachedFabricApi({ fs, cacheDir: deps.cacheDir, download, sha512 }, facts.api);
    const appVersion = await deps.appVersion();

    const installDeps = { fs, sha512 };
    let apiState: FabricApiInstall['state'] = 'present';
    const install = async (): Promise<boolean> => {
      try {
        if (api !== null) {
          apiState = (await ensureFabricApi(installDeps, modsDir, facts.api, async () => api))
            .state;
        }
        await installContentJar(installDeps, modsDir, input.modId, input.jar);
        // An add-on's mod is installed as a modpack's extra mod (ADR 0151 D11, ADR 0046 D5).
        if (base !== undefined) {
          await installExtraMod(installDeps, modsDir, base.fileName, base.id, base.bytes);
        }
        await removeUnlistedInstalls(
          installDeps,
          modsDir,
          new Set([
            contentJarModsFileName(input.modId),
            ...(base === undefined ? [] : [base.fileName]),
          ]),
        );
        return true;
      } catch (error) {
        if (isLockError(error)) return false;
        throw error;
      }
    };

    const session = await readSession(gameDir);
    let restarted = false;
    if (isGameRunning(session.status, now())) {
      setProgress(targetId, op, 'Waiting for Minecraft to close…');
      const quit = nextRequest(sequence(session), 'quit');
      await writeInGame(location, checked, session.paths.request, text(quit));
      restarted = true;
      if (!(await waitForQuit(gameDir, quit.seq, install))) {
        throw new PlayFailure('game-not-closing', CLOSE_MINECRAFT_MESSAGE);
      }
    } else {
      setProgress(targetId, op, 'Installing the mod…');
      if (!(await install())) throw new PlayFailure('jar-locked', CLOSE_MINECRAFT_MESSAGE);
    }

    setProgress(targetId, op, 'Writing the test world files…');
    const paths = devPaths(gameDir);
    // Every Play clears the overlays: the new jar holds everything.
    await removeInGame(location, paths.overlay);
    await removeInGame(location, paths.resourcePack);
    await removeInGame(location, devDataPackPath(gameDir, world));
    await writeInGame(
      location,
      checked,
      join(paths.resourcePack, 'pack.mcmeta'),
      packMcmeta(target.packFormats.resource, DEV_PACK_DESCRIPTION),
    );
    const optionsPath = join(gameDir, 'options.txt');
    const options = await readText(optionsPath);
    const nextOptions = withDefaultOption(
      withResourcePack(options, DEV_RESOURCE_PACK_ID),
      ONBOARD_ACCESSIBILITY_KEY,
      'false',
    );
    if (nextOptions !== options) {
      await writeInGame(location, checked, optionsPath, textEncoder.encode(nextOptions));
    }
    await writeInGame(
      location,
      checked,
      paths.setup,
      textEncoder.encode(game === undefined ? setupFunctionText(setup) : gameSetupFunctionText()),
    );
    // An add-on's changes to its mod go above every mod (B1247): written as a Reload writes.
    const sources = new Map(input.outputs.map((file) => [file.path, file]));
    for (const file of split.base) {
      const source = sources.get(file.path);
      const relative = overlayTarget(file.path, world, target.dev.worldDataFolders);
      if (source === undefined || relative === undefined) continue;
      await writeInGame(
        location,
        checked,
        join(gameDir, ...relative.split('/')),
        await overlayBytes(source),
      );
    }
    if (split.base.some((file) => file.path.startsWith('data/'))) {
      await writeInGame(
        location,
        checked,
        join(devDataPackPath(gameDir, world), 'pack.mcmeta'),
        packMcmeta(target.packFormats.data, DEV_PACK_DESCRIPTION),
      );
    }
    await writeInGame(location, checked, paths.installed, text(playedRecord(jar, split)));
    // What the changed copy holds, so a Reload leaves the add-on's changes for the next Play.
    const copyPath = join(paths.dir, CHANGED_COPY_RECORD_FILE);
    if (copyRecord === undefined) await removeInGame(location, copyPath);
    else await writeInGame(location, checked, copyPath, textEncoder.encode(stableJson(copyRecord)));
    await writeInGame(
      location,
      checked,
      paths.info,
      text(devInfo({ namespaces: input.namespaces, target: targetId, world, appVersion })),
    );
    const latest = await readSession(gameDir);
    const playRequest = nextPlayRequest(sequence(latest), world, game);
    await writeInGame(location, checked, paths.play, text(playRequest));

    setProgress(targetId, op, 'Starting Prism Launcher…');
    restartNeeded.delete(slot(targetId, loader));
    const programs = await deps.settings.launcherPrograms();
    const program = await findLauncherProgram(fs, 'prism', root, deps.env, programs.prism);
    let launched = false;
    let note: string | null = null;
    if (program === null) {
      note = `Prism Launcher was not found, so it was not started. Start "${location.displayName}" from it.`;
    } else {
      try {
        await spawnLauncher(program, launchArguments(location.ref, deps.env));
        launched = true;
        launchedAt.set(slot(targetId, loader), now());
      } catch (error) {
        note = `Prism Launcher could not be started (${messageOf(error)}). Start "${location.displayName}" from it.`;
      }
    }
    return {
      ok: true,
      instanceName: location.displayName,
      instanceCreated: created.created,
      gameDir,
      world,
      restarted,
      launched,
      note,
      fabricApi: apiState,
      itemsLeftOut: setup.leftOut,
      seq: playRequest.seq,
    };
  };

  const runReload = async (input: ReloadInput): Promise<ReloadResult> => {
    const { targetId } = input;
    const loader = loaderOf(targetId, input.loader);
    const facts = factsFor(targetId);
    const target = devFactsFor(targetId);
    const managed = await findManaged(targetId, loader);
    if (managed.kind !== 'ready') {
      throw new PlayFailure('not-played', 'Press Play first: the test instance is not set up yet.');
    }
    const { location } = managed;
    const gameDir = normalize(location.gameDir);
    const session = await readSession(gameDir);
    const installed = parseInstalledDevRecord(await readText(session.paths.installed));
    if (installed === null || session.info === null) {
      throw new PlayFailure(
        'not-played',
        'Press Play first: the game has not been started from MCSuperMods.',
      );
    }
    const world = session.info.world;
    const status = session.status;
    if (!isGameRunning(status, now()) || status?.state !== 'world' || status.world !== world) {
      throw new PlayFailure(
        'not-in-world',
        isGameWorldFolder(world)
          ? 'Reload works while Minecraft is in your game. Press Play my game first.'
          : 'Reload works while Minecraft is in the test world. Press Play first.',
      );
    }
    setProgress(targetId, 'reload', 'Comparing your changes…');
    const outputs = await hashOutputs(devSources(input.outputs), sha256);
    // With an add-on's changed copy in the game (B1349), its files in the mod's namespaces are
    // inside that copy, which cannot be swapped while the game runs: none is written above it,
    // and a change to them waits for the next Play.
    const copy = parseChangedCopyRecord(
      await readText(join(session.paths.dir, CHANGED_COPY_RECORD_FILE)),
    );
    const copySplit = copy === null ? null : splitAddOnOutputs(outputs, copy.namespaces);
    const files = copySplit === null ? outputs : copySplit.jar;
    const copyRestart =
      copy === null || copySplit === null ? null : changedCopyRestart(copy, copySplit.base);
    const nextJar =
      input.jar === undefined
        ? { ...installed.jar, modId: input.modId }
        : loader === 'neoforge'
          ? await neoforgeJarFacts(
              input.jar,
              input.modId,
              (await neoforgeRecipe(targetId)).loader.version ?? '',
              sha256,
            )
          : await jarFacts(input.jar, input.modId, facts.api, sha256);
    const next = { jar: nextJar, files };
    const changes = guardEventOverlays(
      classifyChanges(installed, next, { worldDataFolders: target.dev.worldDataFolders }),
    );
    // An add-on's files Play wrote above the mods are in the overlay already (ADR 0151 D11):
    // unchanged, they neither ask for a restart nor reopen the world.
    const overlaid = new Set(
      files.filter((file) => installed.overlay[file.path] === file.sha256).map((f) => f.path),
    );
    const fresh = <T extends { path: string }>(list: readonly T[]): T[] =>
      list.filter((entry) => !overlaid.has(entry.path));
    const names = input.names ?? {};
    const restart: PlayRestartReason[] = fresh(changes.restart).map((reason) => ({
      reason: reason.reason,
      path: reason.path,
      ...(reason.from === undefined ? {} : { from: reason.from }),
      ...(reason.kind === undefined ? {} : { kind: reason.kind }),
      ...(reason.elementId === undefined ? {} : { elementId: reason.elementId }),
      text:
        loader === 'neoforge' && reason.reason === 'fabric-api-version'
          ? NEOFORGE_VERSION_CHANGED
          : restartReasonText(reason, plainName(reason, names)),
    }));
    if (copyRestart !== null) restart.push(copyRestart);
    const key = slot(targetId, loader);
    if (restart.length > 0) restartNeeded.set(key, restart);
    else restartNeeded.delete(key);

    const counts = {
      data: fresh(changes.reload.data).length,
      scripts: changes.reload.scripts.length,
      events: changes.reload.events.length,
      assets: fresh(changes.reload.assets).length,
      worldData: fresh(changes.reopenWorld).length,
      removed: changes.stale.length,
    };
    if (changes.pending === 0) {
      return {
        ok: true,
        action: 'none',
        seq: null,
        changes: 0,
        assets: false,
        counts,
        restart,
        message:
          restart.length > 0
            ? 'Nothing else to reload: the other changes need a restart.'
            : 'Nothing to reload: Minecraft already has your latest changes.',
      };
    }

    // Transpile every script before anything is written.
    const sources = new Map(input.outputs.map((file) => [file.path, file]));
    const writes: { path: string; data: Uint8Array }[] = [];
    const reloadable = [
      ...changes.reload.data,
      ...changes.reload.scripts,
      ...changes.reload.events,
      ...changes.reload.assets,
      ...changes.reopenWorld,
    ];
    for (const change of reloadable) {
      const file = sources.get(change.path);
      const relative = overlayTarget(change.path, world, target.dev.worldDataFolders);
      if (file === undefined || relative === undefined) continue;
      writes.push({
        path: join(gameDir, ...relative.split('/')),
        data: await overlayBytes(file),
      });
    }

    setProgress(targetId, 'reload', 'Writing your changes…');
    const checked = new Set<string>();
    for (const stale of changes.stale) {
      const relative = overlayTarget(stale, world, target.dev.worldDataFolders);
      if (relative !== undefined)
        await removeInGame(location, join(gameDir, ...relative.split('/')));
    }
    if (changes.reload.data.length > 0 || changes.reopenWorld.length > 0) {
      await writeInGame(
        location,
        checked,
        join(devDataPackPath(gameDir, world), 'pack.mcmeta'),
        packMcmeta(target.packFormats.data, DEV_PACK_DESCRIPTION),
      );
    }
    if (changes.reload.assets.length > 0) {
      await writeInGame(
        location,
        checked,
        join(session.paths.resourcePack, 'pack.mcmeta'),
        packMcmeta(target.packFormats.resource, DEV_PACK_DESCRIPTION),
      );
    }
    for (const write of writes) await writeInGame(location, checked, write.path, write.data);
    await writeInGame(
      location,
      checked,
      session.paths.installed,
      text({ ...installed, overlay: overlayAfterReload(changes, next) }),
    );
    const assets =
      changes.reload.assets.length > 0 || changes.stale.some((path) => path.startsWith('assets/'));
    const action = fresh(changes.reopenWorld).length > 0 ? 'reopen' : 'reload';
    const latest = await readSession(gameDir);
    const request: DevRequest = nextRequest(sequence(latest), action, {
      assets,
      changes: changes.pending,
    });
    await writeInGame(location, checked, session.paths.request, text(request));
    const plural = changes.pending === 1 ? 'change' : 'changes';
    return {
      ok: true,
      action,
      seq: request.seq,
      changes: changes.pending,
      assets,
      counts,
      restart,
      message:
        action === 'reopen'
          ? `Reopening ${isGameWorldFolder(world) ? 'your game' : 'the test world'} for ${changes.pending} ${plural}. New land shows only in new chunks.`
          : `Reloading ${changes.pending} ${plural} in Minecraft.`,
    };
  };

  /**
   * The file of the mod an add-on changes (ADR 0151 D11): a Modrinth file from the download
   * cache, checked against its pinned SHA-512, or the add-on's copy checked against the SHA-512
   * it was brought in with.
   */
  const addOnBaseFile = async (
    addOn: PlayAddOn,
  ): Promise<{ fileName: string; id: string; bytes: Uint8Array }> => {
    if ('modrinth' in addOn.base) {
      const mod = addOn.base.modrinth;
      try {
        const bytes = await cachedModrinthMod(
          { fs, cacheDir: deps.cacheDir, download, sha512 },
          mod,
        );
        return { fileName: mod.fileName, id: mod.projectId, bytes };
      } catch (error) {
        throw new PlayFailure('failed', messageOf(error));
      }
    }
    const { fileName, sha512: wanted, data } = addOn.base.original;
    if ((await sha512(data)) !== wanted) {
      throw new PlayFailure(
        'bad-input',
        `The copy of ${fileName} in your add-on has changed since it was brought in, so it was not installed.`,
      );
    }
    return { fileName, id: ADD_ON_ORIGINAL_ID, bytes: data };
  };

  /** The file as it goes to the overlay: scripts transpiled to JavaScript. */
  const overlayBytes = async (file: PlayOutputFile): Promise<Uint8Array> => {
    const bytes =
      file.contents instanceof Uint8Array
        ? file.contents
        : textEncoder.encode(stableJson(file.contents));
    if (!(file.path.startsWith('msm/') && file.path.endsWith('.ts'))) return bytes;
    const outcome = await deps.transpile(textDecoder.decode(bytes), file.path);
    if ('problems' in outcome) {
      const first = outcome.problems[0]?.message ?? 'it has errors';
      throw new PlayFailure('script-error', `The script ${file.path} could not be built: ${first}`);
    }
    return textEncoder.encode(outcome.js);
  };

  const guarded = async <R>(
    targetId: string,
    run: () => Promise<R>,
  ): Promise<R | PlayFailureResult> => {
    if (busy !== null) {
      return { ok: false, code: 'busy', message: 'Play or Reload is already running.' };
    }
    watchedTarget = targetId;
    try {
      return await run();
    } catch (error) {
      if (error instanceof PlayFailure)
        return { ok: false, code: error.code, message: error.message };
      return { ok: false, code: 'failed', message: messageOf(error) };
    } finally {
      busy = null;
      void push(targetId);
    }
  };

  const runFunction = async (input: PlayRunFunctionInput): Promise<{ seq: number }> => {
    const { targetId } = input;
    watchedTarget = targetId;
    if (busy !== null)
      throw new Error('Play or Reload is running: try again when it has finished.');
    const managed = await findManaged(targetId, loaderOf(targetId, input.loader));
    if (managed.kind !== 'ready') throw new Error(NO_PLAY_WORLD);
    const { location } = managed;
    const gameDir = normalize(location.gameDir);
    const session = await readSession(gameDir);
    const { info, status, request } = session;
    if (info === null || !isGameRunning(status, now()) || status?.state !== 'world') {
      throw new Error(NO_PLAY_WORLD);
    }
    // A Reload, reopen or quit the game has not handled yet would be lost under a new request.
    // An unanswered `run_function` is passed over: an older runtime never answers one.
    if (request !== null && request.action !== 'run_function' && !isHandled(status, request.seq)) {
      throw new Error('The game is still handling the last request: try again in a moment.');
    }
    if (measuring(gameDir, session)) throw new Error(MEASURING);
    const next = nextRunFunctionRequest(
      sequence(session),
      {
        function: input.function,
        dimension: input.dimension,
        position: [input.position[0], input.position[1], input.position[2]],
      },
      info.namespaces,
    );
    await writeInGame(location, new Set(), session.paths.request, text(next));
    void push(targetId);
    return { seq: next.seq };
  };

  const measure = async (input: PlayMeasureInput): Promise<{ seq: number }> => {
    const { targetId } = input;
    watchedTarget = targetId;
    if (busy !== null)
      throw new Error('Play or Reload is running: try again when it has finished.');
    if (!isMeasureSeconds(input.seconds)) throw new Error('A measure lasts 5 to 30 seconds.');
    const managed = await findManaged(targetId, loaderOf(targetId, input.loader));
    if (managed.kind !== 'ready') throw new Error(NO_PLAY_WORLD);
    const { location } = managed;
    const gameDir = normalize(location.gameDir);
    const session = await readSession(gameDir);
    const { info, status, request } = session;
    if (info === null || !isGameRunning(status, now()) || status?.state !== 'world') {
      throw new Error(NO_PLAY_WORLD);
    }
    if (request !== null && request.action !== 'run_function' && !isHandled(status, request.seq)) {
      throw new Error('The game is still handling the last request: try again in a moment.');
    }
    if (measuring(gameDir, session)) throw new Error(MEASURING);
    const trace = input.trace;
    if (trace !== null && !info.namespaces.some((ns) => trace.startsWith(`${ns}:`))) {
      throw new Error(
        `MCSuperMods only traces your project's own functions, and ${trace} is not one.`,
      );
    }
    const seq = nextSeq(sequence(session));
    await writeInGame(
      location,
      new Set(),
      session.paths.request,
      textEncoder.encode(stableJson(measureRequest(seq, input))),
    );
    measures.set(gameDir, { seq, at: now(), seconds: input.seconds });
    void push(targetId);
    return { seq };
  };

  const measureResult = async (
    targetId: string,
    seq: number,
    loader?: PlayLoader,
  ): Promise<PlayMeasureReport | null> => {
    const managed = await findManaged(targetId, loaderOf(targetId, loader));
    if (managed.kind !== 'ready') return null;
    return readMeasureResults({
      mcVersion: factsFor(targetId).mcVersion,
      seq,
      managedGameDir: managed.location.gameDir,
    });
  };

  const poll = (): void => {
    if (watchedTarget !== null) void push(watchedTarget);
  };

  return {
    async status(targetId, loader) {
      watchedTarget = targetId;
      return computeStatus(targetId, loaderOf(targetId, loader));
    },
    play: (input) => guarded(input.targetId, () => runPlay(input, 'play')),
    restart: (input) => guarded(input.targetId, () => runPlay(input, 'restart')),
    reload: (input) => guarded(input.targetId, () => runReload(input)),
    runFunction,
    measure,
    measureResult,
    async newTestWorld(targetId, namespace, kind = 'test', loader) {
      watchedTarget = targetId;
      try {
        const managed = await findManaged(targetId, loaderOf(targetId, loader));
        if (managed.kind !== 'ready') return { ok: true, renamedTo: null };
        const { location } = managed;
        const gameDir = normalize(location.gameDir);
        const { status } = await readSession(gameDir);
        if (isGameRunning(status, now())) {
          return {
            ok: false,
            code: 'game-running',
            message:
              kind === 'game'
                ? 'Close Minecraft first, then choose Start over again.'
                : 'Close Minecraft first, then choose New test world again.',
          };
        }
        const world = playWorldFolder(kind, namespace);
        const saves = join(gameDir, 'saves');
        if (!(await fs.exists(join(saves, world)))) return { ok: true, renamedTo: null };
        await checkedFolderInGame(
          { fs, realpath: resolveReal },
          location,
          saves,
          'The saves folder',
        );
        const existing = (await fs.readDir(saves)).map((entry) => entry.name);
        const renamedTo = oldWorldFolder(world, existing);
        await rename(join(saves, world), join(saves, renamedTo));
        return { ok: true, renamedTo };
      } catch (error) {
        return { ok: false, code: 'failed', message: messageOf(error) };
      } finally {
        void push(targetId);
      }
    },
    onStatus(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPolling(on) {
      if (on === polling) return;
      polling = on;
      if (on) {
        pollHandle = startInterval(poll, STATUS_POLL_MS);
        poll();
      } else if (pollHandle !== null) {
        stopInterval(pollHandle);
        pollHandle = null;
      }
    },
  };
}

/** Why `runFunction` cannot ask the game. */
const NO_PLAY_WORLD = 'Play’s game is not in a world: press Play, then try again.';
/** Why nothing else is asked while the game measures (the runtime's own line). */
const MEASURING = 'A measure is already under way; wait for it to finish.';

/** The `seq` of a `measure` request in `request.json`'s text, or `null`. */
function rawMeasureSeq(text: string | null): number | null {
  if (text === null) return null;
  try {
    const json: unknown = JSON.parse(text);
    if (typeof json !== 'object' || json === null) return null;
    const { action, seq } = json as Record<string, unknown>;
    return action === 'measure' && typeof seq === 'number' && Number.isSafeInteger(seq) && seq > 0
      ? seq
      : null;
  } catch {
    return null;
  }
}

/** One more than any `seq` written or handled, as `@msm/interop`'s requests count. */
function nextSeq(current: DevSequence): number {
  return nextRequest(current, 'reload').seq;
}

/** The status's `handled`, with only what the window reads. */
function playHandled(handled: DevStatus['handled']): PlayStatus['handled'] {
  if (handled === null) return null;
  return {
    seq: handled.seq,
    ok: handled.ok,
    ...(handled.message === undefined ? {} : { message: handled.message }),
    ...(handled.result === undefined ? {} : { result: handled.result }),
  };
}

function text(value: Parameters<typeof devFileText>[0]): Uint8Array {
  return textEncoder.encode(devFileText(value));
}

function sequence(session: {
  play: PlayRequest | null;
  request: DevRequest | null;
  measureSeq?: number | null;
  status: DevStatus | null;
}): DevSequence {
  const measureSeq = session.measureSeq ?? null;
  // A measure's request stands in as the request its seq came from, so a later one follows it.
  const request: DevRequest | null =
    session.request ??
    (measureSeq === null
      ? null
      : { format: 1, seq: measureSeq, action: 'reload', assets: false, changes: 0 });
  return { play: session.play, request, status: session.status };
}

/**
 * Moves events-only changes of kinds without events (potions, particles, additions) to the
 * restart list: their overlays are refused by the runtime (B369).
 */
function guardEventOverlays(changes: DevChanges): DevChanges {
  const keep = changes.reload.events.filter((change) =>
    EVENT_OVERLAY_KINDS.includes(definitionKind(change.path) ?? ''),
  );
  if (keep.length === changes.reload.events.length) return changes;
  const moved = changes.reload.events.filter((change) => !keep.includes(change));
  const restart: RestartReason[] = [
    ...changes.restart,
    ...moved.map((change) => {
      const kind = definitionKind(change.path);
      return {
        reason: 'definition-changed' as const,
        path: change.path,
        ...(kind === undefined ? {} : { kind }),
        ...(change.elementId === undefined ? {} : { elementId: change.elementId }),
      };
    }),
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    ...changes,
    reload: { ...changes.reload, events: keep },
    restart,
    pending: Math.max(0, changes.pending - moved.length),
  };
}
