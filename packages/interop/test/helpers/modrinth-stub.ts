/**
 * An in-memory stub of the Modrinth routes a publish uses (B1261, M10), for `@msm/interop`'s
 * tests and the app's: `POST /v2/project`, `POST /v2/version`, `POST /v2/project/{id}/gallery`,
 * `GET /v2/user`, `GET /v2/project/{slug}/check`, and the reads `GET /v2/project/{id}`,
 * `/members`, `/version` and `/tag/game_version`, `/tag/loader`, `/tag/category`. Answers have
 * the shapes Modrinth's documentation gives, with made-up ids and names. Every request is
 * recorded; nothing reaches the network. Switches give a taken slug, a 401 naming a scope, a 429
 * with a reset header and a refused file.
 */

import { MODRINTH_ROUTE_FACTS, type PublishPlan } from '../../src/modrinth/publish';
import type {
  ModrinthFetch,
  ModrinthFetchInit,
  ModrinthFetchResponse,
} from '../../src/modrinth/write';

/** A request the stub received. */
export interface StubRequest {
  method: string;
  url: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: Uint8Array;
  /** The multipart parts, when the body was one. */
  parts: StubPart[];
}

/** One part of a multipart body as the stub read it. */
export interface StubPart {
  name: string;
  fileName: string | null;
  contentType: string | null;
  bytes: Uint8Array;
}

/** The stub's switches. */
export interface StubOptions {
  /** The base the stub answers below; Modrinth's own address by default. */
  base?: string;
  /** The token it accepts. */
  token?: string;
  /** Slugs already taken (a 400 on create, a 200 on check). */
  takenSlugs?: string[];
  /** Answer 401 naming this scope on routes that need it. */
  missingScope?: string | null;
  /** Answer the next request 429 with this `X-Ratelimit-Reset`, `count` times. */
  rateLimit?: { resetSeconds: number; count: number } | null;
  /** Refuse any version upload with this reason (Modrinth's 400 `invalid_input`). */
  refuseFile?: string | null;
  /** The token's owner. */
  user?: { id: string; username: string };
  /** Projects the token may see, by id. */
  projects?: StubProject[];
}

/** A project the stub holds. */
export interface StubProject {
  id: string;
  slug: string;
  title: string;
  status: string;
  team: string;
  members: Array<{ id: string; username: string; role: string }>;
  versions: Array<{ id: string; version_number: string; status: string }>;
  gallery: number;
}

/** The stub: its `fetch`, what it received and what it holds. */
export interface ModrinthStub {
  fetch: ModrinthFetch;
  requests: StubRequest[];
  projects: StubProject[];
  options: Required<Omit<StubOptions, 'projects'>>;
}

/** A made-up token in tests: never `mrp_`-like. */
export const STUB_TOKEN = 'stub-token-0000-made-up-abcd';

/** `list[index]`, throwing when it is missing (tests read lists by place). */
export function at<T>(list: readonly T[], index: number): T {
  const value = list[index];
  if (value === undefined) throw new Error(`nothing at ${index}`);
  return value;
}

/** A made-up Minecraft version (real ones live only in the targets). */
export const STUB_GAME_VERSION = 'msm-test-1';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function answer(
  status: number,
  json?: unknown,
  headers: Record<string, string> = {},
): ModrinthFetchResponse {
  const body = json === undefined ? new Uint8Array(0) : encoder.encode(JSON.stringify(json));
  const map = new Map(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  map.set('x-ratelimit-limit', '300');
  if (json !== undefined) map.set('content-type', 'application/json');
  return {
    status,
    headers: { get: (name) => map.get(name.toLowerCase()) ?? null },
    arrayBuffer: async () =>
      body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer,
  };
}

function indexOf(haystack: Uint8Array, needle: Uint8Array, from: number): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/** Reads a `multipart/form-data` body strictly (CRLF exact), as a server would. */
export function parseMultipart(body: Uint8Array, contentType: string): StubPart[] {
  const boundary = /boundary=([^;]+)$/.exec(contentType)?.[1];
  if (boundary === undefined) throw new Error('no boundary');
  const marker = encoder.encode(`--${boundary}`);
  const parts: StubPart[] = [];
  if (indexOf(body, marker, 0) !== 0) throw new Error('body does not start with the boundary');
  let at = marker.length;
  for (;;) {
    const after = decoder.decode(body.slice(at, at + 2));
    if (after === '--') {
      if (decoder.decode(body.slice(at + 2)) !== '\r\n') throw new Error('bad ending');
      return parts;
    }
    if (after !== '\r\n') throw new Error('no CRLF after the boundary');
    const headEnd = indexOf(body, encoder.encode('\r\n\r\n'), at + 2);
    if (headEnd < 0) throw new Error('no head end');
    const head = decoder.decode(body.slice(at + 2, headEnd)).split('\r\n');
    const next = indexOf(body, encoder.encode(`\r\n--${boundary}`), headEnd + 4);
    if (next < 0) throw new Error('no next boundary');
    const disposition = head.find((line) => line.startsWith('Content-Disposition: ')) ?? '';
    const name = /; name="([^"]*)"/.exec(disposition)?.[1];
    if (name === undefined) throw new Error('part without a name');
    const type = head.find((line) => line.startsWith('Content-Type: '));
    parts.push({
      name,
      fileName: /; filename="([^"]*)"/.exec(disposition)?.[1] ?? null,
      contentType: type === undefined ? null : type.slice('Content-Type: '.length),
      bytes: body.slice(headEnd + 4, next),
    });
    at = next + 2 + marker.length;
  }
}

