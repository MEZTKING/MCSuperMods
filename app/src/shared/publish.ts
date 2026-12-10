/**
 * Publish to Modrinth's window-facing types (ADR 0152 D2, D8, D9, D11, D13; B1263): what the
 * `publish:*` channels take and answer. Main keeps the user's token and sends; the window plans,
 * shows the dry run and presses Publish. No type here can hold the token: the window sees only
 * whether one is saved, its last four characters and the user name **Check my token** read.
 *
 * @packageDocumentation
 */

import type {
  ModrinthCategory,
  ModrinthErrorCode,
  ModrinthGameVersion,
  ModrinthLoader,
  ModrinthOwnProject,
  ModrinthPublishAnswer,
  ModrinthSendProgress,
  PlannedRequestKind,
  PublishPlan,
  PublishRoute,
} from '@msm/interop';

/** The longest token `setToken` takes (Modrinth's are far shorter). */
export const PUBLISH_TOKEN_MAX = 512;

/** How many trailing characters of the token the window may see (as the AI key's). */
export const PUBLISH_TOKEN_TAIL_LENGTH = 4;

/** How long main keeps a dry run's bytes for `send` (D8). */
export const PUBLISH_DRY_RUN_KEEP_MS = 30 * 60 * 1000;

/** The most bytes of dry runs main keeps at once; the oldest go first. */
export const PUBLISH_DRY_RUN_KEEP_BYTES = 1024 * 1024 * 1024;

/** The most bytes one publish sends in all (ADR 0152 D13; `MODRINTH_PUBLISH_MAX_BYTES`). */
export const PUBLISH_MAX_BYTES = 500 * 1024 * 1024;

/** The most requests one publish sends (ADR 0152 D13; `MODRINTH_PUBLISH_MAX_REQUESTS`). */
export const PUBLISH_MAX_REQUESTS = 64;

/** The most lines a dry run's answer carries. */
export const PUBLISH_DRY_RUN_MAX_LINES = 20_000;

/** The most screenshots `screenshots` lists (B1262: the newest 50). */
export const PUBLISH_SCREENSHOTS_MAX = 50;

/** The largest screenshot `screenshot` reads (B1262: 16 MB a file). */
export const PUBLISH_SCREENSHOT_MAX_BYTES = 16 * 1024 * 1024;

/** Whether a token is saved, and what the window may know of it. */
export interface PublishTokenStatus {
  set: boolean;
  /** The token's last four characters, or `null` when none is saved. */
  tail: string | null;
  /** Whether `safeStorage` can encrypt here; saving a token needs it. */
  encryptionAvailable: boolean;
  /** The Modrinth user name the last **Check my token** read in this run, else `null`. */
  username: string | null;
}

/** Why a publish call failed: Modrinth's codes and main's own. */
export type PublishFailureCode =
  | ModrinthErrorCode
  /** No token is saved (Settings > Modrinth). */
  | 'no-token'
  /** `safeStorage` cannot encrypt here, so the token cannot be saved. */
  | 'encryption-unavailable'
  /** `send` named a dry run main does not keep (none in this run, sent already or too old). */
  | 'no-dry-run'
  /** `send`'s files are not the ones the dry run hashed. */
  | 'files-changed'
  /** A publish is already being sent. */
  | 'busy'
  /** Play's screenshots cannot be read here. */
  | 'unavailable';

/** A failed call: one or two sentences for the user, never the token. */
export interface PublishFailure {
  ok: false;
  code: PublishFailureCode;
  message: string;
  /** For `rate-limited`, the seconds Modrinth asked to wait when it said. */
  retryAfterSeconds: number | null;
  /** For `unauthorised`, the scope Modrinth named as missing when it named one. */
  missingScope: string | null;
}

/** `publish:setToken` and `publish:clearToken`. */
export type PublishTokenAnswer = { ok: true; status: PublishTokenStatus } | PublishFailure;

/** `publish:checkToken` (**Check my token**): who the token belongs to. */
export type PublishCheckTokenAnswer =
  | { ok: true; username: string; status: PublishTokenStatus }
  | PublishFailure;

/** A project **Find my project** read, with whether the token's owner is on its team (D4). */
export interface PublishFoundProject extends ModrinthOwnProject {
  /** Whether the token's owner is a member of the project's team. */
  member: boolean;
}

/** `publish:findProject`. */
export type PublishFindProjectAnswer =
  | { ok: true; project: PublishFoundProject | null }
  | PublishFailure;

/** `publish:slugFree` (**Check the name**). */
export type PublishSlugFreeAnswer = { ok: true; free: boolean } | PublishFailure;

/** `publish:gameVersions`. */
export type PublishGameVersionsAnswer =
  | { ok: true; versions: ModrinthGameVersion[] }
  | PublishFailure;

/** `publish:loaders`. */
export type PublishLoadersAnswer = { ok: true; loaders: ModrinthLoader[] } | PublishFailure;

