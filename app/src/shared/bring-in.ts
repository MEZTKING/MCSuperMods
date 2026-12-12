/**
 * The types of Bring in a pack or mod's main side (ADR 0151 D1, D2, D3, D7 and D10; B1240): what
 * the window asks of `bringIn:*` and `onlinePacks:*` and what main answers. The checks are
 * `./bring-in-contract.ts`'s. Every list has a longest length and every text a longest size.
 *
 * Brought-in files are untrusted data: main reads them only in the bring-in utility process,
 * every path is checked against the pack's root, nested archives are listed and never opened,
 * and class files are read for their names only (the class's own and its `@Mixin` targets).
 * Asset and kept files are copied by the process from the archive into the new mod; their
 * bytes never cross to the window, but for the files **Add to my open mod** reads.
 *
 * @packageDocumentation
 */

import type {
  ModMeta,
  ModrinthHit,
  ModrinthProjectDetails,
  ModrinthSearchResult,
  ModrinthVersion,
  MrpackIndex,
  PackIdentity,
  PackKind,
  PackMeta,
} from '@msm/interop';

/** The most files one `bringIn:read` asks for. */
export const BRING_IN_READ_MAX_PATHS = 64;
/** The most bytes one `bringIn:read` answer carries in all; a larger file comes in parts. */
export const BRING_IN_ANSWER_MAX_BYTES = 32 * 1024 * 1024;
/** The most entries a listing carries (ADR 0151 D2's 100,000 entries). */
export const BRING_IN_ENTRIES_MAX = 100_000;
/** The most files and copy instructions one `bringIn:writeProject` plan carries. */
export const BRING_IN_PLAN_MAX = 200_000;
/** The most characters of one element file in a plan (64 MB, D2's largest file). */
export const BRING_IN_PLAN_TEXT_MAX = 64 * 1024 * 1024;
/** The largest original kept in the new mod's `original/` folder (ADR 0151 D7). */
export const BRING_IN_ORIGINAL_MAX_BYTES = 256 * 1024 * 1024;
/** The most game sources listed. */
export const BRING_IN_GAME_SOURCES_MAX = 20_000;
/** The most Mixin classes named in an answer (a mod with more lists the first ones). */
export const BRING_IN_MIXIN_CLASSES_MAX = 8192;
/** The longest sentence an answer carries. */
export const BRING_IN_TEXT_MAX = 2000;

/** The project folders a plan's files may be written below (core's layout). */
export const BRING_IN_PROJECT_FILE = 'msm.project.json';
/** Elements go below `content/` (core's `CONTENT_DIR`). */
export const BRING_IN_CONTENT_DIR = 'content';
/** Assets and kept files go below `assets/` (core's `ASSETS_DIR`). */
export const BRING_IN_ASSETS_DIR = 'assets';
/** The copy of the original file, never exported (ADR 0151 D7). */
export const BRING_IN_ORIGINAL_DIR = 'original';

/** What a file of a pack is, from its name, for the review's counts. */
export type BringInFileKind =
  | 'json'
  | 'mcmeta'
  | 'function'
  | 'structure'
  | 'picture'
  | 'sound'
  | 'text'
  | 'shader'
  | 'font'
  | 'class'
  | 'archive'
  | 'other';

/** One file of an opened pack, its path relative to the pack's root. */
export interface BringInEntry {
  path: string;
  size: number;
  kind: BringInFileKind;
  /** An archive inside the pack: listed by name and size, never opened. */
  nested: boolean;
  /** Larger than D2's 64 MB a file: listed, never read. */
  tooLarge: boolean;
}

/** A file left out of what comes in (junk, or beside the pack's folder), with its full path. */
export interface BringInLeftOut {
  path: string;
  size: number;
}

/** Where the thing to open is. */
export type BringInSource =
  /** Main shows the open dialog for a `.zip` or `.jar`, or the folder picker. */
  | { type: 'pick'; what: 'file' | 'folder' }
  /** A file or folder the window already holds the path of (a drop on the window). */
  | { type: 'path'; path: string }
  /** One of `bringIn:gameSources`' ids. */
  | { type: 'game'; id: string }
  /** A file `onlinePacks:download` put in the download cache. */
  | { type: 'download'; sha512: string; fileName: string };

