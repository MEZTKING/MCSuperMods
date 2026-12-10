/**
 * The write half of MCSuperMods' Modrinth client (ADR 0152 D2, D9, D11, D13): the requests of
 * `publish.ts` sent one at a time with the user's token, and the reads that need the token (who
 * the token belongs to, whether a slug is free, the user's own project with its drafts and team)
 * or that the dialog makes on a press (Modrinth's game versions, loaders and categories).
 *
 * The token is an injected value: it goes only into the `Authorization` header of a request to
 * `https://api.modrinth.com/v2/` (or the e2e stub on this machine), never into a message, an
 * answer or anything this module hands back. Redirects are refused, so the token never follows
 * one. The `fetch` is injected: tests use a local stub and never reach Modrinth.
 *
 * @packageDocumentation
 */

import { MODRINTH_ID, MODRINTH_MAX_ANSWER_BYTES, ModrinthError, rateLimitSentence } from './api';
import { multipartBody } from './multipart';
import {
  MODRINTH_PUBLISH_MAX_BYTES,
  MODRINTH_PUBLISH_MAX_REQUESTS,
  MODRINTH_SLUG,
  NEW_PROJECT_REF,
  type PlannedRequest,
  type PlannedRequestKind,
  type PublishRoute,
  requestAddress,
} from './publish';
import { MODRINTH_API } from './resolve';

/** What {@link ModrinthFetch} is given: Node's and the browser's `fetch` take it as it is. */
export interface ModrinthFetchInit {
  method: 'GET' | 'POST' | 'PATCH';
  headers: Record<string, string>;
  body?: Uint8Array;
  redirect: 'error';
}

/** What {@link ModrinthFetch} answers: the part of a `Response` read here. */
export interface ModrinthFetchResponse {
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Sends one request; rejects only when nothing came back. Node's global `fetch` fits. */
export type ModrinthFetch = (
  url: string,
  init: ModrinthFetchInit,
) => Promise<ModrinthFetchResponse>;

/** How the calls of this module reach Modrinth. */
export interface ModrinthSession {
  fetch: ModrinthFetch;
  /**
   * The user's personal access token. Required for sending and for {@link modrinthMe} and
   * {@link modrinthOwnProject}; the tag reads and {@link modrinthSlugFree} send it when given.
   */
  token?: string | undefined;
  /** Modrinth's API base when left out; else only a stub on this machine is allowed. */
  base?: string;
  /** A user agent that names MCSuperMods (Modrinth asks for one, M10). */
  userAgent: string;
  /** Waits `ms` milliseconds (a 429's wait); `setTimeout` when left out. Tests inject one. */
  sleep?: (ms: number) => Promise<void>;
}

/** One step of the progress of {@link modrinthSend}. */
export interface ModrinthSendProgress {
  index: number;
  total: number;
  kind: PlannedRequestKind;
  route: PublishRoute | null;
  bodyLength: number;
  state: 'sending' | 'sent' | 'waiting';
  /** For `waiting`: the seconds Modrinth asked to wait. */
  waitSeconds?: number;
}

/** Options of {@link modrinthSend}. */
export interface ModrinthSendOptions extends ModrinthSession {
  onProgress?: (progress: ModrinthSendProgress) => void;
  /** Checked between requests: **Stop** sends nothing more; a request already sent stays sent. */
  signal?: { readonly aborted: boolean };
}

/** A version Modrinth made. */
export interface ModrinthMadeVersion {
  /** The request's index in the plan. */
  index: number;
  route: PublishRoute | null;
  versionId: string;
  versionNumber: string;
}

/** What reached Modrinth (D9): all of it, or what did before a stop or an error. */
export interface ModrinthPublishAnswer {
  /** The project's id: the new one's from Modrinth's answer, else the plan's. */
  projectId: string | null;
  /** The new project's slug, when Modrinth answered one. */
  slug: string | null;
  versions: ModrinthMadeVersion[];
  /** The indexes of the gallery requests Modrinth took. */
  gallery: number[];
  /** How many requests Modrinth took. */
  sent: number;
  /** Whether **Stop** ended the publish before every request was sent. */
  stopped: boolean;
}

/** A refusal or failure of a publish, with what had reached Modrinth before it. */
export class ModrinthPublishError extends ModrinthError {
  /** The scope Modrinth named as missing, when it named one (M2). */
  readonly missingScope: string | null;
  /** What reached Modrinth before this request. */
  readonly sent: ModrinthPublishAnswer | null;