/** `publish:categories` (**Choose categories**). */
export type PublishCategoriesAnswer = { ok: true; categories: ModrinthCategory[] } | PublishFailure;

/** One request of a dry run, in the order sent. */
export interface PublishRequestSummary {
  kind: PlannedRequestKind;
  route: PublishRoute | null;
  bodyLength: number;
}

/** `publish:dryRun` (D8): exactly what **Publish** would send. */
export type PublishDryRunAnswer =
  | {
      ok: true;
      /** The plan's hash; `send` takes it. */
      hash: string;
      /** The dry run's lines (`describeRequests`), the token only as its last four characters. */
      lines: string[];
      requests: PublishRequestSummary[];
      totalBytes: number;
      /** When main stops keeping the bytes (milliseconds since 1970). */
      keptUntil: number;
    }
  | PublishFailure;

/** `publish:send` (**Publish**). */
export interface PublishSendRequest {
  /** The hash the dry run the user saw answered. */
  hash: string;
  /**
   * The SHA-512 of every file and picture of the plan as the window holds it now, in plan order
   * ({@link publishFileDigests}); main refuses the send when they are not the dry run's.
   */
  files: string[];
}

/** `publish:send`'s answer: what reached Modrinth, all of it or up to a stop or a refusal. */
export type PublishSendAnswer =
  | { ok: true; answer: ModrinthPublishAnswer }
  | (PublishFailure & { sent: ModrinthPublishAnswer | null });

/** A step of a send, pushed on `msm:v1:publish:progress` (D9). */
export interface PublishProgress extends ModrinthSendProgress {
  /** The plan's hash, as `send` was given it. */
  hash: string;
}

/** One of Play's screenshots (B1262's reader, ADR 0152 D7). */
export interface PublishScreenshotEntry {
  /** A plain file name in the managed instance's `screenshots/`. */
  fileName: string;
  size: number;
  /** Milliseconds since 1970. */
  modifiedAt: number;
}

/** `publish:screenshots`: Play's screenshots, newest first. */
export type PublishScreenshotsAnswer =
  | { ok: true; available: boolean; screenshots: PublishScreenshotEntry[] }
  | PublishFailure;

/** `publish:screenshot`: one screenshot's bytes. */
export type PublishScreenshotAnswer = { ok: true; bytes: Uint8Array } | PublishFailure;

/** Publish to Modrinth's main-process services (ADR 0152 D2, D11). */
export interface PublishPlatform {
  tokenStatus(): Promise<PublishTokenStatus>;
  /** Encrypts and saves the token; nothing is sent to Modrinth. */
  setToken(request: { token: string }): Promise<PublishTokenAnswer>;
  /** **Forget my token**. */
  clearToken(): Promise<PublishTokenAnswer>;
  /** **Check my token**: one `GET /v2/user` with the token. */
  checkToken(): Promise<PublishCheckTokenAnswer>;
  /** **Find my project**: the project, its team and versions, read with the token. */
  findProject(request: { idOrSlug: string }): Promise<PublishFindProjectAnswer>;
  /** **Check the name**. */
  slugFree(request: { slug: string }): Promise<PublishSlugFreeAnswer>;
  gameVersions(): Promise<PublishGameVersionsAnswer>;
  loaders(): Promise<PublishLoadersAnswer>;
  categories(): Promise<PublishCategoriesAnswer>;
  /** **What will be sent**: the plan and its bytes in, the dry run out; nothing is sent. */
  dryRun(request: { plan: PublishPlan }): Promise<PublishDryRunAnswer>;
  /** **Publish**: sends the dry run `hash` names, once. */
  send(request: PublishSendRequest): Promise<PublishSendAnswer>;
  /** **Stop**: no request after the one being sent. */
  cancel(): Promise<void>;
  /** Play's screenshots (**Screenshots from Play**). */
  screenshots(): Promise<PublishScreenshotsAnswer>;
  screenshot(request: { fileName: string }): Promise<PublishScreenshotAnswer>;
  /** Progress of a send; returns a function that stops listening. */
  onProgress(listener: (progress: PublishProgress) => void): () => void;
}

interface DigestCrypto {
  subtle: { digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer> };
}

async function sha512Hex(bytes: Uint8Array): Promise<string> {
  const crypto = (globalThis as { crypto?: DigestCrypto }).crypto;
  if (crypto?.subtle === undefined) throw new Error('Web Crypto is not available.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * The SHA-512 of every file and picture of `plan` in plan order: the new project's icon, each
 * version's files, then the gallery. `send` takes them so main can refuse a plan whose files
 * changed after the dry run (D8, D13).
 */
export async function publishFileDigests(plan: PublishPlan): Promise<string[]> {
  const out: string[] = [];
  if (plan.project.kind === 'new' && plan.project.icon !== null) {
    out.push(await sha512Hex(plan.project.icon.bytes));
  }
  for (const version of plan.versions) {
    for (const file of version.files) out.push(await sha512Hex(file.bytes));
  }
  for (const item of plan.gallery) out.push(await sha512Hex(item.bytes));
  return out;
}
