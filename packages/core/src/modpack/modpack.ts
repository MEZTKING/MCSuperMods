/**
 * Modpack files (ADR 0046 D1): `msm.modpack.json` lists member projects by folder and pins
 * extra mods from Modrinth. Pure: parsing, validation and deterministic writing only; the app
 * reads and writes the file and resolves member paths.
 *
 * @packageDocumentation
 */

import type { Json } from '../model/index';
import { stableStringify } from '../serialise/index';

/** The modpack file's name inside its folder. */
export const MODPACK_FILE = 'msm.modpack.json';

/** The only modpack format version so far. */
export const MODPACK_FORMAT_VERSION = 1;

/** One member project: its folder, relative to the modpack folder or absolute. */
export interface ModpackProject {
  /**
   * `/`-separated. Relative paths (no leading `/`, no drive) are resolved against the modpack
   * folder and may use `..` to reach sibling folders; absolute paths (`/…`, `C:/…`) are kept
   * for projects on another drive.
   */
  path: string;
}

/** An extra mod: one pinned file of a Modrinth project version (ADR 0046 D6). */
export interface ModpackMod {
  projectId: string;
  versionId: string;
  /** The project's title, for display. */
  title: string;
  /** The jar's file name, also its name in `mods/`. */
  fileName: string;
  /** An `https://cdn.modrinth.com/` download URL. */
  url: string;
  /** Lower-case hex SHA-1. */
  sha1: string;
  /** Lower-case hex SHA-512. */
  sha512: string;
  /** Size in bytes. */
  size: number;
  /**
   * What the client and the server need of it, as a brought-in `.mrpack` said (ADR 0151 R3);
   * left out, both `required`.
   */
  env?: ModpackModEnv;
}

/** How a file is needed on one side, in the `.mrpack` format's words. */
export type ModpackSideSupport = 'required' | 'optional' | 'unsupported' | 'unknown';

/** A pinned mod's `env`. */
export interface ModpackModEnv {
  client: ModpackSideSupport;
  server: ModpackSideSupport;
}

/** Which game a kept file is for: both, the client only or the server only. */
export type ModpackSide = 'both' | 'client' | 'server';

/**
 * A file kept as it is with the modpack (ADR 0151 R3): a brought-in `.mrpack`'s overrides (a
 * configuration file, a mod jar, a pack), installed into the modpack's instance and written back
 * to the overrides folder of its side on export. Its bytes are in the modpack folder at
 * {@link modpackKeptLocation}.
 */
export interface ModpackKeptFile {
  /** Where it goes in the game folder: relative, `/`-separated (checked by {@link isModpackKeptPath}). */
  path: string;
  side: ModpackSide;
  /** Lower-case hex SHA-512 of its bytes. */
  sha512: string;
  /** Size in bytes. */
  size: number;
}

/** The contents of {@link MODPACK_FILE}. */
export interface Modpack {
  formatVersion: 1;
  name: string;
  /** Free text, for example `1.0.0`; the `.mrpack` `versionId`. */
  version: string;
  summary?: string;
  /** The Minecraft target every member must use, for example `mc-<version>`. */
  targetId: string;
  projects: ModpackProject[];
  mods: ModpackMod[];
  /** Files kept as they are, sorted by path and then side (both, client, server). */
  kept?: ModpackKeptFile[];
  /**
   * The Fabric Loader version a brought-in `.mrpack` named (ADR 0151 F19, B1351), checked by
   * {@link isFabricLoaderVersion}; written back on export when not older than the target's.
   * Left out for a modpack made in MSM, which names the target's loader.
   */
  fabricLoader?: string;
  /**
   * The mod loader the modpack runs on (ADR 0159 D6): written only for NeoForge, so a Fabric
   * modpack's file is as before.
   */
  loader?: ModpackLoader;
  /**
   * The NeoForge build a brought-in NeoForge `.mrpack` named (ADR 0159 D7, B1400 NQ11), checked by
   * {@link isModpackLoaderVersion}; used by its instance and written back on export. Only with
   * `loader: "neoforge"`; left out for a modpack made in MSM, which names the target's build.
   */
  neoforge?: string;
}

/** The mod loader of a modpack: Fabric when the file names none. */
export type ModpackLoader = 'fabric' | 'neoforge';

/** A modpack's loader: `fabric` when it names none (ADR 0159 D6). */
export function modpackLoader(modpack: Pick<Modpack, 'loader'>): ModpackLoader {
  return modpack.loader === 'neoforge' ? 'neoforge' : 'fabric';
}

