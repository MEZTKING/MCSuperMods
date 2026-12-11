/**
 * Project history's window-facing types (ADR 0153 D2, D8, D9, D11; B1276): what the
 * `history:*` channels take and answer. Main keeps the store in the open mod's
 * `.msm/history/`, hashes and copies the mod's pictures and sounds itself, and reads a Git
 * repository without writing to it; the window sends the mod's own files as it holds them in
 * memory, never a folder path.
 *
 * @packageDocumentation
 */

import type { HistoryPoint, HistoryPointKind, PointCounts } from '@msm/core';

/** The longest label or reason a point carries. */
export const HISTORY_LABEL_MAX = 1000;

/** The longest name a user gives a point. */
export const HISTORY_NAME_MAX = 200;

/** The most files one point holds (a mod of 2,000 files is the measured case). */
export const HISTORY_MAX_FILES = 100_000;

/** The most bytes of `msm.project.json` and `content/` one `record` carries. */
export const HISTORY_RECORD_MAX_BYTES = 256 * 1024 * 1024;

/** The most bytes one `read` or `gitRead` answers; ask for fewer paths past it. */
export const HISTORY_READ_MAX_BYTES = 256 * 1024 * 1024;

/** The most kind-folders a request names (`kindFolders`). */
export const HISTORY_KIND_FOLDERS_MAX = 4096;

/** The most commits `gitLog` answers (ADR 0153 D8: the newest 500). */
export const HISTORY_GIT_LOG_MAX = 500;

/** The most points `prune` may be told to keep (`held`). */
export const HISTORY_HELD_MAX = 1000;

/** The kinds of point the window may ask main to make (a `git` point is never stored). */
export type HistoryRecordKind = Exclude<HistoryPointKind, 'git'>;

/** One file the window sends: `msm.project.json` or a file under `content/`. */
export interface HistoryContentFile {
  /** Project-relative, `/`-separated. */
  path: string;
  bytes: Uint8Array;
}

/** A file of a point read back, its bytes checked against the point's SHA-256. */
export interface HistoryFileBytes {
  path: string;
  bytes: Uint8Array;
}

/** A point as the timeline lists it: the manifest without its files. */
export interface HistoryPointView {
  id: string;
  sequence: number;
  /** ISO 8601. */
  createdAt: string;
  kind: HistoryPointKind;
  label: string;
  name?: string;
  reason?: string;
  /** The mod's name, targets (primary first) and namespaces at the point. */
  project: { name: string; targets: string[]; namespaces: string[] };
  counts: PointCounts;
  /** How many files the point holds. */
  files: number;
  /** Their size in all, uncompressed. */
  bytes: number;
}

/** A manifest that could not be read; it is skipped, never deleted by history. */
export interface HistoryDamagedPoint {
  /** The manifest's file name under `points/`. */
  file: string;
  /** One sentence. */
  reason: string;
}

/** Why a history call failed. */
export type HistoryFailureCode =
  /** No mod is open. */
  | 'no-project'
  /** History is off for this mod (`settings['msm.history']`). */
  | 'off'
  /** The mod's folder cannot be written to (ADR 0153 D11). */
  | 'read-only'
  /** Another MCSuperMods window keeps this mod's history. */
  | 'locked'
  /** No such point. */
  | 'not-found'
  /** A stored file does not match the point (ADR 0153 D6): nothing was changed. */
  | 'damaged'
  /** More bytes than one answer carries. */
  | 'too-large'
  /** The request named a file a point never holds. */
  | 'bad-request'
  /** The mod's folder is not in a Git repository. */
  | 'no-repository'
  /** The Git repository, or part of it, cannot be read (the reader's sentence). */
  | 'git-unreadable'
  /** Anything else, in one sentence. */
  | 'failed';

/** A failed call: one sentence for the user, no paths or ids. */
export interface HistoryFailure {
  ok: false;
  code: HistoryFailureCode;
  message: string;
}

/** `history:record`: make a point now (ADR 0153 D3, D4). */
export interface HistoryRecordRequest {
  kind: HistoryRecordKind;
  /** What changed, in words, or "Before <action>". */
  label: string;
  /** The user's name for the point (named points). */
  name?: string;
  /** Why it was made, for example the undo label of the action a `before` point came before. */
  reason?: string;
  /**
   * `msm.project.json` and every file under `content/` as the window holds them in memory
   * (core's own writer: `projectFilesOf`). Left out, main reads them from disk (a point
   * "Changed outside MCSuperMods"). The pictures and sounds under `assets/` are always read
   * from disk by main.
   */
  contentFiles?: HistoryContentFile[];
  /** Kind-folder to kind id (`registry.all()`), for the point's counts. */
  kindFolders?: Record<string, string>;
}

/** `history:record`'s answer. */
export type HistoryRecordAnswer =
  | {
      ok: true;
      /** `false` when nothing differed from the newest point (a save, before or outside point). */
      made: boolean;
      /** The point made, or the newest point when none was made (`null` in an empty history). */
      point: HistoryPointView | null;
      /** Files whose contents were new to the store. */
      blobsWritten: number;
      /** Their stored (compressed) size. */
      bytesWritten: number;
      /** How long it took, in milliseconds. */
      ms: number;
    }
  | HistoryFailure;

/** `history:list`'s answer: the timeline, newest first. */
export type HistoryListAnswer =
  | {
      ok: true;
      /** `false` while the mod's setting turns history off. */
      enabled: boolean;
      /** `false` when the mod's folder cannot be written to, or another window keeps it. */
      writable: boolean;
      /** Why it cannot be written, in one sentence, when `writable` is false. */
      notice: string | null;
      points: HistoryPointView[];
      damaged: HistoryDamagedPoint[];
    }
  | HistoryFailure;

