/**
 * The messages between main and the bring-in process (ADR 0151 D2, B1240): one job at a time,
 * each with a number, and every answer names its job. Plain data only: what crosses is
 * structured-cloned. The process keeps the packs it opened by handle; main keeps nothing of a
 * pack but its handle, its file's path and name.
 *
 * @packageDocumentation
 */

import type { PackKind } from '@msm/interop';
import type {
  BringInOpened,
  BringInPlanCopy,
  BringInPlanFile,
  BringInReadAnswer,
  BringInReadFile,
  BringInWriteAnswer,
} from '../../shared/bring-in';
import type { ChangedJarJobInput, ChangedJarJobResult } from './changed-jar';

/** A job the process does. */
export type BringInJobRequest =
  | { type: 'ping' }
  | {
      /** Opens a zip, a jar or a folder and reads what it is. */
      type: 'open';
      /** The file or folder, an absolute path main resolved. */
      path: string;
      /** The name shown for it (a download's own file name). */
      name: string;
      /** A Modrinth modpack is opened with its index read, anything else refused (B1343). */
      modpack?: boolean;
    }
  | { type: 'read'; handle: string; files: BringInReadFile[] }
  | { type: 'close'; handle: string }
  | {
      /**
       * Copies a modpack's kept files into its new folder (ADR 0151 R3, B1343), archives as
       * stored and never opened.
       */
      type: 'modpackKept';
      handle: string;
      /** The new modpack's folder, an absolute path main checked was empty. */
      target: string;
      files: ModpackKeptCopy[];
    }
  | {
      /** Writes a new mod's folder from a plan, copying files from the pack. */
      type: 'write';
      handle: string;
      /** The new mod's folder, an absolute path; it must not exist or be empty. */
      target: string;
      files: BringInPlanFile[];
      copies: BringInPlanCopy[];
      /** The original file to copy into `original/<name>`, or `null`. */
      original: { path: string; name: string } | null;
    };

/** One kept file of a modpack to copy: its path in the pack, and its place in the modpack folder. */
export interface ModpackKeptCopy {
  /** Its full path inside the opened pack (`MrpackOverrideFile.entry`). */
  entry: string;
  /** `kept/<side>/<path>`. */
  to: string;
}

/** One kept file written, for `msm.modpack.json`. */
export interface ModpackKeptWritten {
  to: string;
  sha512: string;
  size: number;
}

/**
 * The changed copy of a mod's jar (ADR 0151 R2; B1258), served by `serve.ts` beside the jobs of
 * `jobs.ts`: the base read from `path`, checked by its SHA-512, written with the changes.
 */
export type ChangedJarJobRequest = { type: 'changedJar' } & ChangedJarJobInput;

/** Every job the process serves. */
export type BringInProcessRequest = BringInJobRequest | ChangedJarJobRequest;

/**
 * What the open job answers: the opened pack, or a refusal in one sentence (a modpack's with its
 * path, B1353).
 */
export type BringInOpenResult =
  | { ok: true; opened: BringInOpened }
  | { ok: false; reason: string; kind: PackKind | null; path?: string };

/** What each job answers. */
export interface BringInJobResults {
  ping: { pid: number; heapLimitMb: number | null };
  open: BringInOpenResult;
  read: BringInReadAnswer[];
  close: null;
  write: BringInWriteAnswer;
  modpackKept: ModpackKeptWritten[];
  changedJar: ChangedJarJobResult;
}

/** A job's answer type. */
export type BringInJobResult<T extends BringInProcessRequest['type']> = BringInJobResults[T];

/** How far a job is, in bytes. */
export interface BringInJobProgress {
  step: 'reading' | 'copying';
  done: number;
  total: number;
}

/** Main to the process. */
export type ToBringIn = { kind: 'job'; job: number; request: BringInProcessRequest };

/** The process to main. */
export type FromBringIn =
  | { kind: 'progress'; job: number; progress: BringInJobProgress }
  | { kind: 'done'; job: number; result: unknown }
  | { kind: 'failed'; job: number; message: string };
