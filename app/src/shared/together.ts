/**
 * Working together as the window sees main's half (ADR 0162 D1, D2, D6, D7; B1475): what the
 * `together:*` channels take and answer. The relay's password crosses only in `link`'s answer;
 * main writes a guest's working folder and checks every received file's SHA-256.
 *
 * @packageDocumentation
 */

import type { RootResult } from './platform';

/** The largest chunk of bytes one `together:bytesChunk` call carries (1 MiB). */
export const TOGETHER_IPC_CHUNK_MAX_BYTES = 1024 * 1024;

/**
 * The largest file one `together:folderWrite` call writes: the protocol's largest message after
 * framing (2 MiB, ADR 0162 D4 as found), which holds `msm.project.json` or one element's file.
 */
export const TOGETHER_FILE_WRITE_MAX_BYTES = 2 * 1024 * 1024;

/** The largest asset file a link carries (16 MiB, ADR 0162 D4 as found). */
export const TOGETHER_ASSET_FILE_MAX_BYTES = 16 * 1024 * 1024;

/** The longest name shown to others. */
export const TOGETHER_NAME_MAX = 40;

/** The longest relay address (a host name with an optional port). */
export const TOGETHER_RELAY_ADDRESS_MAX = 260;

/** The longest relay user name. */
export const TOGETHER_RELAY_USERNAME_MAX = 128;

/** The longest relay password. */
export const TOGETHER_RELAY_PASSWORD_MAX = 512;

/** A session id main made: 32 lower-case hex characters. */
export const TOGETHER_SESSION_ID = /^[0-9a-f]{32}$/;

/** A receive's handle main made: 24 lower-case hex characters. */
export const TOGETHER_HANDLE = /^[0-9a-f]{24}$/;

/** Who this computer is in a session: the person who shares the mod, or a friend joining it. */
export type TogetherRole = 'host' | 'guest';

/** The STUN choice: the default free address check, or none. */
export type TogetherStunChoice = 'default' | 'none';

/** A relay of the user's own, as kept in the settings (the password is kept apart). */
export interface TogetherRelay {
  /** A host name or address, with an optional `:port` for its `turn:` address. */
  address: string;
  username: string;
  /** **Only through my relay**: `iceTransportPolicy: 'relay'`. */
  only: boolean;
}

/** Settings > **Working together** as the window sees it; never the relay's password. */
export interface TogetherSettingsView {
  /**
   * The name shown to others: the saved one, else the computer's user name (B1497), else `''`;
   * the window fills its name field with it and it is sent only in the codes and to people let in.
   */
  name: string;
  stun: TogetherStunChoice;
  /** The default STUN address (`together-facts.ts`), for Settings to name. */
  stunDefault: string;
  relay: TogetherRelay | null;
  /** Whether a relay password is saved, and whether this computer can keep one encrypted. */
  relayPassword: { set: boolean; encryptionAvailable: boolean };
  /**
   * The host's autosave after a change while someone is joined, in milliseconds: only in an e2e
   * run with `MSM_E2E_TOGETHER=1` and `MSM_E2E_TOGETHER_AUTOSAVE_MS` (B1497); otherwise left out
   * and the session's minute holds (`AUTOSAVE_MS`).
   */
  autosaveMs?: number;
}

/** A change to the settings; a field left out keeps its value, `relay: null` removes the relay. */
export interface TogetherSettingsPatch {
  name?: string | undefined;
  stun?: TogetherStunChoice | undefined;
  relay?: TogetherRelay | null | undefined;
}

/** One ICE server as Chromium's `RTCPeerConnection` takes it. */
export interface TogetherIceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

/** Why main refused a `together:*` request. */
export const TOGETHER_PROBLEM_CODES = [
  'no-session',
  'bad-path',
  'too-large',
  'hash',
  'not-empty',
  'cancelled',
  'no-project',
  'relay',
  'failed',
] as const;

/** Why main refused a `together:*` request. */
export type TogetherProblemCode = (typeof TOGETHER_PROBLEM_CODES)[number];

/** A refusal in one plain sentence, never with a folder path or a password. */
export interface TogetherFailure {
  ok: false;
  code: TogetherProblemCode;
  message: string;
}

/** The sentences of {@link TogetherFailure} (new user-facing words, B1475). */
export const TOGETHER_SENTENCES: Readonly<Record<TogetherProblemCode, string>> = Object.freeze({
  'no-session': 'That session of working together has ended.',
  'bad-path': 'That file is not part of a mod, so it was not written.',
  'too-large': 'That is more than working together carries, so it was not written.',
  hash: 'A file did not arrive whole, so it was not kept.',
  'not-empty': 'Choose an empty folder for the copy.',
  cancelled: 'Nothing was chosen.',
  'no-project': 'Open a mod first.',
  relay: 'A relay needs a user name and a password.',
  failed: 'That could not be finished.',
});

