/**
 * The catalogue's files (ADR 0137 D9), version 1: `plugins/<id>/plugin.json` (one plugin and
 * its versions, written by its maker), `plugins/recalled.json` (the versions turned off, written
 * by a maintainer), `plugins/maintainers.json` (who may approve), `plugins/checked.json` (the
 * re-check's marks, written by the re-check workflow only, ADR 0161 D9) and `plugins/index.json`
 * (all of them in one file, written and signed by the catalogue's workflow only). Each file names its
 * own version (`formatVersion`, `indexVersion`); a reader refuses a version it does not know.
 *
 * Everything here reads and checks data; nothing downloads or runs a plugin.
 *
 * @packageDocumentation
 */

import {
  PLUGIN_PERMISSION_CODES,
  type PluginPermission,
  type PluginPermissionCode,
  RESERVED_PLUGIN_NAMESPACES,
  validateManifest,
} from '@msm/plugin-api';
import { PLUGIN_PACKAGE_MAX_BYTES } from '../../../app/src/shared/ipc-channels.ts';

/** The version of `plugin.json`, `recalled.json` and `maintainers.json` this tool reads and writes. */
export const CATALOGUE_FORMAT_VERSION = 1;

/** The version of `index.json` this tool writes. */
export const INDEX_VERSION = 1;

/** The folder of the catalogue inside the community repository. */
export const PLUGINS_DIR = 'plugins';

/** The files of the catalogue's folder that are not a plugin's. */
export const INDEX_FILE = 'index.json';
export const SIGNATURE_FILE = 'index.json.sig';
export const PUBLIC_KEY_FILE = 'catalogue-key.pub';
export const RECALLED_FILE = 'recalled.json';
export const MAINTAINERS_FILE = 'maintainers.json';
export const CHECKED_FILE = 'checked.json';
export const ENTRY_FILE = 'plugin.json';
export const PICTURES_DIR = 'pictures';

/** The largest package the catalogue lists: the app's own limit (main's package reader). */
export const PACKAGE_MAX_BYTES = PLUGIN_PACKAGE_MAX_BYTES;

/** Limits of a plugin's entry. */
export const ENTRY_LIMITS = Object.freeze({
  /** Bytes of `plugin.json`. */
  fileBytes: 256 * 1024,
  /** Characters of the name. */
  name: 80,
  /** Characters of the sentence. */
  sentence: 200,
  /** Characters of the author. */
  author: 200,
  /** Characters of the licence. */
  licence: 100,
  /** Characters of a URL. */
  url: 512,
  /** Pictures. */
  pictures: 4,
  /** Bytes of a picture. */
  pictureBytes: 512 * 1024,
  /** Versions listed. */
  versions: 200,
  /** Characters of a version's changelog. */
  changelog: 4000,
  /** Characters of a recall's reason. */
  reason: 1000,
});

/**
 * Licences the catalogue lists without asking a maintainer (ADR 0137 question 7: only free
 * plugins whose source is open). Any other licence waits for a maintainer, who checks it.
 */
export const OPEN_LICENCES: ReadonlySet<string> = new Set([
  '0BSD',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'GPL-2.0-only',
  'GPL-2.0-or-later',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'ISC',
  'LGPL-2.1-only',
  'LGPL-2.1-or-later',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'MIT',
  'MPL-2.0',
  'Unlicense',
  'Zlib',
]);

/** One version of a plugin, as `plugin.json` and the index list it. */
export interface CatalogueVersion {
  /** The plugin's version, semver, as its manifest says. */
  version: string;
  /** The package's `https:` URL. */
  url: string;
  /** The SHA-256 of the package, 64 lower-case hex characters. */
  sha256: string;
  /** The package's size in bytes. */
  size: number;
  /** The plugin API range, as its manifest's `apiVersion`. */
  api: string;
  /** What it may do, as its manifest's `permissions` (none for a manifest version 1). */
  permissions: PluginPermission[];
  /** The points it contributes, as its manifest's `capabilities` ("What it adds"). */
  capabilities: string[];
  /** The experimental points it uses, as its manifest's `experimental`; the app labels them. */
  experimental: string[];
  /** Whether every kind a player can see or hear has a live view (ADR 0137 D12). */
  livePreview: boolean;
  /** What changed, in plain words. */
  changelog: string;
  /** When it was listed, `YYYY-MM-DD`. */
  date: string;
}