/** `bringIn:open`. */
export interface BringInOpenRequest {
  source: BringInSource;
  /** Names the `bringIn:progressChanged` events of this opening (reading a large file). */
  progressId?: string;
  /**
   * `modpack`: the Modpack Studio's **Bring in a modpack…** (ADR 0151 R3, B1343): a Modrinth
   * modpack (`.mrpack`) opens with its index read, anything else is refused; the picker offers
   * `.mrpack` files. Left out, a modpack is refused with `kind` `modpack`.
   */
  accept?: 'modpack';
}

/** Which side a Mixin class runs on, from the configuration's list it is in. */
export type BringInMixinSide = 'both' | 'client' | 'server';

/** One Mixin class, named and never read past its names. */
export interface BringInMixinClass {
  /** The class's dotted name as the configuration lists it. */
  name: string;
  side: BringInMixinSide;
  /** The classes its `@Mixin` names, dotted; `null` when its class file is missing or unreadable. */
  targets: string[] | null;
}

/** One Mixin configuration of a mod. */
export interface BringInMixinConfig {
  /** Its path in the jar. */
  config: string;
  environment: string | null;
  package: string | null;
  classes: BringInMixinClass[];
  /** The configuration could not be read. */
  unreadable: boolean;
}

/** What a mod says about itself (ADR 0151 D10). */
export interface BringInModInfo {
  /** One for a Fabric or Quilt mod; one or more for a Forge or NeoForge jar. */
  meta: ModMeta[];
  /** Why its own description could not be read, one sentence each. */
  problems: string[];
  mixins: BringInMixinConfig[];
  /** More Mixin classes than the answer names were left out. */
  mixinsCut: boolean;
}

/** One Bedrock pack of an opened thing (ADR 0151 R4), as its manifest names it. */
export interface BringInBedrockPack {
  /** Its folder among the entries: `''`, or a path ending in `/` (`<name>.mcpack/` in an add-on). */
  folder: string;
  /** At the top, in a folder of what was opened, or inside a `.mcpack` file. */
  from: 'top' | 'folder' | 'mcpack';
  /** The header's name and description as written (either may be a language key). */
  name: string;
  description: string;
  uuid: string | null;
  /** `major.minor.patch`, or `null`. */
  version: string | null;
  minEngineVersion: string | null;
  /** Its modules' types as written, sorted, each once (the facts' `reading.moduleTypes` say what each makes it). */
  moduleTypes: string[];
  authors: string[];
  /** The tool names that made it (`metadata.generated_with`), sorted. */
  generatedWith: string[];
}

/** A `.mcpack` inside an add-on that was not opened, and why, in one sentence. */
export interface BringInBedrockRefused {
  path: string;
  reason: string;
}

/** The Bedrock packs of an opened thing (ADR 0151 R4). */
export interface BringInBedrock {
  /** Several packs, or packs in folders or `.mcpack` files of an add-on. */
  addon: boolean;
  packs: BringInBedrockPack[];
  refused: BringInBedrockRefused[];
}

/** The ending of a picture's animation sidecar a plan may write below `assets/` (a Bedrock flipbook's). */
export const BRING_IN_SIDECAR_ENDING = '.png.mcmeta';