/**
 * `modpack` on `loader`: the `loader` member written only for NeoForge, and the other loader's own
 * build (a brought-in pack's `fabricLoader` or `neoforge`) dropped, since it no longer applies.
 */
export function withModpackLoader(modpack: Modpack, loader: ModpackLoader): Modpack {
  const { loader: _loader, fabricLoader, neoforge, ...rest } = modpack;
  if (loader === 'neoforge') {
    return { ...rest, loader, ...(neoforge === undefined ? {} : { neoforge }) };
  }
  return { ...rest, ...(fabricLoader === undefined ? {} : { fabricLoader }) };
}

/** Why {@link parseModpack} refused a file. */
export class ModpackFormatError extends Error {
  override readonly name = 'ModpackFormatError';
}

const HEX_40 = /^[0-9a-f]{40}$/;
const HEX_128 = /^[0-9a-f]{128}$/;
const MODRINTH_ID = /^[A-Za-z0-9]{8}$/;
/** A jar name usable in `mods/` (no folders, no hidden files). */
const MOD_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]*\.jar$/;
const MAX_TEXT = 256;
/** The most member projects and extra mods a modpack may list. */
export const MODPACK_MAX_ENTRIES = 512;

/** The most kept files a modpack may list. */
export const MODPACK_MAX_KEPT_FILES = 10_000;

/**
 * Whether `version` is a Fabric Loader version a modpack file keeps (compared as versions): as a
 * `.mrpack` names it, dot-separated numbers, then an optional `-` pre-release and `+` build part
 * (for example `0.20.1` or `0.17.0-beta.1`). The pattern lives in the function so a bundle that
 * does not call it leaves it out.
 */
export function isFabricLoaderVersion(version: string): boolean {
  return /^[0-9]{1,9}(\.[0-9]{1,9}){0,5}(-[0-9A-Za-z.-]{1,64})?(\+[0-9A-Za-z.-]{1,64})?$/.test(
    version,
  );
}

/**
 * Whether `version` is a NeoForge build a modpack file keeps: the same shape as
 * {@link isFabricLoaderVersion} (for example `90.1.48` or `99.0.1-beta`).
 */
export function isModpackLoaderVersion(version: string): boolean {
  return isFabricLoaderVersion(version);
}

/** The folder inside the modpack folder that holds kept files' bytes. */
export const MODPACK_KEPT_FOLDER = 'kept';

const SIDES: readonly ModpackSide[] = ['both', 'client', 'server'];
const SIDE_SUPPORT: readonly ModpackSideSupport[] = [
  'required',
  'optional',
  'unsupported',
  'unknown',
];
/** Windows' device names, with or without an extension. */
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
const BAD_CHARACTERS = /[\u0000-\u001f:\\]/;

/**
 * Whether `path` is a usable kept file path, as a `.mrpack` index's: relative, `/`-separated,
 * no empty, `.` or `..` segment, no drive, colon, backslash, control character or Windows device
 * name.
 */
export function isModpackKeptPath(path: string): boolean {
  if (path === '' || path.length > 1024 || path.startsWith('/') || BAD_CHARACTERS.test(path)) {
    return false;
  }
  return path
    .split('/')
    .every(
      (segment) =>
        segment !== '' && segment !== '.' && segment !== '..' && !DEVICE_NAME.test(segment),
    );
}

/** Where a kept file's bytes are, relative to the modpack folder: `kept/<side>/<path>`. */
export function modpackKeptLocation(file: Pick<ModpackKeptFile, 'path' | 'side'>): string {
  return `${MODPACK_KEPT_FOLDER}/${file.side}/${file.path}`;
}

/** Kept files in the file's order: by path, then both, client, server. */
export function compareModpackKeptFiles(
  a: Pick<ModpackKeptFile, 'path' | 'side'>,
  b: Pick<ModpackKeptFile, 'path' | 'side'>,
): number {
  if (a.path !== b.path) return a.path < b.path ? -1 : 1;
  return SIDES.indexOf(a.side) - SIDES.indexOf(b.side);
}

/** A new, empty modpack. */
export function createModpack(name: string, targetId: string): Modpack {
  return { formatVersion: 1, name, version: '1.0.0', targetId, projects: [], mods: [] };
}

/**
 * Whether `path` is a usable member path: non-empty, `/`-separated (no `\`), no empty, `.`
 * or NUL segments. `..` is allowed (sibling folders); absolute paths are allowed.
 */