/** `{ ok: true, …fields }` or a refusal. */
export type TogetherAnswer<T extends object = object> = ({ ok: true } & T) | TogetherFailure;

/** The connection's ICE configuration, for `new RTCPeerConnection(…)` only. */
export interface TogetherLinkConfig {
  iceServers: TogetherIceServer[];
  iceTransportPolicy: 'all' | 'relay';
}

/** The data of an ADR 0045 `app.asset-write` effect, made from bytes received and checked. */
export interface TogetherAssetWrite {
  /** The live file, `assets/<namespace>/<path>`. */
  file: string;
  /** The stored bytes it replaces (under `.msm/undo/`), or `null` when no file existed. */
  before: string | null;
  /** The stored bytes it writes (under `.msm/undo/`). */
  after: string;
}

/** A receive of one file's bytes (`together:bytesBegin`). */
export interface TogetherBytesBegin {
  sessionId: string;
  /** The project-relative file, under `assets/`. */
  path: string;
  /** Its size in bytes. */
  size: number;
  /** The SHA-256 of its bytes, 64 lower-case hex characters. */
  sha256: string;
  /**
   * `place`: into a guest's working folder at `path` (joining, before the folder is opened).
   * `stage`: into the open mod's `.msm/undo/`, answering the ADR 0045 effect that writes it (a
   * change from someone else, on the host or on a guest whose working folder is open).
   */
  mode: 'place' | 'stage';
}

/** What `together:bytesEnd` answers: the placed file, or the effect that writes it. */
export type TogetherBytesEnd = TogetherAnswer<{ path: string } | { effect: TogetherAssetWrite }>;

/**
 * Main's half of working together. The preload always provides it; optional on the platform so
 * that test doubles written before it may omit it.
 */
export interface TogetherPlatform {
  /** Settings > **Working together**. */
  settings(): Promise<TogetherSettingsView>;
  /** Changes the settings; refuses a relay without a user name. */
  setSettings(
    patch: TogetherSettingsPatch,
  ): Promise<TogetherAnswer<{ settings: TogetherSettingsView }>>;
  /** Keeps the relay's password encrypted; the answer says only that one is saved. */
  setRelayPassword(request: {
    password: string;
  }): Promise<TogetherAnswer<{ settings: TogetherSettingsView }>>;
  /** Forgets the relay's password. */
  clearRelayPassword(): Promise<TogetherSettingsView>;
  /** Starts a session of working together; main remembers its id until it ends. */
  begin(request: { role: TogetherRole }): Promise<{ sessionId: string }>;
  /**
   * The ICE configuration for one link of a session: the only answer that carries the relay's
   * password, which the window puts only into `new RTCPeerConnection(…)`.
   */
  link(request: { sessionId: string }): Promise<TogetherAnswer<{ config: TogetherLinkConfig }>>;
  /** Ends a session; a guest's working folder is deleted (closed first when it is open). */
  end(request: { sessionId: string }): Promise<void>;
  /** Makes a guest's working folder, empty. */
  folderCreate(request: { sessionId: string }): Promise<TogetherAnswer>;
  /** Writes one of the mod's files (`msm.project.json` or under `content/`) into it. */
  folderWrite(request: {
    sessionId: string;
    path: string;
    data: Uint8Array;
  }): Promise<TogetherAnswer>;
  /** Opens the working folder as a guest's mod: never in Recent, no history. */
  folderOpen(request: { sessionId: string }): Promise<RootResult>;
  /** Starts receiving one file's bytes. */
  bytesBegin(request: TogetherBytesBegin): Promise<TogetherAnswer<{ handle: string }>>;
  /** Adds the next chunk of a receive's bytes. */
  bytesChunk(request: { handle: string; data: Uint8Array }): Promise<TogetherAnswer>;
  /** Checks the bytes' size and SHA-256 and puts the file in place, or refuses and keeps nothing. */
  bytesEnd(request: { handle: string }): Promise<TogetherBytesEnd>;
  /** Drops a receive. */
  bytesAbort(request: { handle: string }): Promise<void>;
  /**
   * **Keep a copy…**: asks for an empty folder and copies the working folder's mod files into
   * it; answers the folder chosen.
   */
  keepCopy(request: { sessionId: string }): Promise<TogetherAnswer<{ root: string }>>;
}
