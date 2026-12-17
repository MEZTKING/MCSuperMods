/**
 * The relay's password (ADR 0162 E10; B1475), kept like the Modrinth token by the AI key store in
 * `<msmHome>/together-relay.bin`; never in a settings file, a message or a log line. An e2e run
 * keeps it in memory.
 *
 * @packageDocumentation
 */

import { TOGETHER_RELAY_PASSWORD_MAX } from '../../shared/together';
import { createAiKeyStore, type SafeStorageLike } from '../ai/ai-key-store';
import { TOGETHER_LOG_LABEL, TOGETHER_RELAY_PASSWORD_FILE } from '../platform/together-facts';

/** Whether a password is saved, and whether this computer can keep one encrypted. */
export interface RelayPasswordStatus {
  set: boolean;
  encryptionAvailable: boolean;
}

/** Reads and writes the encrypted password. */
export interface RelayPasswordStore {
  status(): Promise<RelayPasswordStatus>;
  /** Encrypts and saves `password`. Rejects when encryption is unavailable or it is empty. */
  set(password: string): Promise<void>;
  /** Deletes the password file. */
  clear(): Promise<void>;
  /** The password, or `null` when none is saved or it cannot be read. Main only. */
  read(): Promise<string | null>;
}

/** What {@link createRelayPasswordStore} needs. */
export interface RelayPasswordStoreDeps {
  msmHome: string;
  safeStorage: SafeStorageLike;
  /** Reports an unreadable password file (never the password). Defaults to `console.warn`. */
  log?: (message: string) => void;
  /** `process.platform` (for tests). */
  platform?: NodeJS.Platform;
}

/** Where the service's password store comes from: the encrypted file, memory, or a test's store. */
export type RelayPasswordSource =
  | ({ kind: 'file' } & RelayPasswordStoreDeps)
  | { kind: 'memory' }
  | { kind: 'store'; store: RelayPasswordStore };

/** The store `source` names. */
export function relayPasswordStoreOf(source: RelayPasswordSource): RelayPasswordStore {
  if (source.kind === 'store') return source.store;
  if (source.kind === 'memory') return createMemoryRelayPasswordStore();
  const { kind: _kind, ...deps } = source;
  return createRelayPasswordStore(deps);
}

/** Checks a password before it is kept: not empty, not too long. */
function checked(password: string): string {
  if (password === '') throw new Error('The password is empty.');
  if (password.length > TOGETHER_RELAY_PASSWORD_MAX) throw new Error('The password is too long.');
  return password;
}

/** The store over `<msmHome>/together-relay.bin`. */
export function createRelayPasswordStore(deps: RelayPasswordStoreDeps): RelayPasswordStore {
  const keys = createAiKeyStore({
    msmHome: deps.msmHome,
    safeStorage: deps.safeStorage,
    fileName: TOGETHER_RELAY_PASSWORD_FILE,
    logLabel: TOGETHER_LOG_LABEL,
    ...(deps.log === undefined ? {} : { log: deps.log }),
    ...(deps.platform === undefined ? {} : { platform: deps.platform }),
  });
  return {
    async status() {
      const { set, encryptionAvailable } = await keys.status();
      return { set, encryptionAvailable };
    },
    async set(password) {
      await keys.set(checked(password.trim()));
    },
    clear: () => keys.clear(),
    read: () => keys.read(),
  };
}

/** A password store held in memory (an e2e run: nothing written, no encryption needed). */
export function createMemoryRelayPasswordStore(): RelayPasswordStore {
  let saved: string | null = null;
  return {
    async status() {
      return { set: saved !== null, encryptionAvailable: true };
    },
    async set(password) {
      saved = checked(password.trim());
    },
    async clear() {
      saved = null;
    },
    read: async () => saved,
  };
}
