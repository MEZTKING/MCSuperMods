/**
 * The dev session files of one-click Play and Reload (ADR 0084 D3, D5). They live in the
 * managed test instance's game folder, in `msm-dev/`, and are plain JSON with sorted keys:
 *
 * - `dev.json` ({@link DevInfo}): written by main at Play; its presence turns the runtime's
 *   dev mode on (client with an integrated server only, ADR 0084 D4).
 * - `play.json` ({@link PlayRequest}): a play request, handled once at the title screen: the
 *   test world (`msm-test-<ns>`), or Play my game (`msm-game-<ns>`, ADR 0116 D1) with the world
 *   setup's world preset, game mode and difficulty.
 * - `request.json` ({@link DevRequest}): a reload, reopen or quit request, or a request to run
 *   one of the project's `build/` functions at a spot (`run_function`, ADR 0145 D11).
 * - `status.json` ({@link DevStatus}): written by the runtime, read by main; in a world it
 *   carries where the player stands.
 * - `installed.json` ({@link InstalledDevRecord}): what the installed jar holds, written by
 *   main at Play (and its overlay part at each Reload).
 * - `setup.mcfunction` (see `setup-function.ts`) and the folder `overlay/`.
 *
 * Requests and status share one sequence: every request main writes carries a `seq` larger
 * than any written or handled before ({@link nextRequest}); the runtime reports the last
 * `seq` it handled in `status.json`.
 *
 * Pure: no file is read or written here. Main writes the files atomically.
 */

import { joinInstallPath } from '../minecraft-install/fs';
import { stableJson } from './types';

/** The dev folder inside the managed instance's game folder. */
export const DEV_FOLDER = 'msm-dev';
/** File names inside {@link DEV_FOLDER}. */
export const DEV_INFO_FILE = 'dev.json';
export const PLAY_REQUEST_FILE = 'play.json';
export const DEV_REQUEST_FILE = 'request.json';
export const DEV_STATUS_FILE = 'status.json';
export const INSTALLED_DEV_FILE = 'installed.json';
export const SETUP_FUNCTION_FILE = 'setup.mcfunction';
/** The overlay folder inside {@link DEV_FOLDER}: `overlay/msm/<ns>/...` (ADR 0084 D6). */
export const OVERLAY_FOLDER = 'overlay';
/** The folder pack name, both `resourcepacks/msm-dev/` and `saves/<world>/datapacks/msm-dev/`. */
export const DEV_PACK_FOLDER = 'msm-dev';
/**
 * The overlay data pack Measure in Minecraft puts in the open world's `datapacks/` while it
 * reads the ticks without the project's tick functions (ADR 0154 D7): the runtime's
 * `DevMeasure.PAUSE_PACK`, the same name (pinned by `dev-measure-pause-pack.test.ts`). The
 * runtime deletes it when the server stops and at the next dev-mode start; a crash between
 * them leaves it in the world, so Export as a Map leaves it out (ADR 0154 F7).
 */
export const DEV_MEASURE_PAUSE_PACK = 'msm_dev_measure_pause';
/** The `options.txt` id of the dev resource pack. */
export const DEV_RESOURCE_PACK_ID = `file/${DEV_PACK_FOLDER}`;

/** The format number every dev file carries. */
export const DEV_FILE_FORMAT = 1;

/** A status older than this means the game is not running (ADR 0084 D5). */
export const GAME_RUNNING_STALE_MS = 10_000;
/** How long Play waits for a quit request to be honoured (ADR 0084 D5). */
export const QUIT_WAIT_MS = 30_000;
/** How often the runtime polls `request.json` and writes `status.json`, in client ticks. */
export const REQUEST_POLL_TICKS = 10;
export const STATUS_WRITE_TICKS = 40;

/** A namespace as used in ids and the world folder name. */
const NAMESPACE = /^[a-z0-9_.-]{1,64}$/;
/** A world folder name the app writes: one safe segment. */
const WORLD_FOLDER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** `dev.json`. */
export interface DevInfo {
  format: 1;
  /** The project's namespaces; the first is the project's own. */
  namespaces: string[];
  /** The target id, for example `mc-<version>`. */
  target: string;
  /** The test world's folder name in `saves/`. */
  world: string;
  /** The app's version, for log lines and support. */
  appVersion: string;
}

