/**
 * Git in the timeline (ADR 0153 D8; B1281): the commits of the Git repository the mod's folder
 * is in, read by main's own reader (`history:gitLog`, `history:gitRead`), shown as **From Git**
 * rows interleaved with MCSuperMods' points by time. A commit is a point of kind `git` whose id
 * is `git-<commit>`; {@link withGitReads} answers `read` for those ids through `gitRead`, so
 * what changed, Compare and Go back read a commit exactly as they read a point. Nothing here
 * writes to the repository.
 *
 * @packageDocumentation
 */

import { diffPoints, type ElementKindRegistry, type HistoryDiff } from '@msm/core';
import { useEffect, useState } from 'react';
import {
  HISTORY_GIT_LOG_MAX,
  type HistoryGitCommitView,
  type HistoryPlatform,
  type HistoryPointView,
  type HistoryReadAnswer,
  type HistoryReadRequest,
} from '../../../../../shared/history';

/** The start of a commit's point id. */
export const GIT_POINT_PREFIX = 'git-';

/** The point id of a commit. */
export function gitPointId(commit: string): string {
  return `${GIT_POINT_PREFIX}${commit}`;
}

/** The commit of a `git-<commit>` point id, or `null` for one of MCSuperMods' own points. */
export function commitOfPointId(id: string): string | null {
  return id.startsWith(GIT_POINT_PREFIX) && id.length > GIT_POINT_PREFIX.length
    ? id.slice(GIT_POINT_PREFIX.length)
    : null;
}

/**
 * A commit as a timeline row: a point of kind `git` with the message's first line as its label.
 * What the mod held at the commit is read when the row opens, so the counts are left at nought.
 */
export function gitPointView(commit: HistoryGitCommitView): HistoryPointView {
  return {
    id: gitPointId(commit.commit),
    sequence: 0,
    createdAt: commit.createdAt,
    kind: 'git',
    label: commit.subject,
    project: { name: '', targets: [], namespaces: [] },
    counts: { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
    files: 0,
    bytes: 0,
  };
}

/** Folder to kind id, for a commit's counts (as a point's are made). */
export function kindFoldersOf(registry: ElementKindRegistry): Record<string, string> {
  const folders: Record<string, string> = {};
  for (const kind of registry.all()) folders[kind.folder] ??= kind.id;
  return folders;
}

/**
 * `history` whose `read` of a `git-<commit>` id reads the commit through `gitRead`; every other
 * call goes to `history` itself.
 */
export function withGitReads(
  history: HistoryPlatform,
  registry: ElementKindRegistry,
): HistoryPlatform {
  const read = (request: HistoryReadRequest): Promise<HistoryReadAnswer> => {
    const commit = commitOfPointId(request.id);
    if (commit === null || typeof history.gitRead !== 'function') return history.read(request);
    return history.gitRead({
      commit,
      ...(request.paths === undefined ? {} : { paths: request.paths }),
      kindFolders: kindFoldersOf(registry),
    });
  };
  // A copy, never the bridge's own object: the preload's `window.msm.history` is frozen, and an
  // object made over it cannot take its own `read` (B1283 found the timeline left blank).
  return { ...history, read };
}

/** The Git half of the timeline as last read. */
export type GitLogState =
  | { readonly status: 'none' }
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly message: string }
  | {
      readonly status: 'ready';
      /** `false` when the mod's folder is in no Git repository. */
      readonly repository: boolean;
      /** Newest first. */
      readonly commits: readonly HistoryGitCommitView[];
      /** Why the list ends early, in one sentence, else `null`. */
      readonly sentence: string | null;
    };

/**
 * Reads the commits that touched the mod's files when the timeline opens and each time
 * `show` turns on; while `show` is off the last answer is kept and nothing is read.
 */
export function useGitLog(history: HistoryPlatform, show: boolean): GitLogState {
  const [state, setState] = useState<GitLogState>({ status: 'none' });
  useEffect(() => {
    if (!show || typeof history.gitLog !== 'function') return;
    let live = true;
    setState((now) => (now.status === 'ready' ? now : { status: 'loading' }));
    void history
      .gitLog({ limit: HISTORY_GIT_LOG_MAX })
      .then((answer) => {
        if (!live) return;
        setState(
          answer.ok
            ? {
                status: 'ready',
                repository: answer.repository,
                commits: answer.commits,
                sentence: answer.sentence,
              }
            : answer.code === 'no-repository'
              ? { status: 'ready', repository: false, commits: [], sentence: null }
              : { status: 'failed', message: answer.message },
        );
      })
      .catch(() => {
        if (live) setState({ status: 'failed', message: "Git's history could not be read." });
      });
    return () => {
      live = false;
    };
  }, [history, show]);
  return state;
}