/** Creates a stub with `options`; its ids are made up and count up. */
export function createModrinthStub(options: StubOptions = {}): ModrinthStub {
  const settings = {
    base: (options.base ?? 'https://api.modrinth.com/v2').replace(/\/+$/, ''),
    token: options.token ?? STUB_TOKEN,
    takenSlugs: options.takenSlugs ?? [],
    missingScope: options.missingScope ?? null,
    rateLimit: options.rateLimit ?? null,
    refuseFile: options.refuseFile ?? null,
    user: options.user ?? { id: 'USER0001', username: 'msm_tester' },
  };
  const projects: StubProject[] = [...(options.projects ?? [])];
  const requests: StubRequest[] = [];
  let next = 1;
  const newId = (prefix: string) => `${prefix}${String(next++).padStart(8 - prefix.length, '0')}`;

  const find = (ref: string) => projects.find((entry) => entry.id === ref || entry.slug === ref);

  const authorised = (headers: Record<string, string>) => headers.authorization === settings.token;

  const unauthorised = (scope: string) =>
    answer(401, {
      error: 'invalid_credentials',
      description: `Authentication Error: the token does not have the scope ${scope}`,
    });

  const needs = (headers: Record<string, string>, scope: string): ModrinthFetchResponse | null => {
    if (!authorised(headers)) {
      return answer(401, {
        error: 'invalid_auth_method',
        description: 'Authentication method was not valid',
      });
    }
    if (settings.missingScope === scope) return unauthorised(scope);
    return null;
  };

  const fetch: ModrinthFetch = async (url: string, init: ModrinthFetchInit) => {
    if (!url.startsWith(`${settings.base}/`)) throw new Error(`stub: refused address ${url}`);
    const parsed = new URL(url);
    const path = url.slice(settings.base.length).split('?')[0] as string;
    const headers = Object.fromEntries(
      Object.entries(init.headers).map(([name, value]) => [name.toLowerCase(), value]),
    );
    const body = init.body ?? new Uint8Array(0);
    const contentType = headers['content-type'] ?? '';
    const parts = contentType.startsWith('multipart/form-data')
      ? parseMultipart(body, contentType)
      : [];
    requests.push({
      method: init.method,
      url,
      path,
      query: parsed.searchParams,
      headers,
      body,
      parts,
    });

    if (settings.rateLimit !== null && settings.rateLimit.count > 0) {
      settings.rateLimit = { ...settings.rateLimit, count: settings.rateLimit.count - 1 };
      return answer(
        429,
        { error: 'ratelimit_error', description: 'You are being rate-limited.' },
        {
          'X-Ratelimit-Remaining': '0',
          'X-Ratelimit-Reset': String(settings.rateLimit.resetSeconds),
        },
      );
    }

    const dataOf = () => {
      const data = parts.find((part) => part.name === 'data');
      return data === undefined
        ? null
        : (JSON.parse(decoder.decode(data.bytes)) as Record<string, unknown>);
    };

    if (init.method === 'GET' && path === '/user') {
      const refused = needs(headers, 'USER_READ');
      if (refused !== null) return refused;
      return answer(200, {
        id: settings.user.id,
        username: settings.user.username,
        name: null,
        avatar_url: null,
        bio: null,
        created: '2026-01-01T00:00:00Z',
        role: 'developer',
        badges: 0,
      });
    }
    const check = /^\/project\/([^/]+)\/check$/.exec(path);
    if (init.method === 'GET' && check !== null) {
      const ref = decodeURIComponent(check[1] as string);
      const taken = find(ref) ?? (settings.takenSlugs.includes(ref) ? { id: 'TAKEN001' } : null);
      return taken === null ? answer(404) : answer(200, { id: taken.id });
    }
    if (init.method === 'GET' && path.startsWith('/tag/')) {
      const tag = path.slice('/tag/'.length);
      if (tag === 'game_version') {
        return answer(200, [
          {
            version: 'msm-test-2',
            version_type: 'release',
            date: '2026-02-01T00:00:00Z',
            major: true,
          },
          {
            version: 'msm-test-1',
            version_type: 'release',
            date: '2026-01-01T00:00:00Z',
            major: true,
          },
        ]);
      }
      if (tag === 'loader') {
        return answer(200, [
          { icon: '', name: 'fabric', supported_project_types: ['mod', 'project', 'modpack'] },
          { icon: '', name: 'datapack', supported_project_types: ['datapack', 'project', 'mod'] },
          { icon: '', name: 'minecraft', supported_project_types: ['resourcepack', 'project'] },
          { icon: '', name: 'paper', supported_project_types: ['plugin', 'project', 'mod'] },
        ]);
      }
      if (tag === 'category') {
        return answer(200, [
          { icon: '', name: 'decoration', project_type: 'mod', header: 'categories' },
          { icon: '', name: 'mobs', project_type: 'mod', header: 'categories' },
        ]);
      }
      return answer(404);
    }
    const read = /^\/project\/([^/]+)(\/members|\/version)?$/.exec(path);
    if (init.method === 'GET' && read !== null) {
      const refused = needs(headers, read[2] === '/version' ? 'VERSION_READ' : 'PROJECT_READ');
      if (refused !== null) return refused;
      const project = find(decodeURIComponent(read[1] as string));
      if (project === undefined) return answer(404);
      if (read[2] === '/members') {
        return answer(
          200,
          project.members.map((member) => ({
            team_id: project.team,
            user: { id: member.id, username: member.username },
            role: member.role,
            accepted: true,
          })),
        );
      }
      if (read[2] === '/version') {
        return answer(
          200,
          project.versions.map((version) => ({ ...version, project_id: project.id, files: [] })),
        );
      }
      return answer(200, {
        id: project.id,
        slug: project.slug,
        title: project.title,
        status: project.status,
        team: project.team,
        project_type: 'mod',
      });
    }
    if (init.method === 'POST' && path === '/project') {
      const refused = needs(headers, 'PROJECT_CREATE');
      if (refused !== null) return refused;
      const data = dataOf();
      if (data === null) {
        return answer(400, { error: 'invalid_input', description: 'Missing data field' });
      }
      const slug = String(data.slug);
      if (settings.takenSlugs.includes(slug) || find(slug) !== undefined) {
        return answer(400, {
          error: 'invalid_input',
          description: "Slug collides with other project's id!",
        });
      }
      const project: StubProject = {
        id: newId('PROJ'),
        slug,
        title: String(data.title),
        status: 'draft',
        team: newId('TEAM'),
        members: [{ id: settings.user.id, username: settings.user.username, role: 'Owner' }],
        versions: [],
        gallery: 0,
      };
      projects.push(project);
      return answer(200, {
        id: project.id,
        slug: project.slug,
        title: project.title,
        status: project.status,
        requested_status: null,
        team: project.team,
        project_type: 'mod',
        versions: [],
        gallery: [],
      });
    }
    if (init.method === 'POST' && path === '/version') {
      const refused = needs(headers, 'VERSION_CREATE');
      if (refused !== null) return refused;
      const data = dataOf();
      if (data === null) {
        return answer(400, { error: 'invalid_input', description: 'Missing data field' });
      }
      const project = find(String(data.project_id));
      if (project === undefined) return answer(404);
      if (!project.members.some((member) => member.id === settings.user.id)) {
        return answer(401, {
          error: 'custom_authentication',
          description: "You don't have permission to upload this version!",
        });
      }
      if (settings.refuseFile !== null) {
        return answer(400, { error: 'invalid_input', description: settings.refuseFile });
      }
      const names = Array.isArray(data.file_parts) ? (data.file_parts as string[]) : [];
      const files = parts.filter((part) => part.name !== 'data');
      if (files.length === 0 || !files.every((part) => names.includes(part.name))) {
        return answer(400, {
          error: 'invalid_input',
          description: 'Some file parts are not listed',
        });
      }
      const version = {
        id: newId('VERS'),
        version_number: String(data.version_number),
        status: 'listed',
      };
      project.versions.push(version);
      return answer(200, {
        ...version,
        project_id: project.id,
        author_id: settings.user.id,
        name: data.name,
        game_versions: data.game_versions,
        loaders: data.loaders,
        version_type: data.version_type,
        featured: data.featured,
        environment: data.environment ?? 'unknown',
        dependencies: data.dependencies,
        date_published: '2026-01-01T00:00:00Z',
        downloads: 0,
        files: files.map((part, index) => ({
          hashes: { sha1: '', sha512: '' },
          url: `https://cdn.modrinth.com/data/${project.id}/versions/${version.id}/${part.fileName}`,
          filename: part.fileName,
          primary:
            part.name === data.primary_file || (index === 0 && data.primary_file === undefined),
          size: part.bytes.byteLength,
          file_type: (data.file_types as Record<string, string> | undefined)?.[part.name] ?? null,
        })),
      });
    }
    const gallery = /^\/project\/([^/]+)\/gallery$/.exec(path);
    if (init.method === 'POST' && gallery !== null) {
      const refused = needs(headers, 'PROJECT_WRITE');
      if (refused !== null) return refused;
      const project = find(decodeURIComponent(gallery[1] as string));
      if (project === undefined) return answer(404);
      if (parsed.searchParams.get('ext') === null || parsed.searchParams.get('featured') === null) {
        return answer(400, { error: 'invalid_input', description: 'Missing ext or featured' });
      }
      if (body.byteLength > 5 * 1024 * 1024) {
        return answer(400, { error: 'invalid_input', description: 'Image too large' });
      }
      project.gallery += 1;
      return answer(204);
    }
    return answer(404);
  };

  return { fetch, requests, projects, options: settings };
}

