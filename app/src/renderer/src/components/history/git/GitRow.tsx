/**
 * A **From Git** row of the timeline (ADR 0153 D8; B1281): the commit's time, the message's
 * first line and its author; opened, what the commit changed since the commit before it (in
 * names), the one-line limit of files Git LFS keeps elsewhere, the actions of `actions/` that
 * offer themselves on a commit, and under More options the commit's id. A commit cannot be
 * named or deleted: MCSuperMods never writes to the repository.
 *
 * {@link GitHistoryLine} is the timeline's **Show Git's history** switch and its one-line limits.
 *
 * Test ids: `history-point-git-<commit>` (the row's button, `data-kind="git"`),
 * `history-git-author`, `history-git-change`, `history-git-change-failed`, `history-git-lfs`,
 * `history-git-id`, `history-show-git`, `history-git-line`, `history-git-cap`.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry } from '@msm/core';
import { type KeyboardEvent, type Ref, useEffect, useState } from 'react';
import { compactButtonClass } from '../../ui/Button';
import { MoreOptions } from '../../ui/MoreOptions';
import type { HistoryAction, HistoryActionHost } from '../actions';
import { changeGroups, kindMark, timeWords } from '../history-words';
import {
  capWords,
  type GitChange,
  type GitLogState,
  type GitRowData,
  lfsWords,
  readGitChange,
} from './git-rows';

/** Props of {@link GitRow}. */
export interface GitRowProps {
  readonly row: GitRowData;
  /** Its `history` reads `git-<commit>` ids through `gitRead` (`withGitReads`). */
  readonly host: HistoryActionHost;
  readonly registry: ElementKindRegistry;
  readonly actions: readonly HistoryAction[];
  readonly expanded: boolean;
  onToggle(): void;
  readonly tabIndex: 0 | -1;
  readonly buttonRef?: Ref<HTMLButtonElement>;
  onKeyDown?(event: KeyboardEvent<HTMLButtonElement>): void;
  onFocus?(): void;
}

function Change({ change }: { change: GitChange | null }) {
  if (change === null) return <p className="text-muted text-sm">Reading what changed…</p>;
  if (!change.ok) {
    return (
      <p className="text-sm text-warning" data-testid="history-git-change-failed">
        {change.message}
      </p>
    );
  }
  const groups = changeGroups(change.diff);
  const lfs = lfsWords(change.lfs.length);
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="history-git-change">
      <p className="text-muted">
        {change.first ? 'What the mod held at this commit' : 'Since the commit before'}
      </p>
      {groups.length === 0 ? (
        <p>Nothing changed in the mod.</p>
      ) : (
        groups.map((group) => (
          <p key={group.heading}>
            <span className="font-medium">{group.heading}:</span> {group.names.join(', ')}
          </p>
        ))
      )}
      {lfs !== null && (
        <p className="text-warning" data-testid="history-git-lfs">
          {lfs}
        </p>
      )}
    </div>
  );
}

/** A commit's row of the timeline. */
export function GitRow(props: GitRowProps) {
  const { row, host, registry, expanded } = props;
  const { point, commit } = row;
  const [change, setChange] = useState<GitChange | null>(null);
  const [panel, setPanel] = useState<string | null>(null);

  const commitId = commit.commit;
  const beforeId = row.before?.commit;
  useEffect(() => {
    if (!expanded) return;
    let live = true;
    setChange(null);
    void readGitChange(host.history, registry, commitId, beforeId)
      .catch((): GitChange => ({ ok: false, message: 'History could not read this commit.' }))
      .then((next) => {
        if (live) setChange(next);
      });
    return () => {
      live = false;
    };
  }, [expanded, host.history, registry, commitId, beforeId]);

  const shown = props.actions.filter((action) => action.shows(point, host));
  const open = shown.find((action) => action.id === panel);
  const detailsId = `history-point-${point.id}-details`;

  return (
    <li className="flex flex-col rounded border border-border bg-panel">
      <button
        ref={props.buttonRef}
        type="button"
        className="flex min-h-[40px] w-full cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded px-3 py-2 text-left hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent"
        aria-expanded={expanded}
        aria-controls={expanded ? detailsId : undefined}
        tabIndex={props.tabIndex}
        data-testid={`history-point-${point.id}`}
        data-kind="git"
        onClick={props.onToggle}
        {...(props.onKeyDown === undefined ? {} : { onKeyDown: props.onKeyDown })}
        {...(props.onFocus === undefined ? {} : { onFocus: props.onFocus })}
      >
        <time dateTime={commit.createdAt} className="text-muted text-sm tabular-nums">
          {timeWords(new Date(commit.createdAt))}
        </time>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{commit.subject}</span>
          <span className="text-muted text-sm" data-testid="history-git-author">
            {commit.author}
          </span>
        </span>
        <span className="rounded border border-border px-1.5 text-xs" data-testid="history-mark">
          {kindMark('git')}
        </span>
      </button>
      {expanded && (
        <div
          id={detailsId}
          className="flex flex-col gap-2 border-border border-t px-3 py-2"
          data-testid={detailsId}
        >
          <Change change={change} />
          {shown.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {shown.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={compactButtonClass}
                  aria-expanded={panel === action.id}
                  data-testid={`history-action-${action.id}`}
                  onClick={() => setPanel(panel === action.id ? null : action.id)}
                >
                  {action.title}
                </button>
              ))}
            </div>
          )}
          {open !== undefined && (
            <div data-testid={`history-panel-${open.id}`}>
              <open.Panel point={point} host={host} onDone={() => setPanel(null)} />
            </div>
          )}
          <MoreOptions storageKey="history-git" autoOpen={false}>
            <p className="text-sm">
              The commit's id: <code data-testid="history-git-id">{commit.commit}</code>
            </p>
          </MoreOptions>
        </div>
      )}
    </li>
  );
}

/** Props of {@link GitHistoryLine}. */
export interface GitHistoryLineProps {
  readonly git: GitLogState;
  readonly show: boolean;
  onShow(show: boolean): void;
}

/**
 * **Show Git's history** (offered once a repository is found) and the Git half's one line: why
 * the log ends early, the cap, or why the repository could not be read.
 */
export function GitHistoryLine({ git, show, onShow }: GitHistoryLineProps) {
  if (git.status === 'failed') {
    return (
      <p className="text-sm text-warning" data-testid="history-git-line">
        {git.message}
      </p>
    );
  }
  if (git.status !== 'ready' || !git.repository) return null;
  const cap = show ? capWords(git.commits.length) : null;
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          data-testid="history-show-git"
          checked={show}
          onChange={(event) => onShow(event.target.checked)}
        />
        Show Git's history
      </label>
      {show && git.sentence !== null && (
        <p className="text-muted text-sm" data-testid="history-git-line">
          {git.sentence}
        </p>
      )}
      {cap !== null && (
        <p className="text-muted text-sm" data-testid="history-git-cap">
          {cap}
        </p>
      )}
    </>
  );
}
