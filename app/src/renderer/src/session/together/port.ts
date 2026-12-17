/**
 * What the runners of working together (ADR 0162, B1479; presence, B1480) need of the open mod's
 * session (brief B1477): its local changes out as addressed operations, other people's changes in
 * with no undo step, the mod's own files, saving, and what each person may change. The session
 * makes one with `ProjectSession.shareTogether` and its bridge (`bridge.ts`) implements it; the
 * runners never reach the command stack, the file system or the session's other members.
 *
 * Types only: nothing here is in any chunk.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { AddressedOperation, AssetWrite, FileEntry, PersonId } from '@msm/core/together';

/** Who this copy is: the person whose computer has the mod, or a friend who joined (D1). */
export type TogetherRole = 'host' | 'guest';

/** How the session starts working together, from the runner that starts it. */
export interface TogetherOptions {
  /** Host or guest. */
  role: TogetherRole;
  /** This person's id: `host` on the host, the id the host gave a guest. */
  you: PersonId;
  /** This person's shown name, for the history's labels (D6). */
  name: string;
  /** The host's shown name, for a guest's words ("Saved on Ann's computer at 14:02"). */
  hostName?: string;
  /** A guest: whether it may change things (**Can change things**, the default) or only look. */
  canChange?: boolean;
  /**
   * A guest: the name of the plugin it lacks for a kind, or `undefined` when it has it. Things of
   * a kind with a name are read-only ("Get the Ruby Tools plugin to change this.", D7).
   */
  missingPlugin?: (kind: string) => string | undefined;
  /** The host: how long after a change the mod saves itself while someone is joined (D-m; 60 s). */
  autosaveMs?: number;
}

/** A change made on this copy, addressed by id, for the runner to send (D-c, D-n). */
export interface LocalChange {
  /** The undo label, in words. */
  label: string;
  /** The addressed operations, from the states before and after; empty for bytes only. */
  ops: AddressedOperation[];
  /** Files whose bytes were written; their bytes are {@link TogetherSessionPort.bytes}. */
  assets: AssetWrite[];
  /**
   * Made by a big change (D-l: an action that makes a history point before it runs, or a rename
   * with its references). A guest's is sent only after the host's **Allow** (the runner holds
   * it, B1479).
   */
  big?: true;
}

/** Someone else's change, already ordered by the host (or a guest's rebase, `GuestPending`). */
export interface RemoteChange {
  /** Who made it. */
  author: PersonId;
  /** Their shown name, for the undo refusal's words and the history's labels. */
  name: string;
  /** Its label. */
  label: string;
  /** Its addressed operations. */
  ops: readonly AddressedOperation[];
}

/** A file's new bytes for a remote change: by SHA-256, or none when the file goes. */
export interface IncomingBytes {
  /** The project-relative path, `assets/<ns>/<path>`. */
  path: string;
  /** The SHA-256 of the bytes to write; absent to remove the file. */
  sha256?: string;
}

/** Remote bytes made ready by {@link TogetherSessionPort.stageBytes}, for one remote change. */
export interface StagedBytes {
  /** The files, as staged. */
  readonly writes: readonly IncomingBytes[];
  /** Opaque to the runner. */
  readonly effects: readonly unknown[];
}

/** The mod's own files as a save would write them now (ADR 0153's `inPoint`, D4). */
export interface ModFiles {
  /** The state they were made from. */
  state: Project;
  /** Every file, sorted by path, with its SHA-256 and size (`fileList`). */
  files: FileEntry[];
}

/** The session as the runners see it while working together. */
export interface TogetherSessionPort {
  /** Host or guest. */
  readonly role: TogetherRole;
  /** The mod as this copy holds it now. */
  state(): Project;
  /** Local changes (edits, undo and redo, bytes written), in the order they were made. */
  onChange(listener: (change: LocalChange) => void): () => void;
  /** A big change starts on this copy (its label) or ends (`null`); the host's order waits (D-l). */
  onBig(listener: (label: string | null) => void): () => void;
  /** Words for the person: a refusal of undo, of a change they may not make, a guest's save. */
  onWords(listener: (words: string) => void): () => void;
  /**
   * Writes the bytes of a remote change where the session keeps undoable writes (ADR 0045), each
   * read by `read` and checked against its SHA-256 and the limits; nothing reaches the mod's
   * files until {@link applyRemote}.
   *
   * @throws Error When a path is not an asset of the mod, or bytes do not match or are too big.
   */
  stageBytes(
    writes: readonly IncomingBytes[],
    read: (sha256: string) => Promise<Uint8Array>,
  ): Promise<StagedBytes>;
  /**
   * Applies someone else's change with no undo step (`CommandStack.applyRemote`): its operations
   * re-addressed to this copy, its staged bytes written. This person's undo steps it meets are
   * marked and refuse with "Ann has changed this since; undo would lose their change".
   *
   * @throws `AddressedFitError` When the change does not fit this copy; nothing changes then.
   */
  applyRemote(change: RemoteChange, staged?: StagedBytes): void;
  /** The mod's own files now, their bytes kept for {@link bytes}. */
  files(): Promise<ModFiles>;
  /** Bytes this copy holds by SHA-256: the files listed and every write seen since. */
  bytes(sha256: string): Uint8Array | undefined;
  /** The host: how many guests are joined; while any are, the mod saves itself (D-m). */
  setJoined(count: number): void;
  /** A guest: what Save does (asks the host; resolves with when it saved, ms since 1970). */
  setSaveRequest(handler: (() => Promise<number>) | null): void;
  /** A guest: **Can change things** or **Can only look**. */
  setCanChange(can: boolean): void;
  /** The words undo (or, with `true`, redo) would refuse with now, or `null`. */
  undoRefusal(redo?: boolean): string | null;
  /** Stops working together; the mod stays open as it is. */
  close(): void;
}
