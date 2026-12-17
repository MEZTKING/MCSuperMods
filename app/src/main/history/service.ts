/**
 * Project history's service (ADR 0153 D10, D11; B1276): the `history:*` channels' answers over
 * the open mod's {@link HistoryStore} and its read-only Git history. It follows the open mod
 * (a store a mod, the lock released when the window lets the mod go), answers every failure in
 * one sentence without a folder path, turns itself off for a folder that cannot be written,
 * and tells the window when the history changed. Loaded on first use by
 * `platform/project-history.ts`, so its code (with core's history and `@msm/interop`'s Git
 * reader) is a lazy, minified main chunk.
 *
 * @packageDocumentation
 */

import { hostname } from 'node:os';
import { isGitReadError } from '@msm/interop';
import {
  HISTORY_GIT_LOG_MAX,
  HISTORY_READ_MAX_BYTES,
  HISTORY_SENTENCES,
  type HistoryChanged,
  type HistoryFailure,
  type HistoryFailureCode,
  type HistoryPlatform,
} from '../../shared/history';
import { isReadOnlyError } from './files';
import { GitPoints, GitPointsError } from './git-points';
import type { IsProcessAlive, LockOwner } from './lock';
import { HistoryStore, HistoryStoreError } from './store';

/** What the service needs. */
export interface HistoryServiceDeps {
  /** The open mod's folder, or `null` (main's project service). */
  currentRoot(): Promise<string | null>;
  /**
   * Whether the open mod is a guest's working folder while working together (ADR 0162 D1 as
   * found, TQ9; B1475): history starts nothing there (no lock, no `.msm/history/`), since the
   * host keeps the mod's history.
   */
  guestRoot?(root: string): boolean;
  /** Who keeps the lock; this process by default. */
  owner?: LockOwner;
  /** Whether a process runs (tests). */
  alive?: IsProcessAlive;
  /** The time now (tests). */
  now?: () => number;
  /** Where a failure's cause is written for a developer (never shown to the user). */
  log?: (message: string, error: unknown) => void;
}

/** The service: the platform's calls, and letting the open mod go when the app quits. */
export interface HistoryService extends HistoryPlatform {
  dispose(): Promise<void>;
}

/** This process as a lock owner. */
export function thisProcess(): LockOwner {
  return {
    pid: process.pid,
    startedAt: Math.round(Date.now() - process.uptime() * 1000),
    host: hostname(),
  };
}

/** Why history answers nothing for a guest's working folder (B1475). */
export const GUEST_HISTORY_SENTENCE =
  'History is kept on the computer of the person who shares this mod.';

function failure(code: HistoryFailureCode, message?: string): HistoryFailure {
  return {
    ok: false,
    code,
    message:
      message ?? (code === 'failed' ? 'History could not finish that.' : HISTORY_SENTENCES[code]),
  };
}

/** One open mod's history and what the window told about it. */
interface Open {
  root: string;
  store: HistoryStore;
  git: GitPoints;
  enabled: boolean;
  /** Why the history cannot be written, once found. */
  readOnly: boolean;
}

