/**
 * The calls of Bring in a pack or mod (ADR 0151 D3) share this: one injected `GET` that answers
 * the status, the headers and the bytes, the Modrinth addresses allowed, the checks every answer
 * goes through and the errors, each written for the user. Pure: tests and the app inject the
 * `GET`; {@link createModrinthFetch} is one over the global `fetch` with MCSuperMods' generic user
 * agent.
 *
 * @packageDocumentation
 */

import { MODRINTH_API } from './resolve';
import { MODRINTH_USER_AGENT } from './updates';

/** The host of Modrinth's API. */
export const MODRINTH_API_HOST = 'api.modrinth.com';

/** The host of Modrinth's files and pictures. */
export const MODRINTH_CDN_HOST = 'cdn.modrinth.com';

/** The largest API answer read, in bytes (a page of 100 hits is far smaller). */
export const MODRINTH_MAX_ANSWER_BYTES = 8 * 1024 * 1024;

/** One answer of a `GET`: its status, a header by name (any case) and the body. */
export interface ModrinthAnswer {
  status: number;
  header(name: string): string | null;
  body: Uint8Array;
}

/** Sends a `GET` to `url`; rejects only when nothing came back (no network, a refused host). */
export type ModrinthGet = (url: string) => Promise<ModrinthAnswer>;

/** Where the calls go and how they are sent. */
export interface ModrinthApi {
  get: ModrinthGet;
  /**
   * The API's base address, {@link MODRINTH_API} when left out. The e2e stub's address is the
   * only other one (`MSM_E2E_MODRINTH`, B1240), honoured only on this machine; files and pictures
   * below it are then allowed too.
   */
  base?: string;
}

/** Why a call failed. */
export type ModrinthErrorCode =
  | 'rate-limited'
  | 'unreachable'
  | 'bad-answer'
  | 'bad-request'
  | 'refused-address'
  | 'too-large'
  | 'hash-mismatch'
  // The write half (ADR 0152 D9, B1261): Modrinth's refusals of a publish, in words.
  | 'unauthorised'
  | 'slug-taken'
  | 'version-taken'
  | 'file-refused'
  | 'not-a-member';

/** An error with a stable code; its message is one sentence or two for the user. */
export class ModrinthError extends Error {
  override readonly name = 'ModrinthError';
  readonly code: ModrinthErrorCode;
  /** For `rate-limited`: the seconds Modrinth asked to wait, when it said. */
  readonly retryAfterSeconds: number | null;