/**
 * The re-check's mark on a listed version (ADR 0161 D9 as found): the newest MCSuperMods release
 * it was run against and whether it worked there. Only the index carries it, folded in from
 * `plugins/checked.json`; a maker's `plugin.json` never does.
 */
export interface CheckedMark {
  /** The MCSuperMods version of the release the re-check used, such as `1.5.41`. */
  msm: string;
  /** Whether it passed the kit's check and started in the kit's host there. */
  works: boolean;
}

/** One version as the index lists it: the entry's fields and the re-check's mark, if any. */
export interface IndexVersion extends CatalogueVersion {
  /** The re-check's mark; absent until the re-check has run on this version. */
  checked?: CheckedMark;
}

/** One line of `plugins/checked.json`: the mark of one plugin's newest version. */
export interface CheckedLine extends CheckedMark {
  /** The plugin's id. */
  id: string;
  /** The version that was run. */
  version: string;
}

/** `plugins/checked.json`, written by the re-check (`recheck.ts`) only. */
export interface CheckedFile {
  formatVersion: 1;
  /** By id; one line a plugin. */
  checked: CheckedLine[];
}

/** One plugin's `plugin.json`. */
export interface CatalogueEntry {
  /** Always {@link CATALOGUE_FORMAT_VERSION}. */
  formatVersion: 1;
  /** The plugin's id, the name of its folder. */
  id: string;
  /** Its name. */
  name: string;
  /** One plain sentence about it. */
  sentence: string;
  /** Who made it, as they want to be named. */
  author: string;
  /** The GitHub account that first added it; only it (or a maintainer) may change it. */
  owner: string;
  /** Its source repository, `https:`. */
  source: string;
  /** Its licence, an SPDX id such as `MIT`. */
  licence: string;
  /** PNG pictures in its folder, as `pictures/<name>.png`. */
  pictures: string[];
  /** Its versions, in any order (the index lists the newest first). */
  versions: CatalogueVersion[];
}

/** One recalled version. */
export interface RecalledVersion {
  /** The plugin's id. */
  id: string;
  /** The version, or `*` for every version. */
  version: string;
  /** Why, in plain words; the app shows it. */
  reason: string;
  /** When, `YYYY-MM-DD`. */
  date: string;
  /** An `https:` page that says more (an issue in the community repository). */
  note?: string;
}

/** `plugins/recalled.json`. */
export interface RecalledFile {
  formatVersion: 1;
  recalled: RecalledVersion[];
}

/** `plugins/maintainers.json`: the GitHub accounts that approve plugins. */
export interface MaintainersFile {
  formatVersion: 1;
  maintainers: string[];
}

/** One plugin in the index: its entry without the owner, pictures by their path in `plugins/`. */
export interface IndexPlugin {
  id: string;
  name: string;
  sentence: string;
  author: string;
  source: string;
  licence: string;
  /** Paths relative to the index's folder: `<id>/pictures/<name>.png`. */
  pictures: string[];
  /** Newest first. */
  versions: IndexVersion[];
}

/** `plugins/index.json`. */
export interface CatalogueIndex {
  /** Always {@link INDEX_VERSION}. */
  indexVersion: 1;
  /** Every plugin, by id. */
  plugins: IndexPlugin[];
  /** Every recalled version, by id then version. */
  recalled: RecalledVersion[];
  /** The newest date in it (a version's or a recall's), `null` when empty; never the clock. */
  updated: string | null;
}

/** A file of the catalogue that is not as this format says. */
export class CatalogueFormatError extends Error {
  /** @param message - What is wrong, naming the file and the field. */
  constructor(message: string) {
    super(message);
    this.name = 'CatalogueFormatError';
  }
}

// ---- Helpers ----------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Plain JSON with every object's keys sorted, two spaces, a final newline (the project's rule). */
export function canonicalJson(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (!isRecord(item)) return item;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(item).sort()) {
      if (item[key] !== undefined) out[key] = sort(item[key]);
    }
    return out;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

