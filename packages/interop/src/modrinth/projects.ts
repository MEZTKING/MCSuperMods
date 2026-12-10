/**
 * A Modrinth project's details, its versions and the version a file belongs to (ADR 0151 D3):
 * the licence and links a card and the credit need, the newest version for a Minecraft version
 * and loader with each file's address and hashes, and **Where did this come from?** by SHA-1.
 * Answers are read field by field; a file without a fetchable address or a safe name is left out.
 *
 * @packageDocumentation
 */

import {
  checkedId,
  countOf,
  fetchableOf,
  GAME_VERSION,
  LOADER,
  type ModrinthApi,
  ModrinthError,
  modrinthJson,
  recordOf,
  textOf,
  textsOf,
  webAddressOf,
} from './api';

/** A project's licence as Modrinth gives it. */
export interface ModrinthLicence {
  /** An SPDX id, `LicenseRef-…` or empty. */
  id: string;
  /** Modrinth's name for it, or the author's own for `LicenseRef-Custom`. */
  name: string;
  /** Where its text is, when the author gave one. */
  url: string | null;
}

/** A project's details. */
export interface ModrinthProjectDetails {
  projectId: string;
  slug: string;
  title: string;
  description: string;
  /** Every project type it has (`all_project_types` when Modrinth lists them, else `project_type`). */
  types: string[];
  licence: ModrinthLicence;
  /** Where its source is, when the author gave it. */
  sourceUrl: string | null;
  /** Where its issues are reported, when the author gave it. */
  issuesUrl: string | null;
  /** The project's page on modrinth.com, for **Open on Modrinth**. */
  pageUrl: string;
  iconUrl: string | null;
  /** The team members' user names, in Modrinth's order; empty when the team is not listed. */
  members: string[];
}

/** One file of a version. */
export interface ModrinthVersionFile {
  /** The file's name, one path segment. */
  fileName: string;
  size: number;
  primary: boolean;
  /** Its address on Modrinth's file host. */
  url: string;
  /** Lower-case hex, or `''` when Modrinth gave none. */
  sha1: string;
  /** Lower-case hex, or `''` when Modrinth gave none (such a file cannot be downloaded checked). */
  sha512: string;
}

/** One version of a project. */
export interface ModrinthVersion {
  versionId: string;
  projectId: string;
  name: string;
  versionNumber: string;
  /** When it was published (ISO 8601), or `''`. */
  published: string;
  loaders: string[];
  gameVersions: string[];
  files: ModrinthVersionFile[];
}

const SHA1 = /^[0-9a-f]{40}$/;
const SHA512 = /^[0-9a-f]{128}$/;

/** The kinds of project page modrinth.com has; anything else opens as `project`. */
const PAGE_KINDS = new Set(['mod', 'datapack', 'resourcepack', 'shader', 'modpack', 'plugin']);

function hashOf(value: unknown, pattern: RegExp): string {
  const text = textOf(value).toLowerCase();
  return pattern.test(text) ? text : '';
}

/** A file name safe as one path segment, else `null`. */
function fileNameOf(value: unknown): string | null {
  const name = textOf(value);
  if (name === '' || name === '.' || name === '..' || name.length > 255) return null;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
  return /[/\\:\u0000-\u001f]/.test(name) ? null : name;
}

function fileOf(api: ModrinthApi, value: unknown): ModrinthVersionFile | null {
  const file = recordOf(value);
  const url = fetchableOf(api, file.url);
  const fileName = fileNameOf(file.filename);
  if (url === null || fileName === null) return null;
  const hashes = recordOf(file.hashes);
  return {
    fileName,
    size: countOf(file.size),
    primary: file.primary === true,
    url,
    sha1: hashOf(hashes.sha1, SHA1),
    sha512: hashOf(hashes.sha512, SHA512),
  };
}

function versionOf(api: ModrinthApi, value: unknown): ModrinthVersion | null {
  const version = recordOf(value);
  const versionId = textOf(version.id);
  if (versionId === '') return null;
  const files = Array.isArray(version.files)
    ? version.files.flatMap((entry) => {
        const file = fileOf(api, entry);
        return file === null ? [] : [file];
      })
    : [];
  return {
    versionId,
    projectId: textOf(version.project_id),
    name: textOf(version.name),
    versionNumber: textOf(version.version_number),
    published: textOf(version.date_published),
    loaders: textsOf(version.loaders),
    gameVersions: textsOf(version.game_versions),
    files,
  };
}

/** The version's primary file, else its first, else `null`. */
export function primaryFile(version: ModrinthVersion): ModrinthVersionFile | null {
  return version.files.find((file) => file.primary) ?? version.files[0] ?? null;
}

