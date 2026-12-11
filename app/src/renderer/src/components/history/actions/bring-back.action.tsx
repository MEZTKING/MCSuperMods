/**
 * **Bring back one thing** (ADR 0153 D6; B1279): what the point holds by name, things gone or
 * changed since first (the ones the same as now under a switch), one chosen, a confirmation in
 * words, then `ProjectSession.bringBackFromPoint` as one undo step.
 *
 * Test ids: `history-bring-back-list`, `history-bring-back-<n>` (each thing's button, in the
 * list's order), `history-bring-back-same`, `history-bring-back-confirm`,
 * `history-bring-back-error`, `history-bring-back-done`.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { BringBackChoice } from '../../../session/history-restore';
import { useUiStore } from '../../../store/ui-store';
import { Button, compactButtonClass, primaryButtonClass } from '../../ui/Button';
import type { HistoryAction, HistoryActionProps } from './index';

const NOW_WORDS: Readonly<Record<BringBackChoice['now'], string>> = {
  gone: 'Gone now',
  changed: 'Changed since',
  same: 'The same as now',
};

function confirmWords(choice: BringBackChoice): string {
  return choice.now === 'gone'
    ? `Bring back ${choice.name}? It is gone now; it comes back as it was at this point.`
    : `Bring back ${choice.name}? It goes back to how it was at this point.`;
}

function BringBackPanel({ point, host, onDone }: HistoryActionProps) {
  const [choices, setChoices] = useState<BringBackChoice[] | null>(null);
  const [showSame, setShowSame] = useState(false);
  const [picked, setPicked] = useState<BringBackChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void host.session
      .bringBackChoices(point.id)
      .catch(() => ({ ok: false as const, message: 'History could not read that point.' }))
      .then((outcome) => {
        if (!live) return;
        if (outcome.ok) setChoices(outcome.choices);
        else setError(outcome.message);
      });
    return () => {
      live = false;
    };
  }, [host.session, point.id]);

  const bring = (choice: BringBackChoice): void => {
    setBusy(true);
    setError(null);
    void host.session
      .bringBackFromPoint(point.id, choice.thing)
      .catch(() => ({ ok: false as const, message: 'History could not bring that back.' }))
      .then((outcome) => {
        setBusy(false);
        setPicked(null);
        if (!outcome.ok) {
          setError(outcome.message);
          return;
        }
        const text = outcome.changed
          ? `${outcome.name} is back as it was at this point. Undo puts it as it was.`
          : `${outcome.name} is already as it was at this point.`;
        setDone(text);
        if (outcome.changed) {
          useUiStore.getState().setMessage({ kind: 'info', text });
          setChoices((list) =>
            (list ?? []).map((entry) =>
              entry === choice ? { ...entry, now: 'same' as const } : entry,
            ),
          );
        }
      });
  };

  const shown = (choices ?? []).filter((choice) => showSame || choice.now !== 'same');
  const same = (choices ?? []).length - shown.length;
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      {error !== null && (
        <p role="alert" className="text-warning" data-testid="history-bring-back-error">
          {error}
        </p>
      )}
      {done !== null && (
        <p role="status" className="text-muted" data-testid="history-bring-back-done">
          {done}
        </p>
      )}
      {picked !== null ? (
        <>
          <p>{confirmWords(picked)}</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              className={primaryButtonClass}
              disabled={busy}
              data-testid="history-bring-back-confirm"
              onClick={() => bring(picked)}
            >
              {busy ? 'Bringing it back…' : 'Bring it back'}
            </button>
            <Button onClick={() => setPicked(null)}>Cancel</Button>
          </div>
        </>
      ) : choices === null ? (
        error === null && <p className="text-muted">Reading what this point holds…</p>
      ) : (
        <>
          <p className="text-muted">
            {shown.length === 0
              ? 'Everything this point holds is the same as now.'
              : 'Choose the thing to bring back.'}
          </p>
          <ul
            className="flex max-h-64 flex-col gap-1 overflow-y-auto"
            data-testid="history-bring-back-list"
          >
            {shown.map((choice, index) => (
              <li
                key={
                  choice.thing.type === 'asset'
                    ? choice.thing.path
                    : `${choice.thing.kind} ${choice.thing.id}`
                }
                className="flex items-center gap-2"
              >
                <span className="min-w-0 flex-1 truncate">{choice.name}</span>
                <span className="text-muted text-xs">{NOW_WORDS[choice.now]}</span>
                <button
                  type="button"
                  className={compactButtonClass}
                  data-testid={`history-bring-back-${index}`}
                  onClick={() => {
                    setDone(null);
                    setPicked(choice);
                  }}
                >
                  Bring back
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-1.5">
            {same > 0 && (
              <button
                type="button"
                className={compactButtonClass}
                data-testid="history-bring-back-same"
                onClick={() => setShowSame(true)}
              >
                {same === 1
                  ? 'Show the thing that is the same as now'
                  : `Show the ${same} things that are the same as now`}
              </button>
            )}
            <Button onClick={onDone}>Close</Button>
          </div>
        </>
      )}
    </div>
  );
}

/** The action. */
export const action: HistoryAction = {
  id: 'bring-back',
  order: 21,
  title: 'Bring back one thing',
  shows: (point) => point.kind !== 'git',
  Panel: BringBackPanel,
};