/** Which world a Play opens: the test world (ADR 0084) or the game (Play my game, ADR 0116 D1). */
export type PlayKind = 'test' | 'game';

/** A game mode as the world setup and `play.json` name it. */
export type PlayGameMode = 'survival' | 'creative' | 'adventure' | 'spectator';
/** A difficulty as the world setup and `play.json` name it. */
export type PlayDifficulty = 'peaceful' | 'easy' | 'normal' | 'hard';

export const PLAY_GAME_MODES: readonly PlayGameMode[] = [
  'survival',
  'creative',
  'adventure',
  'spectator',
];
export const PLAY_DIFFICULTIES: readonly PlayDifficulty[] = ['peaceful', 'easy', 'normal', 'hard'];

/**
 * How Play my game makes a new world (ADR 0116 D1): the world setup's world preset (from the
 * content jar's data, or a dev data pack placed in the world folder before creation, B547 Y15),
 * its game mode and difficulty. The runtime adds structures on, no bonus chest, commands on and
 * a random seed; no test area, chests or game rule changes.
 */
export interface PlayGame {
  /** The world preset id, `<ns>:<path>`: the world setup's own id, or `minecraft:normal`. */
  preset: string;
  gameMode: PlayGameMode;
  difficulty: PlayDifficulty;
}

/**
 * `play.json`: open (or create) {@link PlayRequest.world} once at the title screen. Without
 * `kind` (or with `test`) it is the test world; with `kind: 'game'` it is Play my game and
 * carries {@link PlayGame}'s fields.
 */
export interface PlayRequest {
  format: 1;
  seq: number;
  world: string;
  kind?: PlayKind;
  preset?: string;
  gameMode?: PlayGameMode;
  difficulty?: PlayDifficulty;
}

/** What a {@link DevRequest} asks for. */
export type DevRequestAction = 'reload' | 'reopen' | 'quit' | 'run_function';

/** The folder of a namespace's functions that `run_function` may run (ADR 0145 D11). */
export const BUILD_FUNCTION_FOLDER = 'build';
/**
 * The furthest a `run_function` position may be from the world's centre on any axis, in blocks.
 * The runtime refuses anything beyond it.
 */
export const RUN_FUNCTION_MAX_COORDINATE = 30_000_000;

/** What a `run_function` request names (ADR 0145 D11). */
export interface RunFunctionSpot {
  /**
   * The function to run, `<namespace>:build/<path>`. A turned building is another function
   * (`<namespace>:build/<path>/turned_90`), not a field.
   */
  function: string;
  /** The dimension to run it in, for example `minecraft:overworld`. */
  dimension: string;
  /** Where to run it: x, y, z in blocks (fractions allowed). */
  position: [number, number, number];
}

/**
 * `request.json`.
 *
 * - `reload`: `/reload` on the integrated server, then `reloadResourcePacks()` when `assets`.
 * - `reopen`: save, leave and reopen the world (which loads every data pack afresh), then
 *   `reloadResourcePacks()` when `assets`.
 * - `quit`: save, leave the world and stop the game.
 * - `run_function` (runtimes after 1.5.28, ADR 0145 D11): run `function` on the integrated
 *   server, as the server at permission level 2, positioned at `position` in `dimension`. Only
 *   `<namespace>:build/...` of one of `dev.json`'s namespaces is run; anything else is refused
 *   with the reason in `handled.message`. The answer (`handled.result` `started`) comes when the
 *   function has returned: a building's later parts then run by themselves over the next ticks
 *   (ADR 0145 A3). An older runtime does not know the action and never answers.
 */
export interface DevRequest {
  format: 1;
  seq: number;
  action: DevRequestAction;
  /** Resource pack files changed: reload the client's resources too. */
  assets: boolean;
  /** How many files changed, for the chat line "MCSuperMods: reloaded (N changes)". */
  changes: number;
  /** `run_function` only: the function to run ({@link RunFunctionSpot.function}). */
  function?: string;
  /** `run_function` only: the dimension to run it in. */
  dimension?: string;
  /** `run_function` only: where to run it. */
  position?: [number, number, number];
}