export function isModpackProjectPath(path: string): boolean {
  if (path === '' || path.length > 1024 || path.includes('\\') || path.includes('\0')) {
    return false;
  }
  const body = path.replace(/^[A-Za-z]:\//, '').replace(/^\//, '');
  if (body === '') return false;
  return body.split('/').every((segment) => segment !== '' && segment !== '.');
}

/** Whether `url` is an HTTPS download on Modrinth's CDN. */
export function isModrinthCdnUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'cdn.modrinth.com';
  } catch {
    return false;
  }
}

function text(value: Json | undefined, field: string, optional = false): string | undefined {
  if (value === undefined && optional) return undefined;
  if (typeof value !== 'string' || value.trim() === '' || value.length > MAX_TEXT) {
    throw new ModpackFormatError(
      `${field} must be a non-empty string of at most ${MAX_TEXT} characters.`,
    );
  }
  return value;
}

function object(value: Json | undefined, field: string): { [key: string]: Json } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ModpackFormatError(`${field} must be an object.`);
  }
  return value;
}

function list(value: Json | undefined, field: string): Json[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MODPACK_MAX_ENTRIES) {
    throw new ModpackFormatError(
      `${field} must be a list of at most ${MODPACK_MAX_ENTRIES} entries.`,
    );
  }
  return value;
}

function parseMod(value: Json, index: number): ModpackMod {
  const field = `mods[${index}]`;
  const entry = object(value, field);
  const pick = (key: string): string => text(entry[key], `${field}.${key}`) as string;
  const mod: ModpackMod = {
    projectId: pick('projectId'),
    versionId: pick('versionId'),
    title: pick('title'),
    fileName: pick('fileName'),
    url: pick('url'),
    sha1: pick('sha1'),
    sha512: pick('sha512'),
    size: typeof entry.size === 'number' ? entry.size : Number.NaN,
  };
  if (!MODRINTH_ID.test(mod.projectId) || !MODRINTH_ID.test(mod.versionId)) {
    throw new ModpackFormatError(`${field}: projectId and versionId must be Modrinth ids.`);
  }
  if (!MOD_FILE_NAME.test(mod.fileName)) {
    throw new ModpackFormatError(`${field}.fileName must be a jar file name.`);
  }
  if (!isModrinthCdnUrl(mod.url)) {
    throw new ModpackFormatError(`${field}.url must be an https://cdn.modrinth.com/ address.`);
  }
  if (!HEX_40.test(mod.sha1) || !HEX_128.test(mod.sha512)) {
    throw new ModpackFormatError(`${field}: sha1 and sha512 must be lower-case hex digests.`);
  }
  if (!Number.isSafeInteger(mod.size) || mod.size <= 0) {
    throw new ModpackFormatError(`${field}.size must be a positive whole number.`);
  }
  if (entry.env !== undefined) {
    const env = object(entry.env, `${field}.env`);
    const side = (key: 'client' | 'server'): ModpackSideSupport => {
      const value = env[key];
      if (typeof value !== 'string' || !SIDE_SUPPORT.includes(value as ModpackSideSupport)) {
        throw new ModpackFormatError(
          `${field}.env.${key} must be required, optional, unsupported or unknown.`,
        );
      }
      return value as ModpackSideSupport;
    };
    mod.env = { client: side('client'), server: side('server') };
  }
  return mod;
}

function parseKept(value: Json, index: number): ModpackKeptFile {
  const field = `kept[${index}]`;
  const entry = object(value, field);
  const { path, side, sha512, size } = entry;
  if (typeof path !== 'string' || !isModpackKeptPath(path)) {
    throw new ModpackFormatError(`${field}.path is not a usable path in the game folder.`);
  }
  if (typeof side !== 'string' || !SIDES.includes(side as ModpackSide)) {
    throw new ModpackFormatError(`${field}.side must be both, client or server.`);
  }
  if (typeof sha512 !== 'string' || !HEX_128.test(sha512)) {
    throw new ModpackFormatError(`${field}.sha512 must be a lower-case hex digest.`);
  }
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
    throw new ModpackFormatError(`${field}.size must be a whole number of bytes.`);
  }
  return { path, side: side as ModpackSide, sha512, size };
}

