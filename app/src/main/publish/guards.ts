/**
 * Publish to Modrinth's guards in main (ADR 0152 D8, D13; B1263): the only addresses written to,
 * the size and count limits checked again before a send, the dry runs kept for `send` (at most
 * {@link PUBLISH_DRY_RUN_KEEP_MS} and {@link PUBLISH_DRY_RUN_KEEP_BYTES}), a plan whose files are
 * not the dry run's refused, and every message scrubbed of the token before it leaves main.
 *
 * @packageDocumentation
 */

import {
  MODRINTH_API,
  MODRINTH_PUBLISH_MAX_BYTES,
  MODRINTH_PUBLISH_MAX_REQUESTS,
  ModrinthError,
  ModrinthPublishError,
  type PlannedRequest,
  type PublishPlan,
} from '@msm/interop';
import {
  PUBLISH_DRY_RUN_KEEP_BYTES,
  PUBLISH_DRY_RUN_KEEP_MS,
  type PublishFailure,
  type PublishFailureCode,
} from '../../shared/publish';

/**
 * Whether `base` may be written to: Modrinth's API, or a stub on this machine (an e2e run's
 * `MSM_E2E_MODRINTH` or a test's), HTTP or HTTPS, with no user, query or fragment.
 */
export function publishBaseAllowed(base: string): boolean {
  const trimmed = base.replace(/\/+$/, '');
  if (trimmed === MODRINTH_API) return true;
  try {
    const url = new URL(trimmed);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.username === '' &&
      url.password === '' &&
      url.search === '' &&
      url.hash === '' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

/** The requests' count and bytes against D13's limits; a refusal in words when over. */
export function checkRequestLimits(requests: readonly PlannedRequest[]): void {
  if (requests.length > MODRINTH_PUBLISH_MAX_REQUESTS) {
    throw new ModrinthError(
      'too-large',
      `MCSuperMods sends at most ${MODRINTH_PUBLISH_MAX_REQUESTS} requests in one publish.`,
    );
  }
  const total = requests.reduce((sum, request) => sum + request.bodyLength, 0);
  if (total > MODRINTH_PUBLISH_MAX_BYTES) {
    throw new ModrinthError(
      'too-large',
      'This publish is larger than MCSuperMods sends at once (500 MB).',
    );
  }
}

/** The SHA-512 of every file and picture the requests send, in the order sent. */
export function requestDigests(requests: readonly PlannedRequest[]): string[] {
  return requests.flatMap((request) => request.files.map((file) => file.sha512));
}

/** Whether two lists of digests are the same, in the same order. */
export function sameDigests(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((digest, index) => digest === b[index]);
}

/**
 * `text` with every copy of `token` replaced, so no message, answer or log line main makes can
 * carry it, even should Modrinth or a library echo it.
 */
export function withoutToken(text: string, token: string | null | undefined): string {
  if (token === null || token === undefined || token.length < 4) return text;
  return text.split(token).join('(your token)');
}

/** A failure answer in words; the message is scrubbed of `token`. */
export function failure(
  code: PublishFailureCode,
  message: string,
  token?: string | null,
  extra: { retryAfterSeconds?: number | null; missingScope?: string | null } = {},
): PublishFailure {
  return {
    ok: false,
    code,
    message: withoutToken(message, token).slice(0, 1000),
    retryAfterSeconds: extra.retryAfterSeconds ?? null,
    missingScope: extra.missingScope ?? null,
  };
}

/**
 * A failure from anything a call threw: a `ModrinthError`'s code and sentence (scrubbed), else
 * one plain sentence that names nothing of the error, which could hold anything.
 */
export function failureOf(error: unknown, token?: string | null): PublishFailure {
  if (error instanceof ModrinthError) {
    const scope = error instanceof ModrinthPublishError ? error.missingScope : null;
    return failure(error.code, error.message, token, {
      retryAfterSeconds: error.retryAfterSeconds,
      missingScope: scope !== null && /^[A-Z_]{1,32}$/.test(scope) ? scope : null,
    });
  }
  return failure(
    'unreachable',
    'Modrinth could not be reached. Check the internet connection and try again.',
  );
}

/** A dry run main keeps for `send`. */
export interface KeptDryRun {
  hash: string;
  plan: PublishPlan;
  requests: PlannedRequest[];
  /** {@link requestDigests} of the requests. */
  digests: string[];
  /** The plan's bytes, counted against the keep's limit. */
  bytes: number;
  keptUntil: number;
}

/** What {@link createDryRunKeep} takes. */
export interface DryRunKeepOptions {
  /** Milliseconds since 1970 (`Date.now` by default; tests move it). */
  now?: () => number;
  keepMs?: number;
  keepBytes?: number;
}

/** The dry runs main keeps for `send`, by hash. */
export interface DryRunKeep {
  /** Keeps `entry` (replacing one with the same hash) and drops the old and the over-limit. */
  put(entry: Omit<KeptDryRun, 'keptUntil'>): KeptDryRun;
  /** The dry run `hash` names while it is kept, else `null`. */
  get(hash: string): KeptDryRun | null;
  /** Forgets `hash` (a send takes its dry run once). */
  drop(hash: string): void;
  /** How many bytes are kept. */
  keptBytes(): number;
}

/**
 * The keep: a dry run is dropped {@link PUBLISH_DRY_RUN_KEEP_MS} after it was made, and the
 * oldest go first while more than {@link PUBLISH_DRY_RUN_KEEP_BYTES} are kept.
 */
export function createDryRunKeep(options: DryRunKeepOptions = {}): DryRunKeep {
  const now = options.now ?? Date.now;
  const keepMs = options.keepMs ?? PUBLISH_DRY_RUN_KEEP_MS;
  const keepBytes = options.keepBytes ?? PUBLISH_DRY_RUN_KEEP_BYTES;
  /** In the order kept, oldest first. */
  const kept = new Map<string, KeptDryRun>();
  const total = () => [...kept.values()].reduce((sum, entry) => sum + entry.bytes, 0);
  const prune = () => {
    const time = now();
    for (const [hash, entry] of kept) if (entry.keptUntil <= time) kept.delete(hash);
    while (kept.size > 1 && total() > keepBytes) {
      const oldest = kept.keys().next().value;
      if (oldest === undefined) break;
      kept.delete(oldest);
    }
  };
  return {
    put(entry) {
      kept.delete(entry.hash);
      const full = { ...entry, keptUntil: now() + keepMs };
      kept.set(entry.hash, full);
      prune();
      return full;
    },
    get(hash) {
      prune();
      return kept.get(hash) ?? null;
    },
    drop(hash) {
      kept.delete(hash);
    },
    keptBytes() {
      prune();
      return total();
    },
  };
}