/** Where the game is, as the runtime reports it. */
export type DevGameState = 'title' | 'loading' | 'world';

/** The outcome of the last request the runtime handled. */
export interface DevHandled {
  seq: number;
  ok: boolean;
  /** A plain-language line when `ok` is false. */
  message?: string;
  /**
   * For a `run_function` request that was run: `started`, written when the function has
   * returned (the first part of a building; the rest follows by itself).
   */
  result?: DevHandledResult;
}

/** What a handled `run_function` request reports beside `ok`. */
export type DevHandledResult = 'started';

/** Where the player stands, as the runtime reports it in `status.json`. */
export interface DevPlayer {
  /** The dimension's id, for example `minecraft:the_nether`. */
  dimension: string;
  x: number;
  y: number;
  z: number;
}

/** `status.json`, written by the runtime every {@link STATUS_WRITE_TICKS} ticks. */
export interface DevStatus {
  format: 1;
  state: DevGameState;
  /** The open world's folder name, or `null` outside a world. */
  world: string | null;
  /** The last handled play request or request, or `null` before any. */
  handled: DevHandled | null;
  /** When the runtime wrote the file, in milliseconds since the epoch. */
  time: number;
  /** The runtime's version. */
  runtime: string;
  /**
   * The open world's seed as a decimal string (a 64-bit number), written by runtime 1.5.4 and
   * later while in a world (B554); absent outside a world or from an older runtime.
   */
  seed?: string;
  /**
   * Where the player stands, written by runtimes after 1.5.28 while a player is in the world
   * (ADR 0145 D11, "Where I am standing now"); absent outside a world or from an older runtime.
   * As old as the status: up to {@link STATUS_WRITE_TICKS} ticks.
   */
  player?: DevPlayer;
}

/** One file of the installed jar or the overlay, by its jar path. */
export interface DevFileHash {
  /** Lower-case hex SHA-256 of the file as lowered (see `hashOutputs`). */
  sha256: string;
  /**
   * For definitions (`msm/<ns>/<kind>/<path>.json`) and `assets/<ns>/sounds.json`: the
   * SHA-256 of the part only a restart can change (a definition without `events`; the sorted
   * sound event keys).
   */
  frozen?: string;
  /** The element the file came from, when known (to name it in restart reasons). */
  element?: string;
}

/** Jar-level facts that need a restart when they change. */
export interface DevJarFacts {
  modId: string;
  /** The nested runtime's version. */
  runtime: string;
  /** The Fabric API version installed with it. */
  fabricApi: string;
  /** SHA-256 of the jar's `fabric.mod.json`. */
  modJson: string;
}

/** `installed.json`. */
export interface InstalledDevRecord {
  format: 1;
  jar: DevJarFacts;
  /** Every output file in the installed jar, by jar path. */
  files: Record<string, DevFileHash>;
  /**
   * What the last Reload wrote (overlay, data pack folder and resource pack folder), by jar
   * path, as SHA-256. Emptied at every Play.
   */
  overlay: Record<string, string>;
}

/** The paths of the dev files under a game folder. */
export interface DevPaths {
  dir: string;
  info: string;
  play: string;
  request: string;
  status: string;
  installed: string;
  setup: string;
  overlay: string;
  resourcePack: string;
}

/** Paths of the dev files in `gameDir` (the managed instance's `.minecraft` folder). */
export function devPaths(gameDir: string): DevPaths {
  const dir = joinInstallPath(gameDir, DEV_FOLDER);
  return {
    dir,
    info: joinInstallPath(dir, DEV_INFO_FILE),
    play: joinInstallPath(dir, PLAY_REQUEST_FILE),
    request: joinInstallPath(dir, DEV_REQUEST_FILE),
    status: joinInstallPath(dir, DEV_STATUS_FILE),
    installed: joinInstallPath(dir, INSTALLED_DEV_FILE),
    setup: joinInstallPath(dir, SETUP_FUNCTION_FILE),
    overlay: joinInstallPath(dir, OVERLAY_FOLDER),
    resourcePack: joinInstallPath(gameDir, 'resourcepacks', DEV_PACK_FOLDER),
  };
}