/** A Git row of the timeline: the commit, its point and the commit before it in the log. */
export interface GitRowData {
  readonly commit: HistoryGitCommitView;
  readonly point: HistoryPointView;
  /** The next older commit that touched the mod's files, if the log holds it. */
  readonly before: HistoryGitCommitView | undefined;
}

/** The Git rows of `commits` (newest first), by point id. */
export function gitRows(commits: readonly HistoryGitCommitView[]): Map<string, GitRowData> {
  const rows = new Map<string, GitRowData>();
  commits.forEach((commit, index) => {
    const point = gitPointView(commit);
    rows.set(point.id, { commit, point, before: commits[index + 1] });
  });
  return rows;
}

/**
 * MCSuperMods' points and the Git rows in one list, newest first by time; the points keep
 * their own order, and a point and a commit made at the same moment show the point first.
 */
export function interleave(
  points: readonly HistoryPointView[],
  git: readonly HistoryPointView[],
): HistoryPointView[] {
  const out: HistoryPointView[] = [];
  let p = 0;
  let g = 0;
  while (p < points.length || g < git.length) {
    const point = points[p];
    const commit = git[g];
    if (
      commit !== undefined &&
      (point === undefined || Date.parse(commit.createdAt) > Date.parse(point.createdAt))
    ) {
      out.push(commit);
      g++;
    } else if (point !== undefined) {
      out.push(point);
      p++;
    }
  }
  return out;
}

/** What a commit changed, or why it could not be read. */
export type GitChange =
  | {
      readonly ok: true;
      readonly diff: HistoryDiff;
      /** No older commit in the log: the diff is against an empty mod. */
      readonly first: boolean;
      /** Files Git LFS keeps outside the repository at this commit. */
      readonly lfs: readonly string[];
    }
  | { readonly ok: false; readonly message: string };

/** What changed from the commit before (in the log) to `commit`, from the two manifests. */
export async function readGitChange(
  history: Pick<HistoryPlatform, 'read'>,
  registry: ElementKindRegistry,
  commit: string,
  before: string | undefined,
): Promise<GitChange> {
  const [to, from] = await Promise.all([
    history.read({ id: gitPointId(commit), paths: [] }),
    before === undefined
      ? Promise.resolve(null)
      : history.read({ id: gitPointId(before), paths: [] }),
  ]);
  if (!to.ok) return { ok: false, message: to.message };
  if (from !== null && !from.ok) return { ok: false, message: from.message };
  const older = from?.point ?? {
    files: {},
    project: { ...to.point.project, namespaces: [], plugins: [], settings: {} },
  };
  return {
    ok: true,
    diff: diffPoints(older, to.point, registry),
    first: from === null,
    lfs: to.lfs ?? [],
  };
}

/** "Git LFS keeps 2 files of this commit outside the repository, so …", or `null`. */
export function lfsWords(count: number): string | null {
  if (count <= 0) return null;
  const files = count === 1 ? '1 file' : `${count} files`;
  return `Git LFS keeps ${files} of this commit outside the repository, so ${count === 1 ? 'it is' : 'they are'} not part of it.`;
}

/** The line under the timeline when the log stops at its cap, or `null`. */
export function capWords(count: number): string | null {
  return count >= HISTORY_GIT_LOG_MAX
    ? `Only the newest ${HISTORY_GIT_LOG_MAX} commits that changed this mod are shown.`
    : null;
}

const SHOW_GIT_KEY = 'msm.history.show-git.v1';

/** Whether **Show Git's history** is on (on unless the user turned it off on this computer). */
export function readShowGit(): boolean {
  try {
    return globalThis.localStorage?.getItem(SHOW_GIT_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Remembers **Show Git's history** (ignored when storage fails). */
export function rememberShowGit(show: boolean): void {
  try {
    globalThis.localStorage?.setItem(SHOW_GIT_KEY, show ? 'on' : 'off');
  } catch {
    // Storage is unavailable: the choice lasts while the timeline is open.
  }
}
