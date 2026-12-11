/**
 * One point of the timeline (ADR 0153 D5; B1278): its time, its words (a named point's name over
 * its label), its kind's mark and what the mod held; opened, what changed since the point
 * before in names, the actions of `actions/` and **Name it**, and under More options **Delete
 * this point** for a named point (automatic points go only by pruning, D9).
 *
 * Test ids: `history-point-<id>` (the row's button, with `data-kind`), `history-point-<id>-
 * details`, `history-change`, `history-change-failed`, `history-action-<id>`,
 * `history-panel-<id>`, `history-name-it`, `history-delete`, `history-delete-confirm`,
 * `history-delete-error`.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry } from '@msm/core';
import { type KeyboardEvent, type Ref, useEffect, useState } from 'react';
import type { HistoryPointView } from '../../../../shared/history';
import { Button, compactButtonClass } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import type { HistoryAction, HistoryActionHost } from './actions';
import { isNamedPoint, type PointChange, readChange } from './history-store';
import { changeGroups, countsWords, kindMark, timeWords } from './history-words';
import { NamePointDialog } from './NamePointDialog';

/** Props of {@link PointRow}. */
export interface PointRowProps {
  readonly point: HistoryPointView;
  /** The point made just before it, if the history holds one. */
  readonly before: HistoryPointView | undefined;
  readonly host: HistoryActionHost;
  readonly registry: ElementKindRegistry;
  readonly actions: readonly HistoryAction[];
  readonly expanded: boolean;
  onToggle(): void;
  /** The roving focus: 0 for the row that takes Tab, -1 for the others. */
  readonly tabIndex: 0 | -1;
  readonly buttonRef?: Ref<HTMLButtonElement>;
  onKeyDown?(event: KeyboardEvent<HTMLButtonElement>): void;
  onFocus?(): void;
}

function Change({ change }: { change: PointChange | null }) {
  if (change === null) return <p className="text-muted text-sm">Reading what changed…</p>;
  if (!change.ok) {
    return (
      <p className="text-sm text-warning" data-testid="history-change-failed">
        {change.message}
      </p>
    );
  }
  const groups = changeGroups(change.diff);
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="history-change">
      <p className="text-muted">
        {change.first ? 'What the mod held when history started' : 'Since the point before'}
      </p>
      {groups.length === 0 ? (
        <p>Nothing changed.</p>
      ) : (
        groups.map((group) => (
          <p key={group.heading}>
            <span className="font-medium">{group.heading}:</span> {group.names.join(', ')}
          </p>
        ))
      )}
    </div>
  );
}

/** A row of the timeline. */
export function PointRow(props: PointRowProps) {
  const { point, before, host, expanded } = props;
  const [change, setChange] = useState<PointChange | null>(null);
  const [panel, setPanel] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const date = new Date(point.createdAt);
  const mark = kindMark(point.kind);
  const named = isNamedPoint(point);

  const pointId = point.id;
  const beforeId = before?.id;
  const { registry } = props;
  useEffect(() => {
    if (!expanded) return;
    let live = true;
    setChange(null);
    const older = beforeId === undefined ? undefined : { id: beforeId };
    void readChange(host.history, registry, { id: pointId }, older)
      .catch((): PointChange => ({ ok: false, message: 'History could not read this point.' }))
      .then((next) => {
        if (live) setChange(next);
      });
    return () => {
      live = false;
    };
  }, [expanded, host.history, registry, pointId, beforeId]);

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
        data-kind={point.kind}
        onClick={props.onToggle}
        {...(props.onKeyDown === undefined ? {} : { onKeyDown: props.onKeyDown })}
        {...(props.onFocus === undefined ? {} : { onFocus: props.onFocus })}
      >
        <time dateTime={point.createdAt} className="text-muted text-sm tabular-nums">
          {timeWords(date)}
        </time>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{point.name ?? point.label}</span>
          {point.name !== undefined && <span className="text-muted text-sm">{point.label}</span>}
        </span>
        {mark !== null && (
          <span className="rounded border border-border px-1.5 text-xs" data-testid="history-mark">
            {mark}
          </span>
        )}
        <span className="text-muted text-xs">{countsWords(point.counts)}</span>
      </button>
      {expanded && (
        <div
          id={detailsId}
          className="flex flex-col gap-2 border-border border-t px-3 py-2"
          data-testid={detailsId}
        >
          <Change change={change} />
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
            <button
              type="button"
              className={compactButtonClass}
              data-testid="history-name-it"
              onClick={() => setNaming(true)}
            >
              Name it
            </button>
          </div>
          {open !== undefined && (
            <div data-testid={`history-panel-${open.id}`}>
              <open.Panel point={point} host={host} onDone={() => setPanel(null)} />
            </div>
          )}
          {named && (
            <MoreOptions storageKey="history-point">
              {deleting ? (
                <div className="flex flex-col gap-1.5 text-sm">
                  <p>Delete this point? It cannot be brought back. Your mod does not change.</p>
                  {deleteError !== null && (
                    <p role="alert" className="text-warning" data-testid="history-delete-error">
                      {deleteError}
                    </p>
                  )}
                  <div className="flex gap-1.5">
                    <Button
                      data-testid="history-delete-confirm"
                      onClick={() => {
                        setDeleteError(null);
                        void host.history
                          .delete({ id: point.id })
                          .then((answer) => {
                            if (answer.ok) setDeleting(false);
                            else setDeleteError(answer.message);
                          })
                          .catch(() => setDeleteError('History could not delete that point.'));
                      }}
                    >
                      Delete
                    </Button>
                    <Button onClick={() => setDeleting(false)}>Keep it</Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={compactButtonClass}
                  data-testid="history-delete"
                  onClick={() => setDeleting(true)}
                >
                  Delete this point
                </button>
              )}
            </MoreOptions>
          )}
        </div>
      )}
      {naming && (
        <NamePointDialog
          title="Name this point"
          action="Name it"
          {...(point.name === undefined ? {} : { initial: point.name })}
          onSave={async (name) => {
            const answer = await host.history.name({ id: point.id, name });
            return answer.ok ? null : answer.message;
          }}
          onClose={() => setNaming(false)}
        />
      )}
    </li>
  );
}