/** The world's dev data pack folder: `saves/<world>/datapacks/msm-dev`. */
export function devDataPackPath(gameDir: string, world: string): string {
  return joinInstallPath(gameDir, 'saves', assertWorldFolder(world), 'datapacks', DEV_PACK_FOLDER);
}

/** The test world's folder name: `msm-test-<namespace>`. */
export function devWorldFolder(namespace: string): string {
  if (!NAMESPACE.test(namespace)) {
    throw new Error(`${JSON.stringify(namespace)} is not a valid namespace.`);
  }
  return `msm-test-${namespace}`;
}

/** The start of Play my game's world folder names. */
export const GAME_WORLD_PREFIX = 'msm-game-';

/** Play my game's world folder name: `msm-game-<namespace>` (ADR 0116 D1; one per project and target). */
export function gameWorldFolder(namespace: string): string {
  if (!NAMESPACE.test(namespace)) {
    throw new Error(`${JSON.stringify(namespace)} is not a valid namespace.`);
  }
  return `${GAME_WORLD_PREFIX}${namespace}`;
}

/** The world folder of a Play of `kind`: {@link devWorldFolder} or {@link gameWorldFolder}. */
export function playWorldFolder(kind: PlayKind, namespace: string): string {
  return kind === 'game' ? gameWorldFolder(namespace) : devWorldFolder(namespace);
}

/** Whether `world` is a Play my game world (`msm-game-` and at least one more character). */
export function isGameWorldFolder(world: string): boolean {
  return (
    WORLD_FOLDER.test(world) &&
    world.startsWith(GAME_WORLD_PREFIX) &&
    world.length > GAME_WORLD_PREFIX.length
  );
}

/** A namespaced id as the request and the status carry it. */
const RESOURCE_ID = /^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,256}$/;

function isResourceId(id: string): boolean {
  return RESOURCE_ID.test(id) && !id.includes('//') && !id.endsWith('/') && !id.includes(':/');
}

/**
 * Whether `id` is a function `run_function` runs: `<namespace>:build/<path>`, and, when
 * `namespaces` is given, of one of them (the project's, as in `dev.json`).
 */
export function isBuildFunctionId(id: string, namespaces?: readonly string[]): boolean {
  if (!isResourceId(id)) return false;
  const colon = id.indexOf(':');
  if (!id.startsWith(`${BUILD_FUNCTION_FOLDER}/`, colon + 1)) return false;
  return namespaces === undefined || namespaces.includes(id.slice(0, colon));
}

function isCoordinate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Math.abs(value) <= RUN_FUNCTION_MAX_COORDINATE
  );
}

function isPosition(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(isCoordinate);
}

/** A world preset id as `play.json` carries it. */
const PRESET_ID = /^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,256}$/;

/** Whether `id` is a world preset id `play.json` may carry. */
export function isPresetId(id: string): boolean {
  return PRESET_ID.test(id) && !id.includes('//') && !id.endsWith('/');
}

/**
 * The folder an old test world is renamed to by "New test world": `<world>-old-<n>` with the
 * smallest `n` from 1 not among `existing` (folder names in `saves/`). Never deletes.
 */
export function oldWorldFolder(world: string, existing: Iterable<string>): string {
  assertWorldFolder(world);
  const taken = new Set(existing);
  for (let n = 1; ; n++) {
    const name = `${world}-old-${n}`;
    if (!taken.has(name)) return name;
  }
}

function assertWorldFolder(world: string): string {
  if (!WORLD_FOLDER.test(world) || world === '.' || world === '..') {
    throw new Error(`${JSON.stringify(world)} is not a valid world folder name.`);
  }
  return world;
}

/**
 * Whether the game is running: a status written less than {@link GAME_RUNNING_STALE_MS}
 * before `now` (a time slightly ahead of `now` counts as fresh). `null` is not running.
 */