const bytes = (value: string) => new TextEncoder().encode(value);

/** A made-up plan: a new project, a Fabric mod and a data pack with its resource pack, two pictures. */
export function madeUpPlan(): PublishPlan {
  return {
    project: {
      kind: 'new',
      slug: 'msm-made-up-mod',
      data: {
        title: 'Made-up Mod',
        summary: 'Blocks MSM made up for this test.',
        body: '# Made-up Mod\n\nMade with MCSuperMods.',
        categories: ['decoration'],
        additionalCategories: [],
        licenceId: 'MIT',
        licenceUrl: null,
        sourceUrl: 'https://example.com/source',
      },
      icon: { ext: 'png', bytes: bytes('ICON') },
    },
    versions: [
      {
        route: 'fabric-mod',
        data: {
          name: 'Made-up Mod 1.0.0',
          versionNumber: '1.0.0',
          changelog: 'Added: a made-up block.',
          dependencies: [{ projectId: 'FABRIC01', type: 'required' }],
          gameVersions: [STUB_GAME_VERSION],
          versionType: 'release',
          loaders: [...MODRINTH_ROUTE_FACTS['fabric-mod'].loaders],
          featured: true,
          environment: MODRINTH_ROUTE_FACTS['fabric-mod'].environment,
        },
        files: [{ fileName: 'made-up-mod-1.0.0.jar', bytes: bytes('JAR BYTES') }],
      },
      {
        route: 'data-pack',
        data: {
          name: 'Made-up Mod 1.0.0 (data pack)',
          versionNumber: '1.0.0',
          changelog: 'Added: a made-up block.',
          dependencies: [],
          gameVersions: [STUB_GAME_VERSION],
          versionType: 'release',
          loaders: ['datapack'],
          featured: false,
        },
        files: [
          { fileName: 'made-up-mod-data.zip', bytes: bytes('DATA') },
          {
            fileName: 'made-up-mod-resources.zip',
            bytes: bytes('RESOURCES'),
            fileType: 'required-resource-pack',
          },
        ],
      },
    ],
    gallery: [
      {
        ext: 'png',
        bytes: bytes('PIC1'),
        featured: true,
        title: 'A block',
        description: 'In Try it',
      },
      {
        ext: 'png',
        bytes: bytes('PIC2'),
        featured: false,
        title: '',
        description: '',
        ordering: 2,
      },
    ],
  };
}
