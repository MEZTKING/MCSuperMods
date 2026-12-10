/**
 * Publish to Modrinth's main side (ADR 0152 D2, D4, D8, D9, D11, D13; B1263): the service the
 * `publish:*` channels serve. The window sends the plan with its files' bytes; main turns it into
 * requests with `@msm/interop`'s pure `publishRequests`, keeps them under the plan's hash for
 * `send`, and sends only a kept dry run whose files are the ones the window still holds. The
 * token is read from the store only by {@link PublishService.checkToken},
 * {@link PublishService.findProject}, {@link PublishService.slugFree} and
 * {@link PublishService.send}; it goes only into the `Authorization` header of a request to
 * Modrinth's API (or a stub on this machine) and never into an answer, an event, an error or a
 * log line. Every call to Modrinth starts from a button the user pressed in the window.
 *
 * Loaded on first use (`publish-lazy.ts`) as a minified chunk.
 *
 * @packageDocumentation
 */

import {
  MODRINTH_API,
  MODRINTH_USER_AGENT,
  type ModrinthFetch,
  type ModrinthSession,
  modrinthCategories,
  modrinthGameVersions,
  modrinthLoaders,
  modrinthMe,
  modrinthOwnProject,
  modrinthSlugFree,
  planHash,
} from '@msm/interop';
import {
  PUBLISH_SCREENSHOT_MAX_BYTES,
  PUBLISH_SCREENSHOTS_MAX,
  type PublishFailure,
  type PublishPlatform,
  type PublishProgress,
  type PublishScreenshotEntry,
} from '../../shared/publish';
import { ENCRYPTION_UNAVAILABLE_MESSAGE } from '../ai/ai-key-store';
import {
  createDryRunKeep,
  type DryRunKeepOptions,
  failure,
  failureOf,
  publishBaseAllowed,
  sameDigests,
} from '../publish/guards';
import { dryRunOf } from '../publish/plan-hash';
import { sendKept } from '../publish/send';
import {
  MODRINTH_TOKEN_LOG_LABEL,
  type PublishTokenSource,
  tokenStoreOf,
} from '../publish/token-store';

/** Play's screenshots, read by B1262's helper over the managed instance's `screenshots/`. */
export interface PlayScreenshotsReader {
  /** The screenshots, newest first (at most {@link PUBLISH_SCREENSHOTS_MAX} are answered). */
  list(): Promise<PublishScreenshotEntry[]>;
  /** One screenshot's bytes by its plain file name, or `null` when it is not there. */
  read(fileName: string): Promise<Uint8Array | null>;
}

/** What the service needs from its host. */
export interface PublishDeps {
  /** The token's store, made when the service is (so the store is in the lazy chunk too). */
  token: PublishTokenSource;
  /** Sends one request; Node's `fetch` by default. Tests pass B1261's stub. */
  fetch?: ModrinthFetch;
  /** Modrinth's API by default; else only a stub on this machine (`MSM_E2E_MODRINTH`). */
  base?: string;
  /** MCSuperMods' generic user agent by default. */
  userAgent?: string;
  /** Main's log; never given the token. `console.warn` by default. */
  log?: (message: string) => void;
  /** How long and how much of the dry runs are kept (tests move the clock). */
  keep?: DryRunKeepOptions;
  /** Waits on a 429 (tests inject one). */
  sleep?: (ms: number) => Promise<void>;
  /** B1262's reader of Play's screenshots; without it the list is empty. */
  screenshots?: PlayScreenshotsReader;
}

/** The service the IPC layer serves `publish:*` from. */
export type PublishService = PublishPlatform;

/** Node's `fetch` as `@msm/interop`'s `ModrinthFetch`. */
const nodeFetch: ModrinthFetch = (url, init) =>
  fetch(url, init as unknown as RequestInit) as unknown as ReturnType<ModrinthFetch>;

const NO_TOKEN = 'There is no Modrinth token yet. Add it in Settings > Modrinth.';