export function isGameRunning(status: DevStatus | null, now: number): boolean {
  if (status === null) return false;
  return now - status.time < GAME_RUNNING_STALE_MS;
}

/** Whether the runtime has handled the request with this `seq` (or a later one). */
export function isHandled(status: DevStatus | null, seq: number): boolean {
  return (status?.handled?.seq ?? 0) >= seq;
}

/** The sequence state {@link nextRequest} and {@link nextPlayRequest} continue from. */
export interface DevSequence {
  play?: PlayRequest | null;
  request?: DevRequest | null;
  status?: DevStatus | null;
}

function nextSeq(current: DevSequence): number {
  return (
    Math.max(
      0,
      current.play?.seq ?? 0,
      current.request?.seq ?? 0,
      current.status?.handled?.seq ?? 0,
    ) + 1
  );
}

/**
 * The next `request.json`: its `seq` is one more than any written or handled. A `run_function`
 * request is made by {@link nextRunFunctionRequest}.
 */
export function nextRequest(
  current: DevSequence,
  action: Exclude<DevRequestAction, 'run_function'>,
  options: { assets?: boolean; changes?: number } = {},
): DevRequest {
  const changes = options.changes ?? 0;
  if (!Number.isInteger(changes) || changes < 0) {
    throw new Error('changes must be a whole number of 0 or more.');
  }
  return {
    format: DEV_FILE_FORMAT,
    seq: nextSeq(current),
    action,
    assets: options.assets ?? false,
    changes,
  };
}

/**
 * The next `request.json` asking the runtime to run a building's function at a spot (ADR 0145
 * D11). Throws for a function that is not `<namespace>:build/...` (of `namespaces` when given),
 * a dimension that is not an id, or a position that is not three numbers within
 * {@link RUN_FUNCTION_MAX_COORDINATE}.
 */
export function nextRunFunctionRequest(
  current: DevSequence,
  spot: RunFunctionSpot,
  namespaces?: readonly string[],
): DevRequest {
  if (!isBuildFunctionId(spot.function, namespaces)) {
    throw new Error(
      `${JSON.stringify(spot.function)} is not a build function of this project (<namespace>:${BUILD_FUNCTION_FOLDER}/...).`,
    );
  }
  if (!isResourceId(spot.dimension)) {
    throw new Error(`${JSON.stringify(spot.dimension)} is not a dimension id.`);
  }
  if (!isPosition(spot.position)) {
    throw new Error('position must be three numbers inside the world.');
  }
  return {
    format: DEV_FILE_FORMAT,
    seq: nextSeq(current),
    action: 'run_function',
    assets: false,
    changes: 0,
    function: spot.function,
    dimension: spot.dimension,
    position: [spot.position[0], spot.position[1], spot.position[2]],
  };
}

/**
 * The next `play.json`, sharing the sequence with {@link nextRequest}. With `game` it is a Play
 * my game request, whose world must be a {@link gameWorldFolder}.
 */
export function nextPlayRequest(current: DevSequence, world: string, game?: PlayGame): PlayRequest {
  const base: PlayRequest = {
    format: DEV_FILE_FORMAT,
    seq: nextSeq(current),
    world: assertWorldFolder(world),
  };
  if (game === undefined) return base;
  if (!isGameWorldFolder(world)) {
    throw new Error(`${JSON.stringify(world)} is not a game world folder (msm-game-<namespace>).`);
  }
  return { ...base, kind: 'game', ...checkedGame(game) };
}

/** `game` checked: a preset id, a known game mode and difficulty. Throws otherwise. */
export function checkedGame(game: PlayGame): PlayGame {
  if (!isPresetId(game.preset)) {
    throw new Error(`${JSON.stringify(game.preset)} is not a world type id.`);
  }
  if (!PLAY_GAME_MODES.includes(game.gameMode)) {
    throw new Error(`${JSON.stringify(game.gameMode)} is not a game mode.`);
  }
  if (!PLAY_DIFFICULTIES.includes(game.difficulty)) {
    throw new Error(`${JSON.stringify(game.difficulty)} is not a difficulty.`);
  }
  return { preset: game.preset, gameMode: game.gameMode, difficulty: game.difficulty };
}