const PLUGIN_ID = /^[a-z][a-z0-9.-]*$/;
const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PICTURE = /^pictures\/[a-z0-9][a-z0-9_-]*\.png$/;
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** The namespace of a plugin id: what comes before its first dot (as the app reads it). */
export function idNamespace(id: string): string {
  return id.split('.')[0] ?? id;
}

/** Whether a GitHub login looks like one; logins are compared without case. */
export function isLogin(login: string): boolean {
  return GITHUB_LOGIN.test(login);
}

/** Two GitHub logins are the same account when they differ only in case. */
export function sameLogin(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Whether `url` is an `https:` URL with a host name (no address literal, no credentials). */
export function isHttpsUrl(url: string): boolean {
  if (url.length > ENTRY_LIMITS.url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    return false;
  }
  const host = parsed.hostname;
  return host.includes('.') && !/^[\d.]+$/.test(host) && !host.startsWith('[');
}

/** Whether a date is a real `YYYY-MM-DD`. */
export function isDate(text: string): boolean {
  if (!DATE.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/**
 * Compares two semver versions: negative when `a` is older. Build metadata is ignored; a
 * pre-release is older than its release; pre-release parts compare as numbers when both are.
 */
export function compareVersions(a: string, b: string): number {
  const ma = SEMVER.exec(a);
  const mb = SEMVER.exec(b);
  if (ma === null || mb === null) return a < b ? -1 : a > b ? 1 : 0;
  for (let part = 1; part <= 3; part += 1) {
    const diff = Number(ma[part]) - Number(mb[part]);
    if (diff !== 0) return diff;
  }
  const pa = ma[4];
  const pb = mb[4];
  if (pa === undefined || pb === undefined) {
    return pa === pb ? 0 : pa === undefined ? 1 : -1;
  }
  const xa = pa.split('.');
  const xb = pb.split('.');
  for (let i = 0; i < Math.max(xa.length, xb.length); i += 1) {
    const sa = xa[i];
    const sb = xb[i];
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;
    const na = /^\d+$/.test(sa) ? Number(sa) : null;
    const nb = /^\d+$/.test(sb) ? Number(sb) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na - nb;
    } else if (na !== null) return -1;
    else if (nb !== null) return 1;
    else if (sa !== sb) return sa < sb ? -1 : 1;
  }
  return 0;
}

/** The code of a permission. */
export function permissionCode(permission: PluginPermission): PluginPermissionCode {
  return typeof permission === 'string' ? permission : permission.code;
}

/**
 * A permission list in one order: the order of {@link PLUGIN_PERMISSION_CODES}, network hosts
 * sorted and merged, no repeats. Two lists that give the same are the same permissions.
 */
export function normalisePermissions(permissions: readonly PluginPermission[]): PluginPermission[] {
  const codes = new Set<PluginPermissionCode>();
  const hosts = new Set<string>();
  for (const permission of permissions) {
    codes.add(permissionCode(permission));
    if (typeof permission !== 'string') for (const host of permission.hosts) hosts.add(host);
  }
  const out: PluginPermission[] = [];
  for (const code of PLUGIN_PERMISSION_CODES) {
    if (!codes.has(code)) continue;
    if (code === 'network') out.push({ code, hosts: [...hosts].sort() });
    else out.push(code);
  }
  return out;
}

/**
 * The permissions `asked` holds that `before` does not: whole codes, and for `network` the hosts
 * not there before (as main's `permissionsAdded` decides that an update asks for more).
 */
export function permissionsAdded(
  asked: readonly PluginPermission[],
  before: readonly PluginPermission[],
): PluginPermission[] {
  const out: PluginPermission[] = [];
  const hostsBefore = new Set<string>();
  for (const permission of before) {
    if (typeof permission !== 'string') for (const host of permission.hosts) hostsBefore.add(host);
  }
  const codesBefore = new Set(before.map(permissionCode));
  for (const permission of normalisePermissions(asked)) {
    if (typeof permission === 'string') {
      if (!codesBefore.has(permission)) out.push(permission);
      continue;
    }
    const hosts = permission.hosts.filter((host) => !hostsBefore.has(host));
    if (hosts.length > 0) out.push({ code: 'network', hosts });
  }
  return out;
}

/** Whether two permission lists are the same permissions. */
export function samePermissions(
  a: readonly PluginPermission[],
  b: readonly PluginPermission[],
): boolean {
  return canonicalJson(normalisePermissions(a)) === canonicalJson(normalisePermissions(b));
}

/** A permission as a short text: its code, and the hosts for `network`. */
export function permissionText(permission: PluginPermission): string {
  return typeof permission === 'string'
    ? permission
    : `${permission.code} (${permission.hosts.join(', ')})`;
}

// ---- Reading ----------------------------------------------------------------------------------

/** Reads the fields of an object, refusing any it does not know. */
class Reader {
  private readonly where: string;
  private readonly object: Record<string, unknown>;

  constructor(where: string, object: Record<string, unknown>, keys: readonly string[]) {
    this.where = where;
    this.object = object;
    for (const key of Object.keys(object)) {
      if (!keys.includes(key)) throw this.fail(key, 'is not a field this format knows');
    }
  }

  fail(field: string, message: string): CatalogueFormatError {
    return new CatalogueFormatError(`${this.where}: "${field}" ${message}.`);
  }

  text(
    field: string,
    options: { max?: number; pattern?: RegExp; optional?: boolean; allowEmpty?: boolean } = {},
  ): string {
    const value = this.object[field];
    if (value === undefined && options.optional === true) return '';
    if (typeof value !== 'string') throw this.fail(field, 'must be text');
    if (value.trim() !== value) throw this.fail(field, 'must not start or end with spaces');
    if (value === '' && options.allowEmpty !== true) throw this.fail(field, 'must not be empty');
    if (options.max !== undefined && value.length > options.max) {
      throw this.fail(field, `must be at most ${options.max} characters`);
    }
    if (options.pattern !== undefined && !options.pattern.test(value)) {
      throw this.fail(field, `does not match ${String(options.pattern)}`);
    }
    return value;
  }

  number(field: string, min: number, max: number): number {
    const value = this.object[field];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw this.fail(field, `must be a whole number from ${min} to ${max}`);
    }
    return value;
  }

  boolean(field: string): boolean {
    const value = this.object[field];
    if (typeof value !== 'boolean') throw this.fail(field, 'must be true or false');
    return value;
  }

  list(field: string, max: number): unknown[] {
    const value = this.object[field];
    if (!Array.isArray(value)) throw this.fail(field, 'must be a list');
    if (value.length > max) throw this.fail(field, `must hold at most ${max} items`);
    return value;
  }

  texts(field: string, max: number, pattern?: RegExp): string[] {
    const list = this.list(field, max);
    const out: string[] = [];
    for (const item of list) {
      if (typeof item !== 'string' || (pattern !== undefined && !pattern.test(item))) {
        throw this.fail(field, `holds ${JSON.stringify(item)}, which is not allowed`);
      }
      if (out.includes(item)) throw this.fail(field, `holds ${item} twice`);
      out.push(item);
    }
    return out;
  }

  version(field: string): 1 {
    if (this.object[field] !== 1) {
      throw this.fail(field, 'must be 1; this tool reads version 1 of the catalogue');
    }
    return 1;
  }
}

/** Parses JSON text, naming the file when it is not JSON. */
export function parseJson(where: string, text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new CatalogueFormatError(`${where} is not JSON: ${(error as Error).message}`);
  }
}