/** An opened pack or mod, as the review reads it. */
export interface BringInOpened {
  /** Names this opening in `read`, `close` and `writeProject`. */
  handle: string;
  /** The file's or folder's own name. */
  name: string;
  source: 'archive' | 'folder';
  /** The archive's size in bytes; `null` for a folder. */
  fileBytes: number | null;
  /** Lower-case hex SHA-512 and SHA-1 of the archive (the source record, Where did this come from?); `null` for a folder. */
  sha512: string | null;
  sha1: string | null;
  identity: PackIdentity;
  /** The folder the pack is in inside the archive (`''` or `<folder>/`). */
  rootPrefix: string;
  /** `pack.mcmeta` as read, or why it could not be; `null` when there is none. */
  packMeta: { ok: true; meta: PackMeta } | { ok: false; reason: string } | null;
  /** A mod's description, Mixins named; `null` for a pack. */
  mod: BringInModInfo | null;
  /** Every file below the root, junk and files beside the root left out. */
  entries: BringInEntry[];
  junk: BringInLeftOut[];
  outside: BringInLeftOut[];
  /** Every entry's size together. */
  totalBytes: number;
  /** Whether a copy of the original can be kept in `original/` (an archive of at most 256 MB). */
  originalKeepable: boolean;
  /**
   * A Bedrock pack's or add-on's packs (`identity.kind` `bedrock-pack`); absent for anything else.
   * A `.mcpack` inside an add-on is opened one level deep and its files listed below its folder.
   */
  bedrock?: BringInBedrock;
  /**
   * A Modrinth modpack's index and overrides as `@msm/interop`'s `readMrpackIndex` read them
   * (ADR 0151 R3, B1343); only when the open asked `accept: 'modpack'`.
   */
  modpack?: MrpackIndex;
}

/**
 * `bringIn:open`'s answer. A modpack (unless asked for) and a world are refused with `kind`; a
 * modpack's refusal carries the chosen file's `path`, so the Modpack Studio opens that file's
 * review without a second picker (B1353, ADR 0151 F23).
 */
export type BringInOpenAnswer =
  | { ok: true; opened: BringInOpened }
  | { ok: false; cancelled: boolean; reason: string; kind: PackKind | null; path?: string };

/** One file asked of `bringIn:read`; `from` reads a large file in parts. */
export interface BringInReadFile {
  /** Its path relative to the pack's root. */
  path: string;
  /** The first byte wanted (0 by default). */
  from?: number;
}

/** `bringIn:read`. */
export interface BringInReadRequest {
  handle: string;
  files: BringInReadFile[];
}

/**
 * Why a file was not read: not in the pack, over D2's limit, a class file or nested archive
 * (never read), damaged, or `later` when the answer is full (ask for it again).
 */
export type BringInReadFailure = 'not-found' | 'too-large' | 'not-allowed' | 'damaged' | 'later';

/** One answer of `bringIn:read`: `bytes` from `from`, of a file of `size` bytes in all. */
export type BringInReadAnswer =
  | { path: string; ok: true; bytes: Uint8Array; from: number; size: number }
  | { path: string; ok: false; reason: BringInReadFailure; message: string };

/** `bringIn:close`. */
export interface BringInCloseRequest {
  handle: string;
}

/** One file of a plan, written as given (UTF-8). */
export interface BringInPlanFile {
  /**
   * `msm.project.json`, a path below `content/`, or a picture's animation sidecar below
   * `assets/` (ending in {@link BRING_IN_SIDECAR_ENDING}, made from a Bedrock flipbook).
   */
  path: string;
  text: string;
}

/** One copy instruction of a plan: a file of the pack to a project path below `assets/`. */
export interface BringInPlanCopy {
  /** The file's path relative to the pack's root. */
  from: string;
  to: string;
  /** Turns a Bedrock TGA picture into a PNG in main as it is copied (its bytes never cross). */
  convert?: 'tga-to-png';
}

/** A copy the writer left out of the new mod (a TGA it could not read), with one sentence. */
export interface BringInCopyLeftOut {
  /** The copy's `to`. */
  to: string;
  reason: string;
}

/** `bringIn:writeProject`: a new mod's folder written from the review's plan. */
export interface BringInWriteRequest {
  handle: string;
  /** The folder the user picked; the mod's folder is made in it. */
  parent: string;
  /** The new mod's folder name: one name, no separators. */
  folderName: string;
  files: BringInPlanFile[];
  copies: BringInPlanCopy[];
  /** Keep a copy of the original file in `original/` (when it is an archive of at most 256 MB). */
  keepOriginal: boolean;
  /** Names the `bringIn:progressChanged` events of this write. */
  progressId?: string;
}

/** What became of the original: kept, not asked for, too large, or a folder (nothing to copy). */
export type BringInOriginalOutcome = 'kept' | 'not-asked' | 'too-large' | 'folder';

