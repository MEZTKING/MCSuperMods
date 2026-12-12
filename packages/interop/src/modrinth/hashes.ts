/**
 * Files found on Modrinth by their SHA-512, many at once (ADR 0151 R3, B1259): a modpack's mods
 * become its pinned extra mods with their projects' titles. One `POST /v2/version_files` with
 * every hash answers the versions (checked 2026-12-12 against Modrinth's server code,
 * `get_versions_from_hashes` in `apps/labrinth/src/routes/v2/version_file.rs`: a body of
 * `hashes` and `algorithm`, an answer of version by hash), then one `GET /v2/projects?ids=[...]`
 * answers the titles. Each answer is read field by field: a hash Modrinth does not know, or whose
 * version lists no matching file with a fetchable address, is absent. The `POST` and `GET` are
 * injected, as in the other `modrinth/` modules, so tests never reach the network.
 *
 * @packageDocumentation
 */

import {
  countOf,
  fetchableOf,
  MODRINTH_MAX_ANSWER_BYTES,
  type ModrinthAnswer,
  type ModrinthApi,
  ModrinthError,
  modrinthAddressAllowed,
  modrinthBase,
  modrinthJson,
  rateLimitSentence,
  recordOf,
  stubBaseOf,
  textOf,
  textsOf,
  webAddressOf,
} from './api';
import type { ModrinthLicence, ModrinthVersionFile } from './projects';
import { MODRINTH_USER_AGENT } from './updates';

/** Sends a `POST` of JSON text to `url`; rejects only when nothing came back. */
export type ModrinthPost = (url: string, body: string) => Promise<ModrinthAnswer>;

/** A {@link ModrinthApi} that can also `POST`. */
export interface ModrinthHashApi extends ModrinthApi {
  post: ModrinthPost;
}

/**
 * The most hashes one `POST` sends; more are sent in several (Modrinth publishes no cap for
 * this route; verify at implementation).
 */
export const MODRINTH_HASHES_PER_CALL = 1000;

/** The most project ids one `GET /projects` asks for (keeps the address short). */
export const MODRINTH_PROJECTS_PER_CALL = 100;

/** The most hashes one lookup takes in all. */
export const MODRINTH_HASHES_MAX = 4096;

/** A file Modrinth knows by its SHA-512. */
export interface ModrinthHashedFile {
  /** The SHA-512 asked for, lower-case hex. */
  sha512: string;
  projectId: string;
  versionId: string;
  /** The project's title, or its id when Modrinth gave none. */
  title: string;
  /** The version's number as its author wrote it. */
  versionNumber: string;
  loaders: string[];
  gameVersions: string[];
  /** The version's file with this SHA-512. */
  file: ModrinthVersionFile;
  /** The project's licence as Modrinth gives it (B1343), or `null` when it gave none. */
  licence: ModrinthLicence | null;
}

const SHA1 = /^[0-9a-f]{40}$/;
const SHA512 = /^[0-9a-f]{128}$/;
const PROJECT_ID = /^[A-Za-z0-9]{1,64}$/;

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

/** `POST` of JSON to an API path below the base, read as JSON. */
async function modrinthPostJson(
  api: ModrinthHashApi,
  path: string,
  body: unknown,
): Promise<unknown> {
  const url = `${modrinthBase(api)}${path}`;
  if (!modrinthAddressAllowed(url, stubBaseOf(api))) {
    throw new ModrinthError('refused-address', 'MCSuperMods only asks Modrinth.');
  }
  let answer: ModrinthAnswer;
  try {
    answer = await api.post(url, JSON.stringify(body));
  } catch {
    throw new ModrinthError(
      'unreachable',
      'Modrinth could not be reached. Check the internet connection and try again.',
    );
  }
  if (answer.status === 429) {
    const text = (answer.header('x-ratelimit-reset') ?? answer.header('retry-after') ?? '').trim();
    const seconds = /^\d{1,6}$/.test(text) ? Math.max(1, Number(text)) : null;
    throw new ModrinthError('rate-limited', rateLimitSentence(seconds), seconds);
  }
  if (answer.status < 200 || answer.status > 299) {
    throw new ModrinthError(
      'unreachable',
      `Modrinth could not answer just now (it said ${answer.status}). Try again later.`,
    );
  }
  if (answer.body.byteLength > MODRINTH_MAX_ANSWER_BYTES) {
    throw new ModrinthError('bad-answer', 'Modrinth sent an answer too large to read.');
  }
  try {
    return JSON.parse(new TextDecoder().decode(answer.body)) as unknown;
  } catch {
    throw new ModrinthError('bad-answer', 'Modrinth sent an answer MCSuperMods cannot read.');
  }
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) out.push(items.slice(at, at + size));
  return out;
}

/**
 * Finds files on Modrinth by SHA-512: the version each belongs to, the file itself and the
 * project's title. Hashes are checked, lower-cased and de-duplicated; an empty list asks nothing.
 *
 * @returns The files Modrinth knows, by SHA-512 (lower-case). A hash Modrinth does not know is
 *   absent.
 * @throws ModrinthError `bad-request` for a hash that is not a SHA-512 or too many hashes,
 *   `unreachable`, `rate-limited` or `bad-answer` as the other calls.
 */