/** Creates the service. */
export function createPublishService(deps: PublishDeps): PublishService {
  const store = tokenStoreOf(deps.token);
  const base = (deps.base ?? MODRINTH_API).replace(/\/+$/, '');
  const fetcher = deps.fetch ?? nodeFetch;
  const userAgent = deps.userAgent ?? MODRINTH_USER_AGENT;
  const log = deps.log ?? ((message: string) => console.warn(message));
  const keep = createDryRunKeep(deps.keep);
  const listeners = new Set<(progress: PublishProgress) => void>();
  /** The send under way: **Stop** sets `aborted`. */
  let running: { aborted: boolean } | null = null;

  const refusedBase = (): PublishFailure | null =>
    publishBaseAllowed(base)
      ? null
      : failure('refused-address', 'MCSuperMods only sends to Modrinth (api.modrinth.com).');

  const session = (token?: string): ModrinthSession => ({
    fetch: fetcher,
    base,
    userAgent,
    ...(token === undefined ? {} : { token }),
    ...(deps.sleep === undefined ? {} : { sleep: deps.sleep }),
  });

  /** The token, read only by the calls that send it. */
  const savedToken = async (): Promise<string | null> => store.read();

  /** The owner of the token, read once a run (cleared when the token changes). */
  const ownerOf = async (token: string) => {
    const known = store.owner();
    if (known !== null) return known;
    const me = await modrinthMe(session(token));
    store.rememberOwner(me);
    return me;
  };

  return {
    tokenStatus: () => store.status(),

    async setToken(request) {
      try {
        await store.set(request.token);
      } catch (error) {
        if (error instanceof Error && error.message === ENCRYPTION_UNAVAILABLE_MESSAGE) {
          return failure(
            'encryption-unavailable',
            'Encrypted storage is not available on this system, so the token cannot be saved.',
          );
        }
        log(`${MODRINTH_TOKEN_LOG_LABEL}: the token could not be saved.`);
        return failure('bad-request', 'The token could not be saved. Try again.');
      }
      return { ok: true, status: await store.status() };
    },

    async clearToken() {
      try {
        await store.clear();
      } catch {
        log(`${MODRINTH_TOKEN_LOG_LABEL}: the token file could not be removed.`);
        return failure('bad-request', 'The token could not be forgotten. Try again.');
      }
      return { ok: true, status: await store.status() };
    },

    async checkToken() {
      const refused = refusedBase();
      if (refused !== null) return refused;
      const token = await savedToken();
      if (token === null) return failure('no-token', NO_TOKEN);
      try {
        store.rememberOwner(null);
        const me = await modrinthMe(session(token));
        store.rememberOwner(me);
        return { ok: true, username: me.username, status: await store.status() };
      } catch (error) {
        return failureOf(error, token);
      }
    },

    async findProject(request) {
      const refused = refusedBase();
      if (refused !== null) return refused;
      const token = await savedToken();
      if (token === null) return failure('no-token', NO_TOKEN);
      try {
        const owner = await ownerOf(token);
        const project = await modrinthOwnProject(session(token), request.idOrSlug);
        if (project === null) return { ok: true, project: null };
        const member = project.members.some(
          (entry) => entry.userId === owner.userId && entry.accepted,
        );
        return { ok: true, project: { ...project, member } };
      } catch (error) {
        return failureOf(error, token);
      }
    },

    async slugFree(request) {
      const refused = refusedBase();
      if (refused !== null) return refused;
      // With the token when one is saved, so the user's own drafts count as taken (M1).
      const token = await savedToken();
      try {
        return {
          ok: true,
          free: await modrinthSlugFree(session(token ?? undefined), request.slug),
        };
      } catch (error) {
        return failureOf(error, token);
      }
    },

    async gameVersions() {
      const refused = refusedBase();
      if (refused !== null) return refused;
      try {
        return { ok: true, versions: await modrinthGameVersions(session()) };
      } catch (error) {
        return failureOf(error);
      }
    },

    async loaders() {
      const refused = refusedBase();
      if (refused !== null) return refused;
      try {
        return { ok: true, loaders: await modrinthLoaders(session()) };
      } catch (error) {
        return failureOf(error);
      }
    },

    async categories() {
      const refused = refusedBase();
      if (refused !== null) return refused;
      try {
        return { ok: true, categories: await modrinthCategories(session()) };
      } catch (error) {
        return failureOf(error);
      }
    },

    async dryRun(request) {
      const refused = refusedBase();
      if (refused !== null) return refused;
      try {
        const { tail } = await store.status();
        const made = await dryRunOf(request.plan, { base, tokenTail: tail });
        const kept = keep.put({
          hash: made.hash,
          plan: request.plan,
          requests: made.requests,
          digests: made.digests,
          bytes: made.bytes,
        });
        return {
          ok: true,
          hash: made.hash,
          lines: made.lines,
          requests: made.summaries,
          totalBytes: made.totalBytes,
          keptUntil: kept.keptUntil,
        };
      } catch (error) {
        return failureOf(error);
      }
    },

    async send(request) {
      if (running !== null) {
        return {
          ...failure('busy', 'A publish is already being sent. Wait for it to finish.'),
          sent: null,
        };
      }
      const signal = { aborted: false };
      running = signal;
      try {
        const kept = keep.get(request.hash);
        if (kept === null) {
          return {
            ...failure(
              'no-dry-run',
              'The list of what will be sent is no longer kept. Make it again with What will be sent, then press Publish.',
            ),
            sent: null,
          };
        }
        if (
          !sameDigests(request.files, kept.digests) ||
          (await planHash(kept.plan)) !== request.hash
        ) {
          return {
            ...failure(
              'files-changed',
              'Your mod or its pictures changed after the list of what will be sent was made. Make the list again, then press Publish.',
            ),
            sent: null,
          };
        }
        const token = await savedToken();
        if (token === null) return { ...failure('no-token', NO_TOKEN), sent: null };
        // A dry run is sent once: pressing Publish again needs a new one.
        keep.drop(request.hash);
        const answer = await sendKept(kept, {
          fetch: fetcher,
          token,
          base,
          userAgent,
          signal,
          onProgress(progress) {
            const payload: PublishProgress = { ...progress, hash: request.hash };
            for (const listener of listeners) listener(payload);
          },
          ...(deps.sleep === undefined ? {} : { sleep: deps.sleep }),
        });
        const total = kept.requests.length;
        if (answer.ok) {
          const stopped = answer.answer.stopped ? ' before Stop' : '';
          log(
            `${MODRINTH_TOKEN_LOG_LABEL}: ${answer.answer.sent} of ${total} requests reached Modrinth${stopped}.`,
          );
        } else {
          log(
            `${MODRINTH_TOKEN_LOG_LABEL}: the publish stopped (${answer.code}) after ${answer.sent?.sent ?? 0} of ${total} requests.`,
          );
        }
        return answer;
      } finally {
        running = null;
      }
    },

    async cancel() {
      if (running !== null) running.aborted = true;
    },

    async screenshots() {
      if (deps.screenshots === undefined) return { ok: true, available: false, screenshots: [] };
      try {
        const listed = await deps.screenshots.list();
        return {
          ok: true,
          available: true,
          screenshots: [...listed]
            .sort((a, b) => b.modifiedAt - a.modifiedAt)
            .slice(0, PUBLISH_SCREENSHOTS_MAX),
        };
      } catch {
        return failure('unavailable', 'Play’s screenshots could not be read.');
      }
    },

    async screenshot(request) {
      if (deps.screenshots === undefined) {
        return failure('unavailable', 'Play’s screenshots cannot be read here.');
      }
      try {
        const bytes = await deps.screenshots.read(request.fileName);
        if (bytes === null) return failure('unavailable', 'That screenshot is not there any more.');
        if (bytes.byteLength > PUBLISH_SCREENSHOT_MAX_BYTES) {
          return failure('too-large', 'That screenshot is larger than MCSuperMods reads (16 MB).');
        }
        return { ok: true, bytes };
      } catch {
        return failure('unavailable', 'That screenshot could not be read.');
      }
    },

    onProgress(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
