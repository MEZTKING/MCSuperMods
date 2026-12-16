/**
 * A Modrinth modpack (`.mrpack`) read as data (ADR 0151 R3, B1259): the index
 * (`modrinth.index.json`) checked field by field, every file it lists with its hashes, `env`,
 * download hosts and size, and the overrides (`overrides/`, `client-overrides/`,
 * `server-overrides/`) listed by folder and side, with the resource packs, data packs, shader
 * packs and mod jars among them found by their place (and, for an unpacked pack, its files).
 * Nothing is downloaded, run or opened inside: archives in the overrides are listed by name and
 * size only (ADR 0151 D2).
 *
 * The format as MSM reads it, checked on 2026-12-12 against Modrinth's own server code (the
 * `PackFormat` and `PackFile` of `apps/labrinth/src/models/v3/pack.rs`, its `modpack.rs`
 * validator and its `SafeRelativeUtf8UnixPathBuf`; the format page itself answered 403):
 * `formatVersion` 1, `game` `minecraft`, `versionId` and `name` (1 to 512 characters),
 * `summary` (at most 2,048), `files[]` with `path` (a relative Unix path), `hashes` (`sha1` and
 * `sha512` both required), `env` (`client` and `server`, each `required`, `optional`,
 * `unsupported` or `unknown`; optional), `downloads[]` and `fileSize`, and `dependencies`
 * (`minecraft`, `fabric-loader`, `quilt-loader`, `forge`, `neoforge`).
 *
 * Pure over an opened pack ({@link OpenedPack}).
 *
 * @packageDocumentation
 */

import type { Target } from '@msm/plugin-api';
import type { OpenedPack, PackEntry } from './archive';
import { identifyPack } from './identity';
import { isJunkPath } from './junk';
import { baseName, PackReadError } from './limits';
import { MRPACK_DOWNLOAD_HOSTS, MRPACK_MODRINTH_HOST } from './mrpack-hosts';
import { parseLenientJsonBytes } from './pack-meta';
import { findPackRootPrefix } from './root';

/** The index's file name at the pack's root. */
export const MRPACK_INDEX_PATH = 'modrinth.index.json';

/** The largest index read, in bytes (an index of thousands of files is far smaller). */
export const MRPACK_INDEX_MAX_BYTES = 8 * 1024 * 1024;

/** The most files an index may list. */
export const MRPACK_MAX_FILES = 4096;

export { MRPACK_DOWNLOAD_HOSTS, MRPACK_MODRINTH_HOST } from './mrpack-hosts';

/** How a file is needed on one side, as the index says. */
export type MrpackSideSupport = 'required' | 'optional' | 'unsupported' | 'unknown';

/** A file's `env`: what the client and the server need. */
export interface MrpackEnv {
  client: MrpackSideSupport;
  server: MrpackSideSupport;
}

/** The loaders an index can depend on, by the index's own names. */
export type MrpackLoaderId = 'fabric-loader' | 'quilt-loader' | 'forge' | 'neoforge';

/** One loader the index depends on. */
export interface MrpackLoader {
  id: MrpackLoaderId;
  version: string;
}

/** One file the index lists as a download. */
export interface MrpackIndexFile {
  /** Where it goes in the game folder, `/`-separated and relative (checked). */
  path: string;
  /** Lower-case hex. */
  sha1: string;
  /** Lower-case hex. */
  sha512: string;
  /** Both `required` when the index gives none. */
  env: MrpackEnv;
  /** Every download address that is a web address, in the index's order. */
  downloads: string[];
  /** The hosts of {@link downloads}, each once, in order. */
  hosts: string[];
  /** The size the index gives, in bytes. */
  fileSize: number;
}

/** Why a file the index lists was left out of {@link MrpackIndex.files}. */
export type MrpackSkipReason = 'no-hashes' | 'duplicate' | 'not-a-file';

/** A file the index lists that was left out. */
export interface MrpackSkippedFile {
  /** Its path as the index gives it (checked to be safe), or `''` when it had none. */
  path: string;
  reason: MrpackSkipReason;
}