/** `history:read`: a point's manifest and, when asked, its files. */
export interface HistoryReadRequest {
  id: string;
  /** The files wanted; left out, every file; empty, the manifest only. */
  paths?: string[];
}

/** `history:read`'s and `history:gitRead`'s answer. */
export type HistoryReadAnswer =
  | {
      ok: true;
      point: HistoryPoint;
      files: HistoryFileBytes[];
      /** `gitRead` only: files Git LFS keeps outside the repository, left out of the point. */
      lfs?: string[];
    }
  | HistoryFailure;

/** `history:name`: name, rename or (with `null`) unname a point. */
export interface HistoryNameRequest {
  id: string;
  name: string | null;
}

/** `history:name`'s answer. */
export type HistoryNameAnswer = { ok: true; point: HistoryPointView } | HistoryFailure;

/** `history:delete`'s answer (**Delete this point**, only on the user's press). */
export type HistoryDeleteAnswer =
  | { ok: true; blobsDeleted: number; bytesFreed: number }
  | HistoryFailure;

/** `history:size`'s answer: "History takes 84 MB for 312 points". */
export type HistorySizeAnswer =
  | { ok: true; bytes: number; points: number; blobs: number }
  | HistoryFailure;

/** `history:prune` (ADR 0153 D9). */
export interface HistoryPruneRequest {
  /** The cap in stored bytes; `null` for no cap; left out, 1 GB. */
  capBytes?: number | null;
  /** Points the timeline has open: never removed. */
  held?: string[];
  /** Say what would go, remove nothing (**Make it smaller** asks first). */
  dryRun?: boolean;
  /** Minutes east of UTC where the user's days begin. */
  utcOffsetMinutes?: number;
}

/** `history:prune`'s answer. */
export type HistoryPruneAnswer =
  | {
      ok: true;
      dryRun: boolean;
      removed: { id: string; sequence: number; reason: 'age' | 'cap' }[];
      bytesBefore: number;
      bytesAfter: number;
      blobsDeleted: number;
    }
  | HistoryFailure;

/** A commit as the timeline shows it (**From Git**, ADR 0153 D8). */
export interface HistoryGitCommitView {
  /** The commit id (shown only under More options). */
  commit: string;
  /** The message's first line. */
  subject: string;
  /** The author's name. */
  author: string;
  /** The author's time, ISO 8601 in UTC. */
  createdAt: string;
}

/** `history:gitLog`'s answer. */
export type HistoryGitLogAnswer =
  | {
      ok: true;
      /** `false` when the mod's folder is in no Git repository (then `commits` is empty). */
      repository: boolean;
      commits: HistoryGitCommitView[];
      /** Why the list ends early, in one sentence ("Git's history ends here: ..."), else `null`. */
      sentence: string | null;
    }
  | HistoryFailure;

/** `history:gitRead`: a commit's files as a point (never stored). */
export interface HistoryGitReadRequest {
  commit: string;
  /** As {@link HistoryReadRequest.paths}. */
  paths?: string[];
  /** As {@link HistoryRecordRequest.kindFolders}. */
  kindFolders?: Record<string, string>;
}

/** `history:setEnabled`: the mod's `settings['msm.history']` as the window read it. */
export type HistorySetEnabledAnswer = { ok: true; enabled: boolean } | HistoryFailure;

/** What changed in the history, pushed on `msm:v1:history:changed`. */
export interface HistoryChanged {
  reason: 'recorded' | 'named' | 'deleted' | 'pruned' | 'enabled';
  /** The point concerned, when one is. */
  id?: string;
}

/** Project history's main-process services (ADR 0153 D10). */
export interface HistoryPlatform {
  record(request: HistoryRecordRequest): Promise<HistoryRecordAnswer>;
  list(): Promise<HistoryListAnswer>;
  read(request: HistoryReadRequest): Promise<HistoryReadAnswer>;
  name(request: HistoryNameRequest): Promise<HistoryNameAnswer>;
  delete(request: { id: string }): Promise<HistoryDeleteAnswer>;
  size(): Promise<HistorySizeAnswer>;
  prune(request: HistoryPruneRequest): Promise<HistoryPruneAnswer>;
  gitLog(request: { limit?: number }): Promise<HistoryGitLogAnswer>;
  gitRead(request: HistoryGitReadRequest): Promise<HistoryReadAnswer>;
  setEnabled(request: { enabled: boolean }): Promise<HistorySetEnabledAnswer>;
  /** History changed (a point made, named, deleted or pruned); returns a function that stops. */
  onChanged(listener: (change: HistoryChanged) => void): () => void;
}

/** The sentences of the failures main answers itself (the Git reader brings its own). */
export const HISTORY_SENTENCES: Readonly<Record<Exclude<HistoryFailureCode, 'failed'>, string>> =
  Object.freeze({
    'no-project': 'Open a mod first.',
    off: 'History is turned off for this mod.',
    'read-only': "This mod's folder cannot be written to, so history cannot make points for it.",
    locked: "Another MCSuperMods window is keeping this mod's history, so points are made there.",
    'not-found': 'That point is no longer in the history.',
    damaged: 'A file in that point is damaged, so nothing was changed.',
    'too-large': 'That is too much to read at once; open fewer things.',
    'bad-request': 'That file is not part of a point.',
    'no-repository': "This mod's folder is not in a Git repository.",
    'git-unreadable': 'Part of this Git repository cannot be read.',
  });
