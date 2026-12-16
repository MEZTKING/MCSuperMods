/**
 * What a publish to Modrinth sends (ADR 0152 D3, D8, D11, D13): the plan the renderer builds,
 * the requests made from it by one pure function that the dry run and main both use, the plan's
 * hash that main checks against the dry run the user saw, and the dry run's lines. Nothing here
 * sends anything or sees the token; `write.ts` sends.
 *
 * The facts behind the shapes (routes, fields, limits) are B1261's answers M1 to M12 in
 * `docs/reference/spikes/b1261/README.md`.
 *
 * @packageDocumentation
 */

import { GAME_VERSION, LOADER, MODRINTH_ID, ModrinthError } from './api';
import {
  canonicalJson,
  type MultipartPart,
  multipartLength,
  prettyJson,
  safeDispositionValue,
} from './multipart';
import { MODRINTH_API } from './resolve';

/**
 * A route a mod is published by, one Modrinth version each (ADR 0152 D3), with the NeoForge mod
 * beside the Fabric one in the same project (ADR 0159 D6).
 */
export type PublishRoute =
  | 'fabric-mod'
  | 'neoforge-mod'
  | 'data-pack'
  | 'resource-pack'
  | 'paper-plugin';

/** Modrinth's `environment` values a version may send (M3). */
export type ModrinthEnvironment =
  | 'client_and_server'
  | 'client_only'
  | 'client_only_server_optional'
  | 'singleplayer_only'
  | 'server_only'
  | 'server_only_client_optional'
  | 'dedicated_server_only'
  | 'client_or_server'
  | 'client_or_server_prefers_both';

/** Modrinth's types for a version's extra files (M5). */
export type ModrinthFileType =
  | 'required-resource-pack'
  | 'optional-resource-pack'
  | 'sources-jar'
  | 'dev-jar'
  | 'javadoc-jar'
  | 'signature';

/** The picture kinds MCSuperMods sends (Modrinth takes a few more, M6). */
export type ModrinthImageExt = 'png' | 'jpg' | 'jpeg' | 'gif' | 'webp';

/**
 * What each route sends by default (M3, M11): Modrinth's loader names and the environment.
 * `null` sends no environment: Modrinth's environments are for mods and modpacks, and it lists a
 * data pack's or resource pack's versions as `unknown` (verify at implementation).
 */
export const MODRINTH_ROUTE_FACTS: Readonly<
  Record<
    PublishRoute,
    { loaders: readonly string[]; environment: ModrinthEnvironment | null; words: string }
  >
> = Object.freeze({
  'fabric-mod': { loaders: ['fabric'], environment: 'client_and_server', words: 'the Fabric mod' },
  'neoforge-mod': {
    loaders: ['neoforge'],
    environment: 'client_and_server',
    words: 'the NeoForge mod',
  },
  'data-pack': { loaders: ['datapack'], environment: null, words: 'the data pack' },
  'resource-pack': { loaders: ['minecraft'], environment: null, words: 'the resource pack' },
  'paper-plugin': {
    loaders: ['paper'],
    environment: 'dedicated_server_only',
    words: 'the Paper plugin',
  },
});

/** The most requests one publish sends (ADR 0152 D13). */
export const MODRINTH_PUBLISH_MAX_REQUESTS = 64;

/** The most bytes one publish sends in all (ADR 0152 D13; Modrinth's own limit, M9: verify at implementation). */
export const MODRINTH_PUBLISH_MAX_BYTES = 500 * 1024 * 1024;

/** The largest gallery picture Modrinth takes (M6: 5 MiB). */
export const MODRINTH_GALLERY_MAX_BYTES = 5 * 1024 * 1024;

/** The largest project icon Modrinth takes (M6: 256 KiB). */
export const MODRINTH_ICON_MAX_BYTES = 256 * 1024;

/** Stands for a new project's id in the requests before Modrinth answers the first one. */
export const NEW_PROJECT_REF = '{new project}';

/** The length of a Modrinth id, counted for the new project's id in a body's length. */
const ID_LENGTH = 8;