/** Which overrides folder a file is in. */
export type MrpackSide = 'both' | 'client' | 'server';

/** The overrides folder of each side. */
export const MRPACK_OVERRIDES_FOLDERS: Readonly<Record<MrpackSide, string>> = Object.freeze({
  both: 'overrides',
  client: 'client-overrides',
  server: 'server-overrides',
});

/** One file in an overrides folder. */
export interface MrpackOverrideFile {
  /** Where it goes in the game folder (below the overrides folder). */
  path: string;
  side: MrpackSide;
  /** Its path inside the opened pack, for {@link OpenedPack.read}. */
  entry: string;
  size: number;
  /** An archive (a jar or zip): kept as it is, never opened. */
  nested: boolean;
  /** Larger than the pack's limit for one file: listed, never read. */
  tooLarge: boolean;
}

/** What a pack or jar found in the overrides is. */
export type MrpackFoundKind =
  | 'resourcepack'
  | 'datapack'
  | 'datapack-and-resourcepack'
  | 'shaderpack'
  | 'mod';

/** A resource pack, data pack, shader pack or mod jar in the overrides. */
export interface MrpackFoundPack {
  /** Its file or folder in the game folder. */
  path: string;
  side: MrpackSide;
  kind: MrpackFoundKind;
  /** A zip or jar (listed, never opened) rather than an unpacked folder. */
  archive: boolean;
  /** The game-folder paths of its files (one for an archive). */
  files: string[];
}

/** A modpack's index and overrides as read. */
export interface MrpackIndex {
  formatVersion: 1;
  /** At most 512 characters; `''` when the index gives none. */
  name: string;
  /** At most 512 characters; `''` when the index gives none. */
  versionId: string;
  /** At most 2,048 characters, when given. */
  summary?: string;
  /** The Minecraft version it depends on, or `null`. */
  minecraft: string | null;
  /** Every loader it depends on, in the index's order. */
  loaders: MrpackLoader[];
  /** Dependencies MSM does not know, by name. */
  otherDependencies: string[];
  files: MrpackIndexFile[];
  skipped: MrpackSkippedFile[];
  /** Every override file, by game-folder path and then side. */
  overrides: MrpackOverrideFile[];
  /** The packs and jars among the overrides. */
  found: MrpackFoundPack[];
  /** Files beside the index outside every overrides folder: left out, listed by pack path. */
  outside: string[];
}

/** Why a modpack could not be read. */
export type MrpackReadErrorCode =
  /** No `modrinth.index.json` at the pack's root. */
  | 'no-index'
  /** The index is not JSON, not an object, or larger than MSM reads. */
  | 'damaged'
  /** A `formatVersion` other than 1. */
  | 'format'
  /** A `game` other than `minecraft`. */
  | 'not-minecraft'
  /** A path that leaves the game folder (absolute, `..`, a drive, a backslash, a device name). */
  | 'path-outside'
  /** More files listed than {@link MRPACK_MAX_FILES}. */
  | 'too-many-files';

/** A modpack the reader refused; `message` is one plain sentence. */
export class MrpackReadError extends Error {
  override readonly name = 'MrpackReadError';
  readonly code: MrpackReadErrorCode;