/** `bringIn:writeProject`'s answer. */
export type BringInWriteAnswer =
  | {
      ok: true;
      /** The new mod's folder. */
      root: string;
      files: number;
      copied: number;
      /** Bytes copied from the pack (the original's included). */
      bytes: number;
      original: BringInOriginalOutcome;
      /** Copies left out, each with its sentence; absent when none was. */
      leftOut?: BringInCopyLeftOut[];
    }
  | { ok: false; reason: string };

/** What a game source is. */
export type BringInGameSourceType = 'resourcepack' | 'datapack' | 'mod';

/** One pack or mod found in a game folder (read-only). */
export interface BringInGameSource {
  /** Opens it with `{ type: 'game', id }`; valid until the next listing. */
  id: string;
  type: BringInGameSourceType;
  /** The file's or folder's name. */
  name: string;
  isFolder: boolean;
  /** The file's size; `null` for a folder. */
  size: number | null;
  gameFolder: { id: string; name: string };
  /** The world a data pack is in. */
  world: { folder: string; name: string } | null;
}

/** `bringIn:gameSources`' answer. */
export interface BringInGameSources {
  sources: BringInGameSource[];
  /** More were found than the answer lists. */
  cut: boolean;
}

/** One block a namespace registered, as the running game reported it (B1251 writes them). */
export interface RegisteredBlock {
  id: string;
  hardness: number;
  resistance: number;
  light: number;
}

/** One item a namespace registered. */
export interface RegisteredItem {
  id: string;
  maxStack: number;
  maxDamage: number;
  food: boolean;
}

/** One entity type a namespace registered. */
export interface RegisteredEntity {
  id: string;
  category: string;
  width: number;
  height: number;
}

/** What one namespace registered. */
export interface RegisteredNamespace {
  blocks: RegisteredBlock[];
  items: RegisteredItem[];
  entities: RegisteredEntity[];
  sounds: string[];
}

/**
 * `<gameDir>/msm-dev/registered.json` (ADR 0151 D10, written by the runtime's dev mode, B1251):
 * format 1, the game's version, and what each namespace but `minecraft` registered.
 */
export interface RegisteredFile {
  formatVersion: 1;
  mcVersion: string;
  namespaces: Record<string, RegisteredNamespace>;
}

/** `bringIn:registered`'s answer: the file and when the game wrote it. */
export interface BringInRegistered {
  /** The file's modification time (ISO 8601). */
  readAt: string;
  file: RegisteredFile;
}

/** `bringIn:registered`. */
export interface BringInRegisteredRequest {
  /** The target's Minecraft version; a file of another version is not read. */
  mcVersion: string;
}

/** What `bringIn:progressChanged` carries, at most ten a second. */
export interface BringInProgress {
  /** The `progressId` of the open or write it belongs to. */
  id: string;
  /** Reading the file to check it, or copying files into the new mod. */
  step: 'reading' | 'copying';
  /** Bytes done and in all. */
  done: number;
  total: number;
}

/** The bring-in service of the preload bridge and of main. */
export interface BringInPlatform {
  open(request: BringInOpenRequest): Promise<BringInOpenAnswer>;
  read(request: BringInReadRequest): Promise<BringInReadAnswer[]>;
  close(request: BringInCloseRequest): Promise<void>;
  writeProject(request: BringInWriteRequest): Promise<BringInWriteAnswer>;
  gameSources(): Promise<BringInGameSources>;
  registered(request: BringInRegisteredRequest): Promise<BringInRegistered | null>;
  /** Progress of opens and writes; returns a function that stops listening. */
  onProgress(listener: (progress: BringInProgress) => void): () => void;
}

/** Why an online call failed (`@msm/interop`'s `ModrinthErrorCode`). */
export type OnlinePacksErrorCode =
  | 'rate-limited'
  | 'unreachable'
  | 'bad-answer'
  | 'bad-request'
  | 'refused-address'
  | 'too-large'
  | 'hash-mismatch';

/** A failed online call: one or two sentences for the user. */
export interface OnlinePacksFailure {
  ok: false;
  code: OnlinePacksErrorCode;
  message: string;
  /** For `rate-limited`, the seconds Modrinth asked to wait when it said. */
  retryAfterSeconds: number | null;
}

