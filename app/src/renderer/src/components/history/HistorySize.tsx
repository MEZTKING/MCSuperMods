/**
 * What the open mod's history takes (ADR 0153 D9; B1282): "History takes 84 MB for 312 points",
 * in the timeline's header and on Settings > **History**, read again whenever history changes.
 *
 * Test id: `history-size`.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { HistoryPlatform } from '../../../../shared/history';
import { historySizeWords } from '../../session/history-keep';

/** The size as last read. */
export type HistorySizeState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly message: string }
  | { readonly status: 'ready'; readonly bytes: number; readonly points: number };

/**
 * Reads the size now and again on every change main pushes, or, given `revision`, whenever it
 * changes (the timeline passes what it last read, so the view listens to main once).
 */
export function useHistorySize(
  history: Pick<HistoryPlatform, 'onChanged'> & Partial<Pick<HistoryPlatform, 'size'>>,
  revision?: unknown,
) {
  const [state, setState] = useState<HistorySizeState>({ status: 'loading' });
  const follow = revision === undefined;
  // `revision` is in the dependencies as a reason to read again.
  useEffect(() => {
    const size = history.size;
    if (typeof size !== 'function') return;
    let live = true;
    let reading = 0;
    const read = (): void => {
      const mine = ++reading;
      Promise.resolve()
        .then(() => size.call(history))
        .then((answer) => {
          if (!live || mine !== reading) return;
          setState(
            answer.ok
              ? { status: 'ready', bytes: answer.bytes, points: answer.points }
              : { status: 'failed', message: answer.message },
          );
        })
        .catch(() => {
          if (live && mine === reading) {
            setState({ status: 'failed', message: 'The size of the history could not be read.' });
          }
        });
    };
    read();
    let stop: (() => void) | undefined;
    if (follow) {
      try {
        const off = history.onChanged(read);
        if (typeof off === 'function') stop = off;
      } catch {
        // A history that cannot follow changes: read once.
      }
    }
    return () => {
      live = false;
      stop?.();
    };
  }, [history, follow, revision]);
  return state;
}

/** The line itself; nothing while it is read, when it cannot be, or without a size to read. */
export function HistorySizeLine(props: {
  readonly history: Pick<HistoryPlatform, 'onChanged'> & Partial<Pick<HistoryPlatform, 'size'>>;
  /** Read again whenever this changes, instead of listening to main (the timeline's last read). */
  readonly revision?: unknown;
  readonly className?: string;
}) {
  const size = useHistorySize(props.history, props.revision);
  if (size.status !== 'ready') return null;
  return (
    <p className={props.className ?? 'text-sm'} data-testid="history-size">
      {historySizeWords(size.bytes, size.points)}
    </p>
  );
}