const VERSION_KEYS = [
  'api',
  'capabilities',
  'changelog',
  'date',
  'experimental',
  'livePreview',
  'permissions',
  'sha256',
  'size',
  'url',
  'version',
] as const;

const ENTRY_KEYS = [
  '$schema',
  'author',
  'formatVersion',
  'id',
  'licence',
  'name',
  'owner',
  'pictures',
  'sentence',
  'source',
  'versions',
] as const;

const RECALL_KEYS = ['date', 'id', 'note', 'reason', 'version'] as const;

const MARK_KEYS = ['msm', 'works'] as const;

const CHECKED_KEYS = ['id', 'msm', 'version', 'works'] as const;

const INDEX_VERSION_KEYS = [...VERSION_KEYS, 'checked'] as const;

const INDEX_PLUGIN_KEYS = [
  'author',
  'id',
  'licence',
  'name',
  'pictures',
  'sentence',
  'source',
  'versions',
] as const;

/** The fields each file holds, for the schemas' test. */
export const FORMAT_KEYS = Object.freeze({
  entry: ENTRY_KEYS,
  version: VERSION_KEYS,
  recall: RECALL_KEYS,
  index: ['indexVersion', 'plugins', 'recalled', 'updated'] as const,
  indexPlugin: INDEX_PLUGIN_KEYS,
  indexVersion: INDEX_VERSION_KEYS,
  mark: MARK_KEYS,
  checked: CHECKED_KEYS,
});