function parseKeptList(value: Json | undefined): ModpackKeptFile[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MODPACK_MAX_KEPT_FILES) {
    throw new ModpackFormatError(
      `kept must be a list of at most ${MODPACK_MAX_KEPT_FILES} entries.`,
    );
  }
  const kept = value.map(parseKept).sort(compareModpackKeptFiles);
  const seen = new Set<string>();
  for (const file of kept) {
    const key = `${file.side}:${file.path.toLowerCase()}`;
    if (seen.has(key)) throw new ModpackFormatError(`The kept file ${file.path} is listed twice.`);
    seen.add(key);
  }
  return kept;
}

/**
 * Parses and validates `msm.modpack.json`. Unknown keys are dropped; duplicate member paths
 * and duplicate mod projects or file names are refused.
 *
 * @throws ModpackFormatError When the text is not a valid modpack.
 */
export function parseModpack(source: string): Modpack {
  let json: Json;
  try {
    json = JSON.parse(source) as Json;
  } catch {
    throw new ModpackFormatError('The modpack file is not valid JSON.');
  }
  const root = object(json, 'The modpack file');
  if (root.formatVersion !== MODPACK_FORMAT_VERSION) {
    throw new ModpackFormatError(
      `Unsupported modpack format version ${JSON.stringify(root.formatVersion)}; this MCSuperMods reads version ${MODPACK_FORMAT_VERSION}.`,
    );
  }
  const projects = list(root.projects, 'projects').map((value, index) => {
    const path = object(value, `projects[${index}]`).path;
    if (typeof path !== 'string' || !isModpackProjectPath(path)) {
      throw new ModpackFormatError(`projects[${index}].path is not a usable folder path.`);
    }
    return { path };
  });
  const paths = new Set<string>();
  for (const { path } of projects) {
    const key = path.toLowerCase();
    if (paths.has(key)) throw new ModpackFormatError(`The project ${path} is listed twice.`);
    paths.add(key);
  }
  const mods = list(root.mods, 'mods').map(parseMod);
  const seen = new Set<string>();
  for (const mod of mods) {
    for (const key of [`project:${mod.projectId}`, `file:${mod.fileName.toLowerCase()}`]) {
      if (seen.has(key)) {
        throw new ModpackFormatError(`The mod ${mod.title} (${mod.fileName}) is listed twice.`);
      }
      seen.add(key);
    }
  }
  const summary = text(root.summary, 'summary', true);
  const kept = parseKeptList(root.kept);
  const fabricLoader = root.fabricLoader;
  if (
    fabricLoader !== undefined &&
    (typeof fabricLoader !== 'string' || !isFabricLoaderVersion(fabricLoader))
  ) {
    throw new ModpackFormatError(
      'fabricLoader must be a Fabric Loader version: numbers separated by dots.',
    );
  }
  const loader = root.loader;
  if (loader !== undefined && loader !== 'fabric' && loader !== 'neoforge') {
    throw new ModpackFormatError('loader must be fabric or neoforge.');
  }
  const neoforge = root.neoforge;
  if (
    neoforge !== undefined &&
    (typeof neoforge !== 'string' || !isModpackLoaderVersion(neoforge))
  ) {
    throw new ModpackFormatError('neoforge must be a NeoForge version: numbers separated by dots.');
  }
  if (neoforge !== undefined && loader !== 'neoforge') {
    throw new ModpackFormatError('neoforge names a NeoForge build, so loader must be neoforge.');
  }
  if (fabricLoader !== undefined && loader === 'neoforge') {
    throw new ModpackFormatError(
      'fabricLoader names a Fabric Loader, so loader cannot be neoforge.',
    );
  }
  return {
    formatVersion: 1,
    name: text(root.name, 'name') as string,
    version: text(root.version, 'version') as string,
    ...(summary === undefined ? {} : { summary }),
    targetId: text(root.targetId, 'targetId') as string,
    projects,
    mods,
    ...(kept === undefined ? {} : { kept }),
    ...(fabricLoader === undefined ? {} : { fabricLoader }),
    // Fabric is the default, so a file that names it reads as one that names none.
    ...(loader === 'neoforge' ? { loader } : {}),
    ...(neoforge === undefined ? {} : { neoforge }),
  };
}

/**
 * Writes a modpack as `msm.modpack.json` text: 2-space JSON with sorted keys, kept files sorted
 * by path and then side. A modpack without `kept`, `fabricLoader`, `loader` or `neoforge` is
 * written exactly as before they existed.
 */
export function serialiseModpack(modpack: Modpack): string {
  const value =
    modpack.kept === undefined
      ? modpack
      : { ...modpack, kept: [...modpack.kept].sort(compareModpackKeptFiles) };
  return stableStringify(value as unknown as Json);
}