  constructor(code: MrpackReadErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const SHA1 = /^[0-9a-f]{40}$/;
const SHA512 = /^[0-9a-f]{128}$/;
const SIDE_SUPPORT = new Set<MrpackSideSupport>(['required', 'optional', 'unsupported', 'unknown']);
const LOADERS = new Set<MrpackLoaderId>(['fabric-loader', 'quilt-loader', 'forge', 'neoforge']);
/** Windows' device names, with or without an extension (as Modrinth's own check). */
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
const BAD_CHARACTERS = /[\u0000-\u001f:\\]/;

/**
 * A game-folder path made safe: `/`-separated segments, `.` segments dropped. `null` for a path
 * that is empty, absolute, names a drive, goes up (`..`), holds a backslash, a colon or a control
 * character, or names a Windows device.
 */
export function safeInstancePath(path: string): string | null {
  if (path === '' || path.length > 1024 || path.startsWith('/')) return null;
  if (BAD_CHARACTERS.test(path)) return null;
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '.') continue;
    if (part === '' || part === '..' || DEVICE_NAME.test(part)) return null;
    parts.push(part);
  }
  return parts.length === 0 ? null : parts.join('/');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textOf(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function hashOf(value: unknown, pattern: RegExp): string {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return pattern.test(text) ? text : '';
}

function supportOf(value: unknown): MrpackSideSupport {
  return typeof value === 'string' && SIDE_SUPPORT.has(value as MrpackSideSupport)
    ? (value as MrpackSideSupport)
    : value === undefined
      ? 'required'
      : 'unknown';
}

/** The `env` as given; both `required` when there is none. */
function envOf(value: unknown): MrpackEnv {
  if (!isRecord(value)) return { client: 'required', server: 'required' };
  return { client: supportOf(value.client), server: supportOf(value.server) };
}

/** The web addresses among `value`, and their hosts. */
function downloadsOf(value: unknown): { downloads: string[]; hosts: string[] } {
  const downloads: string[] = [];
  const hosts: string[] = [];
  if (!Array.isArray(value)) return { downloads, hosts };
  for (const item of value) {
    if (typeof item !== 'string') continue;
    let parsed: URL;
    try {
      parsed = new URL(item);
    } catch {
      continue;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
    downloads.push(item);
    if (!hosts.includes(parsed.hostname)) hosts.push(parsed.hostname);
  }
  return { downloads, hosts };
}

function pathOutside(): MrpackReadError {
  return new MrpackReadError(
    'path-outside',
    'This modpack names a place outside the game folder, so MSM will not read it.',
  );
}

const SIDE_ORDER: Readonly<Record<MrpackSide, number>> = { both: 0, client: 1, server: 2 };

function byPathThenSide(
  a: { path: string; side: MrpackSide },
  b: { path: string; side: MrpackSide },
): number {
  if (a.path !== b.path) return a.path < b.path ? -1 : 1;
  return SIDE_ORDER[a.side] - SIDE_ORDER[b.side];
}

function sideOfFolder(folder: string): MrpackSide | null {
  for (const side of ['both', 'client', 'server'] as const) {
    if (MRPACK_OVERRIDES_FOLDERS[side] === folder) return side;
  }
  return null;
}

/** Folders whose archives and unpacked packs are found, and what lands there. */
function packPlaceOf(parts: readonly string[]): { depth: number; kind: MrpackFoundKind } | null {
  const [top] = parts;
  if (top === 'resourcepacks') return { depth: 1, kind: 'resourcepack' };
  if (top === 'datapacks') return { depth: 1, kind: 'datapack' };
  if (top === 'shaderpacks') return { depth: 1, kind: 'shaderpack' };
  // A world's own data packs.
  if (top === 'saves' && parts[2] === 'datapacks') return { depth: 3, kind: 'datapack' };
  return null;
}

/**
 * The packs and jars among one side's overrides, by place: a `.jar` directly in `mods/`, a zip
 * or jar directly in `resourcepacks/`, `datapacks/`, `shaderpacks/` or a world's `datapacks/`,
 * and a folder there holding a `pack.mcmeta` (named by its files) or, for shader packs, any
 * folder.
 */
function findPacks(side: MrpackSide, files: readonly MrpackOverrideFile[]): MrpackFoundPack[] {
  const found: MrpackFoundPack[] = [];
  const folders = new Map<string, { kind: MrpackFoundKind; files: string[]; inner: string[] }>();
  for (const file of files) {
    const parts = file.path.split('/');
    const name = (parts[parts.length - 1] ?? '').toLowerCase();
    if (parts.length === 2 && parts[0] === 'mods' && name.endsWith('.jar')) {
      found.push({ path: file.path, side, kind: 'mod', archive: true, files: [file.path] });
      continue;
    }
    const place = packPlaceOf(parts);
    if (place === null || parts.length <= place.depth) continue;
    if (parts.length === place.depth + 1) {
      if (name.endsWith('.zip') || name.endsWith('.jar')) {
        found.push({ path: file.path, side, kind: place.kind, archive: true, files: [file.path] });
      }
      continue;
    }
    const folder = parts.slice(0, place.depth + 1).join('/');
    let entry = folders.get(folder);
    if (entry === undefined) {
      entry = { kind: place.kind, files: [], inner: [] };
      folders.set(folder, entry);
    }
    entry.files.push(file.path);
    entry.inner.push(parts.slice(place.depth + 1).join('/'));
  }
  for (const [folder, entry] of folders) {
    if (entry.kind === 'shaderpack') {
      found.push({ path: folder, side, kind: 'shaderpack', archive: false, files: entry.files });
      continue;
    }
    if (!entry.inner.includes('pack.mcmeta')) continue;
    const identity = identifyPack(entry.inner);
    const kind: MrpackFoundKind =
      identity.kind === 'datapack' ||
      identity.kind === 'resourcepack' ||
      identity.kind === 'datapack-and-resourcepack'
        ? identity.kind
        : entry.kind;
    found.push({ path: folder, side, kind, archive: false, files: entry.files });
  }
  return found;
}

/** Options of {@link readMrpackIndex}. */
export interface ReadMrpackOptions {
  /**
   * The pack's root inside what was opened (`findPackRootPrefix`), `''` for the top; found
   * from the listing when left out.
   */
  prefix?: string;
}

/**
 * Reads a modpack's index and lists its overrides, over a pack opened with ADR 0151 D2's
 * limits (`openPackArchive` or `openPackFolder`). Unknown fields are skipped; a file with a
 * missing hash, a second file at the same path or a file entry that is not an object is listed
 * in {@link MrpackIndex.skipped}.
 *
 * @throws MrpackReadError When there is no index, it is damaged, its format or game is not one
 *   MSM reads, it lists too many files, or any path leaves the game folder.
 * @throws PackReadError When the pack's own reads fail (a damaged entry).
 */
export async function readMrpackIndex(
  pack: OpenedPack,
  options: ReadMrpackOptions = {},
): Promise<MrpackIndex> {
  const prefix = options.prefix ?? findPackRootPrefix(pack.listing.entries.map((e) => e.path));
  const indexPath = `${prefix}${MRPACK_INDEX_PATH}`;
  if (!pack.listing.entries.some((entry) => entry.path === indexPath)) {
    throw new MrpackReadError(
      'no-index',
      'This is not a Modrinth modpack: it has no modrinth.index.json.',
    );
  }
  let bytes: Uint8Array;
  try {
    bytes = await pack.read(indexPath, { maxBytes: MRPACK_INDEX_MAX_BYTES });
  } catch (error) {
    if (error instanceof PackReadError && error.code === 'entry-too-large') {
      throw new MrpackReadError('damaged', 'The index of this modpack is larger than MSM reads.');
    }
    throw error;
  }
  let json: unknown;
  try {
    json = parseLenientJsonBytes(bytes).value;
  } catch {
    throw new MrpackReadError(
      'damaged',
      'The index of this modpack is damaged, so MSM cannot read it.',
    );
  }
  if (!isRecord(json)) {
    throw new MrpackReadError(
      'damaged',
      'The index of this modpack is damaged, so MSM cannot read it.',
    );
  }
  if (json.formatVersion !== 1) {
    throw new MrpackReadError(
      'format',
      'This modpack is in a format MSM does not know yet, so it cannot be brought in.',
    );
  }
  if (json.game !== 'minecraft') {
    throw new MrpackReadError('not-minecraft', 'This modpack is not for Minecraft.');
  }

  const dependencies = isRecord(json.dependencies) ? json.dependencies : {};
  let minecraft: string | null = null;
  const loaders: MrpackLoader[] = [];
  const otherDependencies: string[] = [];
  for (const [name, value] of Object.entries(dependencies)) {
    if (typeof value !== 'string' || value === '') continue;
    if (name === 'minecraft') minecraft = value.slice(0, 64);
    else if (LOADERS.has(name as MrpackLoaderId)) {
      loaders.push({ id: name as MrpackLoaderId, version: value.slice(0, 64) });
    } else otherDependencies.push(name.slice(0, 64));
  }

  const listed = Array.isArray(json.files) ? json.files : [];
  if (listed.length > MRPACK_MAX_FILES) {
    throw new MrpackReadError(
      'too-many-files',
      `This modpack lists more than ${MRPACK_MAX_FILES.toLocaleString('en-GB')} files, which is more than MSM reads.`,
    );
  }
  const files: MrpackIndexFile[] = [];
  const skipped: MrpackSkippedFile[] = [];
  const seen = new Set<string>();
  for (const item of listed) {
    if (!isRecord(item)) {
      skipped.push({ path: '', reason: 'not-a-file' });
      continue;
    }
    if (typeof item.path !== 'string') {
      skipped.push({ path: '', reason: 'not-a-file' });
      continue;
    }
    const path = safeInstancePath(item.path);
    if (path === null) throw pathOutside();
    const hashes = isRecord(item.hashes) ? item.hashes : {};
    const sha1 = hashOf(hashes.sha1, SHA1);
    const sha512 = hashOf(hashes.sha512, SHA512);
    if (sha1 === '' || sha512 === '') {
      skipped.push({ path, reason: 'no-hashes' });
      continue;
    }
    const key = path.toLowerCase();
    if (seen.has(key)) {
      skipped.push({ path, reason: 'duplicate' });
      continue;
    }
    seen.add(key);
    const fileSize =
      typeof item.fileSize === 'number' && Number.isSafeInteger(item.fileSize) && item.fileSize >= 0
        ? item.fileSize
        : 0;
    files.push({
      path,
      sha1,
      sha512,
      env: envOf(item.env),
      ...downloadsOf(item.downloads),
      fileSize,
    });
  }

  const overrides: MrpackOverrideFile[] = [];
  const outside: string[] = [];
  for (const entry of pack.listing.entries) {
    if (!entry.path.startsWith(prefix) || isJunkPath(entry.path)) continue;
    const inner = entry.path.slice(prefix.length);
    if (inner === MRPACK_INDEX_PATH) continue;
    const slash = inner.indexOf('/');
    const side = slash === -1 ? null : sideOfFolder(inner.slice(0, slash));
    if (side === null) {
      outside.push(inner);
      continue;
    }
    overrides.push(overrideOf(entry, inner.slice(slash + 1), side));
  }
  overrides.sort(byPathThenSide);
  const found = (['both', 'client', 'server'] as const)
    .flatMap((side) =>
      findPacks(
        side,
        overrides.filter((file) => file.side === side),
      ),
    )
    .sort(byPathThenSide);

  const summary = typeof json.summary === 'string' ? json.summary.slice(0, 2048) : undefined;
  return {
    formatVersion: 1,
    name: textOf(json.name, 512),
    versionId: textOf(json.versionId, 512),
    ...(summary === undefined ? {} : { summary }),
    minecraft,
    loaders,
    otherDependencies,
    files,
    skipped,
    overrides,
    found,
    outside,
  };
}

function overrideOf(entry: PackEntry, below: string, side: MrpackSide): MrpackOverrideFile {
  const path = safeInstancePath(below);
  if (path === null) throw pathOutside();
  return {
    path,
    side,
    entry: entry.path,
    size: entry.size,
    nested: entry.nested,
    tooLarge: entry.tooLarge,
  };
}

// The plan: which target, which files are whose (ADR 0151 R3).

/**
 * A target as the plan needs it; `neoforge` (the channel of NeoForge's pinned build) says it runs
 * NeoForge modpacks (ADR 0159 D7).
 */
export type MrpackTarget = Pick<Target, 'id' | 'mcVersion' | 'neoforge'>;

/** Why a modpack cannot come in. */
export type MrpackRefusalReason = 'no-minecraft' | 'minecraft-version' | 'loader';

/** A modpack MSM cannot bring in, with the facts named. */
export interface MrpackPlanRefused {
  ok: false;
  reasons: MrpackRefusalReason[];
  /** The Minecraft version the pack names, or `null`. */
  minecraft: string | null;
  /**
   * The loaders it names that MSM does not make modpacks for there, in words (Quilt, Forge, and
   * NeoForge on a target without NeoForge).
   */
  loaders: string[];
  /** One sentence or two for the user. */
  sentence: string;
}

/** A file the index lists that is downloaded on the user's press and kept with the modpack. */
export interface MrpackDownloadPlan {
  file: MrpackIndexFile;
  /** Its addresses on the hosts the format allows, HTTPS only, in the index's order. */
  urls: string[];
}

/** A file the index lists that is left out, and why, in words. */
export interface MrpackRefusedFile {
  file: MrpackIndexFile;
  /** The hosts it would come from. */
  hosts: string[];
  sentence: string;
}

/** A modpack that can come in, and what becomes of each file. */
export interface MrpackPlanReady {
  ok: true;
  targetId: string;
  minecraft: string;
  /** The Fabric Loader version it names, or `null` when it names no loader or NeoForge. */
  fabricLoader: string | null;
  /**
   * The NeoForge build it names, kept as the pack's own as `fabricLoader` is (B1400 NQ11: often
   * older than the target's pinned build), or `null` when it is not a NeoForge pack. Absent from a
   * plan made before ADR 0159.
   */
  neoforge?: string | null;
  /** The loader the modpack runs on. */
  loader?: 'fabric' | 'neoforge' | 'none';
  /** Jars in `mods/` on Modrinth's file host: the modpack's pinned extra mods once found by SHA-512. */
  modrinthMods: MrpackDownloadPlan[];
  /** Every other file on a host the format allows: downloaded on the user's press, checked, kept. */
  downloads: MrpackDownloadPlan[];
  /** Files from any other host, or with no address: left out. */
  refused: MrpackRefusedFile[];
  /** The overrides, kept as they are. */
  kept: MrpackOverrideFile[];
  /** The packs and jars among the overrides (a pack is brought in only on **Bring this in**). */
  found: MrpackFoundPack[];
}

/** {@link planModpackFromMrpack}'s answer. */
export type MrpackPlan = MrpackPlanReady | MrpackPlanRefused;

const LOADER_WORDS: Readonly<Record<MrpackLoaderId, string>> = {
  'fabric-loader': 'Fabric',
  'quilt-loader': 'Quilt',
  forge: 'Forge',
  neoforge: 'NeoForge',
};

/** Words joined as a list: `a`, `a and b`, `a, b and c`. */
function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** Whether a file is installed into a client's game: not when the pack marks it unsupported there. */
export function mrpackOnClient(entry: { env: MrpackEnv } | { side: MrpackSide }): boolean {
  return 'env' in entry ? entry.env.client !== 'unsupported' : entry.side !== 'server';
}

/** The address's host when it is HTTPS on a host the format allows, else `null`. */
function allowedHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' &&
      parsed.username === '' &&
      parsed.password === '' &&
      MRPACK_DOWNLOAD_HOSTS.includes(parsed.hostname)
      ? parsed.hostname
      : null;
  } catch {
    return null;
  }
}

const JAR_IN_MODS = /^mods\/[^/]+\.jar$/i;

/**
 * Plans a modpack from its index: the target whose `mcVersion` is the pack's Minecraft (with
 * Fabric, NeoForge on a target with NeoForge (ADR 0159 D7), or no loader), or the refusal naming
 * the version and loaders; which files are mods on Modrinth, which come from the format's other
 * hosts (or are not mods on Modrinth's host) and which are refused by host; the overrides kept.
 */
export function planModpackFromMrpack(
  index: MrpackIndex,
  targets: readonly MrpackTarget[],
): MrpackPlan {
  const target =
    index.minecraft === null
      ? undefined
      : targets.find((candidate) => candidate.mcVersion === index.minecraft);
  const neoforgeTargets = targets.filter((candidate) => candidate.neoforge !== undefined);
  const named = new Set(index.loaders.map((loader) => loader.id));
  // NeoForge comes in on a target with NeoForge (or, before a version is matched, when any target
  // has it); Quilt and Forge never do.
  const neoforgeHere =
    target === undefined ? neoforgeTargets.length > 0 : target.neoforge !== undefined;
  const otherLoaders = index.loaders
    .filter(
      (loader) => loader.id !== 'fabric-loader' && !(loader.id === 'neoforge' && neoforgeHere),
    )
    .map((loader) => LOADER_WORDS[loader.id]);
  const ours = neoforgeTargets.length > 0 ? 'Fabric and NeoForge' : 'Fabric';
  const reasons: MrpackRefusalReason[] = [];
  const sentences: string[] = [];
  if (index.minecraft === null) {
    reasons.push('no-minecraft');
    sentences.push('This modpack does not say which Minecraft it is for.');
  } else if (target === undefined) {
    reasons.push('minecraft-version');
    const ours = listWords(targets.map((candidate) => candidate.mcVersion));
    sentences.push(
      `This modpack is for Minecraft ${index.minecraft}, and MSM makes modpacks for Minecraft ${ours}.`,
    );
  }
  const subject = (): string => (sentences.length === 0 ? 'This modpack' : 'It');
  const onlyNeoForgeHere =
    otherLoaders.length === 1 && named.has('neoforge') && neoforgeTargets.length > 0;
  if (onlyNeoForgeHere) {
    // A NeoForge pack for a version whose target has no NeoForge facts.
    reasons.push('loader');
    sentences.push(
      `${subject()} is made for NeoForge, and MSM makes NeoForge modpacks for Minecraft ${listWords(neoforgeTargets.map((candidate) => candidate.mcVersion))}.`,
    );
  } else if (otherLoaders.length > 0) {
    reasons.push('loader');
    sentences.push(
      `${subject()} is made for ${listWords(otherLoaders)}, and MSM makes modpacks for ${ours} only.`,
    );
  } else if (named.has('fabric-loader') && named.has('neoforge')) {
    reasons.push('loader');
    sentences.push(
      `${subject()} names both Fabric and NeoForge, and a modpack runs on one of them.`,
    );
  }
  if (target === undefined || reasons.length > 0) {
    return {
      ok: false,
      reasons,
      minecraft: index.minecraft,
      loaders: otherLoaders,
      sentence: `${sentences.join(' ')} MSM cannot bring it in.`,
    };
  }

  const modrinthMods: MrpackDownloadPlan[] = [];
  const downloads: MrpackDownloadPlan[] = [];
  const refused: MrpackRefusedFile[] = [];
  for (const file of index.files) {
    const urls = file.downloads.filter((url) => allowedHost(url) !== null);
    if (urls.length === 0) {
      refused.push({
        file,
        hosts: file.hosts,
        sentence:
          file.hosts.length === 0
            ? `${baseName(file.path)} has no address to download it from, so MSM leaves it out.`
            : file.hosts.every((host) => MRPACK_DOWNLOAD_HOSTS.includes(host))
              ? `${baseName(file.path)} would be downloaded without a secure connection, so MSM leaves it out.`
              : `${baseName(file.path)} comes from ${listWords(file.hosts)}, which modpacks may not download from, so MSM leaves it out.`,
      });
      continue;
    }
    const modrinth = urls.filter((url) => allowedHost(url) === MRPACK_MODRINTH_HOST);
    if (modrinth.length > 0 && JAR_IN_MODS.test(file.path)) {
      modrinthMods.push({ file, urls: modrinth });
    } else {
      downloads.push({ file, urls });
    }
  }
  return {
    ok: true,
    targetId: target.id,
    minecraft: target.mcVersion,
    fabricLoader: index.loaders.find((loader) => loader.id === 'fabric-loader')?.version ?? null,
    neoforge: index.loaders.find((loader) => loader.id === 'neoforge')?.version ?? null,
    loader: named.has('neoforge') ? 'neoforge' : named.has('fabric-loader') ? 'fabric' : 'none',
    modrinthMods,
    downloads,
    refused,
    kept: index.overrides,
    found: index.found,
  };
}