/**
 * Checks a version's id, version, API range and permissions with the manifest's own rules
 * (`validateManifest` of `@msm/plugin-api`), so the catalogue cannot list what the app would
 * refuse.
 */
function checkManifestFields(
  where: string,
  id: string,
  version: string,
  api: string,
  permissions: unknown,
): PluginPermission[] {
  const result = validateManifest({
    manifestVersion: 2,
    id,
    name: 'x',
    version,
    apiVersion: api,
    main: 'main.js',
    schemas: [],
    capabilities: [],
    permissions,
  });
  if (result.ok) {
    return result.manifest.manifestVersion === 2 ? [...(result.manifest.permissions ?? [])] : [];
  }
  const fields: Record<string, string> = {
    '/id': 'id',
    '/version': 'version',
    '/apiVersion': 'api',
    '/permissions': 'permissions',
  };
  for (const problem of result.problems) {
    const key = Object.keys(fields).find(
      (path) => problem.path === path || problem.path.startsWith(`${path}/`),
    );
    if (key !== undefined) {
      throw new CatalogueFormatError(`${where}: "${fields[key]}": ${problem.message}`);
    }
  }
  return [];
}

function readVersion(where: string, id: string, value: unknown): CatalogueVersion {
  if (!isRecord(value)) throw new CatalogueFormatError(`${where} must be an object.`);
  return readVersionFields(where, id, value, new Reader(where, value, VERSION_KEYS));
}

function readVersionFields(
  where: string,
  id: string,
  value: Record<string, unknown>,
  read: Reader,
): CatalogueVersion {
  const version = read.text('version', { max: 64, pattern: SEMVER });
  const at = `${where} (${version})`;
  const url = read.text('url', { max: ENTRY_LIMITS.url });
  if (!isHttpsUrl(url)) throw read.fail('url', 'must be an https: URL with a host name');
  const api = read.text('api', { max: 64 });
  read.list('permissions', 32);
  const permissions = checkManifestFields(at, id, version, api, value.permissions);
  const date = read.text('date', { pattern: DATE });
  if (!isDate(date)) throw read.fail('date', 'must be a real date, YYYY-MM-DD');
  return {
    version,
    url,
    sha256: read.text('sha256', { pattern: SHA256 }),
    size: read.number('size', 1, Number.MAX_SAFE_INTEGER),
    api,
    permissions,
    capabilities: read.texts('capabilities', 64, /^[A-Za-z]+$/),
    experimental: read.texts('experimental', 64, /^[A-Za-z]+$/),
    livePreview: read.boolean('livePreview'),
    changelog: read.text('changelog', { max: ENTRY_LIMITS.changelog }),
    date,
  };
}

/**
 * Reads and checks one `plugin.json`.
 *
 * @param where - The file's path, for messages.
 * @param text - Its text.
 * @throws {@link CatalogueFormatError} naming the field.
 */