/** Creates the service. */
export function createHistoryService(deps: HistoryServiceDeps): HistoryService {
  const owner = deps.owner ?? thisProcess();
  const listeners = new Set<(change: HistoryChanged) => void>();
  let open: Open | null = null;
  const log =
    deps.log ??
    ((message: string, error: unknown) => {
      console.warn(`[history] ${message}`, error);
    });

  const changed = (change: HistoryChanged): void => {
    for (const listener of listeners) {
      try {
        listener(change);
      } catch {
        // One listener's failure never stops the others.
      }
    }
  };

  /**
   * The open mod's history, made when the mod changed since the last call; `'guest'` for a
   * guest's working folder, for which nothing is made.
   */
  const current = async (): Promise<Open | null | 'guest'> => {
    const root = await deps.currentRoot();
    const guest = root !== null && deps.guestRoot?.(root) === true;
    if (open !== null && open.root === root && !guest) return open;
    if (open !== null) {
      const old = open;
      open = null;
      await old.store.dispose();
      await old.git.close();
    }
    if (root === null) return null;
    if (guest) return 'guest';
    open = {
      root,
      store: new HistoryStore(root, {
        owner,
        ...(deps.alive === undefined ? {} : { alive: deps.alive }),
        ...(deps.now === undefined ? {} : { now: deps.now }),
      }),
      git: new GitPoints(root),
      enabled: true,
      readOnly: false,
    };
    return open;
  };

  /** Maps a thrown error to an answer; a folder that cannot be written turns history off. */
  const answer = (state: Open | null, what: string, error: unknown): HistoryFailure => {
    if (error instanceof HistoryStoreError) {
      switch (error.code) {
        case 'locked':
          return failure('locked');
        case 'not-found':
          return failure('not-found');
        case 'too-large':
          return failure('too-large');
        case 'bad-request':
          return failure('bad-request');
        case 'damaged':
          return failure(
            'damaged',
            error.path === undefined
              ? HISTORY_SENTENCES.damaged
              : `The file ${error.path} in that point is damaged, so nothing was changed.`,
          );
        case 'unsafe':
          return failure(
            'failed',
            "This mod's history folder leads outside the mod, so history does not use it.",
          );
      }
    }
    if (error instanceof GitPointsError) return failure(error.code, error.message);
    if (isGitReadError(error)) return failure('git-unreadable', error.message);
    if (isReadOnlyError(error)) {
      if (state !== null) state.readOnly = true;
      return failure('read-only');
    }
    log(`${what} failed`, error);
    return failure('failed');
  };

  /** Runs a call on the open mod's history. */
  const run = async <T>(
    what: string,
    body: (state: Open) => Promise<T>,
    options: { write?: boolean } = {},
  ): Promise<T | HistoryFailure> => {
    let state: Open | null = null;
    try {
      const found = await current();
      if (found === 'guest') return failure('off', GUEST_HISTORY_SENTENCE);
      state = found;
      if (state === null) return failure('no-project');
      if (options.write === true && state.readOnly) return failure('read-only');
      return await body(state);
    } catch (error) {
      return answer(state, what, error);
    }
  };

  return {
    record: async (request) => {
      const started = performance.now();
      return run(
        'Making a point',
        async (state) => {
          if (!state.enabled) return failure('off');
          const result = await state.store.record({
            kind: request.kind,
            label: request.label,
            ...(request.name === undefined ? {} : { name: request.name }),
            ...(request.reason === undefined ? {} : { reason: request.reason }),
            ...(request.contentFiles === undefined ? {} : { contentFiles: request.contentFiles }),
            ...(request.kindFolders === undefined ? {} : { kindFolders: request.kindFolders }),
          });
          if (result.made && result.point !== null) {
            changed({ reason: 'recorded', id: result.point.id });
          }
          return {
            ok: true as const,
            ...result,
            ms: Math.round(performance.now() - started),
          };
        },
        { write: true },
      );
    },
    list: () =>
      run('Listing the history', async (state) => {
        const { views, damaged } = await state.store.list();
        let notice: string | null = null;
        if (state.readOnly) notice = HISTORY_SENTENCES['read-only'];
        else {
          try {
            await state.store.writable();
          } catch (error) {
            const why = answer(state, 'Taking the history', error);
            notice = why.message;
          }
        }
        return {
          ok: true as const,
          enabled: state.enabled,
          writable: notice === null,
          notice,
          points: views.reverse(),
          damaged,
        };
      }),
    read: (request) =>
      run('Reading a point', async (state) => {
        const { point, files } = await state.store.read(request.id, request.paths);
        return { ok: true as const, point, files };
      }),
    name: (request) =>
      run(
        'Naming a point',
        async (state) => {
          const point = await state.store.name(request.id, request.name);
          changed({ reason: 'named', id: point.id });
          return { ok: true as const, point };
        },
        { write: true },
      ),
    delete: (request) =>
      run(
        'Deleting a point',
        async (state) => {
          const result = await state.store.delete(request.id);
          changed({ reason: 'deleted', id: request.id });
          return { ok: true as const, ...result };
        },
        { write: true },
      ),
    size: () =>
      run('Measuring the history', async (state) => ({
        ok: true as const,
        ...(await state.store.size()),
      })),
    prune: (request) =>
      run(
        'Making the history smaller',
        async (state) => {
          const { choice, blobsDeleted } = await state.store.prune({
            ...(request.capBytes === undefined ? {} : { capBytes: request.capBytes }),
            ...(request.held === undefined ? {} : { held: request.held }),
            ...(request.utcOffsetMinutes === undefined
              ? {}
              : { utcOffsetMinutes: request.utcOffsetMinutes }),
            ...(request.dryRun === undefined ? {} : { dryRun: request.dryRun }),
          });
          const dryRun = request.dryRun === true;
          if (!dryRun && choice.remove.length > 0) changed({ reason: 'pruned' });
          return {
            ok: true as const,
            dryRun,
            removed: choice.remove.map((point) => ({ ...point })),
            bytesBefore: choice.bytesBefore,
            bytesAfter: choice.bytesAfter,
            blobsDeleted,
          };
        },
        { write: request.dryRun !== true },
      ),
    gitLog: (request) =>
      run('Reading Git', async (state) => {
        const limit = Math.min(request.limit ?? HISTORY_GIT_LOG_MAX, HISTORY_GIT_LOG_MAX);
        return { ok: true as const, ...(await state.git.log(limit)) };
      }),
    gitRead: (request) =>
      run('Reading a commit', async (state) => {
        const { point, files, lfs } = await state.git.read(request.commit, {
          ...(request.paths === undefined ? {} : { paths: request.paths }),
          ...(request.kindFolders === undefined ? {} : { kindFolders: request.kindFolders }),
          maxBytes: HISTORY_READ_MAX_BYTES,
        });
        return { ok: true as const, point, files, lfs };
      }),
    setEnabled: (request) =>
      run('Turning history on or off', async (state) => {
        const before = state.enabled;
        state.enabled = request.enabled;
        if (before !== request.enabled) changed({ reason: 'enabled' });
        return { ok: true as const, enabled: state.enabled };
      }),
    onChanged(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async dispose() {
      const old = open;
      open = null;
      if (old === null) return;
      await old.store.dispose();
      await old.git.close();
    },
  };
}