/** A fresh `installed.json` for a Play (the overlay is empty: the new jar holds everything). */
export function installedDevRecord(
  jar: DevJarFacts,
  files: Readonly<Record<string, DevFileHash>>,
): InstalledDevRecord {
  return { format: DEV_FILE_FORMAT, jar: { ...jar }, files: { ...files }, overlay: {} };
}

/** A `dev.json`. */
export function devInfo(input: Omit<DevInfo, 'format'>): DevInfo {
  if (input.namespaces.length === 0) throw new Error('A dev session needs a namespace.');
  for (const namespace of input.namespaces) {
    if (!NAMESPACE.test(namespace)) {
      throw new Error(`${JSON.stringify(namespace)} is not a valid namespace.`);
    }
  }
  return {
    format: DEV_FILE_FORMAT,
    namespaces: [...input.namespaces],
    target: input.target,
    world: assertWorldFolder(input.world),
    appVersion: input.appVersion,
  };
}

/** Any dev file as text: sorted keys, 2-space, ending in a newline. */
export function devFileText(
  value: DevInfo | PlayRequest | DevRequest | DevStatus | InstalledDevRecord,
): string {
  return stableJson(value);
}

// ---- Parsing. Every parser returns null on a missing, unreadable or invalid file. ----

type Obj = Record<string, unknown>;

function parseObject(text: string | null): Obj | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const obj = value as Obj;
    return obj.format === DEV_FILE_FORMAT ? obj : null;
  } catch {
    return null;
  }
}