export function readEntry(where: string, text: string): CatalogueEntry {
  if (new TextEncoder().encode(text).byteLength > ENTRY_LIMITS.fileBytes) {
    throw new CatalogueFormatError(`${where} is larger than ${ENTRY_LIMITS.fileBytes} bytes.`);
  }
  const json = parseJson(where, text);
  if (!isRecord(json)) throw new CatalogueFormatError(`${where} must hold one object.`);
  const read = new Reader(where, json, ENTRY_KEYS);
  read.version('formatVersion');
  read.text('$schema', { optional: true, max: ENTRY_LIMITS.url });
  const id = read.text('id', { max: 64, pattern: PLUGIN_ID });
  if (id.endsWith('.') || id.endsWith('-')) throw read.fail('id', 'must not end in "." or "-"');
  if (RESERVED_PLUGIN_NAMESPACES.includes(idNamespace(id))) {
    throw read.fail('id', 'is in a namespace kept for MCSuperMods and Minecraft');
  }
  const source = read.text('source', { max: ENTRY_LIMITS.url });
  if (!isHttpsUrl(source)) throw read.fail('source', 'must be an https: URL with a host name');
  const owner = read.text('owner', { max: 39 });
  if (!isLogin(owner)) throw read.fail('owner', 'must be a GitHub account name');
  const versions = read
    .list('versions', ENTRY_LIMITS.versions)
    .map((item, index) => readVersion(`${where} versions[${index}]`, id, item));
  if (versions.length === 0) throw read.fail('versions', 'must list at least one version');
  const seen = new Set<string>();
  for (const version of versions) {
    if (seen.has(version.version)) {
      throw read.fail('versions', `lists ${version.version} twice`);
    }
    seen.add(version.version);
  }
  return {
    formatVersion: 1,
    id,
    name: read.text('name', { max: ENTRY_LIMITS.name }),
    sentence: read.text('sentence', { max: ENTRY_LIMITS.sentence }),
    author: read.text('author', { max: ENTRY_LIMITS.author }),
    owner,
    source,
    licence: read.text('licence', { max: ENTRY_LIMITS.licence }),
    pictures: read.texts('pictures', ENTRY_LIMITS.pictures, PICTURE),
    versions,
  };
}

/** Reads and checks `plugins/recalled.json`. */
export function readRecalled(where: string, text: string): RecalledFile {
  const json = parseJson(where, text);
  if (!isRecord(json)) throw new CatalogueFormatError(`${where} must hold one object.`);
  const read = new Reader(where, json, ['formatVersion', 'recalled']);
  read.version('formatVersion');
  const recalled = read.list('recalled', 10_000).map((item, index) => {
    const at = `${where} recalled[${index}]`;
    if (!isRecord(item)) throw new CatalogueFormatError(`${at} must be an object.`);
    const line = new Reader(at, item, RECALL_KEYS);
    const version = line.text('version', { max: 64 });
    if (version !== '*' && !SEMVER.test(version)) {
      throw line.fail('version', 'must be a version or * for every version');
    }
    const date = line.text('date', { pattern: DATE });
    if (!isDate(date)) throw line.fail('date', 'must be a real date, YYYY-MM-DD');
    const note = line.text('note', { optional: true, max: ENTRY_LIMITS.url });
    if (note !== '' && !isHttpsUrl(note)) throw line.fail('note', 'must be an https: URL');
    const out: RecalledVersion = {
      id: line.text('id', { max: 64, pattern: PLUGIN_ID }),
      version,
      reason: line.text('reason', { max: ENTRY_LIMITS.reason }),
      date,
    };
    if (note !== '') out.note = note;
    return out;
  });
  const seen = new Set<string>();
  for (const line of recalled) {
    const key = `${line.id}@${line.version}`;
    if (seen.has(key)) throw new CatalogueFormatError(`${where} recalls ${key} twice.`);
    seen.add(key);
  }
  return { formatVersion: 1, recalled };
}

/** Reads and checks `plugins/maintainers.json`. */
export function readMaintainers(where: string, text: string): MaintainersFile {
  const json = parseJson(where, text);
  if (!isRecord(json)) throw new CatalogueFormatError(`${where} must hold one object.`);
  const read = new Reader(where, json, ['formatVersion', 'maintainers']);
  read.version('formatVersion');
  return { formatVersion: 1, maintainers: read.texts('maintainers', 100, GITHUB_LOGIN) };
}

/** The MCSuperMods version a mark names: a release's version, `1.5.41`. */
const MSM_VERSION = SEMVER;

