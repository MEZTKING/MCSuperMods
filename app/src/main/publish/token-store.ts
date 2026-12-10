/**
 * The user's Modrinth token (ADR 0152 D2, B1263), kept like the AI key: encrypted with
 * `safeStorage` in `<msmHome>/modrinth-token.bin` by the AI key store, never in `settings.json`
 * or a project, never logged. The window sees {@link PublishTokenStatus} only: whether a token is
 * saved, its last four characters and the user name **Check my token** read, which is kept in
 * memory for this run and forgotten when the token changes. An e2e run keeps a made-up token in
 * memory instead ({@link createMemoryTokenStore}).
 *
 * @packageDocumentation
 */

import type { PublishTokenStatus } from '../../shared/publish';
import { PUBLISH_TOKEN_TAIL_LENGTH } from '../../shared/publish';
import { createAiKeyStore, type SafeStorageLike } from '../ai/ai-key-store';

/** The token file below the MSM home directory. */
export const MODRINTH_TOKEN_FILE = 'modrinth-token.bin';

/** Names the feature in the store's log lines (which never hold the token). */
export const MODRINTH_TOKEN_LOG_LABEL = 'MSM Modrinth publishing';

/** The token's owner as **Check my token** read it. */
export interface TokenOwner {
  userId: string;
  username: string;
}

/** Reads and writes the encrypted token. */
export interface ModrinthTokenStore {
  status(): Promise<PublishTokenStatus>;
  /** Encrypts and saves `token` (trimmed). Rejects when encryption is unavailable or it is empty. */
  set(token: string): Promise<void>;
  /** Deletes the token file. */
  clear(): Promise<void>;
  /** The token, or `null` when none is saved or it cannot be read. Main only. */
  read(): Promise<string | null>;
  /** The owner the last check read in this run, or `null`. */
  owner(): TokenOwner | null;
  /** Keeps the owner a check read (memory only). */
  rememberOwner(owner: TokenOwner | null): void;
}

/** What {@link createModrinthTokenStore} needs. */
export interface ModrinthTokenStoreDeps {
  msmHome: string;
  safeStorage: SafeStorageLike;
  /** Reports an unreadable token file (never the token). Defaults to `console.warn`. */
  log?: (message: string) => void;
  /** `process.platform` (for tests). */
  platform?: NodeJS.Platform;
}

/**
 * Where the publish service's token comes from (the store is made inside the service's lazy
 * chunk): the encrypted file, a made-up token in memory (an e2e run) or a store made elsewhere
 * (tests).
 */
export type PublishTokenSource =
  | ({ kind: 'file' } & ModrinthTokenStoreDeps)
  | { kind: 'memory'; token: string | null }
  | { kind: 'store'; store: ModrinthTokenStore };

/** The store `source` names. */
export function tokenStoreOf(source: PublishTokenSource): ModrinthTokenStore {
  if (source.kind === 'store') return source.store;
  if (source.kind === 'memory') return createMemoryTokenStore(source.token);
  const { kind: _kind, ...deps } = source;
  return createModrinthTokenStore(deps);
}

/** The token store over `<msmHome>/modrinth-token.bin`. */
export function createModrinthTokenStore(deps: ModrinthTokenStoreDeps): ModrinthTokenStore {
  const keys = createAiKeyStore({
    msmHome: deps.msmHome,
    safeStorage: deps.safeStorage,
    fileName: MODRINTH_TOKEN_FILE,
    logLabel: MODRINTH_TOKEN_LOG_LABEL,
    ...(deps.log === undefined ? {} : { log: deps.log }),
    ...(deps.platform === undefined ? {} : { platform: deps.platform }),
  });
  let owner: TokenOwner | null = null;
  return {
    async status() {
      const status = await keys.status();
      return { ...status, username: status.set ? (owner?.username ?? null) : null };
    },
    async set(token) {
      owner = null;
      await keys.set(token);
    },
    async clear() {
      owner = null;
      await keys.clear();
    },
    read: () => keys.read(),
    owner: () => owner,
    rememberOwner(next) {
      owner = next;
    },
  };
}

/**
 * A token store held in memory, starting with `token` (an e2e run's made-up token; nothing is
 * written to the disk and no encryption is needed).
 */
export function createMemoryTokenStore(token: string | null): ModrinthTokenStore {
  let saved = token;
  let owner: TokenOwner | null = null;
  return {
    async status() {
      return {
        set: saved !== null,
        tail: saved === null ? null : saved.slice(-PUBLISH_TOKEN_TAIL_LENGTH),
        encryptionAvailable: true,
        username: saved === null ? null : (owner?.username ?? null),
      };
    },
    async set(next) {
      const trimmed = next.trim();
      if (trimmed === '') throw new Error('The token is empty.');
      owner = null;
      saved = trimmed;
    },
    async clear() {
      owner = null;
      saved = null;
    },
    read: async () => saved,
    owner: () => owner,
    rememberOwner(next) {
      owner = next;
    },
  };
}