function isSeq(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isHex64(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

/** Parses `dev.json`. */
export function parseDevInfo(text: string | null): DevInfo | null {
  const obj = parseObject(text);
  if (obj === null) return null;
  const { namespaces, target, world, appVersion } = obj;
  if (
    !Array.isArray(namespaces) ||
    namespaces.length === 0 ||
    !namespaces.every((ns) => isString(ns) && NAMESPACE.test(ns)) ||
    !isString(target) ||
    !isString(world) ||
    !WORLD_FOLDER.test(world) ||
    !isString(appVersion)
  ) {
    return null;
  }
  return { format: 1, namespaces: [...(namespaces as string[])], target, world, appVersion };
}

/** Parses `play.json` (as the runtime: a `game` request needs every game field and a game folder). */
export function parsePlayRequest(text: string | null): PlayRequest | null {
  const obj = parseObject(text);
  if (obj === null || !isSeq(obj.seq) || !isString(obj.world) || !WORLD_FOLDER.test(obj.world)) {
    return null;
  }
  const base = { format: 1 as const, seq: obj.seq, world: obj.world };
  if (obj.kind === undefined || obj.kind === null || obj.kind === 'test') return base;
  if (obj.kind !== 'game' || !isGameWorldFolder(obj.world)) return null;
  const { preset, gameMode, difficulty } = obj;
  if (
    !isString(preset) ||
    !isPresetId(preset) ||
    !PLAY_GAME_MODES.includes(gameMode as PlayGameMode) ||
    !PLAY_DIFFICULTIES.includes(difficulty as PlayDifficulty)
  ) {
    return null;
  }
  return {
    ...base,
    kind: 'game',
    preset,
    gameMode: gameMode as PlayGameMode,
    difficulty: difficulty as PlayDifficulty,
  };
}

/** Parses `request.json`. */
export function parseDevRequest(text: string | null): DevRequest | null {
  const obj = parseObject(text);
  if (obj === null || !isSeq(obj.seq)) return null;
  const { action, assets, changes } = obj;
  if (
    action !== 'reload' &&
    action !== 'reopen' &&
    action !== 'quit' &&
    action !== 'run_function'
  ) {
    return null;
  }
  if (typeof assets !== 'boolean') return null;
  if (typeof changes !== 'number' || !Number.isSafeInteger(changes) || changes < 0) return null;
  const base: DevRequest = { format: 1, seq: obj.seq, action, assets, changes };
  if (action !== 'run_function') return base;
  // As the runtime: any function id parses (one outside `build/` is refused with a reason).
  const { function: fn, dimension, position } = obj;
  if (!isString(fn) || !isResourceId(fn) || !isString(dimension) || !isResourceId(dimension)) {
    return null;
  }
  if (!isPosition(position)) return null;
  return { ...base, function: fn, dimension, position: [position[0], position[1], position[2]] };
}

/** Parses `status.json`. */
export function parseDevStatus(text: string | null): DevStatus | null {
  const obj = parseObject(text);
  if (obj === null) return null;
  const { state, world, handled, time, runtime } = obj;
  if (state !== 'title' && state !== 'loading' && state !== 'world') return null;
  if (world !== null && !(isString(world) && WORLD_FOLDER.test(world))) return null;
  if (typeof time !== 'number' || !Number.isFinite(time) || !isString(runtime)) return null;
  const seed = obj.seed;
  if (seed !== undefined && !(isString(seed) && /^-?\d{1,20}$/.test(seed))) return null;
  let parsedHandled: DevHandled | null = null;
  if (handled !== null) {
    if (typeof handled !== 'object' || Array.isArray(handled)) return null;
    const h = handled as Obj;
    if (!isSeq(h.seq) || typeof h.ok !== 'boolean') return null;
    if (h.message !== undefined && !isString(h.message)) return null;
    if (h.result !== undefined && h.result !== 'started') return null;
    parsedHandled = {
      seq: h.seq,
      ok: h.ok,
      ...(isString(h.message) ? { message: h.message } : {}),
      ...(h.result === 'started' ? { result: h.result } : {}),
    };
  }
  let player: DevPlayer | undefined;
  if (obj.player !== undefined && obj.player !== null) {
    if (typeof obj.player !== 'object' || Array.isArray(obj.player)) return null;
    const p = obj.player as Obj;
    if (!isString(p.dimension) || !isResourceId(p.dimension)) return null;
    if (![p.x, p.y, p.z].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    player = { dimension: p.dimension, x: p.x as number, y: p.y as number, z: p.z as number };
  }
  return {
    format: 1,
    state,
    world,
    handled: parsedHandled,
    time,
    runtime,
    ...(isString(seed) ? { seed } : {}),
    ...(player === undefined ? {} : { player }),
  };
}

/** Parses `installed.json`; invalid entries make the whole record invalid. */
export function parseInstalledDevRecord(text: string | null): InstalledDevRecord | null {
  const obj = parseObject(text);
  if (obj === null) return null;
  const { jar, files, overlay } = obj;
  if (typeof jar !== 'object' || jar === null || Array.isArray(jar)) return null;
  const j = jar as Obj;
  if (!isString(j.modId) || !isString(j.runtime) || !isString(j.fabricApi) || !isHex64(j.modJson)) {
    return null;
  }
  if (typeof files !== 'object' || files === null || Array.isArray(files)) return null;
  if (typeof overlay !== 'object' || overlay === null || Array.isArray(overlay)) return null;
  const outFiles: Record<string, DevFileHash> = {};
  for (const [path, entry] of Object.entries(files)) {
    if (!isJarPath(path) || typeof entry !== 'object' || entry === null) return null;
    const e = entry as Obj;
    if (!isHex64(e.sha256) || (e.frozen !== undefined && !isHex64(e.frozen))) return null;
    if (e.element !== undefined && !isString(e.element)) return null;
    outFiles[path] = {
      sha256: e.sha256,
      ...(isHex64(e.frozen) ? { frozen: e.frozen } : {}),
      ...(isString(e.element) ? { element: e.element } : {}),
    };
  }
  const outOverlay: Record<string, string> = {};
  for (const [path, sha] of Object.entries(overlay)) {
    if (!isJarPath(path) || !isHex64(sha)) return null;
    outOverlay[path] = sha;
  }
  return {
    format: 1,
    jar: { modId: j.modId, runtime: j.runtime, fabricApi: j.fabricApi, modJson: j.modJson },
    files: outFiles,
    overlay: outOverlay,
  };
}

/** A relative POSIX path inside the jar: no empty, `.` or `..` segments, no backslashes. */
export function isJarPath(path: string): boolean {
  if (path === '' || path.includes('\\') || path.startsWith('/')) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}