/** `onlinePacks:search`. */
export interface OnlinePacksSearchRequest {
  query: string;
  /** `modpack`: Find online's chip **Modpacks** (ADR 0151 R3, B1343), opened in the Modpack Studio. */
  type: 'datapack' | 'resourcepack' | 'mod' | 'modpack';
  mcVersion?: string | null;
  loader?: string;
  sort?: 'relevance' | 'downloads' | 'newest';
  offset?: number;
  limit?: number;
}

/** `onlinePacks:search`'s answer. */
export type OnlinePacksSearchAnswer =
  | ({ ok: true } & ModrinthSearchResult & { hits: ModrinthHit[] })
  | OnlinePacksFailure;

/** `onlinePacks:project`'s answer: `null` for an unknown project. */
export type OnlinePacksProjectAnswer =
  | { ok: true; project: ModrinthProjectDetails | null }
  | OnlinePacksFailure;

/** `onlinePacks:versions`. */
export interface OnlinePacksVersionsRequest {
  id: string;
  loaders: string[];
  mcVersion?: string | null;
}

/** `onlinePacks:versions`' answer, the newest first. */
export type OnlinePacksVersionsAnswer =
  | { ok: true; versions: ModrinthVersion[] }
  | OnlinePacksFailure;

/** `onlinePacks:download`: one file of a version, checked against its SHA-512. */
export interface OnlinePacksDownloadRequest {
  file: { fileName: string; url: string; size: number; sha512: string };
}

/** A checked file in the download cache, opened with `{ type: 'download', sha512, fileName }`. */
export interface OnlinePacksDownloaded {
  sha512: string;
  fileName: string;
  size: number;
}

/** `onlinePacks:download`'s answer. */
export type OnlinePacksDownloadAnswer =
  | { ok: true; download: OnlinePacksDownloaded }
  | OnlinePacksFailure;

/** `onlinePacks:byHash` (Where did this come from?). */
export interface OnlinePacksByHashRequest {
  sha1: string;
}

/** `onlinePacks:byHash`'s answer: `null` when Modrinth does not know the file. */
export type OnlinePacksByHashAnswer =
  | { ok: true; version: ModrinthVersion | null }
  | OnlinePacksFailure;

/** The online service of the preload bridge and of main (Modrinth, ADR 0151 D3). */
export interface OnlinePacksPlatform {
  search(request: OnlinePacksSearchRequest): Promise<OnlinePacksSearchAnswer>;
  project(request: { id: string }): Promise<OnlinePacksProjectAnswer>;
  versions(request: OnlinePacksVersionsRequest): Promise<OnlinePacksVersionsAnswer>;
  download(request: OnlinePacksDownloadRequest): Promise<OnlinePacksDownloadAnswer>;
  byHash(request: OnlinePacksByHashRequest): Promise<OnlinePacksByHashAnswer>;
}

/** What a pack file is, from its name (the review's counts; nothing is read). */
export function bringInFileKind(path: string): BringInFileKind {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  const dot = name.lastIndexOf('.');
  const ext = dot <= 0 ? '' : name.slice(dot + 1);
  switch (ext) {
    case 'json':
      return 'json';
    case 'mcmeta':
      return 'mcmeta';
    case 'mcfunction':
      return 'function';
    case 'nbt':
      return 'structure';
    case 'png':
      return 'picture';
    case 'ogg':
      return 'sound';
    case 'txt':
    case 'md':
    case 'lang':
    case 'properties':
    case 'toml':
    case 'cfg':
      return 'text';
    case 'fsh':
    case 'vsh':
    case 'glsl':
      return 'shader';
    case 'ttf':
    case 'otf':
    case 'bin':
      return 'font';
    case 'class':
      return 'class';
    case 'jar':
    case 'zip':
    case 'mrpack':
    case 'mcpack':
    case 'mcaddon':
    case 'mcworld':
    case 'mctemplate':
    case '7z':
    case 'rar':
    case 'tar':
    case 'tgz':
    case 'war':
      return 'archive';
    default:
      return name === 'license' || name === 'readme' || name === 'credits' ? 'text' : 'other';
  }
}