/** Reads a mark's two fields from an object whose other fields were read already. */
function readMark(read: Reader): CheckedMark {
  return { msm: read.text('msm', { max: 64, pattern: MSM_VERSION }), works: read.boolean('works') };
}

/** Reads and checks `plugins/checked.json`: one line a plugin, by id. */
export function readChecked(where: string, text: string): CheckedFile {
  const json = parseJson(where, text);
  if (!isRecord(json)) throw new CatalogueFormatError(`${where} must hold one object.`);
  const read = new Reader(where, json, ['checked', 'formatVersion']);
  read.version('formatVersion');
  const checked = read.list('checked', 10_000).map((item, index) => {
    const at = `${where} checked[${index}]`;
    if (!isRecord(item)) throw new CatalogueFormatError(`${at} must be an object.`);
    const line = new Reader(at, item, CHECKED_KEYS);
    return {
      id: line.text('id', { max: 64, pattern: PLUGIN_ID }),
      version: line.text('version', { max: 64, pattern: SEMVER }),
      ...readMark(line),
    };
  });
  const seen = new Set<string>();
  for (const line of checked) {
    if (seen.has(line.id)) throw new CatalogueFormatError(`${where} marks ${line.id} twice.`);
    seen.add(line.id);
  }
  return { formatVersion: 1, checked };
}

/**
 * Reads and checks `plugins/index.json` as the app's `catalogueIndexSchema` does: version 1, no
 * field it does not know at any level (a new field needs a new `indexVersion` once an app reads
 * the index), each version as `plugin.json` holds it with the re-check's optional mark.
 */
export function readIndex(where: string, text: string): CatalogueIndex {
  const json = parseJson(where, text);
  if (!isRecord(json)) throw new CatalogueFormatError(`${where} must hold one object.`);
  const read = new Reader(where, json, FORMAT_KEYS.index);
  if (json.indexVersion !== INDEX_VERSION) {
    throw read.fail('indexVersion', 'must be 1; this tool reads version 1 of the index');
  }
  const plugins = read.list('plugins', 2000).map((item, index): IndexPlugin => {
    const at = `${where} plugins[${index}]`;
    if (!isRecord(item)) throw new CatalogueFormatError(`${at} must be an object.`);
    const plugin = new Reader(at, item, INDEX_PLUGIN_KEYS);
    const id = plugin.text('id', { max: 64, pattern: PLUGIN_ID });
    const versions = plugin
      .list('versions', ENTRY_LIMITS.versions)
      .map((value, number): IndexVersion => {
        const vat = `${at} versions[${number}]`;
        if (!isRecord(value)) throw new CatalogueFormatError(`${vat} must be an object.`);
        const fields = new Reader(vat, value, INDEX_VERSION_KEYS);
        const version: IndexVersion = readVersionFields(vat, id, value, fields);
        const mark = value.checked;
        if (mark !== undefined) {
          if (!isRecord(mark)) throw fields.fail('checked', 'must be an object');
          version.checked = readMark(new Reader(`${vat} checked`, mark, MARK_KEYS));
        }
        return version;
      });
    if (versions.length === 0) throw plugin.fail('versions', 'must list at least one version');
    return {
      id,
      name: plugin.text('name', { max: ENTRY_LIMITS.name }),
      sentence: plugin.text('sentence', { max: ENTRY_LIMITS.sentence }),
      author: plugin.text('author', { max: ENTRY_LIMITS.author }),
      source: plugin.text('source', { max: ENTRY_LIMITS.url }),
      licence: plugin.text('licence', { max: ENTRY_LIMITS.licence }),
      pictures: plugin.texts('pictures', ENTRY_LIMITS.pictures),
      versions,
    };
  });
  const recalled = readRecalled(
    `${where} recalled`,
    JSON.stringify({ formatVersion: 1, recalled: read.list('recalled', 10_000) }),
  ).recalled;
  const updated = json.updated;
  if (updated !== null && (typeof updated !== 'string' || !isDate(updated))) {
    throw read.fail('updated', 'must be a date, YYYY-MM-DD, or null');
  }
  return { indexVersion: INDEX_VERSION, plugins, recalled, updated };
}

/** A size in bytes as megabytes, for messages. */
export function megabytes(bytes: number): string {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}
