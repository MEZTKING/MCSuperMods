/**
 * **History** (ADR 0153 D4, D5; B1278): the open mod's timeline, a lazy chunk over the editor
 * area (as What this mod does is), opened from File, the palette and the status bar's link
 * (`open.ts`). Points newest first under each day, with their marks and what changed since the
 * point before; **Only named points**; **Save a point…**; each point's actions (`actions/`),
 * **Name it** and, under More options, **Delete this point**. It follows the history: a save's
 * point adds a row without reopening (`history:changed`). When the mod's folder is in a Git
 * repository, its commits show as **From Git** rows among the points (B1281, `git/`).
 *
 * Test ids: `history-view`, `history-close`, `history-save-point`, `history-only-named`,
 * `history-off`, `history-notice`, `history-ask-compare`, `history-loading`, `history-failed`,
 * `history-empty`, `history-damaged`; `history-size` (B1282: what the history takes).
 *
 * @packageDocumentation
 */

import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { HistoryPlatform, HistoryPointView } from '../../../../shared/history';
import type { ProjectSession } from '../../session/project-session';
import { iconButtonClass, primaryButtonClass } from '../ui/Button';
import { HISTORY_ACTIONS, type HistoryAction, type HistoryActionHost } from './actions';
import { GitHistoryLine } from './git/GitRow';
import {
  gitRows,
  interleave,
  readShowGit,
  rememberShowGit,
  useGitLog,
  withGitReads,
} from './git/git-rows';
import { HistorySizeLine } from './HistorySize';
import { isNamedPoint, useTimeline } from './history-store';
import { HISTORY_TITLE } from './history-words';
import { NamePointDialog } from './NamePointDialog';
import { Timeline } from './Timeline';

const NO_POINTS: readonly HistoryPointView[] = [];

/** Props of {@link HistoryView}. */
export interface HistoryViewProps {
  readonly session: ProjectSession;
  readonly history: HistoryPlatform;
  /** The open mod's name. */
  readonly modName: string;
  /** What the view was last asked for (`open.ts`), and how many times it was asked. */
  readonly intent?: 'look' | 'name' | 'compare';
  readonly asked?: number;
  /** The actions offered (every action of `actions/` by default). */
  readonly actions?: readonly HistoryAction[];
  onClose(): void;
}

/** The timeline view. */
export default function HistoryView(props: HistoryViewProps) {
  const { session, history, onClose, intent = 'look', asked = 0 } = props;
  const timeline = useTimeline(history);
  const [onlyNamed, setOnlyNamed] = useState(false);
  const [naming, setNaming] = useState(false);

  useEffect(() => {
    if (intent === 'name' && asked > 0) setNaming(true);
  }, [intent, asked]);

  const [showGit, setShowGit] = useState(readShowGit);
  const git = useGitLog(history, showGit);

  const points = timeline.status === 'ready' ? timeline.points : NO_POINTS;
  const reads = useMemo(() => withGitReads(history, session.registry), [history, session]);
  const host = useMemo<HistoryActionHost>(
    () => ({ session, history: reads, points, close: onClose }),
    [session, reads, points, onClose],
  );
  const commits = showGit && git.status === 'ready' ? git.commits : undefined;
  const rows = useMemo(() => gitRows(commits ?? []), [commits]);
  const shown = useMemo(
    () =>
      onlyNamed
        ? points.filter(isNamedPoint)
        : interleave(
            points,
            [...rows.values()].map((row) => row.point),
          ),
    [onlyNamed, points, rows],
  );

  return (
    <section
      aria-label={HISTORY_TITLE}
      data-testid="history-view"
      className="flex min-h-0 flex-col overflow-auto pb-10"
    >
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3 px-4 pt-4">
        <header className="flex flex-wrap items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="font-semibold text-xl">{HISTORY_TITLE}</h2>
            <p className="text-muted text-sm">{props.modName}</p>
            <HistorySizeLine history={history} revision={timeline} className="text-muted text-sm" />
          </div>
          <button
            type="button"
            className={primaryButtonClass}
            data-testid="history-save-point"
            onClick={() => setNaming(true)}
          >
            Save a point…
          </button>
          <button
            type="button"
            className={iconButtonClass}
            aria-label="Close"
            data-testid="history-close"
            onClick={onClose}
          >
            <X size={16} aria-hidden />
          </button>
        </header>
        <p className="text-sm">
          A point is made each time you save, and before big changes. Open one to see what changed.
        </p>
        {timeline.status === 'ready' && !timeline.enabled && (
          <p className="text-sm text-warning" data-testid="history-off">
            History is turned off for this mod, so no new points are made.
          </p>
        )}
        {timeline.status === 'ready' && timeline.notice !== null && (
          <p className="text-sm text-warning" data-testid="history-notice">
            {timeline.notice}
          </p>
        )}
        {intent === 'compare' && (
          <p className="text-sm" data-testid="history-ask-compare">
            Open a point to compare it with your mod now.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            data-testid="history-only-named"
            checked={onlyNamed}
            onChange={(event) => setOnlyNamed(event.target.checked)}
          />
          Only named points
        </label>
        <GitHistoryLine
          git={git}
          show={showGit}
          onShow={(show) => {
            rememberShowGit(show);
            setShowGit(show);
          }}
        />
        {timeline.status === 'loading' && (
          <p className="text-muted text-sm" data-testid="history-loading">
            Reading the history…
          </p>
        )}
        {timeline.status === 'failed' && (
          <p className="text-sm text-warning" data-testid="history-failed">
            {timeline.message}
          </p>
        )}
        {timeline.status === 'ready' && shown.length === 0 && (
          <p className="text-muted text-sm" data-testid="history-empty">
            {onlyNamed
              ? 'No named points yet. Name a point to keep it until you delete it.'
              : 'No points yet. A point is made the next time you save.'}
          </p>
        )}
        {shown.length > 0 && (
          <Timeline
            points={shown}
            host={host}
            registry={session.registry}
            actions={props.actions ?? HISTORY_ACTIONS}
            git={rows}
          />
        )}
        {timeline.status === 'ready' && timeline.damaged.length > 0 && (
          <section className="flex flex-col gap-1" data-testid="history-damaged">
            <h3 className="font-semibold text-muted text-sm">
              Points that could not be read (left as they are)
            </h3>
            <ul className="flex flex-col gap-1 text-sm">
              {timeline.damaged.map((point) => (
                <li key={point.file} className="rounded border border-warning px-3 py-1.5">
                  {point.reason}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {naming && (
        <NamePointDialog
          title="Save a point"
          action="Save the point"
          onSave={async (name) => {
            await session.savePoint(name);
            return null;
          }}
          onClose={() => setNaming(false)}
        />
      )}
    </section>
  );
}
