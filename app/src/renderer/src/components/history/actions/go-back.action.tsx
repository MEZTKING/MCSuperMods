/**
 * **Go back to this point** (ADR 0153 D6; B1279): a confirmation in words, the Minecraft
 * version said first when the point is on another one, then `ProjectSession.restoreFromPoint`
 * and the timeline closes with one status line. Git rows bring their own (B1281).
 *
 * Test ids: `history-go-back-confirm`, `history-go-back-version`, `history-go-back-error`,
 * `history-go-back-same`.
 *
 * @packageDocumentation
 */

import { useState } from 'react';
import { otherVersionWords, pointWords } from '../../../session/history-restore';
import { useUiStore } from '../../../store/ui-store';
import { Button, primaryButtonClass } from '../../ui/Button';
import type { HistoryAction, HistoryActionProps } from './index';

function GoBackPanel({ point, host, onDone }: HistoryActionProps) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const targets = host.session.snapshot.project?.targets ?? [];
  const version = otherVersionWords(
    point.project.targets,
    targets,
    (id) => host.session.availableTargets.find((target) => target.id === id)?.mcVersion,
  );
  const go = (): void => {
    setBusy(true);
    setSaid(null);
    void host.session
      .restoreFromPoint(point.id)
      .catch(() => ({ ok: false as const, message: 'History could not go back to that point.' }))
      .then((outcome) => {
        setBusy(false);
        if (!outcome.ok) {
          setSaid({ text: outcome.message, error: true });
        } else if (!outcome.changed) {
          setSaid({ text: 'Your mod is already as it was at this point.', error: false });
        } else {
          useUiStore.getState().setMessage({
            kind: 'info',
            text: outcome.presentKept
              ? `${outcome.label}. Your mod is not saved yet; Undo brings back what you had.`
              : `${outcome.label}. Your mod is not saved yet. History could not keep what you had as a point, but Undo brings it back.`,
          });
          host.close();
        }
      });
  };
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p>
        Go back to “{pointWords(point)}”? Your mod becomes as it was then. What you have now is kept
        as a point first, and Undo brings it back.
      </p>
      {version !== null && (
        <p className="font-medium" data-testid="history-go-back-version">
          {version}
        </p>
      )}
      {said !== null && (
        <p
          role={said.error ? 'alert' : 'status'}
          className={said.error ? 'text-warning' : 'text-muted'}
          data-testid={said.error ? 'history-go-back-error' : 'history-go-back-same'}
        >
          {said.text}
        </p>
      )}
      <div className="flex gap-1.5">
        <button
          type="button"
          className={primaryButtonClass}
          disabled={busy}
          data-testid="history-go-back-confirm"
          onClick={go}
        >
          {busy ? 'Going back…' : 'Go back'}
        </button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}

/** The action. */
export const action: HistoryAction = {
  id: 'go-back',
  order: 20,
  title: 'Go back to this point',
  shows: (point) => point.kind !== 'git',
  Panel: GoBackPanel,
};