/**
 * The project `id` (an id or slug): its licence, links, types and team.
 *
 * @returns `null` when Modrinth has no such project.
 * @throws ModrinthError On a malformed id, an unreachable Modrinth, a 429 or an unreadable answer.
 */
export async function modrinthProject(
  api: ModrinthApi,
  id: string,
): Promise<ModrinthProjectDetails | null> {
  const ref = encodeURIComponent(checkedId(id));
  const answer = await modrinthJson(api, `/project/${ref}`);
  if (answer === null) return null;
  const project = recordOf(answer);
  const projectId = textOf(project.id);
  if (projectId === '') return null;
  const slug = textOf(project.slug) || projectId;
  const licence = recordOf(project.license);
  const own = textOf(project.project_type);
  const all = textsOf(project.all_project_types);
  const types = all.length > 0 ? all : own !== '' ? [own] : [];
  const members = await modrinthJson(api, `/project/${encodeURIComponent(projectId)}/members`);
  const names = Array.isArray(members)
    ? members.flatMap((entry) => {
        const name = textOf(recordOf(recordOf(entry).user).username);
        return name === '' ? [] : [name];
      })
    : [];
  return {
    projectId,
    slug,
    title: textOf(project.title) || slug,
    description: textOf(project.description),
    types,
    licence: {
      id: textOf(licence.id),
      name: textOf(licence.name),
      url: webAddressOf(licence.url),
    },
    sourceUrl: webAddressOf(project.source_url),
    issuesUrl: webAddressOf(project.issues_url),
    pageUrl: `https://modrinth.com/${PAGE_KINDS.has(own) ? own : 'project'}/${encodeURIComponent(slug)}`,
    iconUrl: fetchableOf(api, project.icon_url),
    members: names,
  };
}

/** Which versions to list. */
export interface ModrinthVersionFilter {
  /** Loaders the version must name: `fabric` for mods, `datapack`, `minecraft` for resource packs. */
  loaders: readonly string[];
  /** The Minecraft version (`Target.mcVersion`); `null` or left out for any. */
  mcVersion?: string | null;
}

/**
 * The versions of project `id` for the loaders and Minecraft version, the newest first.
 *
 * @returns An empty list when the project is unknown or has no such version.
 * @throws ModrinthError On a malformed id or filter, an unreachable Modrinth, a 429 or an
 *   unreadable answer.
 */
export async function modrinthVersions(
  api: ModrinthApi,
  id: string,
  filter: ModrinthVersionFilter,
): Promise<ModrinthVersion[]> {
  const ref = encodeURIComponent(checkedId(id));
  const params = new URLSearchParams();
  if (filter.loaders.length > 0) {
    if (!filter.loaders.every((loader) => LOADER.test(loader))) {
      throw new ModrinthError('bad-request', 'That is not a loader Modrinth knows.');
    }
    params.set('loaders', JSON.stringify(filter.loaders));
  }
  const version = filter.mcVersion ?? null;
  if (version !== null) {
    if (!GAME_VERSION.test(version)) {
      throw new ModrinthError('bad-request', 'That is not a Minecraft version Modrinth knows.');
    }
    params.set('game_versions', JSON.stringify([version]));
  }
  const query = params.toString();
  const answer = await modrinthJson(
    api,
    `/project/${ref}/version${query === '' ? '' : `?${query}`}`,
  );
  const versions = Array.isArray(answer)
    ? answer.flatMap((entry) => {
        const read = versionOf(api, entry);
        return read === null ? [] : [read];
      })
    : [];
  // Newest first by the date published; Modrinth's own order is kept between equal dates.
  return versions
    .map((entry, index) => ({ entry, index, at: Date.parse(entry.published) }))
    .sort((a, b) => {
      const left = Number.isNaN(a.at) ? -Infinity : a.at;
      const right = Number.isNaN(b.at) ? -Infinity : b.at;
      return right === left ? a.index - b.index : right - left;
    })
    .map(({ entry }) => entry);
}

/**
 * The version a file belongs to, by the file's SHA-1 (**Where did this come from?**).
 *
 * @returns `null` when Modrinth does not know the file.
 * @throws ModrinthError On a malformed hash, an unreachable Modrinth, a 429 or an unreadable
 *   answer.
 */
export async function modrinthVersionByHash(
  api: ModrinthApi,
  sha1: string,
): Promise<ModrinthVersion | null> {
  const hash = sha1.trim().toLowerCase();
  if (!SHA1.test(hash)) {
    throw new ModrinthError('bad-request', 'That is not the SHA-1 of a file.');
  }
  const answer = await modrinthJson(api, `/version_file/${hash}?algorithm=sha1`);
  return answer === null ? null : versionOf(api, answer);
}