export async function modrinthFilesBySha512(
  api: ModrinthHashApi,
  sha512s: readonly string[],
): Promise<Map<string, ModrinthHashedFile>> {
  const hashes = [...new Set(sha512s.map((hash) => hash.trim().toLowerCase()))];
  if (hashes.some((hash) => !SHA512.test(hash))) {
    throw new ModrinthError('bad-request', 'That is not the SHA-512 of a file.');
  }
  if (hashes.length > MODRINTH_HASHES_MAX) {
    throw new ModrinthError(
      'bad-request',
      `At most ${MODRINTH_HASHES_MAX.toLocaleString('en-GB')} files can be looked up at once.`,
    );
  }
  const found = new Map<string, Omit<ModrinthHashedFile, 'title' | 'licence'>>();
  for (const part of chunks(hashes, MODRINTH_HASHES_PER_CALL)) {
    const answer = recordOf(
      await modrinthPostJson(api, '/version_files', { hashes: part, algorithm: 'sha512' }),
    );
    const byHash = new Map<string, unknown>();
    for (const [key, value] of Object.entries(answer)) byHash.set(key.toLowerCase(), value);
    for (const hash of part) {
      const read = versionFileOf(api, hash, byHash.get(hash));
      if (read !== null) found.set(hash, read);
    }
  }

  const titles = new Map<string, string>();
  const licences = new Map<string, ModrinthLicence>();
  const ids = [...new Set([...found.values()].map((entry) => entry.projectId))];
  for (const part of chunks(ids, MODRINTH_PROJECTS_PER_CALL)) {
    const params = new URLSearchParams({ ids: JSON.stringify(part) });
    const answer = await modrinthJson(api, `/projects?${params.toString()}`);
    if (!Array.isArray(answer)) continue;
    for (const entry of answer) {
      const project = recordOf(entry);
      const id = textOf(project.id);
      const title = textOf(project.title).trim();
      if (id !== '' && title !== '') titles.set(id, title.slice(0, 256));
      const licence = recordOf(project.license);
      const licenceId = textOf(licence.id).slice(0, 256);
      const licenceName = textOf(licence.name).slice(0, 256);
      if (id !== '' && (licenceId !== '' || licenceName !== '')) {
        licences.set(id, { id: licenceId, name: licenceName, url: webAddressOf(licence.url) });
      }
    }
  }

  const out = new Map<string, ModrinthHashedFile>();
  for (const [hash, entry] of found) {
    out.set(hash, {
      ...entry,
      title: titles.get(entry.projectId) ?? entry.projectId,
      licence: licences.get(entry.projectId) ?? null,
    });
  }
  return out;
}

/** One version of the answer read for `hash`, or `null` when it lists no matching file. */
function versionFileOf(
  api: ModrinthApi,
  hash: string,
  value: unknown,
): Omit<ModrinthHashedFile, 'title' | 'licence'> | null {
  if (value === undefined) return null;
  const version = recordOf(value);
  const versionId = textOf(version.id);
  const projectId = textOf(version.project_id);
  if (!PROJECT_ID.test(versionId) || !PROJECT_ID.test(projectId)) return null;
  const files = Array.isArray(version.files) ? version.files : [];
  for (const item of files) {
    const entry = recordOf(item);
    const hashes = recordOf(entry.hashes);
    if (hashOf(hashes.sha512, SHA512) !== hash) continue;
    const url = fetchableOf(api, entry.url);
    const fileName = fileNameOf(entry.filename);
    if (url === null || fileName === null) return null;
    return {
      sha512: hash,
      projectId,
      versionId,
      versionNumber: textOf(version.version_number),
      loaders: textsOf(version.loaders),
      gameVersions: textsOf(version.game_versions),
      file: {
        fileName,
        size: countOf(entry.size),
        primary: entry.primary === true,
        url,
        sha1: hashOf(hashes.sha1, SHA1),
        sha512: hash,
      },
    };
  }
  return null;
}

interface FetchResponseLike {
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * A {@link ModrinthPost} over the global `fetch`: JSON, MCSuperMods' generic
 * {@link MODRINTH_USER_AGENT} and nothing else about the user, only the addresses
 * {@link modrinthAddressAllowed} allows (with `stubBase` for the e2e stub).
 */
export function createModrinthPost(options: { stubBase?: string } = {}): ModrinthPost {
  return async (url, body) => {
    if (!modrinthAddressAllowed(url, options.stubBase)) {
      throw new Error(`Refusing to send to ${url}: not a Modrinth address.`);
    }
    const fetchFn = (
      globalThis as {
        fetch?: (
          url: string,
          init: { method: 'POST'; headers: Record<string, string>; body: string },
        ) => Promise<FetchResponseLike>;
      }
    ).fetch;
    if (fetchFn === undefined) throw new Error('fetch is not available.');
    const response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODRINTH_USER_AGENT,
        Accept: 'application/json',
      },
      body,
    });
    return {
      status: response.status,
      header: (name) => response.headers.get(name),
      body: new Uint8Array(await response.arrayBuffer()),
    };
  };
}