/** Modrinth's slug pattern (M1; `\w` as ASCII). */
export const MODRINTH_SLUG = /^[\w!@$()`.+,"\-']{3,64}$/;

/** Modrinth's version number pattern (M10: verify at implementation). */
export const MODRINTH_VERSION_NUMBER = /^[A-Za-z0-9!@$()`.+,_"-]{1,32}$/;

/** A Modrinth category name. */
const CATEGORY = /^[a-z0-9_-]{1,64}$/;

/** A licence id: SPDX, an SPDX expression or `LicenseRef-…`. */
const LICENCE_ID = /^[A-Za-z0-9.+\-() ]{1,128}$/;

/** A dependency of a version. */
export interface PublishDependency {
  projectId?: string;
  versionId?: string;
  type: 'required' | 'optional' | 'incompatible' | 'embedded';
}

/** The page of a new project (D6). */
export interface PublishProjectData {
  title: string;
  /** Modrinth's `description`: one or two sentences. */
  summary: string;
  /** Modrinth's `body`: Markdown. */
  body: string;
  categories: string[];
  additionalCategories: string[];
  /** An SPDX id or `LicenseRef-…`. */
  licenceId: string;
  licenceUrl: string | null;
  issuesUrl?: string | null;
  sourceUrl?: string | null;
  wikiUrl?: string | null;
  discordUrl?: string | null;
}

/** A picture (the icon or a gallery item). */
export interface PublishPicture {
  ext: ModrinthImageExt;
  bytes: Uint8Array;
}

/** Where the versions go (D4). */
export type PublishProjectStep =
  | { kind: 'new'; slug: string; data: PublishProjectData; icon: PublishPicture | null }
  | { kind: 'recorded' | 'existing'; projectId: string };

/** One file of a version; the first is the primary file. */
export interface PublishFile {
  /** One path segment ending `.jar` or `.zip`. */
  fileName: string;
  bytes: Uint8Array;
  /** For an extra file, such as a data pack's resource pack (M5). */
  fileType?: ModrinthFileType | null;
}

/** A version's words and facts (D5). */
export interface PublishVersionData {
  name: string;
  versionNumber: string;
  changelog: string;
  dependencies: PublishDependency[];
  /** Modrinth's game version names (M11): the targets' `mcVersion`. */
  gameVersions: string[];
  versionType: 'release' | 'beta' | 'alpha';
  /** Modrinth's loader names (M11). */
  loaders: string[];
  featured: boolean;
  /** Left out to send none. */
  environment?: ModrinthEnvironment | null;
}

/** One version of the publish: one route. */
export interface PublishVersion {
  route: PublishRoute;
  data: PublishVersionData;
  files: PublishFile[];
}

/** One picture added to the project's gallery (D7). */
export interface PublishGalleryItem extends PublishPicture {
  featured: boolean;
  title: string;
  description: string;
  ordering?: number;
}

/** Everything a publish sends (D8). */
export interface PublishPlan {
  project: PublishProjectStep;
  versions: PublishVersion[];
  gallery: PublishGalleryItem[];
}

/** A file as one request sends it. */
export interface PlannedFile {
  /** The multipart part's name; `null` when the picture is the whole body (the gallery). */
  part: string | null;
  fileName: string;
  mediaType: string;
  size: number;
  /** Lower-case hex. */
  sha512: string;
  /** Lower-case hex. */
  sha1: string;
  fileType: ModrinthFileType | null;
  primary: boolean;
}

/** What a request does. */
export type PlannedRequestKind = 'create-project' | 'create-version' | 'add-gallery-image';

/** One request of a publish, in the order sent. */
export interface PlannedRequest {
  index: number;
  kind: PlannedRequestKind;
  /** The version's route, for a version. */
  route: PublishRoute | null;
  method: 'POST';
  /** Below the API base; holds {@link NEW_PROJECT_REF} until the project is made. */
  path: string;
  /** The query, in the order sent. */
  query: Array<[string, string]>;
  /** The `data` part's object as sent (keys sorted when written), or `null`. */
  data: Record<string, unknown> | null;
  files: PlannedFile[];
  /**
   * The body's length in bytes (with an 8-character id for a new project's id); a multipart body
   * with any boundary MCSuperMods draws.
   */
  bodyLength: number;
  /** The scope the token needs for it (M2, M10). */
  scope: 'PROJECT_CREATE' | 'VERSION_CREATE' | 'PROJECT_WRITE';
  /** The multipart parts, or `null` for a raw body. */
  parts: MultipartPart[] | null;
  /** A raw body (a gallery picture) and its media type, or `null`. */
  raw: { bytes: Uint8Array; mediaType: string } | null;
}

const IMAGE_TYPES: Readonly<Record<ModrinthImageExt, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

const FILE_TYPES: ReadonlySet<string> = new Set([
  'required-resource-pack',
  'optional-resource-pack',
  'sources-jar',
  'dev-jar',
  'javadoc-jar',
  'signature',
]);

const ENVIRONMENTS: ReadonlySet<string> = new Set([
  'client_and_server',
  'client_only',
  'client_only_server_optional',
  'singleplayer_only',
  'server_only',
  'server_only_client_optional',
  'dedicated_server_only',
  'client_or_server',
  'client_or_server_prefers_both',
]);

function refused(message: string): ModrinthError {
  return new ModrinthError('bad-request', message);
}

interface WebCryptoLike {
  subtle: { digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer> };
}

/** Lower-case hex of Web Crypto's `algorithm` digest of `bytes`. */
export async function digestHex(
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512',
  bytes: Uint8Array,
): Promise<string> {
  const crypto = (globalThis as { crypto?: WebCryptoLike }).crypto;
  if (crypto?.subtle === undefined) throw new Error('Web Crypto is not available.');
  const digest = new Uint8Array(await crypto.subtle.digest(algorithm, bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function webAddress(value: string | null | undefined, what: string): string | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // refused below
  }
  throw refused(`The ${what} is not a web address.`);
}

function text(value: string, what: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed === '') throw refused(`The ${what} is empty.`);
  if (trimmed.length > max) throw refused(`The ${what} is longer than Modrinth takes.`);
  return trimmed;
}

function checkPicture(picture: PublishPicture, max: number, what: string): string {
  const mediaType = IMAGE_TYPES[picture.ext];
  if (mediaType === undefined)
    throw refused(`The ${what} is not a kind of picture Modrinth takes.`);
  if (picture.bytes.byteLength === 0) throw refused(`The ${what} is empty.`);
  if (picture.bytes.byteLength > max) {
    throw refused(`The ${what} is larger than Modrinth takes (${Math.floor(max / 1024)} KB).`);
  }
  return mediaType;
}

function fileMediaType(fileName: string): string {
  if (!safeDispositionValue(fileName) || /[/:]/.test(fileName)) {
    throw refused('A file of the version has a name Modrinth cannot take.');
  }
  if (/\.jar$/i.test(fileName)) return 'application/java-archive';
  if (/\.zip$/i.test(fileName)) return 'application/zip';
  throw refused('Modrinth takes only .jar and .zip files from MCSuperMods.');
}

function checkedIdOrRef(id: string): string {
  if (!MODRINTH_ID.test(id)) throw refused('That is not a Modrinth project.');
  return id;
}

/** The deprecated `client_side` and `server_side` Modrinth still asks of a new project (M3, M12). */
function sidesOf(versions: readonly PublishVersion[]): { client: string; server: string } {
  const routes = new Set(versions.map((version) => version.route));
  if (routes.has('fabric-mod') || routes.has('neoforge-mod')) {
    return { client: 'required', server: 'required' };
  }
  if (routes.has('resource-pack') && routes.size === 1) {
    return { client: 'required', server: 'unsupported' };
  }
  return { client: 'optional', server: 'required' };
}

function projectData(
  step: Extract<PublishProjectStep, { kind: 'new' }>,
  versions: readonly PublishVersion[],
): Record<string, unknown> {
  const data = step.data;
  if (!MODRINTH_SLUG.test(step.slug)) {
    throw refused('That name for the address cannot be used on Modrinth.');
  }
  for (const category of [...data.categories, ...data.additionalCategories]) {
    if (!CATEGORY.test(category)) throw refused('That is not a Modrinth category.');
  }
  if (!LICENCE_ID.test(data.licenceId)) throw refused('That is not a licence Modrinth knows.');
  const sides = sidesOf(versions);
  const out: Record<string, unknown> = {
    additional_categories: [...data.additionalCategories],
    body: data.body,
    categories: [...data.categories],
    client_side: sides.client,
    description: text(data.summary, 'summary', 256),
    initial_versions: [],
    is_draft: true,
    license_id: data.licenceId,
    project_type: 'mod',
    server_side: sides.server,
    slug: step.slug,
    title: text(data.title, 'title', 64),
  };
  const links: Array<[string, string | null | undefined, string]> = [
    ['license_url', data.licenceUrl, 'licence link'],
    ['issues_url', data.issuesUrl, 'issues link'],
    ['source_url', data.sourceUrl, 'source link'],
    ['wiki_url', data.wikiUrl, 'wiki link'],
    ['discord_url', data.discordUrl, 'Discord link'],
  ];
  for (const [key, value, what] of links) {
    const address = webAddress(value, what);
    if (address !== null) out[key] = address;
  }
  return out;
}

function versionData(version: PublishVersion, projectRef: string): Record<string, unknown> {
  const data = version.data;
  if (!MODRINTH_VERSION_NUMBER.test(data.versionNumber)) {
    throw refused('That version number cannot be used on Modrinth.');
  }
  if (data.gameVersions.length === 0) throw refused('A version needs a Minecraft version.');
  if (!data.gameVersions.every((game) => GAME_VERSION.test(game))) {
    throw refused('That is not a Minecraft version Modrinth knows.');
  }
  if (data.loaders.length === 0 || !data.loaders.every((loader) => LOADER.test(loader))) {
    throw refused('That is not a loader Modrinth knows.');
  }
  if (data.environment != null && !ENVIRONMENTS.has(data.environment)) {
    throw refused('That is not an environment Modrinth knows.');
  }
  if (version.files.length === 0) throw refused('A version needs at least one file.');
  const parts = version.files.map((_, index) => `file-${index}`);
  const fileTypes: Record<string, string> = {};
  version.files.forEach((file, index) => {
    const type = file.fileType ?? null;
    if (type === null) return;
    if (!FILE_TYPES.has(type)) throw refused('That is not a kind of file Modrinth knows.');
    if (index === 0) throw refused('The first file of a version is its main file.');
    fileTypes[parts[index] as string] = type;
  });
  const dependencies = data.dependencies.map((dependency) => {
    const entry: Record<string, unknown> = { dependency_type: dependency.type };
    if (dependency.projectId !== undefined) {
      entry.project_id = checkedIdOrRef(dependency.projectId);
    }
    if (dependency.versionId !== undefined) {
      entry.version_id = checkedIdOrRef(dependency.versionId);
    }
    if (entry.project_id === undefined && entry.version_id === undefined) {
      throw refused('A dependency names no project.');
    }
    return entry;
  });
  const out: Record<string, unknown> = {
    changelog: data.changelog,
    dependencies,
    featured: data.featured,
    file_parts: parts,
    game_versions: [...data.gameVersions],
    loaders: [...data.loaders],
    name: text(data.name, 'version name', 256),
    primary_file: parts[0],
    project_id: projectRef,
    version_number: data.versionNumber,
    version_type: data.versionType,
  };
  if (data.environment != null) out.environment = data.environment;
  if (Object.keys(fileTypes).length > 0) out.file_types = fileTypes;
  return out;
}

async function plannedFile(
  part: string | null,
  fileName: string,
  mediaType: string,
  bytes: Uint8Array,
  fileType: ModrinthFileType | null,
  primary: boolean,
): Promise<PlannedFile> {
  return {
    part,
    fileName,
    mediaType,
    size: bytes.byteLength,
    sha512: await digestHex('SHA-512', bytes),
    sha1: await digestHex('SHA-1', bytes),
    fileType,
    primary,
  };
}

/** The body's length with a new project's id counted as {@link ID_LENGTH} characters. */
function lengthOf(parts: readonly MultipartPart[]): number {
  return multipartLength(
    parts.map((part) =>
      part.kind === 'json' && recordValue(part.value).project_id === NEW_PROJECT_REF
        ? { ...part, value: { ...recordValue(part.value), project_id: 'x'.repeat(ID_LENGTH) } }
        : part,
    ),
  );
}

function recordValue(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * The requests that publish `plan`, in the order sent: the new project (a draft, with its icon),
 * one version a route, then one request a gallery picture. Pure but for Web Crypto's hashes.
 *
 * @throws ModrinthError `bad-request` for a field Modrinth would refuse, `too-large` for a
 *   picture over Modrinth's size, more than {@link MODRINTH_PUBLISH_MAX_REQUESTS} requests or
 *   more than {@link MODRINTH_PUBLISH_MAX_BYTES} in all.
 */
export async function publishRequests(plan: PublishPlan): Promise<PlannedRequest[]> {
  if (plan.versions.length === 0 && plan.gallery.length === 0 && plan.project.kind !== 'new') {
    throw refused('There is nothing to publish.');
  }
  const count = (plan.project.kind === 'new' ? 1 : 0) + plan.versions.length + plan.gallery.length;
  if (count > MODRINTH_PUBLISH_MAX_REQUESTS) {
    throw new ModrinthError(
      'too-large',
      `This publish would send ${count} requests; MCSuperMods sends at most ${MODRINTH_PUBLISH_MAX_REQUESTS} at once.`,
    );
  }
  const requests: PlannedRequest[] = [];
  const projectRef =
    plan.project.kind === 'new' ? NEW_PROJECT_REF : checkedIdOrRef(plan.project.projectId);

  if (plan.project.kind === 'new') {
    const data = projectData(plan.project, plan.versions);
    const parts: MultipartPart[] = [{ kind: 'json', name: 'data', value: data }];
    const files: PlannedFile[] = [];
    const icon = plan.project.icon;
    if (icon !== null) {
      const mediaType = checkPicture(icon, MODRINTH_ICON_MAX_BYTES, 'icon');
      const fileName = `icon.${icon.ext}`;
      parts.push({ kind: 'file', name: 'icon', fileName, mediaType, bytes: icon.bytes });
      files.push(await plannedFile('icon', fileName, mediaType, icon.bytes, null, false));
    }
    requests.push({
      index: requests.length,
      kind: 'create-project',
      route: null,
      method: 'POST',
      path: '/project',
      query: [],
      data,
      files,
      bodyLength: lengthOf(parts),
      scope: 'PROJECT_CREATE',
      parts,
      raw: null,
    });
  }

  for (const version of plan.versions) {
    const data = versionData(version, projectRef);
    const partNames = data.file_parts as string[];
    const parts: MultipartPart[] = [{ kind: 'json', name: 'data', value: data }];
    const files: PlannedFile[] = [];
    for (const [index, file] of version.files.entries()) {
      const mediaType = fileMediaType(file.fileName);
      if (file.bytes.byteLength === 0) throw refused(`The file ${file.fileName} is empty.`);
      const part = partNames[index] as string;
      parts.push({
        kind: 'file',
        name: part,
        fileName: file.fileName,
        mediaType,
        bytes: file.bytes,
      });
      files.push(
        await plannedFile(
          part,
          file.fileName,
          mediaType,
          file.bytes,
          file.fileType ?? null,
          index === 0,
        ),
      );
    }
    requests.push({
      index: requests.length,
      kind: 'create-version',
      route: version.route,
      method: 'POST',
      path: '/version',
      query: [],
      data,
      files,
      bodyLength: lengthOf(parts),
      scope: 'VERSION_CREATE',
      parts,
      raw: null,
    });
  }

  for (const [index, item] of plan.gallery.entries()) {
    const mediaType = checkPicture(
      item,
      MODRINTH_GALLERY_MAX_BYTES,
      `gallery picture ${index + 1}`,
    );
    const query: Array<[string, string]> = [
      ['ext', item.ext],
      ['featured', item.featured ? 'true' : 'false'],
    ];
    if (item.title.trim() !== '') query.push(['title', item.title.trim()]);
    if (item.description.trim() !== '') query.push(['description', item.description.trim()]);
    if (item.ordering !== undefined) {
      if (!Number.isInteger(item.ordering))
        throw refused('A picture has an order that is not whole.');
      query.push(['ordering', String(item.ordering)]);
    }
    requests.push({
      index: requests.length,
      kind: 'add-gallery-image',
      route: null,
      method: 'POST',
      path: `/project/${projectRef}/gallery`,
      query,
      data: null,
      files: [
        await plannedFile(
          null,
          `gallery-${index + 1}.${item.ext}`,
          mediaType,
          item.bytes,
          null,
          false,
        ),
      ],
      bodyLength: item.bytes.byteLength,
      scope: 'PROJECT_WRITE',
      parts: null,
      raw: { bytes: item.bytes, mediaType },
    });
  }

  const total = requests.reduce((sum, request) => sum + request.bodyLength, 0);
  if (total > MODRINTH_PUBLISH_MAX_BYTES) {
    throw new ModrinthError(
      'too-large',
      `This publish would send ${megabytes(total)}; MCSuperMods sends at most ${megabytes(MODRINTH_PUBLISH_MAX_BYTES)} at once.`,
    );
  }
  return requests;
}

function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * The plan's hash (D8, D11): SHA-256 of a canonical form, the plan's JSON with sorted keys and
 * each file and picture by its SHA-512, size and name. The same plan always hashes the same; any
 * changed word, setting or byte of a file changes it.
 */
export async function planHash(plan: PublishPlan): Promise<string> {
  const picture = async (value: PublishPicture) => ({
    ext: value.ext,
    sha512: await digestHex('SHA-512', value.bytes),
    size: value.bytes.byteLength,
  });
  const project =
    plan.project.kind === 'new'
      ? {
          data: plan.project.data,
          icon: plan.project.icon === null ? null : await picture(plan.project.icon),
          kind: 'new',
          slug: plan.project.slug,
        }
      : { kind: plan.project.kind, projectId: plan.project.projectId };
  const versions = [];
  for (const version of plan.versions) {
    const files = [];
    for (const file of version.files) {
      files.push({
        fileName: file.fileName,
        fileType: file.fileType ?? null,
        sha512: await digestHex('SHA-512', file.bytes),
        size: file.bytes.byteLength,
      });
    }
    versions.push({ data: version.data, files, route: version.route });
  }
  const gallery = [];
  for (const item of plan.gallery) {
    gallery.push({
      ...(await picture(item)),
      description: item.description,
      featured: item.featured,
      ordering: item.ordering ?? null,
      title: item.title,
    });
  }
  const canonical = canonicalJson({ format: 1, gallery, project, versions });
  return digestHex('SHA-256', new TextEncoder().encode(canonical));
}

/** The request's address below `base` (the API's own when left out). */
export function requestAddress(request: PlannedRequest, base: string = MODRINTH_API): string {
  const query = request.query
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  return `${base.replace(/\/+$/, '')}${request.path}${query === '' ? '' : `?${query}`}`;
}

/** What a request does, in words. */
export function requestWords(request: PlannedRequest): string {
  if (request.kind === 'create-project') {
    const title = typeof request.data?.title === 'string' ? request.data.title : '';
    return `Make the project "${title}" on Modrinth as a draft`;
  }
  if (request.kind === 'create-version') {
    const number =
      typeof request.data?.version_number === 'string' ? request.data.version_number : '';
    const route = request.route === null ? 'a file' : MODRINTH_ROUTE_FACTS[request.route].words;
    return `Upload ${route} as version ${number}`;
  }
  return 'Add a picture to the project’s gallery';
}

/** Options of {@link describeRequests}. */
export interface DescribeOptions {
  /** The API base, Modrinth's own when left out. */
  base?: string;
  /** The token's last four characters, the only part of it ever shown. */
  tokenTail?: string | null;
}

/**
 * The dry run's lines (D8): every request in order with its method and address, the `data` JSON
 * as it will be sent (pretty, keys sorted), each file's name, size and SHA-512, each picture's
 * size and query values, and the token only as "Your token (ending …abcd)". It never takes the
 * token itself.
 */
export function describeRequests(
  requests: readonly PlannedRequest[],
  options: DescribeOptions = {},
): string[] {
  const tail = options.tokenTail ?? null;
  const token =
    tail !== null && /^[A-Za-z0-9_-]{1,4}$/.test(tail)
      ? `Your token (ending …${tail})`
      : 'Your token';
  const lines: string[] = [];
  for (const request of requests) {
    lines.push(`${request.index + 1}. ${requestWords(request)}`);
    lines.push(`   ${request.method} ${requestAddress(request, options.base)}`);
    lines.push(`   Sent with: ${token}`);
    if (request.path.includes(NEW_PROJECT_REF) || request.data?.project_id === NEW_PROJECT_REF) {
      lines.push(`   ${NEW_PROJECT_REF} is the id Modrinth gives the new project.`);
    }
    if (request.data !== null) {
      lines.push('   data:');
      for (const line of prettyJson(request.data).split('\n')) lines.push(`     ${line}`);
    }
    for (const file of request.files) {
      const what = file.part === null ? 'Picture' : `File (${file.part})`;
      const type = file.fileType === null ? '' : `, ${file.fileType}`;
      lines.push(`   ${what}: ${file.fileName}, ${file.size} bytes${type}, SHA-512 ${file.sha512}`);
    }
    lines.push(`   Body: ${request.bodyLength} bytes`);
  }
  return lines;
}