  constructor(code: ModrinthErrorCode, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** The base address in use, without a trailing slash. */
export function modrinthBase(api: Pick<ModrinthApi, 'base'>): string {
  return (api.base ?? MODRINTH_API).replace(/\/+$/, '');
}

/**
 * Whether `url` may be fetched: HTTPS on {@link MODRINTH_API_HOST} or {@link MODRINTH_CDN_HOST},
 * or an address below `stubBase` (the e2e stub) when one is given and it is on this machine
 * (`127.0.0.1`, `localhost` or `[::1]`, HTTP or HTTPS).
 */
export function modrinthAddressAllowed(url: string, stubBase?: string): boolean {
  if (stubBase !== undefined && isLoopbackBase(stubBase)) {
    const base = stubBase.replace(/\/+$/, '');
    if (url === base || url.startsWith(`${base}/`) || url.startsWith(`${base}?`)) return true;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'https:' &&
    parsed.username === '' &&
    parsed.password === '' &&
    parsed.port === '' &&
    (parsed.hostname === MODRINTH_API_HOST || parsed.hostname === MODRINTH_CDN_HOST)
  );
}

/** Whether `base` is an HTTP or HTTPS address on this machine: the only stub allowed. */
function isLoopbackBase(base: string): boolean {
  try {
    const parsed = new URL(base);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.username === '' &&
      parsed.password === '' &&
      (parsed.hostname === '127.0.0.1' ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '[::1]')
    );
  } catch {
    return false;
  }
}

/** The stub's base when `api.base` is not Modrinth's own, else `undefined`. */
export function stubBaseOf(api: Pick<ModrinthApi, 'base'>): string | undefined {
  const base = modrinthBase(api);
  return base === MODRINTH_API ? undefined : base;
}

/** Seconds to wait read from `x-ratelimit-reset` or `retry-after`, `null` when neither says. */
function waitSeconds(answer: ModrinthAnswer): number | null {
  for (const name of ['x-ratelimit-reset', 'retry-after']) {
    const text = answer.header(name)?.trim() ?? '';
    if (/^\d{1,6}$/.test(text)) return Math.max(1, Number(text));
  }
  return null;
}

/** The sentence for a 429: how long to wait, in words. */
export function rateLimitSentence(seconds: number | null): string {
  if (seconds === null) return 'Modrinth asked MCSuperMods to slow down. Try again in a minute.';
  if (seconds < 60) {
    return `Modrinth asked MCSuperMods to slow down. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `Modrinth asked MCSuperMods to slow down. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
}

/**
 * Sends a `GET` to `url` (an allowed address) and turns anything but a 2xx answer into a
 * {@link ModrinthError}; a 404 answers `null`.
 */
export async function modrinthGetBytes(api: ModrinthApi, url: string): Promise<Uint8Array | null> {
  if (!modrinthAddressAllowed(url, stubBaseOf(api))) {
    throw new ModrinthError('refused-address', 'MCSuperMods only fetches files from Modrinth.');
  }
  let answer: ModrinthAnswer;
  try {
    answer = await api.get(url);
  } catch {
    throw new ModrinthError(
      'unreachable',
      'Modrinth could not be reached. Check the internet connection and try again.',
    );
  }
  if (answer.status === 404) return null;
  if (answer.status === 429) {
    const seconds = waitSeconds(answer);
    throw new ModrinthError('rate-limited', rateLimitSentence(seconds), seconds);
  }
  if (answer.status < 200 || answer.status > 299) {
    throw new ModrinthError(
      'unreachable',
      `Modrinth could not answer just now (it said ${answer.status}). Try again later.`,
    );
  }
  return answer.body;
}

/** `GET` of an API path below the base, read as JSON; `null` on a 404. */
export async function modrinthJson(api: ModrinthApi, path: string): Promise<unknown> {
  const body = await modrinthGetBytes(api, `${modrinthBase(api)}${path}`);
  if (body === null) return null;
  if (body.byteLength > MODRINTH_MAX_ANSWER_BYTES) {
    throw new ModrinthError('bad-answer', 'Modrinth sent an answer too large to read.');
  }
  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown;
  } catch {
    throw new ModrinthError('bad-answer', 'Modrinth sent an answer MCSuperMods cannot read.');
  }
}

// Field-by-field readers: a missing or wrongly typed field is skipped, never thrown on.

/** `value` as a plain object, else an empty one. */
export function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** `value` when it is a string, else `''`. */
export function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** `value` when it is a finite number of at least 0, else 0. */
export function countOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** The strings of `value` when it is an array, else none. */
export function textsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

/** `value` when it is an `http:` or `https:` address (a page to open in the browser), else `null`. */
export function webAddressOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/** `value` when it is an address MCSuperMods may fetch (a picture or a file), else `null`. */
export function fetchableOf(api: Pick<ModrinthApi, 'base'>, value: unknown): string | null {
  return typeof value === 'string' && modrinthAddressAllowed(value, stubBaseOf(api)) ? value : null;
}

/** A project id or slug as Modrinth writes them (letters, digits and a few marks). */
export const MODRINTH_ID = /^[A-Za-z0-9_.+-]{1,64}$/;

/** A Minecraft version as a search filter (no version is named here; it comes from the target). */
export const GAME_VERSION = /^[A-Za-z0-9._+-]{1,64}$/;

/** A loader name such as Modrinth's `fabric`, `datapack` or `minecraft`. */
export const LOADER = /^[a-z0-9_-]{1,32}$/;

/** Throws `bad-request` unless `id` is a project or version id or slug. */
export function checkedId(id: string): string {
  if (!MODRINTH_ID.test(id)) {
    throw new ModrinthError('bad-request', 'That is not a Modrinth project.');
  }
  return id;
}

interface FetchResponseLike {
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * A {@link ModrinthGet} over the global `fetch`: MCSuperMods' generic {@link MODRINTH_USER_AGENT}
 * and nothing else about the user, redirects followed, only the addresses
 * {@link modrinthAddressAllowed} allows (with `stubBase` for the e2e stub).
 */
export function createModrinthFetch(options: { stubBase?: string } = {}): ModrinthGet {
  return async (url) => {
    if (!modrinthAddressAllowed(url, options.stubBase)) {
      throw new Error(`Refusing to fetch ${url}: not a Modrinth address.`);
    }
    const fetchFn = (
      globalThis as {
        fetch?: (
          url: string,
          init: { redirect: 'follow'; headers: Record<string, string> },
        ) => Promise<FetchResponseLike>;
      }
    ).fetch;
    if (fetchFn === undefined) throw new Error('fetch is not available.');
    const response = await fetchFn(url, {
      redirect: 'follow',
      headers: { 'User-Agent': MODRINTH_USER_AGENT, Accept: 'application/json' },
    });
    return {
      status: response.status,
      header: (name) => response.headers.get(name),
      body: new Uint8Array(await response.arrayBuffer()),
    };
  };
}
