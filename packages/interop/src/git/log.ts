/**
 * The log (ADR 0153 D8): a first-parent walk from HEAD (or a given commit), keeping the commits
 * whose tree differs from their first parent's at any of the given paths, newest first, at most
 * `limit`. A path is compared by the id of its entry, so an unchanged folder costs one lookup
 * and no file is read. The walk ends at the first commit, at the limit, at a shallow copy's end
 * or at a missing object; the last two carry the sentence "Git's history ends here".
 *
 * @packageDocumentation
 */

import type { GitCommit } from './commit';
import { GIT_REFUSAL_SENTENCES, isGitReadError } from './errors';
import type { GitRepository } from './repository';

/** Options of {@link readGitLog}. */
export interface GitLogOptions {
  /**
   * Project-relative paths (a file or a folder, `content`, `msm.project.json`); left out or
   * empty: the whole project folder.
   */
  paths?: readonly string[];
  /** The most commits answered (500 when left out). */
  limit?: number;
  /** Where the walk starts: `HEAD` (when left out), a ref, a branch or a commit id. */
  from?: string;
  /** The most commits looked at, kept or not (100,000 when left out). */
  maxScanned?: number;
}

/** Why the walk stopped. */
export type GitLogEnd =
  /** HEAD names no commit yet. */
  | 'empty'
  /** The first commit was reached. */
  | 'start'
  /** `limit` commits were found. */
  | 'limit'
  /** `maxScanned` commits were looked at. */
  | 'scanned'
  /** A shallow copy's end: the parents are not in this copy. */
  | 'shallow'
  /** A parent or a tree is missing from the repository. */
  | 'missing';

/** What {@link readGitLog} answers. */
export interface GitLog {
  /** Newest first, in first-parent order. */
  commits: GitCommit[];
  end: GitLogEnd;
  /** For `shallow` and `missing`: "Git's history ends here: ...". */
  sentence?: string;
  /** Commits looked at. */
  scanned: number;
}

/** The default number of commits answered (ADR 0153 D8: the newest 500). */
export const GIT_LOG_LIMIT = 500;

/**
 * Reads the commits that touched `paths`, newest first. A commit with no parent in this copy
 * (the first, or a shallow end) counts as touching a path it has.
 */
export async function readGitLog(
  repo: GitRepository,
  options: GitLogOptions = {},
): Promise<GitLog> {
  const limit = options.limit ?? GIT_LOG_LIMIT;
  const maxScanned = options.maxScanned ?? 100_000;
  const wanted = options.paths === undefined || options.paths.length === 0 ? [''] : options.paths;
  const segmentsList = [...new Set(wanted)].map((p) => repo.repositorySegments(p));
  const commits: GitCommit[] = [];
  let scanned = 0;

  const fingerprint = async (commit: GitCommit): Promise<string> => {
    const ids: string[] = [];
    for (const segments of segmentsList) {
      const entry = await repo.entryAt(commit.tree, segments);
      ids.push(entry === null ? '-' : `${entry.mode}:${entry.id}`);
    }
    return ids.join(',');
  };
  const emptyPrint = segmentsList.map(() => '-').join(',');
  const ended = (end: GitLogEnd): GitLog => {
    const log: GitLog = { commits, end, scanned };
    if (end === 'shallow' || end === 'missing')
      log.sentence = GIT_REFUSAL_SENTENCES['missing-object'];
    return log;
  };

  const startId = await repo.resolveCommit(options.from ?? 'HEAD');
  if (startId === null) return ended('empty');
  if (limit <= 0) return ended('limit');
  let current = await repo.readCommit(startId);
  let print = await fingerprint(current);
  for (;;) {
    scanned++;
    const parentId = current.parents[0];
    const isShallow = repo.shallow.has(current.id);
    if (parentId === undefined || isShallow) {
      if (print !== emptyPrint) commits.push(current);
      return ended(isShallow && parentId !== undefined ? 'shallow' : 'start');
    }
    let parent: GitCommit;
    let parentPrint: string;
    try {
      parent = await repo.readCommit(parentId);
      parentPrint = await fingerprint(parent);
    } catch (error) {
      if (!isGitReadError(error, 'missing-object')) throw error;
      if (print !== emptyPrint) commits.push(current);
      return ended('missing');
    }
    if (parentPrint !== print) {
      commits.push(current);
      if (commits.length >= limit) return ended('limit');
    }
    if (scanned >= maxScanned) return ended('scanned');
    current = parent;
    print = parentPrint;
  }
}
