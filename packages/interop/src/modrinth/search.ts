/**
 * Modrinth search for Bring in a pack or mod (ADR 0151 D3): the words typed, one project type,
 * the open mod's Minecraft version and, for mods, the loader, as `GET /v2/search` facets. Only the
 * words and the filters are sent. Answers are read field by field.
 *
 * @packageDocumentation
 */

import {
  countOf,
  fetchableOf,
  GAME_VERSION,
  LOADER,
  MODRINTH_ID,
  type ModrinthApi,
  ModrinthError,
  modrinthJson,
  recordOf,
  textOf,
  textsOf,
} from './api';

/** The project types Bring in a pack or mod searches, and the Modpack Studio's (B1343). */
export type ModrinthProjectType = 'datapack' | 'resourcepack' | 'mod' | 'modpack';

/** The orders of a search: Modrinth's relevance, the most downloaded, the newest. */
export type ModrinthSort = 'relevance' | 'downloads' | 'newest';

/** The most hits one page asks for (Modrinth's own limit). */
export const MODRINTH_SEARCH_MAX_LIMIT = 100;

/** The hits a page asks for when the caller does not say. */
export const MODRINTH_SEARCH_DEFAULT_LIMIT = 20;

/** The longest search text sent. */
export const MODRINTH_SEARCH_MAX_QUERY = 200;

/** What to search for. */
export interface ModrinthSearchRequest {
  /** The words typed; empty lists the type's projects in the order asked. */
  query: string;
  type: ModrinthProjectType;
  /** The Minecraft version (`Target.mcVersion`); `null` or left out for **Any version**. */
  mcVersion?: string | null;
  /** A loader the projects must name, such as `fabric` for mods. */
  loader?: string;
  sort?: ModrinthSort;
  /** The first hit's place in the whole list (paging). */
  offset?: number;
  limit?: number;
}

/** One project found. */
export interface ModrinthHit {
  projectId: string;
  slug: string;
  title: string;
  /** The author's user name as Modrinth shows it. */
  author: string;
  description: string;
  downloads: number;
  /** The picture's address on Modrinth's file host, `null` when there is none. */
  iconUrl: string | null;
  /** The licence as Modrinth gives it: an SPDX id, `LicenseRef-…` or empty. */
  licenceId: string;
  /** When the project last changed (Modrinth's `date_modified`, ISO 8601), or `''`. */
  updated: string;
  /** Every project type the project has (`all_project_types`), such as `datapack` and `mod`. */
  types: string[];
}

/** One page of hits. */
export interface ModrinthSearchResult {
  hits: ModrinthHit[];
  /** The number of hits in all pages. */
  total: number;
  offset: number;
  limit: number;
}

const SORT_INDEX: Readonly<Record<ModrinthSort, string>> = {
  relevance: 'relevance',
  downloads: 'downloads',
  newest: 'newest',
};

/** The `facets` value of a search: every inner list is ORed, the lists ANDed. */
export function modrinthSearchFacets(request: ModrinthSearchRequest): string[][] {
  const facets: string[][] = [[`project_type:${request.type}`]];
  const version = request.mcVersion ?? null;
  if (version !== null) {
    if (!GAME_VERSION.test(version)) {
      throw new ModrinthError('bad-request', 'That is not a Minecraft version Modrinth knows.');
    }
    facets.push([`versions:${version}`]);
  }
  if (request.loader !== undefined) {
    if (!LOADER.test(request.loader)) {
      throw new ModrinthError('bad-request', 'That is not a loader Modrinth knows.');
    }
    facets.push([`categories:${request.loader}`]);
  }
  return facets;
}

/** The path and query of a search, below the API's base. */
export function modrinthSearchPath(request: ModrinthSearchRequest): string {
  const query = request.query.trim().slice(0, MODRINTH_SEARCH_MAX_QUERY);
  const offset = Math.max(0, Math.floor(request.offset ?? 0));
  const limit = Math.min(
    MODRINTH_SEARCH_MAX_LIMIT,
    Math.max(1, Math.floor(request.limit ?? MODRINTH_SEARCH_DEFAULT_LIMIT)),
  );
  const params = new URLSearchParams();
  if (query !== '') params.set('query', query);
  params.set('facets', JSON.stringify(modrinthSearchFacets(request)));
  params.set('index', SORT_INDEX[request.sort ?? 'relevance']);
  params.set('offset', String(offset));
  params.set('limit', String(limit));
  return `/search?${params.toString()}`;
}

function hitOf(api: ModrinthApi, value: unknown): ModrinthHit | null {
  const hit = recordOf(value);
  const projectId = textOf(hit.project_id);
  const slug = textOf(hit.slug);
  if (!MODRINTH_ID.test(projectId)) return null;
  const all = textsOf(hit.all_project_types);
  const own = textOf(hit.project_type);
  return {
    projectId,
    slug: MODRINTH_ID.test(slug) ? slug : projectId,
    title: textOf(hit.title) || slug || projectId,
    author: textOf(hit.author),
    description: textOf(hit.description),
    downloads: countOf(hit.downloads),
    iconUrl: fetchableOf(api, hit.icon_url),
    licenceId: textOf(hit.license),
    updated: textOf(hit.date_modified),
    types: all.length > 0 ? all : own !== '' ? [own] : [],
  };
}

/**
 * Searches Modrinth: one page of `request.type`'s projects for the words, the Minecraft version
 * and the loader. A hit without a project id is left out.
 *
 * @throws ModrinthError On a refused filter, an unreachable Modrinth, a 429 (its wait in words)
 *   or an unreadable answer.
 */
export async function searchModrinth(
  api: ModrinthApi,
  request: ModrinthSearchRequest,
): Promise<ModrinthSearchResult> {
  const answer = recordOf(await modrinthJson(api, modrinthSearchPath(request)));
  const hits = Array.isArray(answer.hits)
    ? answer.hits.flatMap((entry) => {
        const hit = hitOf(api, entry);
        return hit === null ? [] : [hit];
      })
    : [];
  return {
    hits,
    total: Math.max(countOf(answer.total_hits), hits.length),
    offset: countOf(answer.offset),
    limit: countOf(answer.limit) || hits.length,
  };
}