  constructor(
    code: ConstructorParameters<typeof ModrinthError>[0],
    message: string,
    options: {
      missingScope?: string | null;
      retryAfterSeconds?: number | null;
      sent?: ModrinthPublishAnswer | null;
    } = {},
  ) {
    super(code, message, options.retryAfterSeconds ?? null);
    this.missingScope = options.missingScope ?? null;
    this.sent = options.sent ?? null;
  }
}

/** The longest wait on a 429 before giving up (D9). */
export const MODRINTH_MAX_WAIT_SECONDS = 60;

/** The scopes a personal access token can hold that MCSuperMods asks for, in words (D2). */
export const MODRINTH_SCOPE_WORDS: Readonly<Record<string, string>> = Object.freeze({
  PROJECT_CREATE: 'create projects',
  PROJECT_READ: 'read projects',
  PROJECT_WRITE: 'change projects',
  VERSION_CREATE: 'create versions',
  VERSION_READ: 'read versions',
  USER_READ: 'read user data',
});

/** A token's form: printable ASCII without spaces, at most 512 characters. */
const TOKEN = /^[\x21-\x7e]{1,512}$/;

/** A user agent's form. */
const USER_AGENT = /^[\x20-\x7e]{1,256}$/;

function isLoopback(base: string): boolean {
  try {
    const parsed = new URL(base);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.username === '' &&
      parsed.password === '' &&
      parsed.search === '' &&
      parsed.hash === '' &&
      (parsed.hostname === '127.0.0.1' ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '[::1]')
    );
  } catch {
    return false;
  }
}

/** The base to use: Modrinth's API, or a stub on this machine; anything else is refused. */
function baseOf(session: Pick<ModrinthSession, 'base'>): string {
  const base = (session.base ?? MODRINTH_API).replace(/\/+$/, '');
  if (base === MODRINTH_API || isLoopback(base)) return base;
  throw new ModrinthPublishError(
    'refused-address',
    'MCSuperMods only sends to Modrinth (api.modrinth.com).',
  );
}

function checkedToken(token: string | undefined): string {
  if (token === undefined || !TOKEN.test(token)) {
    throw new ModrinthPublishError(
      'unauthorised',
      'There is no Modrinth token, or it does not look like one. Add it in Settings > Modrinth.',
    );
  }
  return token;
}

function checkedUserAgent(userAgent: string): string {
  if (!USER_AGENT.test(userAgent)) {
    throw new ModrinthPublishError('bad-request', 'MCSuperMods has no user agent to send.');
  }
  return userAgent;
}

/** `text` with every copy of the token taken out, control characters dropped, 300 characters at most. */
function scrubbed(text: string, token: string | undefined): string {
  let out = text;
  if (token !== undefined && token.length > 0) out = out.split(token).join('(your token)');
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are dropped.
  out = out.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return out.length > 300 ? `${out.slice(0, 297)}...` : out;
}

/** Modrinth's error answer (`{ error, description }`, M10), scrubbed, or empty strings. */
function errorOf(
  body: Uint8Array,
  token: string | undefined,
): { error: string; description: string } {
  try {
    const value = JSON.parse(new TextDecoder().decode(body)) as unknown;
    if (typeof value === 'object' && value !== null) {
      const record = value as Record<string, unknown>;
      return {
        error: typeof record.error === 'string' ? scrubbed(record.error, token) : '',
        description:
          typeof record.description === 'string' ? scrubbed(record.description, token) : '',
      };
    }
  } catch {
    // not JSON
  }
  return { error: '', description: '' };
}

