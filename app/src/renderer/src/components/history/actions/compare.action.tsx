/**
 * A point's **Compare with now** and **Compare with…** (ADR 0153 D7; B1280): the first compares
 * the point with the mod as it is in memory, the second with another point (or now) picked from
 * a list. Both open the lazy compare view (`../compare/CompareView.tsx`) under the row.
 *
 * Test ids: `history-compare-pick` (the other side's list), `history-compare-close`.
 *
 * @packageDocumentation
 */

import { lazy, Suspense, useId, useState } from 'react';
import type { HistoryPointView } from '../../../../../shared/history';
import { compactButtonClass } from '../../ui/Button';
import type { CompareSide } from '../compare/point-project';
import { timeWords } from '../history-words';
import type { HistoryAction, HistoryActionProps } from './index';

const CompareView = lazy(() => import('../compare/CompareView'));

function Compare(props: HistoryActionProps & { other: CompareSide }) {
  return (
    <div className="flex flex-col gap-2">
      <Suspense fallback={<p className="text-muted text-sm">Opening the compare…</p>}>
        <CompareView
          session={props.host.session}
          history={props.host.history}
          sides={[{ type: 'point', point: props.point }, props.other]}
        />
      </Suspense>
      <button
        type="button"
        className={`${compactButtonClass} self-start`}
        data-testid="history-compare-close"
        onClick={props.onDone}
      >
        Close the compare
      </button>
    </div>
  );
}

function CompareWithNow(props: HistoryActionProps) {
  return <Compare {...props} other={{ type: 'now' }} />;
}

const optionWords = (point: HistoryPointView): string =>
  `${point.name ?? point.label}, ${new Date(point.createdAt).toLocaleDateString()} ${timeWords(new Date(point.createdAt))}`;

function CompareWith(props: HistoryActionProps) {
  const others = props.host.points.filter((point) => point.id !== props.point.id);
  const [picked, setPicked] = useState('now');
  const id = useId();
  const other = others.find((point) => point.id === picked);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="flex flex-wrap items-center gap-2 text-sm">
        Compare this point with
        <select
          id={id}
          className="min-w-0 max-w-full rounded border border-border bg-bg px-1.5 py-0.5"
          data-testid="history-compare-pick"
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
        >
          <option value="now">Your mod now</option>
          {others.map((point) => (
            <option key={point.id} value={point.id}>
              {optionWords(point)}
            </option>
          ))}
        </select>
      </label>
      <Compare
        {...props}
        other={other === undefined ? { type: 'now' } : { type: 'point', point: other }}
      />
    </div>
  );
}

const hasMod = (props: Pick<HistoryActionProps, 'host'>): boolean =>
  props.host.session.snapshot.project !== null;

export const action: readonly HistoryAction[] = [
  {
    id: 'compare-now',
    order: 10,
    title: 'Compare with now',
    shows: (_point, host) => hasMod({ host }),
    Panel: CompareWithNow,
  },
  {
    id: 'compare-with',
    order: 11,
    title: 'Compare with…',
    shows: (_point, host) => hasMod({ host }) && host.points.length > 1,
    Panel: CompareWith,
  },
];