/** The first of MCSuperMods' scopes named in `text`, else `null`. */
function namedScope(text: string): string | null {
  for (const scope of Object.keys(MODRINTH_SCOPE_WORDS)) {
    if (new RegExp(`\\b${scope}\\b`).test(text)) return scope;
  }
  return null;
}

function seconds(response: ModrinthFetchResponse): number | null {
  for (const name of ['x-ratelimit-reset', 'retry-after']) {
    const value = response.headers.get(name)?.trim() ?? '';
    if (/^\d{1,6}$/.test(value)) return Math.max(1, Number(value));
  }
  return null;
}

async function bodyOf(response: ModrinthFetchResponse): Promise<Uint8Array> {
  const body = new Uint8Array(await response.arrayBuffer());
  if (body.byteLength > MODRINTH_MAX_ANSWER_BYTES) {
    throw new ModrinthPublishError('bad-answer', 'Modrinth sent an answer too large to read.');
  }
  return body;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Context for turning a refusal into words. */
interface Refusal {
  status: number;
  body: Uint8Array;
  token: string | undefined;
  kind: PlannedRequestKind | 'read';
  scope: string;
  sent: ModrinthPublishAnswer | null;
}

/**
 * A refused answer as a {@link ModrinthPublishError} in plain words (D9). The codes follow the
 * status; within a 400 or a 401, the words of Modrinth's `description` pick the code (a taken
 * slug, a taken version number, a non-member). Modrinth does not document those texts (B1261
 * M10), so the matching is loose (verify at implementation against a staging run).
 */
function refusal({ status, body, token, kind, scope, sent }: Refusal): ModrinthPublishError {
  const { error, description } = errorOf(body, token);
  const said = `${error} ${description}`;
  const reason = description === '' ? '' : ` Modrinth said: "${description}"`;
  if (status === 401 || status === 403) {
    if (/permission|not a member|member of|not allowed to/i.test(said)) {
      return new ModrinthPublishError(
        'not-a-member',
        `Your Modrinth account cannot change this project. Ask its owner to add you to its team.${reason}`,
        { sent },
      );
    }
    const missing = namedScope(said);
    const words = MODRINTH_SCOPE_WORDS[missing ?? scope] ?? 'do this';
    return new ModrinthPublishError(
      'unauthorised',
      `Modrinth did not accept your token for this. Make a token on Modrinth that can ${words}, then save it in Settings > Modrinth.`,
      { missingScope: missing, sent },
    );
  }
  if (status === 404 && kind !== 'read') {
    return new ModrinthPublishError(
      'not-a-member',
      'Modrinth did not find that project for your account. Check the project, and that your token can read projects.',
      { sent },
    );
  }
  if (status === 413) {
    return new ModrinthPublishError(
      'too-large',
      'Modrinth said the upload is too large. Make the files or pictures smaller and try again.',
      { sent },
    );
  }
  if (status === 400) {
    if (/slug/i.test(said) && /collid|taken|already|exists|use/i.test(said)) {
      return new ModrinthPublishError(
        'slug-taken',
        'That address is already taken on Modrinth. Choose another name for the address.',
        { sent },
      );
    }
    if (
      /version/i.test(said) &&
      /number/i.test(said) &&
      /taken|already|exists|duplicate/i.test(said)
    ) {
      return new ModrinthPublishError(
        'version-taken',
        'The project already has a version with that number. Choose a new version number.',
        { sent },
      );
    }
    if (kind === 'create-version' || kind === 'create-project' || kind === 'add-gallery-image') {
      return new ModrinthPublishError(
        'file-refused',
        `Modrinth did not take the upload.${reason === '' ? ' It gave no reason.' : reason}`,
        { sent },
      );
    }
    return new ModrinthPublishError('bad-request', `Modrinth refused the request.${reason}`, {
      sent,
    });
  }
  return new ModrinthPublishError(
    'unreachable',
    `Modrinth could not answer just now (it said ${status}). Try again later.`,
    { sent },
  );
}

/** The request's body and headers, with the new project's id put in. */
function wire(
  request: PlannedRequest,
  projectId: string | null,
): { path: string; body: Uint8Array; contentType: string } {
  const replace = (text: string) =>
    projectId === null ? text : text.split(NEW_PROJECT_REF).join(projectId);
  if (request.raw !== null) {
    return {
      path: replace(request.path),
      body: request.raw.bytes,
      contentType: request.raw.mediaType,
    };
  }
  const parts = (request.parts ?? []).map((part) => {
    if (part.kind !== 'json' || projectId === null) return part;
    const value = part.value as Record<string, unknown>;
    return value.project_id === NEW_PROJECT_REF
      ? { ...part, value: { ...value, project_id: projectId } }
      : part;
  });
  const written = multipartBody(parts);
  return { path: replace(request.path), body: written.body, contentType: written.contentType };
}

function nothingYet(requests: readonly PlannedRequest[]): ModrinthPublishAnswer {
  const fromPlan = requests.find(
    (request) => request.kind !== 'create-project' && !request.path.includes(NEW_PROJECT_REF),
  );
  const planned =
    fromPlan === undefined
      ? null
      : fromPlan.kind === 'create-version'
        ? ((fromPlan.data?.project_id as string | undefined) ?? null)
        : (/^\/project\/([^/]+)\/gallery$/.exec(fromPlan.path)?.[1] ?? null);
  return { projectId: planned, slug: null, versions: [], gallery: [], sent: 0, stopped: false };
}

function snapshot(answer: ModrinthPublishAnswer): ModrinthPublishAnswer {
  return { ...answer, versions: [...answer.versions], gallery: [...answer.gallery] };
}

/**
 * Sends `requests` (from `publishRequests`) one at a time with the token and the user agent; the
 * new project's id from the first answer goes into the requests after it. A 429 waits the time
 * Modrinth names (at most {@link MODRINTH_MAX_WAIT_SECONDS}) once, then stops with a sentence.
 * **Stop** (`signal`) is honoured between requests.
 *
 * @throws ModrinthPublishError Before anything is sent: `refused-address` for a base that is not
 *   Modrinth's or a stub on this machine, `unauthorised` for no token, `too-large` for more than
 *   {@link MODRINTH_PUBLISH_MAX_REQUESTS} requests or {@link MODRINTH_PUBLISH_MAX_BYTES} in all.
 *   After: Modrinth's refusal in words (`unauthorised`, `slug-taken`, `version-taken`,
 *   `file-refused`, `not-a-member`, `too-large`, `rate-limited`, `bad-answer`, `unreachable`),
 *   with what had reached Modrinth in `sent`.
 */
export async function modrinthSend(
  requests: readonly PlannedRequest[],
  options: ModrinthSendOptions,
): Promise<ModrinthPublishAnswer> {
  const base = baseOf(options);
  const token = checkedToken(options.token);
  const userAgent = checkedUserAgent(options.userAgent);
  const sleep = options.sleep ?? defaultSleep;
  if (requests.length > MODRINTH_PUBLISH_MAX_REQUESTS) {
    throw new ModrinthPublishError(
      'too-large',
      `MCSuperMods sends at most ${MODRINTH_PUBLISH_MAX_REQUESTS} requests in one publish.`,
    );
  }
  const total = requests.reduce((sum, request) => sum + request.bodyLength, 0);
  if (total > MODRINTH_PUBLISH_MAX_BYTES) {
    throw new ModrinthPublishError(
      'too-large',
      'This publish is larger than MCSuperMods sends at once (500 MB).',
    );
  }
  const answer = nothingYet(requests);
  for (const [position, request] of requests.entries()) {
    if (options.signal?.aborted === true) {
      answer.stopped = true;
      return snapshot(answer);
    }
    if (request.path.includes(NEW_PROJECT_REF) && answer.projectId === null) {
      throw new ModrinthPublishError(
        'bad-request',
        'The project was not made, so nothing was added to it.',
        { sent: snapshot(answer) },
      );
    }
    const progress = (state: ModrinthSendProgress['state'], waitSeconds?: number) =>
      options.onProgress?.({
        index: position,
        total: requests.length,
        kind: request.kind,
        route: request.route,
        bodyLength: request.bodyLength,
        state,
        ...(waitSeconds === undefined ? {} : { waitSeconds }),
      });
    const { path, body, contentType } = wire(request, answer.projectId);
    const url = requestAddress({ ...request, path }, base);
    let response: ModrinthFetchResponse | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      progress('sending');
      try {
        response = await options.fetch(url, {
          method: request.method,
          headers: {
            Authorization: token,
            'User-Agent': userAgent,
            'Content-Type': contentType,
            Accept: 'application/json',
          },
          body,
          redirect: 'error',
        });
      } catch {
        throw new ModrinthPublishError(
          'unreachable',
          'Modrinth could not be reached. Check the internet connection; what was sent before stays on Modrinth.',
          { sent: snapshot(answer) },
        );
      }
      if (response.status !== 429) break;
      const wait = seconds(response);
      if (attempt === 1 || wait === null || wait > MODRINTH_MAX_WAIT_SECONDS) {
        throw new ModrinthPublishError('rate-limited', rateLimitSentence(wait), {
          retryAfterSeconds: wait,
          sent: snapshot(answer),
        });
      }
      progress('waiting', wait);
      await sleep(wait * 1000);
    }
    if (response === null) throw new Error('unreachable');
    const answerBody = await bodyOf(response);
    if (response.status < 200 || response.status > 299) {
      throw refusal({
        status: response.status,
        body: answerBody,
        token,
        kind: request.kind,
        scope: request.scope,
        sent: snapshot(answer),
      });
    }
    readAnswer(request, answerBody, answer);
    answer.sent += 1;
    progress('sent');
  }
  return snapshot(answer);
}

function badAnswer(answer: ModrinthPublishAnswer): ModrinthPublishError {
  return new ModrinthPublishError(
    'bad-answer',
    'Modrinth sent an answer MCSuperMods cannot read. Look at your project on Modrinth before trying again.',
    { sent: snapshot(answer) },
  );
}

function jsonRecord(body: Uint8Array): Record<string, unknown> | null {
  try {
    const value = JSON.parse(new TextDecoder().decode(body)) as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Reads a 2xx answer field by field into `answer` (M10). */
function readAnswer(
  request: PlannedRequest,
  body: Uint8Array,
  answer: ModrinthPublishAnswer,
): void {
  if (request.kind === 'add-gallery-image') {
    answer.gallery.push(request.index);
    return;
  }
  const record = jsonRecord(body);
  const id = typeof record?.id === 'string' && MODRINTH_ID.test(record.id) ? record.id : null;
  if (record === null || id === null) throw badAnswer(answer);
  if (request.kind === 'create-project') {
    answer.projectId = id;
    answer.slug =
      typeof record.slug === 'string' && MODRINTH_SLUG.test(record.slug) ? record.slug : null;
    return;
  }
  const number =
    typeof record.version_number === 'string'
      ? record.version_number
      : String(request.data?.version_number ?? '');
  answer.versions.push({
    index: request.index,
    route: request.route,
    versionId: id,
    versionNumber: number,
  });
}

/** `GET` of `path` with the token when there is one; `null` on a 404. */
async function getJson(
  session: ModrinthSession,
  path: string,
  scope: string,
  needsToken: boolean,
): Promise<unknown> {
  const base = baseOf(session);
  const token = needsToken ? checkedToken(session.token) : session.token;
  if (token !== undefined && !TOKEN.test(token)) checkedToken(token);
  const headers: Record<string, string> = {
    'User-Agent': checkedUserAgent(session.userAgent),
    Accept: 'application/json',
  };
  if (token !== undefined) headers.Authorization = token;
  let response: ModrinthFetchResponse;
  try {
    response = await session.fetch(`${base}${path}`, { method: 'GET', headers, redirect: 'error' });
  } catch {
    throw new ModrinthPublishError(
      'unreachable',
      'Modrinth could not be reached. Check the internet connection and try again.',
    );
  }
  const body = await bodyOf(response);
  if (response.status === 404) return null;
  if (response.status === 429) {
    const wait = seconds(response);
    throw new ModrinthPublishError('rate-limited', rateLimitSentence(wait), {
      retryAfterSeconds: wait,
    });
  }
  if (response.status < 200 || response.status > 299) {
    throw refusal({ status: response.status, body, token, kind: 'read', scope, sent: null });
  }
  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown;
  } catch {
    throw new ModrinthPublishError(
      'bad-answer',
      'Modrinth sent an answer MCSuperMods cannot read.',
    );
  }
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function rec(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** The token's owner (M2). */
export interface ModrinthMe {
  userId: string;
  username: string;
}

/**
 * Who the token belongs to (**Check my token**, M2: `GET /v2/user`, scope `USER_READ`).
 *
 * @throws ModrinthPublishError `unauthorised` for no token, a token Modrinth refuses or one
 *   without `USER_READ`; `bad-answer` for an answer without an id and user name.
 */
export async function modrinthMe(session: ModrinthSession): Promise<ModrinthMe> {
  const answer = rec(await getJson(session, '/user', 'USER_READ', true));
  const userId = str(answer.id);
  const username = str(answer.username);
  if (!MODRINTH_ID.test(userId) || username === '') {
    throw new ModrinthPublishError(
      'bad-answer',
      'Modrinth sent an answer MCSuperMods cannot read.',
    );
  }
  return { userId, username };
}

/**
 * Whether `slug` is free for a new project (**Check the name**, M1: `GET /v2/project/{slug}/check`
 * answers 200 with the id when a project has it, 404 when none does).
 *
 * @throws ModrinthPublishError `bad-request` for a slug Modrinth's pattern refuses.
 */
export async function modrinthSlugFree(session: ModrinthSession, slug: string): Promise<boolean> {
  if (!MODRINTH_SLUG.test(slug)) {
    throw new ModrinthPublishError(
      'bad-request',
      'That name for the address cannot be used on Modrinth.',
    );
  }
  const answer = await getJson(
    session,
    `/project/${encodeURIComponent(slug)}/check`,
    'PROJECT_READ',
    false,
  );
  return answer === null;
}

/** A member of a project's team. */
export interface ModrinthTeamMember {
  userId: string;
  username: string;
  role: string;
  accepted: boolean;
}

/** The user's own project as the token sees it, drafts included (D4). */
export interface ModrinthOwnProject {
  projectId: string;
  slug: string;
  title: string;
  /** `draft`, `processing`, `approved` and the rest (M12). */
  status: string;
  members: ModrinthTeamMember[];
  versions: Array<{ versionId: string; versionNumber: string; status: string }>;
}

/**
 * A project by id or slug read with the token (**Find my project**): drafts too, with its team
 * and its versions' numbers. Three `GET`s.
 *
 * @returns `null` when Modrinth has no such project the token may see.
 * @throws ModrinthPublishError `bad-request` for a malformed id, `unauthorised` without a token.
 */
export async function modrinthOwnProject(
  session: ModrinthSession,
  idOrSlug: string,
): Promise<ModrinthOwnProject | null> {
  if (!MODRINTH_ID.test(idOrSlug)) {
    throw new ModrinthPublishError('bad-request', 'That is not a Modrinth project.');
  }
  const project = await getJson(
    session,
    `/project/${encodeURIComponent(idOrSlug)}`,
    'PROJECT_READ',
    true,
  );
  if (project === null) return null;
  const record = rec(project);
  const projectId = str(record.id);
  if (!MODRINTH_ID.test(projectId)) {
    throw new ModrinthPublishError(
      'bad-answer',
      'Modrinth sent an answer MCSuperMods cannot read.',
    );
  }
  const members = await getJson(session, `/project/${projectId}/members`, 'PROJECT_READ', true);
  const versions = await getJson(session, `/project/${projectId}/version`, 'VERSION_READ', true);
  return {
    projectId,
    slug: str(record.slug) || projectId,
    title: str(record.title),
    status: str(record.status),
    members: (Array.isArray(members) ? members : []).flatMap((entry) => {
      const member = rec(entry);
      const user = rec(member.user);
      const userId = str(user.id);
      return userId === ''
        ? []
        : [
            {
              userId,
              username: str(user.username),
              role: str(member.role),
              accepted: member.accepted !== false,
            },
          ];
    }),
    versions: (Array.isArray(versions) ? versions : []).flatMap((entry) => {
      const version = rec(entry);
      const versionId = str(version.id);
      return versionId === ''
        ? []
        : [
            {
              versionId,
              versionNumber: str(version.version_number),
              status: str(version.status),
            },
          ];
    }),
  };
}

/** One of Modrinth's game versions (M11). */
export interface ModrinthGameVersion {
  version: string;
  /** `release`, `snapshot`, `alpha` or `beta`. */
  type: string;
  major: boolean;
}

/** Modrinth's game versions, newest first as Modrinth lists them (M11: `GET /v2/tag/game_version`). */
export async function modrinthGameVersions(
  session: ModrinthSession,
): Promise<ModrinthGameVersion[]> {
  const answer = await getJson(session, '/tag/game_version', 'none', false);
  return (Array.isArray(answer) ? answer : []).flatMap((entry) => {
    const tag = rec(entry);
    const version = str(tag.version);
    return version === ''
      ? []
      : [{ version, type: str(tag.version_type), major: tag.major === true }];
  });
}

/** One of Modrinth's loaders (M11). */
export interface ModrinthLoader {
  name: string;
  projectTypes: string[];
}

/** Modrinth's loaders (M11: `GET /v2/tag/loader`). */
export async function modrinthLoaders(session: ModrinthSession): Promise<ModrinthLoader[]> {
  const answer = await getJson(session, '/tag/loader', 'none', false);
  return (Array.isArray(answer) ? answer : []).flatMap((entry) => {
    const tag = rec(entry);
    const name = str(tag.name);
    const types = Array.isArray(tag.supported_project_types)
      ? tag.supported_project_types.filter((type): type is string => typeof type === 'string')
      : [];
    return name === '' ? [] : [{ name, projectTypes: types }];
  });
}

/** One of Modrinth's categories (D6). */
export interface ModrinthCategory {
  name: string;
  /** `mod`, `resourcepack` and the rest. */
  projectType: string;
  /** `categories`, `features`, `resolutions` or `performance impact`. */
  header: string;
}

/** Modrinth's categories (D6: `GET /v2/tag/category`; no list is vendored). */
export async function modrinthCategories(session: ModrinthSession): Promise<ModrinthCategory[]> {
  const answer = await getJson(session, '/tag/category', 'none', false);
  return (Array.isArray(answer) ? answer : []).flatMap((entry) => {
    const tag = rec(entry);
    const name = str(tag.name);
    return name === ''
      ? []
      : [{ name, projectType: str(tag.project_type), header: str(tag.header) }];
  });
}
